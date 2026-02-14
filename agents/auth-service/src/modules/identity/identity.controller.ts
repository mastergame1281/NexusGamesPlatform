import {
  Controller,
  Post,
  Get,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
  Req,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { IsEmail, IsString, Length } from 'class-validator';
import { IdentityService, RegisterDto, LoginDto, ChangePasswordDto } from './identity.service';
import { TokenService } from '../token/token.service';
import { EmailVerificationService } from './services/email-verification.service';
import { UserRepository } from './repositories/user.repository';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Request } from 'express';

// Valid tenant IDs - lowercase alphanumeric + hyphens, max 50 chars
const TENANT_ID_REGEX = /^[a-z0-9][a-z0-9\-]{0,48}[a-z0-9]$/;

/**
 * Normalize and validate tenant ID from request header/body.
 * - Trims whitespace
 * - Lowercases
 * - Rejects UUIDs (tenant IDs should be short slugs like 'goldplay', 'jb007')
 * - Validates format
 */
function normalizeTenantId(raw: string | undefined): string {
  if (!raw) return 'default';

  const normalized = raw.trim().toLowerCase();

  if (normalized === 'default' || normalized === 'system') {
    return normalized;
  }

  // Reject UUID-format tenant IDs (should use slug format)
  const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (UUID_REGEX.test(normalized)) {
    throw new BadRequestException(
      'Tenant ID must be a short slug (e.g., "goldplay"), not a UUID',
    );
  }

  if (!TENANT_ID_REGEX.test(normalized)) {
    throw new BadRequestException(
      'Invalid tenant ID format. Must be lowercase alphanumeric with optional hyphens, 2-50 characters',
    );
  }

  return normalized;
}

class SendVerificationDto {
  @IsEmail()
  email: string;
}

class VerifyEmailDto {
  @IsEmail()
  email: string;

  @IsString()
  @Length(6, 6)
  code: string;
}

@ApiTags('Auth')
@Controller('auth')
export class IdentityController {
  constructor(
    private readonly identityService: IdentityService,
    private readonly tokenService: TokenService,
    private readonly emailVerificationService: EmailVerificationService,
    private readonly userRepository: UserRepository,
  ) {}

  @Post('register')
  @Public()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register new user' })
  async register(@Body() dto: RegisterDto, @Req() req: Request) {
    const ip = req.ip || req.socket.remoteAddress || '';
    // Extract and normalize tenant ID (header takes precedence over body)
    const rawTenantId = (req.headers['x-tenant-id'] as string) || dto.tenantId;
    dto.tenantId = normalizeTenantId(rawTenantId);
    return this.identityService.register(dto, ip);
  }

  @Post('login')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login user' })
  async login(@Body() dto: LoginDto, @Req() req: Request) {
    const ip = req.ip || req.socket.remoteAddress || '';
    const userAgent = req.headers['user-agent'] || '';
    // Extract and normalize tenant ID (header takes precedence over body)
    const rawTenantId = (req.headers['x-tenant-id'] as string) || dto.tenantId;
    dto.tenantId = normalizeTenantId(rawTenantId);
    return this.identityService.login(dto, ip, userAgent);
  }

  @Post('admin/login')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login admin user' })
  async adminLogin(@Body() dto: LoginDto, @Req() req: Request) {
    const ip = req.ip || req.socket.remoteAddress || '';
    const userAgent = req.headers['user-agent'] || '';
    // Extract and normalize tenant ID (header takes precedence over body)
    const rawTenantId = (req.headers['x-tenant-id'] as string) || dto.tenantId;
    dto.tenantId = normalizeTenantId(rawTenantId);
    return this.identityService.adminLogin(dto, ip, userAgent);
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Logout user' })
  async logout(@CurrentUser('sub') userId: string, @Req() req: Request) {
    const token = req.headers.authorization?.split(' ')[1] || '';
    await this.identityService.logout(userId, token);
    return { message: 'Logged out successfully' };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current user profile' })
  async getProfile(@CurrentUser('sub') userId: string) {
    return this.identityService.getProfile(userId);
  }

  @Post('refresh')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refresh access token' })
  async refresh(@Body('refreshToken') refreshToken: string) {
    return this.tokenService.refreshAccessToken(refreshToken);
  }

  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Change user password' })
  async changePassword(
    @CurrentUser('sub') userId: string,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.identityService.changePassword(userId, dto);
  }

  @Get('admin/profile')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get admin profile with role/permissions for admin portal' })
  async getAdminProfile(@CurrentUser('sub') userId: string) {
    return this.identityService.getAdminProfile(userId);
  }

  @Post('admin/refresh')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refresh admin access token' })
  async adminRefresh(@Body('refreshToken') refreshToken: string) {
    return this.tokenService.refreshAccessToken(refreshToken);
  }

  @Post('admin/logout')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Logout admin user' })
  async adminLogout(@CurrentUser('sub') userId: string, @Req() req: Request) {
    const token = req.headers.authorization?.split(' ')[1] || '';
    await this.identityService.logout(userId, token);
    return { message: 'Logged out successfully' };
  }

  @Post('email/send-verification')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send email verification OTP' })
  async sendVerification(
    @Body() dto: SendVerificationDto,
    @Req() req: Request,
  ) {
    const tenantId = normalizeTenantId(req.headers['x-tenant-id'] as string);

    // Find user by email
    const user = await this.userRepository.findByEmail(dto.email, tenantId);
    if (!user) {
      // Don't reveal if email exists
      return { success: true, message: 'If the email exists, a verification code has been sent' };
    }

    if (user.emailVerified) {
      throw new BadRequestException('Email is already verified');
    }

    return this.emailVerificationService.sendVerificationOtp(
      user.id,
      user.email,
      tenantId,
    );
  }

  @Post('email/verify')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify email with OTP code' })
  async verifyEmail(
    @Body() dto: VerifyEmailDto,
    @Req() req: Request,
  ) {
    const tenantId = normalizeTenantId(req.headers['x-tenant-id'] as string);
    return this.emailVerificationService.verifyOtp(dto.email, dto.code, tenantId);
  }

  @Post('email/resend-verification')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resend verification email (authenticated)' })
  async resendVerification(@CurrentUser() user: any) {
    if (user.emailVerified) {
      throw new BadRequestException('Email is already verified');
    }

    return this.emailVerificationService.resendVerificationOtp(
      user.sub,
      user.email,
      user.tenantId,
    );
  }
}

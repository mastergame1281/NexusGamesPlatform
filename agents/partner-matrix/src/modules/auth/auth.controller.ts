import {
  Controller,
  Post,
  Get,
  Body,
  UseGuards,
  Req,
  HttpCode,
  HttpStatus,
  Headers,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiHeader } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthService } from './auth.service';
import { LocalAuthGuard } from './guards/local-auth.guard';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { LoginDto, RefreshTokenDto, ChangePasswordDto, SetPasswordDto, RegisterDto } from './dto/auth.dto';
import { Public } from '../../common/decorators/public.decorator';

interface AuthenticatedRequest extends Request {
  user: { sub: string; email: string; type: string; code: string; tenantId?: string };
}

@Controller('auth')
@ApiTags('Authentication')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('register')
  @Public()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register new affiliate' })
  @ApiHeader({ name: 'X-Tenant-ID', required: true, description: 'Tenant identifier' })
  @ApiResponse({ status: 201, description: 'Registration successful' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 409, description: 'Email already exists' })
  @ApiResponse({ status: 404, description: 'Invalid referral code' })
  async register(@Headers('x-tenant-id') tenantId: string, @Body() dto: RegisterDto) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required in X-Tenant-ID header');
    }
    return this.authService.register({
      email: dto.email,
      password: dto.password,
      companyName: dto.companyName,
      contactPhone: dto.contactPhone,
      website: dto.website,
      referralCode: dto.referralCode,
      tenantId,
    });
  }

  @Post('login')
  @Public()
  @UseGuards(LocalAuthGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Affiliate login' })
  @ApiResponse({ status: 200, description: 'Login successful' })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  async login(@Req() req: AuthenticatedRequest, @Body() loginDto: LoginDto) {
    return this.authService.login(req.user as any, loginDto.password);
  }

  @Post('refresh')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refresh access token' })
  @ApiResponse({ status: 200, description: 'Token refreshed' })
  @ApiResponse({ status: 401, description: 'Invalid refresh token' })
  async refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refreshToken(dto.refreshToken);
  }

  @Post('refresh-token')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refresh access token (alias)' })
  async refreshToken(@Body() dto: RefreshTokenDto) {
    return this.authService.refreshToken(dto.refreshToken);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current affiliate profile' })
  @ApiResponse({ status: 200, description: 'Profile retrieved' })
  async getProfile(@Req() req: AuthenticatedRequest) {
    const affiliate = await this.authService.getAffiliateById(req.user.sub);
    if (!affiliate) {
      return { error: 'Affiliate not found' };
    }

    return {
      id: affiliate.id,
      code: affiliate.code,
      companyName: affiliate.companyName,
      contactEmail: affiliate.contactEmail,
      contactPhone: affiliate.contactPhone,
      website: affiliate.website,
      type: affiliate.type,
      status: affiliate.status,
      tierLevel: affiliate.tierLevel,
      kycStatus: affiliate.kycStatus,
      defaultCurrency: affiliate.defaultCurrency,
      timezone: affiliate.timezone,
      language: affiliate.language,
      createdAt: affiliate.createdAt,
    };
  }

  @Post('password')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Set password (for new affiliates)' })
  async setPassword(@Req() req: AuthenticatedRequest, @Body() dto: SetPasswordDto) {
    await this.authService.setPassword(req.user.sub, dto.password);
    return { message: 'Password set successfully' };
  }

  @Post('password/change')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Change password' })
  async changePassword(@Req() req: AuthenticatedRequest, @Body() dto: ChangePasswordDto) {
    await this.authService.changePassword(req.user.sub, dto.currentPassword, dto.newPassword);
    return { message: 'Password changed successfully' };
  }

  @Post('api-key/regenerate')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Regenerate API key' })
  async regenerateApiKey(@Req() req: AuthenticatedRequest) {
    const newApiKey = await this.authService.regenerateApiKey(req.user.sub);
    return { apiKey: newApiKey };
  }
}


import {
  Controller,
  Post,
  Get,
  Patch,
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
import {
  LoginDto,
  RefreshTokenDto,
  ChangePasswordDto,
  SetPasswordDto,
  RegisterDto,
  ForgotPasswordDto,
  ResetPasswordDto,
} from './dto/auth.dto';
import { UpdateContactDto } from './dto/update-contact.dto';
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
  @ApiOperation({ summary: 'Register new affiliate (3-step form)' })
  @ApiHeader({ name: 'X-Tenant-ID', required: true, description: 'Tenant identifier' })
  @ApiResponse({ status: 201, description: 'Registration successful' })
  @ApiResponse({ status: 400, description: 'Validation error or age restriction' })
  @ApiResponse({ status: 409, description: 'Username or email already exists' })
  @ApiResponse({ status: 404, description: 'Invalid referral code' })
  async register(@Headers('x-tenant-id') tenantId: string, @Body() dto: RegisterDto) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required in X-Tenant-ID header');
    }
    return this.authService.register({
      // Step 1: Account Information
      username: dto.username,
      password: dto.password,
      currency: dto.currency,
      // Step 2: Personal Information
      firstName: dto.firstName,
      lastName: dto.lastName,
      dateOfBirth: dto.dateOfBirth,
      phoneCode: dto.phoneCode,
      phone: dto.phone,
      email: dto.email,
      // Step 3: Additional Contact (Optional)
      otherContactType: dto.otherContactType,
      otherContactCode: dto.otherContactCode,
      otherContact: dto.otherContact,
      referralCode: dto.referralCode,
      // Legacy fields (optional)
      companyName: dto.companyName,
      website: dto.website,
      tenantId,
    });
  }

  @Post('login')
  @Public()
  @UseGuards(LocalAuthGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Affiliate login (username + password)' })
  @ApiHeader({ name: 'X-Tenant-ID', required: true, description: 'Tenant identifier' })
  @ApiResponse({ status: 200, description: 'Login successful' })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  async login(@Req() req: AuthenticatedRequest, @Body() loginDto: LoginDto) {
    return this.authService.login(req.user as any, loginDto.password);
  }

  @Post('forgot-password')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request password reset' })
  @ApiHeader({ name: 'X-Tenant-ID', required: true, description: 'Tenant identifier' })
  @ApiResponse({ status: 200, description: 'Password reset email sent (if account exists)' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  async forgotPassword(
    @Headers('x-tenant-id') tenantId: string,
    @Body() dto: ForgotPasswordDto,
  ) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required in X-Tenant-ID header');
    }
    return this.authService.forgotPassword({
      username: dto.username,
      email: dto.email,
      tenantId,
    });
  }

  @Post('reset-password')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset password using token' })
  @ApiHeader({ name: 'X-Tenant-ID', required: true, description: 'Tenant identifier' })
  @ApiResponse({ status: 200, description: 'Password reset successful' })
  @ApiResponse({ status: 400, description: 'Invalid or expired token' })
  async resetPassword(
    @Headers('x-tenant-id') tenantId: string,
    @Body() dto: ResetPasswordDto,
  ) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required in X-Tenant-ID header');
    }
    return this.authService.resetPassword({
      token: dto.token,
      newPassword: dto.newPassword,
      tenantId,
    });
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
      // New 3-step form fields
      username: affiliate.username,
      firstName: affiliate.firstName,
      lastName: affiliate.lastName,
      dateOfBirth: affiliate.dateOfBirth,
      phoneCode: affiliate.phoneCode,
      otherContactType: affiliate.otherContactType,
      otherContactCode: affiliate.otherContactCode,
      otherContact: affiliate.otherContact,
      // Existing fields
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

  @Patch('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update current affiliate profile/contact information' })
  @ApiHeader({ name: 'X-Tenant-ID', required: true, description: 'Tenant identifier' })
  @ApiResponse({ status: 200, description: 'Profile updated' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 404, description: 'Affiliate not found' })
  async updateProfile(
    @Body() dto: UpdateContactDto,
    @Headers('x-tenant-id') tenantId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required in X-Tenant-ID header');
    }
    return this.authService.updateContact(tenantId, req.user.sub, dto);
  }

  @Patch('me/contact')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update affiliate contact information (alias for PATCH /me)' })
  @ApiHeader({ name: 'X-Tenant-ID', required: true, description: 'Tenant identifier' })
  @ApiResponse({ status: 200, description: 'Contact info updated' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 404, description: 'Affiliate not found' })
  async updateContact(
    @Body() dto: UpdateContactDto,
    @Headers('x-tenant-id') tenantId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required in X-Tenant-ID header');
    }
    return this.authService.updateContact(tenantId, req.user.sub, dto);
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


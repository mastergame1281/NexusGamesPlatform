import { Controller, Post, Get, Body, Req, UseGuards, Logger, Optional, UnauthorizedException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { AdminRegisterDto } from './dto/admin-register.dto';
import { SendEmailOtpDto, VerifyEmailOtpDto, SendPhoneOtpDto, VerifyPhoneOtpDto } from './dto/otp.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { Public } from '../../common/decorators/public.decorator';
import { AuthServiceClient } from '../../clients/auth-service.client';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private authService: AuthService,
    @Optional() private authServiceClient?: AuthServiceClient,
  ) {}

  @Post('register')
  @Public()
  @ApiOperation({ summary: 'Register new player' })
  async register(@Body() dto: RegisterDto, @Req() req: Request) {
    const ip = req.ip || req.connection.remoteAddress || '0.0.0.0';
    return this.authService.register(dto, ip);
  }

  @Post('login')
  @Public()
  @ApiOperation({ summary: 'Player login' })
  async login(@Body() dto: LoginDto, @Req() req: Request) {
    try {
      this.logger.log(`[Controller] Login request received for: ${dto.email}`);
      const ip = req.ip || req.connection.remoteAddress || '0.0.0.0';
      const userAgent = req.headers['user-agent'] || '';
      const result = await this.authService.login(dto, ip, userAgent);
      this.logger.log(`[Controller] Login response ready for: ${dto.email}`);
      return result;
    } catch (error) {
      this.logger.error(`[Controller] Login error for ${dto.email}: ${error.message}`, error.stack);
      throw error;
    }
  }

  @Post('refresh')
  @Public()
  @ApiOperation({ summary: 'Refresh access token' })
  async refresh(@Body('refreshToken') refreshToken: string) {
    return this.authService.refreshToken(refreshToken);
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Player logout' })
  async logout(@Req() req: any) {
    return this.authService.logout(req.user.id, req.headers.authorization?.split(' ')[1]);
  }

  // ==================== ADMIN AUTHENTICATION ====================

  @Post('admin/register')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Register new admin (requires super_admin)' })
  async adminRegister(@Body() dto: AdminRegisterDto, @Req() req: any) {
    const user = req.user;
    const isSuperAdmin = user?.isAdmin && Array.isArray(user.roles) &&
      (user.roles.includes('super_admin') || user.roles.includes('SUPER_ADMIN'));
    const isService = user?.isService || user?.type === 'service';
    if (!isSuperAdmin && !isService) {
      throw new UnauthorizedException('Only super admins can register new admins');
    }
    return this.authService.adminRegister(dto);
  }

  @Post('admin/login')
  @Public()
  @ApiOperation({ summary: 'Admin login - Routes to auth-service (single source of truth)' })
  async adminLogin(@Body() dto: LoginDto, @Req() req: Request) {
    this.logger.log(`[AdminLogin] Request for: ${dto.email}, tenantId: ${dto.tenantId || 'default'}`);

    // Use centralized auth-service for admin authentication
    // This ensures all admin credentials are validated against the single source of truth
    if (this.authServiceClient) {
      try {
        const result = await this.authServiceClient.adminLogin(
          dto.email,
          dto.password,
          dto.tenantId,
        );
        this.logger.log(`[AdminLogin] Success via auth-service for: ${dto.email}`);
        return result;
      } catch (error) {
        this.logger.error(`[AdminLogin] Auth-service failed for ${dto.email}: ${error.message}`);
        // Extract error message from axios response if available
        const message = error.response?.data?.message || error.message || 'Invalid credentials';
        throw new UnauthorizedException(message);
      }
    }

    // Fallback to legacy local auth if auth-service client not available
    this.logger.warn(`[AdminLogin] Falling back to legacy auth for: ${dto.email}`);
    const ip = req.ip || req.connection.remoteAddress || '0.0.0.0';
    const userAgent = req.headers['user-agent'] || '';
    return this.authService.adminLogin(dto, ip, userAgent);
  }

  @Post('admin/refresh')
  @Public()
  @ApiOperation({ summary: 'Refresh admin access token' })
  async adminRefresh(@Body('refreshToken') refreshToken: string) {
    return this.authService.adminRefreshToken(refreshToken);
  }

  @Post('admin/logout')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admin logout' })
  async adminLogout(@Req() req: any) {
    // For now, just return success. Can add admin session tracking later
    return { message: 'Logged out successfully' };
  }

  @Get('admin/profile')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current admin profile' })
  async getAdminProfile(@Req() req: any) {
    // For admin tokens, user info comes from JWT payload (set by jwt.strategy.ts)
    // This avoids DB lookup since admins are managed by auth-service
    if (req.user.isAdmin) {
      // Map roles array to single role for frontend compatibility
      const roleMapping: Record<string, string> = {
        super_admin: 'SUPER_ADMIN',
        tenant_admin: 'TENANT_ADMIN',
        admin: 'ADMIN',
        support: 'SUPPORT',
        finance: 'FINANCE',
        compliance: 'COMPLIANCE',
      };

      const roles = req.user.roles || [];
      let role = 'ADMIN';
      for (const r of roles) {
        if (roleMapping[r]) {
          role = roleMapping[r];
          break;
        }
      }

      return {
        id: req.user.id,
        email: req.user.email,
        name: req.user.email.split('@')[0], // Default name from email
        role,
        roles: req.user.roles || [],
        permissions: req.user.permissions || [],
        tenantId: req.user.tenantId,
      };
    }

    // For legacy admins in DB, use the old method
    return this.authService.getAdminProfile(req.user.sub || req.user.id);
  }

  // ==================== EMAIL/PHONE VERIFICATION ====================

  @Post('email/send-verification')
  @Public()
  @ApiOperation({ summary: 'Send verification code to email address' })
  async sendEmailVerification(@Body() dto: SendEmailOtpDto, @Req() req: Request) {
    const tenantId = (req.headers['x-tenant-id'] as string) || dto.tenantId;
    return this.authService.sendEmailOtp(dto.email, undefined, tenantId);
  }

  @Post('email/verify')
  @Public()
  @ApiOperation({ summary: 'Verify email with OTP code' })
  async verifyEmailOtp(@Body() dto: VerifyEmailOtpDto) {
    return this.authService.verifyEmailOtp(dto.email, dto.code);
  }

  @Post('phone/send-verification')
  @Public()
  @ApiOperation({ summary: 'Send verification code to phone number' })
  async sendPhoneVerification(@Body() dto: SendPhoneOtpDto) {
    return this.authService.sendPhoneOtp(dto.phone);
  }

  @Post('phone/verify')
  @Public()
  @ApiOperation({ summary: 'Verify phone number with OTP code' })
  async verifyPhoneOtp(@Body() dto: VerifyPhoneOtpDto) {
    return this.authService.verifyPhoneOtp(dto.phone, dto.code);
  }
}

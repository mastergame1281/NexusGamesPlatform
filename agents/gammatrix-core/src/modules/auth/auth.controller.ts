import { Controller, Post, Get, Body, Req, UseGuards, Logger } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { AdminRegisterDto } from './dto/admin-register.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { Public } from '../../common/decorators/public.decorator';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(private authService: AuthService) {}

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
  @Public()
  @ApiOperation({ summary: 'Register new admin' })
  async adminRegister(@Body() dto: AdminRegisterDto) {
    return this.authService.adminRegister(dto);
  }

  @Post('admin/login')
  @Public()
  @ApiOperation({ summary: 'Admin login' })
  async adminLogin(@Body() dto: LoginDto, @Req() req: Request) {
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
    return this.authService.getAdminProfile(req.user.sub);
  }
}

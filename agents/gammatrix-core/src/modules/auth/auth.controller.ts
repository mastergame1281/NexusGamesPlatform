import { Controller, Post, Get, Body, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { AdminRegisterDto } from './dto/admin-register.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('register')
  @ApiOperation({ summary: 'Register new player' })
  async register(@Body() dto: RegisterDto, @Req() req: Request) {
    const ip = req.ip || req.connection.remoteAddress || '0.0.0.0';
    return this.authService.register(dto, ip);
  }

  @Post('login')
  @ApiOperation({ summary: 'Player login' })
  async login(@Body() dto: LoginDto, @Req() req: Request) {
    const ip = req.ip || req.connection.remoteAddress || '0.0.0.0';
    const userAgent = req.headers['user-agent'] || '';
    return this.authService.login(dto, ip, userAgent);
  }

  @Post('refresh')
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
  @ApiOperation({ summary: 'Register new admin' })
  async adminRegister(@Body() dto: AdminRegisterDto) {
    return this.authService.adminRegister(dto);
  }

  @Post('admin/login')
  @ApiOperation({ summary: 'Admin login' })
  async adminLogin(@Body() dto: LoginDto, @Req() req: Request) {
    const ip = req.ip || req.connection.remoteAddress || '0.0.0.0';
    const userAgent = req.headers['user-agent'] || '';
    return this.authService.adminLogin(dto, ip, userAgent);
  }

  @Post('admin/refresh')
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

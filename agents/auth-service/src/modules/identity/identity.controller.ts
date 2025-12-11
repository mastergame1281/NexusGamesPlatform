import {
  Controller,
  Post,
  Get,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { IdentityService, RegisterDto, LoginDto, ChangePasswordDto } from './identity.service';
import { TokenService } from '../token/token.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Request } from 'express';

@ApiTags('Auth')
@Controller('auth')
export class IdentityController {
  constructor(
    private readonly identityService: IdentityService,
    private readonly tokenService: TokenService,
  ) {}

  @Post('register')
  @Public()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register new user' })
  async register(@Body() dto: RegisterDto, @Req() req: Request) {
    const ip = req.ip || req.socket.remoteAddress || '';
    // Extract tenant from X-Tenant-ID header (takes precedence over body)
    const headerTenantId = req.headers['x-tenant-id'] as string;
    if (headerTenantId) {
      dto.tenantId = headerTenantId;
    }
    return this.identityService.register(dto, ip);
  }

  @Post('login')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login user' })
  async login(@Body() dto: LoginDto, @Req() req: Request) {
    const ip = req.ip || req.socket.remoteAddress || '';
    const userAgent = req.headers['user-agent'] || '';
    // Extract tenant from X-Tenant-ID header (takes precedence over body)
    const headerTenantId = req.headers['x-tenant-id'] as string;
    if (headerTenantId) {
      dto.tenantId = headerTenantId;
    }
    return this.identityService.login(dto, ip, userAgent);
  }

  @Post('admin/login')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login admin user' })
  async adminLogin(@Body() dto: LoginDto, @Req() req: Request) {
    const ip = req.ip || req.socket.remoteAddress || '';
    const userAgent = req.headers['user-agent'] || '';
    // Extract tenant from X-Tenant-ID header (takes precedence over body)
    const headerTenantId = req.headers['x-tenant-id'] as string;
    if (headerTenantId) {
      dto.tenantId = headerTenantId;
    }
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
}

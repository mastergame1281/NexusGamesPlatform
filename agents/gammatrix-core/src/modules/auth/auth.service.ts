import { Injectable, UnauthorizedException, Logger, Optional } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { Player } from '../player/entities/player.entity';
import { Session, SessionStatus } from '../session/entities/session.entity';
import { Admin, AdminStatus } from './entities/admin.entity';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { AdminRegisterDto } from './dto/admin-register.dto';
import { WalletService } from '../wallet/wallet.service';
import { WalletType } from '../wallet/entities/wallet.entity';
import { KafkaService, KafkaTopics } from '../../shared/kafka/kafka.service';
import { AuthServiceClient } from '../../clients/auth-service.client';
import { NotificationGatewayClient } from '../../clients/notification-gateway.client';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly useCentralizedAuth: boolean;

  constructor(
    @InjectRepository(Player)
    private playerRepo: Repository<Player>,
    @InjectRepository(Session)
    private sessionRepo: Repository<Session>,
    @InjectRepository(Admin)
    private adminRepo: Repository<Admin>,
    private jwtService: JwtService,
    private config: ConfigService,
    private walletService: WalletService,
    @Optional() private kafkaService?: KafkaService,
    @Optional() private authServiceClient?: AuthServiceClient,
    @Optional() private notificationGatewayClient?: NotificationGatewayClient,
  ) {
    this.useCentralizedAuth = this.config.get('USE_CENTRALIZED_AUTH', 'false') === 'true';
    this.logger.log(`Centralized auth mode: ${this.useCentralizedAuth ? 'ENABLED' : 'DISABLED (fallback)'}`);
  }

  async register(dto: RegisterDto, ip: string): Promise<Player> {
    const hashedPassword = await bcrypt.hash(dto.password, 10);

    // Remove affiliate fields from player entity (they're not stored in Player table)
    const { affiliateCode, clickId, ...playerData } = dto;

    const player = this.playerRepo.create({
      ...playerData,
      password: hashedPassword,
      registrationIp: ip,
      tenantId: dto.tenantId || 'default',
    });

    const savedPlayer = await this.playerRepo.save(player);

    // Auto-create default wallet for new player using currency from registration
    const currency = dto.currency || 'IDR';
    try {
      await this.walletService.createWallet(
        savedPlayer.id,
        currency,
        WalletType.REAL_MONEY,
      );
      this.logger.log(`Created ${currency} wallet for player ${savedPlayer.id}`);
    } catch (error) {
      // Log but don't fail registration if wallet creation fails
      this.logger.error(`Failed to create wallet for player ${savedPlayer.id}: ${error.message}`);
    }

    // Emit player registered event for partner-matrix affiliate tracking and bonus-engine
    // This will be consumed by partner-matrix to create PlayerAttribution
    this.kafkaService?.publish(
      KafkaTopics.PLAYER_REGISTERED,
      {
        eventType: 'player.registered',
        playerId: savedPlayer.id,
        username: savedPlayer.username,
        email: savedPlayer.email,
        tenantId: savedPlayer.tenantId,
        currency,
        registrationIp: ip,
        timestamp: new Date(),
        metadata: {
          affiliateCode: affiliateCode || null,
          clickId: clickId || null,
        },
      },
      savedPlayer.id,
    );

    if (affiliateCode || clickId) {
      this.logger.log(`Player ${savedPlayer.id} registered with affiliate code: ${affiliateCode}, clickId: ${clickId}`);
    }

    // Sync player to auth-service to ensure both DBs have same UUID
    // This is non-blocking - registration succeeds even if sync fails
    this.authServiceClient?.syncPlayerToAuthService({
      id: savedPlayer.id,
      email: savedPlayer.email,
      username: savedPlayer.username,
      passwordHash: hashedPassword,
      tenantId: savedPlayer.tenantId,
      firstName: savedPlayer.firstName,
      lastName: savedPlayer.lastName,
      phone: savedPlayer.phone,
      country: savedPlayer.country,
      currency,
    }).catch(err => {
      this.logger.warn(`Auth-service sync failed for player ${savedPlayer.id}: ${err.message}`);
    });

    return savedPlayer;
  }

  async login(dto: LoginDto, ip: string, userAgent: string) {
    try {
      this.logger.log(`Login attempt for: ${dto.email} from IP: ${ip}`);

      // Try centralized auth first if enabled
      if (this.useCentralizedAuth && this.authServiceClient) {
        const authResult = await this.authServiceClient.login(dto.email, dto.password);
        if (authResult) {
          this.logger.log(`Login via auth-service successful for: ${dto.email}`);

          // Update local player stats
          await this.playerRepo.update(authResult.user.id, {
            lastLoginAt: new Date(),
            lastLoginIp: ip,
            loginCount: () => 'login_count + 1',
          });

          // Get player details for response
          const player = await this.playerRepo.findOne({ where: { id: authResult.user.id } });

          return {
            accessToken: authResult.accessToken,
            refreshToken: authResult.refreshToken,
            player: player ? {
              id: player.id,
              email: player.email,
              username: player.username,
              firstName: player.firstName,
              lastName: player.lastName,
            } : {
              id: authResult.user.id,
              email: authResult.user.email,
              username: authResult.user.email.split('@')[0],
            },
          };
        }
        // If auth-service fails, fall through to local auth
        this.logger.warn(`Auth-service login failed, falling back to local auth for: ${dto.email}`);
      }

      // Local authentication (fallback or primary if centralized disabled)
      const player = await this.validatePlayer(dto.email, dto.password);
      this.logger.log(`Player validated locally: ${player.id}`);

      const payload = {
        sub: player.id,
        email: player.email,
        tenantId: player.tenantId,
      };

      this.logger.log('Signing access token...');
      const accessToken = this.jwtService.sign(payload);

      this.logger.log('Signing refresh token...');
      const refreshToken = this.jwtService.sign(payload, {
        secret: this.config.get('JWT_REFRESH_SECRET'),
        expiresIn: this.config.get('JWT_REFRESH_EXPIRES_IN', '7d'),
      });

      this.logger.log('Creating session...');
      await this.createSession(player.id, accessToken, refreshToken, ip, userAgent);

      this.logger.log('Updating player stats...');
      await this.playerRepo.update(player.id, {
        lastLoginAt: new Date(),
        lastLoginIp: ip,
        loginCount: () => 'login_count + 1',
      });

      const response = {
        accessToken,
        refreshToken,
        player: {
          id: player.id,
          email: player.email,
          username: player.username,
          firstName: player.firstName,
          lastName: player.lastName,
        },
      };

      this.logger.log(`Login successful for: ${player.email}`);
      return response;
    } catch (error) {
      this.logger.error(`Login failed for ${dto.email}: ${error.message}`, error.stack);
      throw error;
    }
  }

  async validatePlayer(emailOrUsername: string, password: string): Promise<Player> {
    // Check if input looks like an email
    const isEmail = emailOrUsername.includes('@');

    const player = await this.playerRepo.findOne({
      where: isEmail
        ? { email: emailOrUsername }
        : { username: emailOrUsername },
      select: ['id', 'email', 'password', 'username', 'firstName', 'lastName', 'status', 'tenantId'],
    });

    if (!player) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(password, player.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (player.status !== 'ACTIVE' && player.status !== 'PENDING_VERIFICATION') {
      throw new UnauthorizedException('Account is suspended or closed');
    }

    return player;
  }

  async refreshToken(refreshToken: string) {
    try {
      const payload = this.jwtService.verify(refreshToken, {
        secret: this.config.get('JWT_REFRESH_SECRET'),
      });

      const session = await this.sessionRepo.findOne({
        where: { refreshToken, status: SessionStatus.ACTIVE },
      });

      if (!session) {
        throw new UnauthorizedException('Invalid refresh token');
      }

      const newPayload = {
        sub: payload.sub,
        email: payload.email,
        tenantId: payload.tenantId,
      };

      const accessToken = this.jwtService.sign(newPayload);

      await this.sessionRepo.update(session.id, {
        token: accessToken,
        lastActivityAt: new Date(),
      });

      return { accessToken };
    } catch (error) {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  async logout(playerId: string, token: string): Promise<void> {
    await this.sessionRepo.update(
      { playerId, token },
      { status: SessionStatus.TERMINATED },
    );
  }

  private async createSession(
    playerId: string,
    token: string,
    refreshToken: string,
    ip: string,
    userAgent: string,
  ): Promise<Session> {
    const session = this.sessionRepo.create({
      playerId,
      token,
      refreshToken,
      ipAddress: ip,
      userAgent,
      lastActivityAt: new Date(),
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    });

    return this.sessionRepo.save(session);
  }

  // ==================== ADMIN AUTHENTICATION ====================

  async adminRegister(dto: AdminRegisterDto): Promise<Admin> {
    const existing = await this.adminRepo.findOne({ where: { email: dto.email } });
    if (existing) {
      throw new UnauthorizedException('Email already registered');
    }

    const hashedPassword = await bcrypt.hash(dto.password, 10);

    const admin = this.adminRepo.create({
      email: dto.email,
      password: hashedPassword,
      name: dto.name,
      role: dto.role,
      permissions: dto.permissions || [],
    });

    const saved = await this.adminRepo.save(admin);
    const { password: _, ...result } = saved;
    return result as Admin;
  }

  async adminLogin(dto: LoginDto, ip: string, userAgent: string) {
    const admin = await this.validateAdmin(dto.email, dto.password);

    const payload = {
      sub: admin.id,
      email: admin.email,
      role: admin.role,
      permissions: admin.permissions,
      type: 'admin',
    };

    const accessToken = this.jwtService.sign(payload);
    const refreshToken = this.jwtService.sign(payload, {
      secret: this.config.get('JWT_REFRESH_SECRET'),
      expiresIn: this.config.get('JWT_REFRESH_EXPIRES_IN', '7d'),
    });

    await this.adminRepo.update(admin.id, {
      lastLoginAt: new Date(),
    });

    return {
      accessToken,
      refreshToken,
      admin: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
        permissions: admin.permissions,
      },
    };
  }

  async validateAdmin(email: string, password: string): Promise<Admin> {
    const admin = await this.adminRepo.findOne({
      where: { email, status: AdminStatus.ACTIVE },
      select: ['id', 'email', 'password', 'name', 'role', 'permissions', 'status'],
    });

    if (!admin) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(password, admin.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    return admin;
  }

  // TODO: Track admin sessions in DB to enable refresh token revocation
  async adminRefreshToken(refreshToken: string) {
    try {
      const payload = this.jwtService.verify(refreshToken, {
        secret: this.config.get('JWT_REFRESH_SECRET'),
      });

      if (payload.type !== 'admin') {
        throw new UnauthorizedException('Invalid refresh token');
      }

      const newPayload = {
        sub: payload.sub,
        email: payload.email,
        role: payload.role,
        permissions: payload.permissions,
        type: 'admin',
      };

      const accessToken = this.jwtService.sign(newPayload);

      return { accessToken };
    } catch (error) {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  async getAdminProfile(adminId: string) {
    const admin = await this.adminRepo.findOne({
      where: { id: adminId, status: AdminStatus.ACTIVE },
      select: ['id', 'email', 'name', 'role', 'permissions', 'lastLoginAt', 'createdAt'],
    });

    if (!admin) {
      throw new UnauthorizedException('Admin not found');
    }

    return admin;
  }

  // ==================== OTP VERIFICATION ====================

  /**
   * Send email OTP for verification
   */
  async sendEmailOtp(email: string, playerId?: string, tenantId?: string) {
    if (!this.notificationGatewayClient) {
      throw new Error('Notification gateway not configured');
    }

    const purpose = playerId ? 'email_change' : 'registration';
    const result = await this.notificationGatewayClient.sendEmailOtp(email, purpose, playerId, tenantId);

    if (!result.success) {
      throw new Error(result.error || 'Failed to send email OTP');
    }

    this.logger.log(`Email OTP sent for ${purpose}: ${email}`);
    return result;
  }

  /**
   * Verify email OTP and update player emailVerified flag
   */
  async verifyEmailOtp(email: string, code: string, playerId?: string) {
    if (!this.notificationGatewayClient) {
      throw new Error('Notification gateway not configured');
    }

    const purpose = playerId ? 'email_change' : 'registration';
    const result = await this.notificationGatewayClient.verifyEmailOtp(email, code, purpose);

    if (!result.success) {
      return result;
    }

    // Update player emailVerified flag if playerId provided
    if (playerId) {
      await this.playerRepo.update(playerId, { emailVerified: true });
      this.logger.log(`Player ${playerId} email verified: ${email}`);
    } else {
      // Find player by email and update
      const player = await this.playerRepo.findOne({ where: { email } });
      if (player) {
        await this.playerRepo.update(player.id, { emailVerified: true });
        this.logger.log(`Player ${player.id} email verified: ${email}`);
      }
    }

    return result;
  }

  /**
   * Send phone OTP for verification
   */
  async sendPhoneOtp(phone: string, playerId?: string) {
    if (!this.notificationGatewayClient) {
      throw new Error('Notification gateway not configured');
    }

    const purpose = playerId ? 'phone_change' : 'registration';
    const result = await this.notificationGatewayClient.sendPhoneOtp(phone, purpose, playerId);

    if (!result.success) {
      throw new Error(result.error || 'Failed to send phone OTP');
    }

    this.logger.log(`Phone OTP sent for ${purpose}: ${phone}`);
    return result;
  }

  /**
   * Verify phone OTP and update player phoneVerified flag
   */
  async verifyPhoneOtp(phone: string, code: string, playerId?: string) {
    if (!this.notificationGatewayClient) {
      throw new Error('Notification gateway not configured');
    }

    const purpose = playerId ? 'phone_change' : 'registration';
    const result = await this.notificationGatewayClient.verifyPhoneOtp(phone, code, purpose);

    if (!result.success) {
      return result;
    }

    // Update player phoneVerified flag if playerId provided
    if (playerId) {
      await this.playerRepo.update(playerId, { phoneVerified: true });
      this.logger.log(`Player ${playerId} phone verified: ${phone}`);
    } else {
      // Find player by phone and update
      const player = await this.playerRepo.findOne({ where: { phone } });
      if (player) {
        await this.playerRepo.update(player.id, { phoneVerified: true });
        this.logger.log(`Player ${player.id} phone verified: ${phone}`);
      }
    }

    return result;
  }
}

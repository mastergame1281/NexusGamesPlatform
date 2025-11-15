import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { Player } from '../player/entities/player.entity';
import { Session, SessionStatus } from '../session/entities/session.entity';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(Player)
    private playerRepo: Repository<Player>,
    @InjectRepository(Session)
    private sessionRepo: Repository<Session>,
    private jwtService: JwtService,
    private config: ConfigService,
  ) {}

  async register(dto: RegisterDto, ip: string): Promise<Player> {
    const hashedPassword = await bcrypt.hash(dto.password, 10);

    const player = this.playerRepo.create({
      ...dto,
      password: hashedPassword,
      registrationIp: ip,
      tenantId: dto.tenantId || 'default',
    });

    return this.playerRepo.save(player);
  }

  async login(dto: LoginDto, ip: string, userAgent: string) {
    const player = await this.validatePlayer(dto.email, dto.password);

    const payload = {
      sub: player.id,
      email: player.email,
      tenantId: player.tenantId,
    };

    const accessToken = this.jwtService.sign(payload);
    const refreshToken = this.jwtService.sign(payload, {
      secret: this.config.get('JWT_REFRESH_SECRET'),
      expiresIn: this.config.get('JWT_REFRESH_EXPIRES_IN', '7d'),
    });

    await this.createSession(player.id, accessToken, refreshToken, ip, userAgent);

    await this.playerRepo.update(player.id, {
      lastLoginAt: new Date(),
      lastLoginIp: ip,
      loginCount: () => 'login_count + 1',
    });

    return {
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
  }

  async validatePlayer(email: string, password: string): Promise<Player> {
    const player = await this.playerRepo.findOne({
      where: { email },
      select: ['id', 'email', 'password', 'username', 'firstName', 'lastName', 'status', 'tenantId'],
    });

    if (!player) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(password, player.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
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
}

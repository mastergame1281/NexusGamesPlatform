import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Player } from '../../player/entities/player.entity';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private config: ConfigService,
    @InjectRepository(Player)
    private playerRepo: Repository<Player>,
  ) {
    const jwtSecret = config.get<string>('JWT_SECRET');
    if (!jwtSecret) {
      throw new Error('JWT_SECRET environment variable is required');
    }
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: jwtSecret,
    });
  }

  async validate(payload: any) {
    // Check if this is an admin token (from auth-service)
    if (payload.type === 'admin') {
      // Trust the JWT payload for admin tokens since signature is verified
      // Admin records are managed by auth-service, not gammatrix-core
      return {
        id: payload.sub,
        sub: payload.sub,
        email: payload.email,
        type: 'admin',
        tenantId: payload.tenantId,
        roles: payload.roles || [],
        permissions: payload.permissions || [],
        isAdmin: true,
      };
    }

    // Check if this is a service token
    if (payload.type === 'service') {
      return {
        id: payload.sub,
        sub: payload.sub,
        email: payload.email,
        type: 'service',
        tenantId: payload.tenantId,
        roles: payload.roles || ['service'],
        permissions: payload.permissions || ['*:*:*'],
        isService: true,
      };
    }

    // Otherwise, it's a player token - verify player exists
    const player = await this.playerRepo.findOne({
      where: { id: payload.sub },
    });

    if (!player) {
      throw new UnauthorizedException();
    }

    return player;
  }
}

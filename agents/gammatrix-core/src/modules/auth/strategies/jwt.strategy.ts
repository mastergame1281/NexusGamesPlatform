import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Player } from '../../player/entities/player.entity';
import { Admin } from '../entities/admin.entity';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private config: ConfigService,
    @InjectRepository(Player)
    private playerRepo: Repository<Player>,
    @InjectRepository(Admin)
    private adminRepo: Repository<Admin>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.get('JWT_SECRET'),
    });
  }

  async validate(payload: any) {
    // Check if this is an admin token
    if (payload.type === 'admin') {
      const admin = await this.adminRepo.findOne({
        where: { id: payload.sub },
      });

      if (!admin) {
        throw new UnauthorizedException();
      }

      return { ...admin, isAdmin: true };
    }

    // Otherwise, it's a player token
    const player = await this.playerRepo.findOne({
      where: { id: payload.sub },
    });

    if (!player) {
      throw new UnauthorizedException();
    }

    return player;
  }
}

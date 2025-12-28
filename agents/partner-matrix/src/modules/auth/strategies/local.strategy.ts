import { Injectable, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-local';
import { Request } from 'express';
import { AuthService } from '../auth.service';

@Injectable()
export class LocalStrategy extends PassportStrategy(Strategy) {
  constructor(private authService: AuthService) {
    super({
      usernameField: 'username', // BREAKING CHANGE: Changed from 'email' to 'username'
      passwordField: 'password',
      passReqToCallback: true,
    });
  }

  async validate(req: Request, username: string, password: string) {
    const tenantId = req.headers['x-tenant-id'] as string;
    if (!tenantId) {
      throw new BadRequestException('Tenant ID required in X-Tenant-ID header');
    }

    const affiliate = await this.authService.validateAffiliateByUsername(username, password, tenantId);

    if (!affiliate) {
      throw new UnauthorizedException('Invalid username or password');
    }

    return affiliate;
  }
}

import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-custom';
import { Request } from 'express';
import { AuthService } from '../auth.service';

@Injectable()
export class ApiKeyStrategy extends PassportStrategy(Strategy, 'api-key') {
  constructor(private authService: AuthService) {
    super();
  }

  async validate(req: Request) {
    const apiKey = req.headers['x-api-key'] as string;

    if (!apiKey) {
      throw new UnauthorizedException('API key is required');
    }

    const affiliate = await this.authService.validateApiKey(apiKey);

    if (!affiliate) {
      throw new UnauthorizedException('Invalid API key');
    }

    return {
      sub: affiliate.id,
      email: affiliate.contactEmail,
      type: affiliate.type,
      code: affiliate.code,
    };
  }
}

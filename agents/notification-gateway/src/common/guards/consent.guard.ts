import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ConsentService } from '../../consent/consent.service';
import { CONSENT_TYPE_KEY, ConsentType } from '../decorators/requires-consent.decorator';

@Injectable()
export class ConsentGuard implements CanActivate {
  private readonly logger = new Logger(ConsentGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly consentService: ConsentService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredConsent = this.reflector.getAllAndOverride<ConsentType>(
      CONSENT_TYPE_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredConsent) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const playerId = request.user?.sub || request.params?.playerId;

    if (!playerId) {
      this.logger.warn('ConsentGuard: No playerId found in request');
      return false;
    }

    const hasConsent = await this.consentService.hasConsent(
      playerId,
      requiredConsent,
    );

    if (!hasConsent) {
      this.logger.debug(
        `Player ${playerId} does not have ${requiredConsent} consent`,
      );
    }

    return hasConsent;
  }
}

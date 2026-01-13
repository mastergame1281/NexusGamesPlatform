import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Headers,
  ParseUUIDPipe,
  UnauthorizedException,
  ForbiddenException,
  Ip,
} from '@nestjs/common';
import { ConsentService } from './consent.service';
import { ConsentType } from './entities/marketing-consent.entity';
import { NotificationsService } from '../notifications/notifications.service';

class RecordConsentDto {
  type: ConsentType;
  consented: boolean;
  source?: string;
}

@Controller('consent')
export class ConsentController {
  constructor(
    private readonly consentService: ConsentService,
    private readonly notificationsService: NotificationsService,
  ) {}

  @Get('player/:playerId')
  async getCurrentStatus(
    @Param('playerId', ParseUUIDPipe) playerId: string,
    @Headers('authorization') authHeader: string,
  ) {
    const user = await this.validateAndGetUser(authHeader);

    if (user.sub !== playerId) {
      throw new ForbiddenException('Access denied');
    }

    const status = await this.consentService.getCurrentConsentStatus(playerId);
    return { playerId, consents: status };
  }

  @Get('player/:playerId/history')
  async getHistory(
    @Param('playerId', ParseUUIDPipe) playerId: string,
    @Headers('authorization') authHeader: string,
  ) {
    const user = await this.validateAndGetUser(authHeader);

    if (user.sub !== playerId) {
      throw new ForbiddenException('Access denied');
    }

    const history = await this.consentService.getConsentHistory(playerId);
    return { playerId, history };
  }

  @Post('player/:playerId')
  async recordConsent(
    @Param('playerId', ParseUUIDPipe) playerId: string,
    @Body() dto: RecordConsentDto,
    @Headers('authorization') authHeader: string,
    @Headers('user-agent') userAgent: string,
    @Ip() ipAddress: string,
  ) {
    const user = await this.validateAndGetUser(authHeader);

    if (user.sub !== playerId) {
      throw new ForbiddenException('Access denied');
    }

    const consent = await this.consentService.recordConsent(
      playerId,
      dto.type,
      dto.consented,
      {
        ipAddress,
        userAgent,
        source: dto.source || 'api',
      },
    );

    return {
      success: true,
      consent: {
        id: consent.id,
        type: consent.type,
        consented: consent.consented,
        createdAt: consent.createdAt,
      },
    };
  }

  @Post('player/:playerId/withdraw-all')
  async withdrawAll(
    @Param('playerId', ParseUUIDPipe) playerId: string,
    @Headers('authorization') authHeader: string,
    @Headers('user-agent') userAgent: string,
    @Ip() ipAddress: string,
  ) {
    const user = await this.validateAndGetUser(authHeader);

    if (user.sub !== playerId) {
      throw new ForbiddenException('Access denied');
    }

    await this.consentService.withdrawAllConsents(playerId, {
      ipAddress,
      userAgent,
      source: 'withdrawal_request',
    });

    return { success: true, message: 'All consents withdrawn' };
  }

  private async validateAndGetUser(authHeader: string) {
    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Valid token required');
    }

    const token = authHeader.slice(7);
    try {
      return await this.notificationsService.validateToken(token);
    } catch {
      throw new UnauthorizedException('Invalid token');
    }
  }
}

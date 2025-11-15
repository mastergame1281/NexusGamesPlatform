import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Session } from './session.entity';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { v4 as uuid } from 'uuid';

@Injectable()
export class SessionService {
  constructor(
    @InjectRepository(Session)
    private sessionRepo: Repository<Session>,
    private httpService: HttpService
  ) {}

  async launchGame(dto: any) {
    const sessionToken = uuid();

    // Call provider-integration service
    const response = await firstValueFrom(
      this.httpService.post(`${process.env.PROVIDER_SERVICE_URL}/launch`, {
        gameId: dto.gameId,
        playerId: dto.playerId,
        currency: dto.currency,
        isDemo: dto.isDemo || false
      })
    );

    const session = this.sessionRepo.create({
      playerId: dto.playerId,
      operatorId: dto.operatorId,
      gameId: dto.gameId,
      sessionToken,
      launchUrl: response.data.launchUrl,
      currency: dto.currency,
      isDemo: dto.isDemo || false,
      deviceType: dto.deviceType || 'desktop',
      status: 'active'
    });

    await this.sessionRepo.save(session);

    return {
      sessionId: session.id,
      launchUrl: response.data.launchUrl,
      sessionToken
    };
  }

  async getSession(sessionId: string) {
    return this.sessionRepo.findOne({ where: { id: sessionId } });
  }

  async endSession(sessionId: string) {
    await this.sessionRepo.update(sessionId, {
      status: 'completed',
      endedAt: new Date()
    });
    return { success: true };
  }
}

import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Session, SessionStatus } from './entities/session.entity';

@Injectable()
export class SessionService {
  constructor(
    @InjectRepository(Session)
    private sessionRepo: Repository<Session>,
  ) {}

  async findByPlayer(playerId: string): Promise<Session[]> {
    return this.sessionRepo.find({
      where: { playerId },
      order: { createdAt: 'DESC' },
    });
  }

  async terminateActiveSessions(playerId: string): Promise<void> {
    await this.sessionRepo.update(
      { playerId, status: SessionStatus.ACTIVE },
      { status: SessionStatus.EXPIRED },
    );
  }
}

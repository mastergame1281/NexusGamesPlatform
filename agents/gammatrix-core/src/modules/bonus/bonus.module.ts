import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

// Client for bonus-engine microservice
import { BonusEngineClient } from './clients/bonus-engine.client';

// Services
import { BonusService } from './services/bonus.service';

// Controllers
import { BonusController } from './controllers/bonus.controller';

/**
 * BonusModule - Simplified to use bonus-engine microservice
 *
 * All bonus operations are now delegated to the bonus-engine microservice.
 * This module only contains the client and minimal controller/service layer.
 *
 * Removed (now in bonus-engine):
 * - BonusTemplate, PlayerBonus, WageringProgress entities
 * - WageringService, NotificationService, SchedulerService
 * - Campaign, Gamification, Loyalty modules (separate microservices)
 */
@Module({
  imports: [
    ConfigModule,
  ],
  controllers: [
    BonusController,
  ],
  providers: [
    // Client for bonus-engine microservice
    BonusEngineClient,

    // Facade service
    BonusService,
  ],
  exports: [
    BonusEngineClient,
    BonusService,
  ],
})
export class BonusModule {}

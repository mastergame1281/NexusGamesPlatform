import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { IntegrationService } from './integration.service';
import { WebhookService } from './webhook.service';
import { GammatrixIntegration } from './gammatrix.integration';
import { CasinoIntegration } from './casino.integration';
import { IntegrationController } from './integration.controller';
import { CommissionModule } from '../commission/commission.module';

@Module({
  imports: [HttpModule, CommissionModule],
  controllers: [IntegrationController],
  providers: [
    IntegrationService,
    WebhookService,
    GammatrixIntegration,
    CasinoIntegration,
  ],
  exports: [IntegrationService, WebhookService, GammatrixIntegration],
})
export class IntegrationModule {}

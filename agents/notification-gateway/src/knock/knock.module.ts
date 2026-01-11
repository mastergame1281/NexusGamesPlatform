import { Module, Global } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { KnockService } from './knock.service';
import { KnockWorkflowService } from './knock-workflow.service';
import { KnockPreferencesService } from './knock-preferences.service';

@Global()
@Module({
  imports: [ConfigModule],
  providers: [KnockService, KnockWorkflowService, KnockPreferencesService],
  exports: [KnockService, KnockWorkflowService, KnockPreferencesService],
})
export class KnockModule {}

import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';

// Controllers
import { AmlController } from './aml.controller';

// Services
import { AmlService } from './aml.service';
import { AmlRuleEngine } from './rules/rule-engine';
import { VelocityRules } from './rules/velocity.rules';
import { PatternRules } from './rules/pattern.rules';
import { ThresholdRules } from './rules/threshold.rules';
import { PEPScreeningService } from './screening/pep-screening.service';
import { SanctionsScreeningService } from './screening/sanctions-screening.service';
import { SourceOfFundsService } from './sof/source-of-funds.service';

// Entities
import { AmlAlert } from './entities/aml-alert.entity';
import { ScreeningResult } from './entities/screening-result.entity';
import { SOFVerification } from './entities/sof-verification.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([AmlAlert, ScreeningResult, SOFVerification]),
    HttpModule.register({
      timeout: 30000,
      maxRedirects: 5,
    }),
  ],
  controllers: [AmlController],
  providers: [
    // Main service
    AmlService,

    // Rule engine
    AmlRuleEngine,
    VelocityRules,
    PatternRules,
    ThresholdRules,

    // Screening services
    PEPScreeningService,
    SanctionsScreeningService,

    // SOF service
    SourceOfFundsService,
  ],
  exports: [
    AmlService,
    AmlRuleEngine,
    PEPScreeningService,
    SanctionsScreeningService,
    SourceOfFundsService,
  ],
})
export class AmlModule {}

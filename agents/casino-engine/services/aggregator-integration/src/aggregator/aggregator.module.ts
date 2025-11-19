import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';
import { AggregatorService } from './aggregator.service';
import { GscCurrencyService } from './gsc/gsc-currency.service';

@Module({
  imports: [
    HttpModule.register({
      timeout: 30000,
      maxRedirects: 5
    }),
    ConfigModule
  ],
  providers: [
    AggregatorService,
    GscCurrencyService
  ],
  exports: [
    AggregatorService,
    GscCurrencyService
  ]
})
export class AggregatorModule {}

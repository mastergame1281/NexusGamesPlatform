import { Module, Logger } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { AggregatorService } from './aggregator.service';
import { GscCurrencyService } from './gsc/gsc-currency.service';

@Module({
  imports: [
    HttpModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const logger = new Logger('AggregatorModule');
        const httpsProxy = configService.get<string>('HTTPS_PROXY');
        const noProxy = configService.get<string>('NO_PROXY') || '';

        const config: any = {
          timeout: 30000,
          maxRedirects: 5
        };

        if (httpsProxy) {
          logger.log(`Configuring HTTPS proxy: ${httpsProxy}`);
          const httpsAgent = new HttpsProxyAgent(httpsProxy);
          config.httpsAgent = httpsAgent;
          config.proxy = false; // Disable axios built-in proxy to use our agent
        } else {
          logger.warn('No HTTPS_PROXY configured - outbound requests will use direct connection');
        }

        return config;
      }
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

import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';

import { MobCashWithdrawal } from './entities/mobcash-withdrawal.entity';
import { AdapterController } from './adapter.controller';
import { MobCashController } from './mobcash.controller';
import { AdapterService } from './adapter.service';
import { HmacAuthGuard } from './guards/hmac-auth.guard';
import { WithdrawalCodeService } from './services/withdrawal-code.service';
import { NativePayMerchantApiService } from './services/nativepay-merchant-api.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([MobCashWithdrawal]),
    HttpModule,
    ConfigModule,
    ScheduleModule.forRoot(),
  ],
  controllers: [AdapterController, MobCashController],
  providers: [
    AdapterService,
    HmacAuthGuard,
    WithdrawalCodeService,
    NativePayMerchantApiService,
  ],
  exports: [
    AdapterService,
    WithdrawalCodeService,
    NativePayMerchantApiService,
  ],
})
export class AdapterModule {}

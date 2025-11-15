import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { CampaignModule } from './campaign/campaign.module';
import { AllocationModule } from './allocation/allocation.module';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      url: process.env.DATABASE_URL,
      entities: [__dirname + '/**/*.entity{.ts,.js}'],
      synchronize: false
    }),
    ScheduleModule.forRoot(),
    CampaignModule,
    AllocationModule
  ]
})
export class AppModule {}

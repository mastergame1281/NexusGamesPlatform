import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { QuietHoursService, PlayerQuietHours } from './quiet-hours.service';

@Module({
  imports: [TypeOrmModule.forFeature([PlayerQuietHours])],
  providers: [QuietHoursService],
  exports: [QuietHoursService],
})
export class QuietHoursModule {}

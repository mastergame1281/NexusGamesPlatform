import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Provider } from '../provider/provider.entity';
import { AdapterService } from './adapter.service';

@Module({
  imports: [
    HttpModule.register({
      timeout: 10000,
      maxRedirects: 5
    }),
    TypeOrmModule.forFeature([Provider])
  ],
  providers: [AdapterService],
  exports: [AdapterService]
})
export class AdapterModule {}

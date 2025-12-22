import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { SessionModule } from './session/session.module';
import { HealthController } from './health.controller';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      url: process.env.DATABASE_URL || 'postgresql://localhost:5432/casino_engine',
      entities: [__dirname + '/**/*.entity{.ts,.js}'],
      synchronize: false,
      retryAttempts: 10,
      retryDelay: 3000,
      autoLoadEntities: true
    }),
    HttpModule,
    SessionModule
  ],
  controllers: [HealthController]
})
export class AppModule {}

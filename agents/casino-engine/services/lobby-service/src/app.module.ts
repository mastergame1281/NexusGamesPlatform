import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { LobbyModule } from './lobby/lobby.module';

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
    LobbyModule
  ]
})
export class AppModule {}

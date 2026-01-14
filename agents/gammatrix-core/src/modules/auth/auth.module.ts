import { Module } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './strategies/jwt.strategy';
import { LocalStrategy } from './strategies/local.strategy';
import { ServiceAuthGuard } from './guards/service-auth.guard';
import { Player } from '../player/entities/player.entity';
import { Session } from '../session/entities/session.entity';
import { Admin } from './entities/admin.entity';
import { PlayerModule } from '../player/player.module';
import { SessionModule } from '../session/session.module';
import { WalletModule } from '../wallet/wallet.module';
import { AuthServiceClient } from '../../clients/auth-service.client';
import { NotificationGatewayClient } from '../../clients/notification-gateway.client';
import { CircuitBreakerService } from '../../common/resilience/circuit-breaker.service';

@Module({
  imports: [
    ConfigModule,
    PassportModule,
    HttpModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get('JWT_SECRET'),
        signOptions: {
          expiresIn: config.get('JWT_EXPIRES_IN', '15m'),
        },
      }),
    }),
    TypeOrmModule.forFeature([Player, Session, Admin]),
    PlayerModule,
    SessionModule,
    WalletModule,
  ],
  providers: [
    AuthService,
    JwtStrategy,
    LocalStrategy,
    ServiceAuthGuard,
    AuthServiceClient,
    NotificationGatewayClient,
    CircuitBreakerService,
  ],
  controllers: [AuthController],
  exports: [AuthService, JwtModule, ServiceAuthGuard, AuthServiceClient],
})
export class AuthModule {}

import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Transaction } from './entities/transaction.entity';
import { TransactionService } from './services/transaction.service';
import { TransactionsController, WithdrawalsController } from './transactions.controller';
import { FraudModule } from '@modules/fraud/fraud.module';
import { RoutingModule } from '@modules/routing/routing.module';
import { ProvidersModule } from '@modules/providers/providers.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Transaction]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET', 'default-secret-change-me'),
        signOptions: {
          expiresIn: configService.get<string>('JWT_EXPIRES_IN', '24h'),
        },
      }),
    }),
    FraudModule,
    RoutingModule,
    ProvidersModule,
  ],
  controllers: [TransactionsController, WithdrawalsController],
  providers: [TransactionService],
  exports: [TransactionService],
})
export class TransactionsModule {}

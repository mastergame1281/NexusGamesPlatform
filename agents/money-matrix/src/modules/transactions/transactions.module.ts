import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Transaction } from './entities/transaction.entity';
import { TransactionService } from './services/transaction.service';
import { IdempotencyService } from './services/idempotency.service';
import { TransactionPostProcessor } from './services/transaction-post-processor.service';
import { TransactionRefundService } from './services/transaction-refund.service';
import { TransactionsController, WithdrawalsController } from './transactions.controller';
import { FraudModule } from '@modules/fraud/fraud.module';
import { RoutingModule } from '@modules/routing/routing.module';
import { ProvidersModule } from '@modules/providers/providers.module';
import { KafkaModule } from '@common/kafka/kafka.module';
import { ApprovalRule } from '@modules/withdrawal-approval/entities/approval-rule.entity';
import { WithdrawalApproval } from '@modules/withdrawal-approval/entities/withdrawal-approval.entity';
import { WithdrawalApprovalModule } from '@modules/withdrawal-approval/withdrawal-approval.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Transaction, ApprovalRule, WithdrawalApproval]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET', 'default-secret-change-me'),
        signOptions: {
          expiresIn: configService.get<string>('JWT_EXPIRES_IN', '24h') as any,
        },
      }),
    }),
    FraudModule,
    RoutingModule,
    ProvidersModule,
    KafkaModule,
    forwardRef(() => WithdrawalApprovalModule),
  ],
  controllers: [TransactionsController, WithdrawalsController],
  providers: [
    TransactionService,
    IdempotencyService,
    TransactionPostProcessor,
    TransactionRefundService,
  ],
  exports: [TransactionService],
})
export class TransactionsModule {}

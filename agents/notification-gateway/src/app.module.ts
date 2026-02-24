import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TerminusModule } from '@nestjs/terminus';

import configuration from './config/configuration';
import { validationSchema } from './config/validation.schema';

import { NotificationsModule } from './notifications/notifications.module';
import { ConsentModule } from './consent/consent.module';
import { QuietHoursModule } from './quiet-hours/quiet-hours.module';
import { RGMessagingModule } from './responsible-gaming/rg-messaging.module';
import { KafkaModule } from './kafka/kafka.module';
import { AuditModule } from './audit/audit.module';
import { HealthModule } from './health/health.module';
import { KnockModule } from './knock/knock.module';
import { VerificationModule } from './verification/verification.module';
import { SmsModule } from './modules/sms/sms.module';

@Module({
  imports: [
    // Configuration
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      validationSchema,
      validationOptions: {
        abortEarly: true,
      },
    }),

    // Database - prefer DATABASE_URL if available, otherwise use individual params
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const databaseUrl = config.get<string>('database.url');
        const sslEnabled = config.get<boolean>('database.ssl');

        // Use DATABASE_URL if available (includes all connection params)
        if (databaseUrl) {
          return {
            type: 'postgres',
            url: databaseUrl,
            ssl: sslEnabled ? { rejectUnauthorized: false } : false,
            autoLoadEntities: true,
            synchronize: false, // Always false - use migrations
            migrationsRun: true, // Auto-run migrations on startup
            migrations: [__dirname + '/migrations/*{.ts,.js,.jsc}'],
            migrationsTableName: 'typeorm_migrations',
            logging: config.get<string>('NODE_ENV') === 'development',
            poolSize: 20,
          };
        }

        // Fallback to individual connection params
        return {
          type: 'postgres',
          host: config.get<string>('database.host'),
          port: config.get<number>('database.port'),
          username: config.get<string>('database.username'),
          password: config.get<string>('database.password'),
          database: config.get<string>('database.name'),
          ssl: sslEnabled ? { rejectUnauthorized: false } : false,
          autoLoadEntities: true,
          synchronize: false, // Always false - use migrations
          migrationsRun: true, // Auto-run migrations on startup
          migrations: [__dirname + '/migrations/*{.ts,.js,.jsc}'],
          migrationsTableName: 'typeorm_migrations',
          logging: config.get<string>('NODE_ENV') === 'development',
          poolSize: 20,
        };
      },
    }),

    // Core infrastructure
    KnockModule, // Notification delivery via Knock
    VerificationModule, // OTP verification via Twilio Verify
    SmsModule, // SMS delivery via Twilio/AWS SNS

    // Feature modules
    NotificationsModule,
    ConsentModule,
    QuietHoursModule,
    RGMessagingModule,
    KafkaModule,
    AuditModule,
    HealthModule,
    TerminusModule,
  ],
})
export class AppModule {}

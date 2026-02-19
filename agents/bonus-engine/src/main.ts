import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { AppModule } from './app.module';

// Trigger CI/CD pipeline
async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Set global prefix for all routes
  app.setGlobalPrefix('api/v1');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Connect to Kafka microservice if KAFKA_BROKERS is configured
  const kafkaBrokers = process.env.KAFKA_BROKERS;
  if (kafkaBrokers) {
    app.connectMicroservice<MicroserviceOptions>({
      transport: Transport.KAFKA,
      options: {
        client: {
          clientId: 'bonus-engine',
          brokers: kafkaBrokers.split(','),
        },
        consumer: {
          groupId: 'bonus-engine-consumer',
          sessionTimeout: 30000,
          allowAutoOffsetReset: true,
        },
        subscribe: {
          fromBeginning: false,
        },
        run: {
          autoCommit: true,
          autoCommitInterval: 5000,
        },
      },
    });
    console.log(`📡 Kafka microservice configured with brokers: ${kafkaBrokers}`);
  } else {
    console.log('⚠️ KAFKA_BROKERS not configured - running without Kafka');
  }

  app.enableCors({
    origin: process.env.CORS_ORIGINS?.split(',') || [],
    credentials: true,
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Tenant-Id',
      'X-Internal-Api-Key',
      'X-Consumer-Custom-Id',
      'X-Consumer-Username',
      'X-User-Roles',
      'Accept',
      'Origin',
      'X-Requested-With',
    ],
    exposedHeaders: ['X-Tenant-Id'],
  });

  if (kafkaBrokers) {
    await app.startAllMicroservices();
  }
  await app.listen(process.env.PORT || 8004);

  console.log(`🎁 Bonus Engine running on port ${process.env.PORT || 8004}`);
}

bootstrap();
// Force rebuild Sat, Dec 27, 2025  3:45:20 PM - Fix loyalty tiers access

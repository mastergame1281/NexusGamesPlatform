import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { AppModule } from './app.module';

// Trigger CI/CD pipeline
async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Connect to Kafka microservice if KAFKA_BROKER is configured
  const kafkaBroker = process.env.KAFKA_BROKER;
  if (kafkaBroker) {
    app.connectMicroservice<MicroserviceOptions>({
      transport: Transport.KAFKA,
      options: {
        client: {
          clientId: 'bonus-engine',
          brokers: [kafkaBroker],
        },
        consumer: {
          groupId: 'bonus-engine-consumer',
        },
      },
    });
    console.log(`📡 Kafka microservice configured with broker: ${kafkaBroker}`);
  } else {
    console.log('⚠️ KAFKA_BROKER not configured - running without Kafka');
  }

  app.enableCors({
    origin: true,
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

  if (kafkaBroker) {
    await app.startAllMicroservices();
  }
  await app.listen(process.env.PORT || 8004);

  console.log(`🎁 Bonus Engine running on port ${process.env.PORT || 8004}`);
}

bootstrap();

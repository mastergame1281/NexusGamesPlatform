import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  // Set global prefix for all routes
  app.setGlobalPrefix('api/v1');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // Swagger documentation
  const swaggerConfig = new DocumentBuilder()
    .setTitle('Odds Matrix API')
    .setDescription('NexusGames Sports Odds Management Service')
    .setVersion('1.0.0')
    .addBearerAuth()
    .addApiKey({ type: 'apiKey', name: 'X-Tenant-Id', in: 'header' }, 'tenant-id')
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  // Connect to Kafka microservice if KAFKA_BROKERS is configured
  const kafkaBrokers = process.env.KAFKA_BROKERS;
  if (kafkaBrokers) {
    app.connectMicroservice<MicroserviceOptions>({
      transport: Transport.KAFKA,
      options: {
        client: {
          clientId: 'odds-matrix',
          brokers: kafkaBrokers.split(','),
        },
        consumer: {
          groupId: 'odds-matrix-consumer',
        },
      },
    });
    logger.log(`Kafka microservice configured with brokers: ${kafkaBrokers}`);
  } else {
    logger.warn('KAFKA_BROKERS not configured - running without Kafka');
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

  if (kafkaBrokers) {
    await app.startAllMicroservices();
  }

  const port = process.env.PORT || 8003;
  await app.listen(port);

  logger.log(`Odds Matrix service running on port ${port}`);
  logger.log(`Swagger docs available at http://localhost:${port}/api/docs`);
}

bootstrap();

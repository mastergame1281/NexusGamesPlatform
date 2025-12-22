import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const logger = new Logger('AggregatorIntegration');
  const app = await NestFactory.create(AppModule);

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true
    })
  );

  // Enable CORS
  app.enableCors({
    origin: true,
    credentials: true,
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Tenant-Id',
      'X-Internal-Api-Key',
      'Accept',
      'Origin',
      'X-Requested-With',
    ],
  });

  // Set global prefix (exclude health for k8s probes)
  app.setGlobalPrefix('v1/api', {
    exclude: ['health', 'api/v1/health'],
  });

  const port = process.env.PORT || 3006;
  await app.listen(port);

  logger.log(`Aggregator Integration service running on port ${port}`);
}

bootstrap();

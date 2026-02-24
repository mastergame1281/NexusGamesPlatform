import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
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

  await app.listen(process.env.PORT || 8004);

  console.log(`🎁 Bonus Engine running on port ${process.env.PORT || 8004}`);
}

bootstrap();
// Force rebuild Sat, Dec 27, 2025  3:45:20 PM - Fix loyalty tiers access

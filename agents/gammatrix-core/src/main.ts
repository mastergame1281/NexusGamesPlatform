/**
 * GamMatrix Core - Player Account Management Engine
 * @version 1.0.7
 */
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);

  // CORS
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

  // Global prefix (without versioning to simplify routing)
  app.setGlobalPrefix('api/v1');

  // Global validation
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

  // Swagger
  const config = new DocumentBuilder()
    .setTitle('GamMatrix Core API')
    .setDescription('Player Account Management Engine with BonusEngine')
    .setVersion('1.0')
    .addBearerAuth()
    .addTag('Auth', 'Authentication endpoints')
    .addTag('Player', 'Player management')
    .addTag('Wallet', 'Wallet operations')
    .addTag('Transaction', 'Transaction history')
    .addTag('Session', 'Player sessions')
    .addTag('Audit', 'Audit logs')
    .addTag('KYC', 'KYC verification')
    .addTag('Bonus', 'Bonus management and wagering')
    .addTag('Campaign', 'Marketing campaigns and A/B testing')
    .addTag('Gamification', 'Achievements, missions, and leaderboards')
    .addTag('Loyalty', 'Loyalty program and VIP tiers')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = configService.get('PORT', 3000);
  await app.listen(port);

  console.log(`🚀 GamMatrix Core running on: http://localhost:${port}`);
  console.log(`📚 API Documentation: http://localhost:${port}/api/docs`);
  console.log(`🎮 GraphQL Playground: http://localhost:${port}/graphql`);
}

bootstrap();
// Force rebuild Sat, Dec 27, 2025  3:28:59 PM

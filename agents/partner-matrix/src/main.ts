import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Security
  app.use(helmet());
  if (!process.env.CORS_ORIGINS) {
    console.warn('⚠️  CORS_ORIGINS not set — blocking all cross-origin requests by default');
  }
  app.enableCors({
    origin: process.env.CORS_ORIGINS?.split(',') || [],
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

  // Compression
  app.use(compression());

  // Cookie parser
  app.use(cookieParser());

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  // Swagger documentation
  const config = new DocumentBuilder()
    .setTitle('PartnerMatrix API')
    .setDescription('Affiliate & Agent Management System')
    .setVersion('1.0')
    .addTag('affiliates')
    .addTag('agents')
    .addTag('tracking')
    .addTag('commissions')
    .addTag('marketing')
    .addTag('reports')
    .addTag('payments')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, document);

  const port = process.env.PORT || 3008;
  await app.listen(port);

  console.log(`🚀 PartnerMatrix is running on: http://localhost:${port}`);
  console.log(`📚 API Documentation: http://localhost:${port}/api`);
}

bootstrap();

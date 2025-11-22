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
  app.enableCors();

  // Set global prefix
  app.setGlobalPrefix('v1/api');

  const port = process.env.PORT || 3006;
  await app.listen(port);

  logger.log(`Aggregator Integration service running on port ${port}`);
}

bootstrap();

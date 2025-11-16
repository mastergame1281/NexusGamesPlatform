import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Kafka disabled temporarily
  // app.connectMicroservice<MicroserviceOptions>({
  //   transport: Transport.KAFKA,
  //   options: {
  //     client: {
  //       brokers: [process.env.KAFKA_BROKER || 'localhost:9092'],
  //     },
  //     consumer: {
  //       groupId: 'bonus-engine-consumer',
  //     },
  //   },
  // });

  app.enableCors();

  // await app.startAllMicroservices();
  await app.listen(process.env.PORT || 8004);

  console.log(`🎁 Bonus Engine running on port ${process.env.PORT || 8004}`);
}

bootstrap();

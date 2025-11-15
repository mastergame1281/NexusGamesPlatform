import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Producer, Consumer } from 'kafkajs';

@Injectable()
export class KafkaService implements OnModuleInit, OnModuleDestroy {
  private kafka: Kafka;
  private producer: Producer;
  private consumer: Consumer;

  constructor(private config: ConfigService) {}

  async onModuleInit() {
    this.kafka = new Kafka({
      clientId: this.config.get('KAFKA_CLIENT_ID', 'gammatrix-core'),
      brokers: this.config.get('KAFKA_BROKERS', 'localhost:9092').split(','),
    });

    this.producer = this.kafka.producer();
    await this.producer.connect();

    this.consumer = this.kafka.consumer({
      groupId: this.config.get('KAFKA_GROUP_ID', 'gammatrix-group'),
    });
    await this.consumer.connect();
  }

  async onModuleDestroy() {
    await this.producer.disconnect();
    await this.consumer.disconnect();
  }

  async publish(topic: string, message: any): Promise<void> {
    await this.producer.send({
      topic,
      messages: [
        {
          value: JSON.stringify(message),
          timestamp: Date.now().toString(),
        },
      ],
    });
  }

  async publishBatch(topic: string, messages: any[]): Promise<void> {
    await this.producer.send({
      topic,
      messages: messages.map(msg => ({
        value: JSON.stringify(msg),
        timestamp: Date.now().toString(),
      })),
    });
  }

  async subscribe(topic: string, callback: (message: any) => Promise<void>): Promise<void> {
    await this.consumer.subscribe({ topic, fromBeginning: false });

    await this.consumer.run({
      eachMessage: async ({ message }) => {
        if (message.value) {
          const data = JSON.parse(message.value.toString());
          await callback(data);
        }
      },
    });
  }
}

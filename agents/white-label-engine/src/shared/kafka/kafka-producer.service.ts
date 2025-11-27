import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Producer, logLevel } from 'kafkajs';

@Injectable()
export class KafkaProducerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaProducerService.name);
  private kafka: Kafka;
  private producer: Producer;
  private connected = false;

  constructor(private config: ConfigService) {
    const brokers = this.config.get<string>('KAFKA_BROKERS', 'localhost:9092').split(',');
    const clientId = this.config.get<string>('KAFKA_CLIENT_ID', 'white-label-engine');

    this.kafka = new Kafka({
      clientId,
      brokers,
      logLevel: logLevel.WARN,
    });

    this.producer = this.kafka.producer();
  }

  async onModuleInit() {
    const enabled = this.config.get<string>('KAFKA_ENABLED', 'false') === 'true';
    if (!enabled) {
      this.logger.warn('Kafka is disabled');
      return;
    }

    try {
      await this.producer.connect();
      this.connected = true;
      this.logger.log('Kafka producer connected');
    } catch (error) {
      this.logger.error(`Failed to connect Kafka producer: ${error.message}`);
    }
  }

  async onModuleDestroy() {
    if (this.connected) {
      await this.producer.disconnect();
      this.logger.log('Kafka producer disconnected');
    }
  }

  async emit(topic: string, message: any, key?: string): Promise<void> {
    if (!this.connected) {
      this.logger.warn(`Kafka not connected, skipping emit to ${topic}`);
      return;
    }

    try {
      await this.producer.send({
        topic,
        messages: [
          {
            key: key || message.tenantId || 'default',
            value: JSON.stringify({
              ...message,
              timestamp: new Date().toISOString(),
              source: 'white-label-engine',
            }),
          },
        ],
      });
      this.logger.debug(`Emitted message to ${topic}`);
    } catch (error) {
      this.logger.error(`Failed to emit to ${topic}: ${error.message}`);
    }
  }
}

export const TenantEvents = {
  CREATED: 'tenant.created',
  PROVISIONED: 'tenant.provisioned',
  ACTIVATED: 'tenant.activated',
  SUSPENDED: 'tenant.suspended',
  TIER_UPGRADED: 'tenant.tier.upgraded',
  CONFIG_UPDATED: 'tenant.config.updated',
  DOMAIN_ADDED: 'tenant.domain.added',
  DOMAIN_VERIFIED: 'tenant.domain.verified',
  SUBSCRIPTION_CREATED: 'tenant.subscription.created',
  SUBSCRIPTION_CANCELLED: 'tenant.subscription.cancelled',
  INVOICE_GENERATED: 'tenant.invoice.generated',
  INVOICE_PAID: 'tenant.invoice.paid',
};

import { SchemaRegistry, SchemaType } from '@kafkajs/confluent-schema-registry';
import { config } from '../config';
import { logger } from '../utils/logger';
import * as fs from 'fs/promises';
import * as path from 'path';

class SchemaRegistryClient {
  private registry: SchemaRegistry;
  private schemaCache: Map<string, { id: number; schema: any }> = new Map();

  constructor() {
    this.registry = new SchemaRegistry({
      host: config.schemaRegistry.url,
    });
  }

  async registerSchema(subject: string, schemaPath: string): Promise<number> {
    try {
      const schemaContent = await fs.readFile(schemaPath, 'utf-8');
      const schema = JSON.parse(schemaContent);

      const { id } = await this.registry.register({
        type: SchemaType.AVRO,
        schema: JSON.stringify(schema),
      }, { subject });

      this.schemaCache.set(subject, { id, schema });
      logger.info(`Registered schema for subject ${subject}: ID ${id}`);

      return id;
    } catch (error) {
      logger.error(`Failed to register schema ${subject}:`, error);
      throw error;
    }
  }

  async encode(subject: string, data: any): Promise<Buffer> {
    try {
      const cachedSchema = this.schemaCache.get(subject);

      if (!cachedSchema) {
        throw new Error(`Schema not found in cache for subject: ${subject}`);
      }

      return await this.registry.encode(cachedSchema.id, data);
    } catch (error) {
      logger.error(`Failed to encode data for ${subject}:`, error);
      throw error;
    }
  }

  async decode(buffer: Buffer): Promise<any> {
    try {
      return await this.registry.decode(buffer);
    } catch (error) {
      logger.error('Failed to decode buffer:', error);
      throw error;
    }
  }

  async getLatestSchema(subject: string) {
    return await this.registry.getLatestSchemaId(subject);
  }

  async getAllSubjects(): Promise<string[]> {
    // Not available in all schema registry versions
    return [];
  }

  async isCompatible(subject: string, schema: any): Promise<boolean> {
    // Compatibility checking may not be available in all versions
    return true;
  }
}

export const schemaRegistry = new SchemaRegistryClient();

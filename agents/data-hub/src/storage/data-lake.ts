import * as Minio from 'minio';
import { config } from '../config';
import { logger } from '../utils/logger';
import * as parquet from 'parquetjs';
import * as path from 'path';
import * as fs from 'fs/promises';

export class DataLake {
  private client: Minio.Client;

  constructor() {
    this.client = new Minio.Client({
      endPoint: config.minio.endPoint,
      port: config.minio.port,
      useSSL: config.minio.useSSL,
      accessKey: config.minio.accessKey,
      secretKey: config.minio.secretKey,
    });
  }

  async initialize(): Promise<void> {
    try {
      const exists = await this.client.bucketExists(config.minio.bucket);

      if (!exists) {
        await this.client.makeBucket(config.minio.bucket, 'us-east-1');
        logger.info(`Created bucket: ${config.minio.bucket}`);
      }

      logger.info('Data lake initialized');
    } catch (error) {
      logger.error('Failed to initialize data lake:', error);
      throw error;
    }
  }

  async writeParquetFile(
    data: any[],
    schema: parquet.ParquetSchema,
    partitionPath: string
  ): Promise<void> {
    const tempFile = path.join('/tmp', `${Date.now()}.parquet`);

    try {
      // Write to local parquet file
      const writer = await parquet.ParquetWriter.openFile(schema, tempFile);

      for (const row of data) {
        await writer.appendRow(row);
      }

      await writer.close();

      // Upload to MinIO
      const objectName = `${partitionPath}/${Date.now()}.parquet`;
      await this.client.fPutObject(config.minio.bucket, objectName, tempFile);

      logger.info(`Uploaded parquet file: ${objectName}`);

      // Cleanup temp file
      await fs.unlink(tempFile);
    } catch (error) {
      logger.error('Failed to write parquet file:', error);
      throw error;
    }
  }

  async writeGameEvents(events: any[]): Promise<void> {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    const partitionPath = `game-events/year=${year}/month=${month}/day=${day}`;

    const schema = new parquet.ParquetSchema({
      eventId: { type: 'UTF8' },
      eventType: { type: 'UTF8' },
      timestamp: { type: 'INT64' },
      playerId: { type: 'UTF8' },
      sessionId: { type: 'UTF8' },
      gameId: { type: 'UTF8' },
      partnerId: { type: 'UTF8' },
      currency: { type: 'UTF8' },
      betAmount: { type: 'INT64', optional: true },
      winAmount: { type: 'INT64', optional: true },
      balance: { type: 'INT64' },
    });

    await this.writeParquetFile(events, schema, partitionPath);
  }

  async writeTransactions(transactions: any[]): Promise<void> {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    const partitionPath = `transactions/year=${year}/month=${month}/day=${day}`;

    const schema = new parquet.ParquetSchema({
      transactionId: { type: 'UTF8' },
      transactionType: { type: 'UTF8' },
      timestamp: { type: 'INT64' },
      playerId: { type: 'UTF8' },
      partnerId: { type: 'UTF8' },
      currency: { type: 'UTF8' },
      amount: { type: 'INT64' },
      balanceBefore: { type: 'INT64' },
      balanceAfter: { type: 'INT64' },
      status: { type: 'UTF8' },
    });

    await this.writeParquetFile(transactions, schema, partitionPath);
  }

  async listObjects(prefix: string): Promise<string[]> {
    return new Promise((resolve, reject) => {
      const objects: string[] = [];
      const stream = this.client.listObjects(config.minio.bucket, prefix, true);

      stream.on('data', obj => {
        if (obj.name) {
          objects.push(obj.name);
        }
      });
      stream.on('error', reject);
      stream.on('end', () => resolve(objects));
    });
  }

  async getObject(objectName: string): Promise<Buffer> {
    return new Promise(async (resolve, reject) => {
      try {
        const chunks: Buffer[] = [];
        const stream = await this.client.getObject(config.minio.bucket, objectName);

        stream.on('data', chunk => chunks.push(chunk));
        stream.on('error', reject);
        stream.on('end', () => resolve(Buffer.concat(chunks)));
      } catch (error) {
        reject(error);
      }
    });
  }

  async deleteObject(objectName: string): Promise<void> {
    await this.client.removeObject(config.minio.bucket, objectName);
    logger.info(`Deleted object: ${objectName}`);
  }

  async getObjectStats(objectName: string): Promise<Minio.BucketItemStat> {
    return await this.client.statObject(config.minio.bucket, objectName);
  }
}

export const dataLake = new DataLake();

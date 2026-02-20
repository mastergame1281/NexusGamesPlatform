import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/typeorm';
import { Connection } from 'typeorm';

@Injectable()
export class HealthService {
  private startTime = Date.now();

  constructor(
    @InjectConnection()
    private readonly connection: Connection,
  ) {}

  async check() {
    const checks = {
      database: 'ok',
      memory: 'ok',
    };

    // Check database connection
    try {
      await this.connection.query('SELECT 1');
    } catch (error) {
      checks.database = 'error';
    }

    // Check memory usage
    const memUsage = process.memoryUsage();
    const memUsedMB = memUsage.heapUsed / 1024 / 1024;
    const memLimitMB = 512; // Based on Kubernetes limit
    if (memUsedMB > memLimitMB * 0.9) {
      checks.memory = 'warning';
    }

    return {
      status: Object.values(checks).every(v => v === 'ok') ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      uptime: (Date.now() - this.startTime) / 1000,
      service: 'gammatrix-core',
      version: process.env.npm_package_version || require('../../../package.json').version,
      checks,
    };
  }

  async ready() {
    // Check if service is ready to accept traffic
    try {
      await this.connection.query('SELECT 1');
      return {
        status: 'ready',
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      throw new Error('Service not ready: database connection failed');
    }
  }

  async live() {
    // Simple liveness check - service is running
    return {
      status: 'alive',
      timestamp: new Date().toISOString(),
    };
  }
}

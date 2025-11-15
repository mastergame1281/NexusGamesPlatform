import axios from 'axios';
import { config } from '../config';
import { logger } from '../utils/logger';

export interface Service {
  id: string;
  name: string;
  address: string;
  port: number;
  tags?: string[];
  meta?: Record<string, string>;
  health?: 'passing' | 'warning' | 'critical';
}

export class ServiceRegistry {
  private services: Map<string, Service[]> = new Map();
  private healthCheckInterval: NodeJS.Timeout | null = null;

  async initialize(): Promise<void> {
    try {
      // Register this service with Consul (if available)
      await this.register();

      // Start periodic health checks
      this.startHealthChecks();

      logger.info('Service registry initialized');
    } catch (error) {
      logger.warn('Failed to initialize service registry, using static config', error);
      this.loadStaticServices();
    }
  }

  private async register(): Promise<void> {
    try {
      const serviceDefinition = {
        id: `api-gateway-${config.host}-${config.port}`,
        name: 'api-gateway',
        address: config.host,
        port: config.port,
        tags: ['gateway', 'api', 'http'],
        meta: {
          version: config.version,
          environment: config.env,
        },
        check: {
          http: `http://${config.host}:${config.port}/health`,
          interval: '10s',
          timeout: '5s',
        },
      };

      await axios.put(
        `${config.serviceRegistry.url}/v1/agent/service/register`,
        serviceDefinition
      );

      logger.info('Registered with service registry', { id: serviceDefinition.id });
    } catch (error) {
      logger.warn('Failed to register with service registry', error);
    }
  }

  async deregister(): Promise<void> {
    try {
      const serviceId = `api-gateway-${config.host}-${config.port}`;
      await axios.put(`${config.serviceRegistry.url}/v1/agent/service/deregister/${serviceId}`);
      logger.info('Deregistered from service registry');
    } catch (error) {
      logger.warn('Failed to deregister from service registry', error);
    }

    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
    }
  }

  private loadStaticServices(): void {
    // Load services from configuration
    const services: Service[] = [
      {
        id: 'analytics-service',
        name: 'analytics',
        address: new URL(config.services.analytics).hostname,
        port: parseInt(new URL(config.services.analytics).port || '4001'),
        tags: ['graphql', 'analytics'],
      },
      {
        id: 'casino-service',
        name: 'casino',
        address: new URL(config.services.casino).hostname,
        port: parseInt(new URL(config.services.casino).port || '4002'),
        tags: ['graphql', 'casino'],
      },
      {
        id: 'bonus-service',
        name: 'bonus',
        address: new URL(config.services.bonus).hostname,
        port: parseInt(new URL(config.services.bonus).port || '4003'),
        tags: ['graphql', 'bonus'],
      },
      {
        id: 'money-service',
        name: 'money',
        address: new URL(config.services.money).hostname,
        port: parseInt(new URL(config.services.money).port || '4004'),
        tags: ['graphql', 'money'],
      },
    ];

    services.forEach((service) => {
      const existing = this.services.get(service.name) || [];
      this.services.set(service.name, [...existing, service]);
    });

    logger.info('Loaded static service configuration', {
      services: Array.from(this.services.keys()),
    });
  }

  async getService(name: string): Promise<Service | null> {
    const services = this.services.get(name);
    if (!services || services.length === 0) {
      // Try to fetch from Consul
      try {
        const response = await axios.get(
          `${config.serviceRegistry.url}/v1/health/service/${name}?passing=true`
        );

        if (response.data && response.data.length > 0) {
          const consulService = response.data[0].Service;
          return {
            id: consulService.ID,
            name: consulService.Service,
            address: consulService.Address,
            port: consulService.Port,
            tags: consulService.Tags,
            meta: consulService.Meta,
          };
        }
      } catch (error) {
        logger.warn(`Failed to fetch service ${name} from registry`, error);
      }

      return null;
    }

    // Simple round-robin load balancing
    const service = services[Math.floor(Math.random() * services.length)];
    return service;
  }

  async getAllServices(name: string): Promise<Service[]> {
    return this.services.get(name) || [];
  }

  private startHealthChecks(): void {
    this.healthCheckInterval = setInterval(async () => {
      for (const [name, services] of this.services.entries()) {
        for (const service of services) {
          try {
            const healthUrl = `http://${service.address}:${service.port}/health`;
            const response = await axios.get(healthUrl, { timeout: 5000 });
            service.health = response.status === 200 ? 'passing' : 'warning';
          } catch (error) {
            service.health = 'critical';
            logger.warn(`Health check failed for ${name}`, { serviceId: service.id });
          }
        }
      }
    }, 10000); // Every 10 seconds
  }

  async isHealthy(): Promise<boolean> {
    return true; // Service registry is optional, so always return healthy
  }
}

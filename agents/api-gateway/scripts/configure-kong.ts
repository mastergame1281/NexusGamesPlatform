/**
 * @deprecated Use infrastructure/k8s/scripts/configure-kong-routes.sh instead
 * This script is kept for reference only. The bash script is the authoritative source.
 *
 * Run: kubectl port-forward -n gateway svc/kong-admin 8001:8001
 * Then: KONG_ADMIN_URL=http://localhost:8001 bash infrastructure/k8s/scripts/configure-kong-routes.sh
 */

import axios from 'axios';
import { config } from '../src/config';

const KONG_ADMIN_URL = config.kong.adminUrl;

interface KongService {
  name: string;
  url: string;
  protocol?: string;
  host?: string;
  port?: number;
  path?: string;
  retries?: number;
  connect_timeout?: number;
  write_timeout?: number;
  read_timeout?: number;
}

interface KongRoute {
  name: string;
  service: string;
  paths: string[];
  methods?: string[];
  strip_path?: boolean;
}

interface KongPlugin {
  name: string;
  service?: string;
  route?: string;
  config: Record<string, any>;
}

async function configureKong() {
  console.log('🔧 Configuring Kong Gateway...\n');

  try {
    // 1. Create Services
    await createServices();

    // 2. Create Routes
    await createRoutes();

    // 3. Enable Plugins
    await enablePlugins();

    console.log('\n✅ Kong Gateway configured successfully!');
  } catch (error: any) {
    console.error('\n❌ Failed to configure Kong:', error.message);
    process.exit(1);
  }
}

async function createServices() {
  console.log('Creating services...');

  const services: KongService[] = [
    {
      name: 'analytics-service',
      url: config.services.analytics,
      retries: 5,
      connect_timeout: 60000,
      write_timeout: 60000,
      read_timeout: 60000,
    },
    {
      name: 'casino-service',
      url: config.services.casino,
      retries: 5,
      connect_timeout: 60000,
      write_timeout: 60000,
      read_timeout: 60000,
    },
    {
      name: 'bonus-service',
      url: config.services.bonus,
      retries: 5,
      connect_timeout: 60000,
      write_timeout: 60000,
      read_timeout: 60000,
    },
    {
      name: 'money-service',
      url: config.services.money,
      retries: 5,
      connect_timeout: 60000,
      write_timeout: 60000,
      read_timeout: 60000,
    },
    {
      name: 'gammatrix-service',
      url: config.services.gammatrix,
      retries: 5,
      connect_timeout: 60000,
      write_timeout: 60000,
      read_timeout: 60000,
    },
  ];

  for (const service of services) {
    try {
      await axios.post(`${KONG_ADMIN_URL}/services`, service);
      console.log(`  ✓ Created service: ${service.name}`);
    } catch (error: any) {
      if (error.response?.status === 409) {
        console.log(`  → Service already exists: ${service.name}`);
      } else {
        throw error;
      }
    }
  }
}

async function createRoutes() {
  console.log('\nCreating routes...');

  const routes: KongRoute[] = [
    {
      name: 'analytics-route',
      service: 'analytics-service',
      paths: ['/analytics'],
      strip_path: true,
    },
    {
      name: 'casino-route',
      service: 'casino-service',
      paths: ['/casino'],
      strip_path: true,
    },
    {
      name: 'bonus-route',
      service: 'bonus-service',
      paths: ['/bonus'],
      strip_path: true,
    },
    {
      name: 'money-route',
      service: 'money-service',
      paths: ['/money'],
      strip_path: true,
    },
    {
      name: 'gammatrix-route',
      service: 'gammatrix-service',
      paths: ['/gammatrix'],
      strip_path: true,  // Strip /gammatrix, forward /api/v1/... to gammatrix-core
    },
    {
      name: 'auth-route',
      service: 'gammatrix-service',
      paths: ['/api/v1/auth'],
      strip_path: false,
    },
    {
      name: 'players-route',
      service: 'gammatrix-service',
      paths: ['/api/v1/players'],
      strip_path: false,
    },
    {
      name: 'wallets-route',
      service: 'gammatrix-service',
      paths: ['/api/v1/wallets'],
      strip_path: false,
    },
    {
      name: 'transactions-route',
      service: 'gammatrix-service',
      paths: ['/api/v1/transactions'],
      strip_path: false,
    },
    {
      name: 'kyc-route',
      service: 'gammatrix-service',
      paths: ['/api/v1/kyc'],
      strip_path: false,
    },
    {
      name: 'health-route',
      service: 'gammatrix-service',
      paths: ['/api/v1/health'],
      strip_path: false,
    },
  ];

  for (const route of routes) {
    try {
      await axios.post(`${KONG_ADMIN_URL}/routes`, route);
      console.log(`  ✓ Created route: ${route.name}`);
    } catch (error: any) {
      if (error.response?.status === 409) {
        console.log(`  → Route already exists: ${route.name}`);
      } else {
        throw error;
      }
    }
  }
}

async function enablePlugins() {
  console.log('\nEnabling plugins...');

  const plugins: KongPlugin[] = [
    // Global CORS
    {
      name: 'cors',
      config: {
        origins: ['*'],
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
        headers: ['Accept', 'Content-Type', 'Authorization', 'X-API-Key', 'X-Player-Id'],
        exposed_headers: ['X-Auth-Token'],
        credentials: true,
        max_age: 3600,
      },
    },
    // Global Rate Limiting
    {
      name: 'rate-limiting',
      config: {
        minute: 100,
        hour: 5000,
        policy: 'local',
        fault_tolerant: true,
        hide_client_headers: false,
      },
    },
    // JWT Authentication
    {
      name: 'jwt',
      config: {
        uri_param_names: ['jwt'],
        claims_to_verify: ['exp'],
      },
    },
    // Request Transformer
    {
      name: 'request-transformer',
      config: {
        add: {
          headers: ['X-Gateway:Kong'],
        },
      },
    },
    // Response Transformer
    {
      name: 'response-transformer',
      config: {
        add: {
          headers: ['X-Gateway:Kong', 'X-Gateway-Version:1.0.0'],
        },
      },
    },
  ];

  for (const plugin of plugins) {
    try {
      await axios.post(`${KONG_ADMIN_URL}/plugins`, plugin);
      console.log(`  ✓ Enabled plugin: ${plugin.name}`);
    } catch (error: any) {
      if (error.response?.status === 409) {
        console.log(`  → Plugin already enabled: ${plugin.name}`);
      } else {
        console.log(`  ⚠ Failed to enable plugin ${plugin.name}: ${error.message}`);
      }
    }
  }
}

// Run configuration
configureKong();

/**
 * Task 13.1: Load Testing Configuration
 *
 * Test Cases (11):
 * 1. Baseline performance (1K concurrent users)
 * 2. Ramp to 5K concurrent users (sustained 5 minutes)
 * 3. Ramp to 10K concurrent users (sustained 5 minutes)
 * 4. API response time p50, p95, p99
 * 5. Database connection pool limits
 * 6. Cache hit rate monitoring
 * 7. Error rate under load (<0.1%)
 * 8. Graceful degradation (no crashes)
 * 9. Recovery time (load drops to baseline)
 * 10. Resource utilization (CPU, memory)
 * 11. Network saturation monitoring
 *
 * Success Criteria:
 * - p99 <1 second at 10K users
 * - Error rate <0.1% under peak
 * - CPU <80%, Memory <70% at peak
 * - Zero crashes or deadlocks
 */

export interface LoadTestConfig {
  baseUrl: string;
  scenarios: LoadScenario[];
  thresholds: PerformanceThresholds;
  stages: LoadStage[];
}

export interface LoadScenario {
  name: string;
  endpoint: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  headers?: Record<string, string>;
  body?: any;
  weight: number; // Distribution weight
}

export interface LoadStage {
  duration: string;
  target: number; // Target VUs (virtual users)
}

export interface PerformanceThresholds {
  http_req_duration_p50: string;
  http_req_duration_p95: string;
  http_req_duration_p99: string;
  http_req_failed: string;
  vus_max: number;
}

// Load Test Configuration
export const loadTestConfig: LoadTestConfig = {
  baseUrl: process.env.LOAD_TEST_BASE_URL || 'http://staging.nexusgames.xyz',

  scenarios: [
    // Auth scenarios (20% of traffic)
    {
      name: 'auth_login',
      endpoint: '/auth/login',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: { email: 'loadtest@test.com', password: 'LoadTest123!' },
      weight: 10,
    },
    {
      name: 'auth_me',
      endpoint: '/auth/me',
      method: 'GET',
      headers: { Authorization: 'Bearer ${token}' },
      weight: 10,
    },

    // Game scenarios (40% of traffic)
    {
      name: 'game_catalog',
      endpoint: '/casino/games',
      method: 'GET',
      weight: 20,
    },
    {
      name: 'game_launch',
      endpoint: '/casino/games/${gameId}/launch',
      method: 'POST',
      headers: { Authorization: 'Bearer ${token}' },
      weight: 15,
    },
    {
      name: 'game_search',
      endpoint: '/casino/games/search?q=slots',
      method: 'GET',
      weight: 5,
    },

    // Wallet scenarios (25% of traffic)
    {
      name: 'wallet_balance',
      endpoint: '/money/wallets/balance',
      method: 'GET',
      headers: { Authorization: 'Bearer ${token}' },
      weight: 15,
    },
    {
      name: 'wallet_transactions',
      endpoint: '/money/transactions',
      method: 'GET',
      headers: { Authorization: 'Bearer ${token}' },
      weight: 10,
    },

    // Bonus scenarios (15% of traffic)
    {
      name: 'bonus_available',
      endpoint: '/bonus/available',
      method: 'GET',
      headers: { Authorization: 'Bearer ${token}' },
      weight: 10,
    },
    {
      name: 'bonus_claim',
      endpoint: '/bonus/${bonusId}/claim',
      method: 'POST',
      headers: { Authorization: 'Bearer ${token}' },
      weight: 5,
    },
  ],

  thresholds: {
    http_req_duration_p50: '200ms',  // 50% of requests < 200ms
    http_req_duration_p95: '500ms',  // 95% of requests < 500ms
    http_req_duration_p99: '1000ms', // 99% of requests < 1s (SUCCESS CRITERIA)
    http_req_failed: '0.1%',         // <0.1% error rate (SUCCESS CRITERIA)
    vus_max: 10000,                   // Max 10K concurrent users
  },

  // Load stages - ramp up to 10K users
  stages: [
    // 1. Baseline: 1K users for 2 minutes
    { duration: '30s', target: 100 },   // Warm up
    { duration: '2m', target: 1000 },   // Baseline 1K
    { duration: '1m', target: 1000 },   // Sustain 1K

    // 2. Ramp to 5K users
    { duration: '2m', target: 5000 },   // Ramp to 5K
    { duration: '5m', target: 5000 },   // Sustain 5K for 5 minutes

    // 3. Ramp to 10K users
    { duration: '2m', target: 10000 },  // Ramp to 10K
    { duration: '5m', target: 10000 },  // Sustain 10K for 5 minutes

    // 4. Recovery test
    { duration: '1m', target: 1000 },   // Drop back to 1K
    { duration: '2m', target: 1000 },   // Verify recovery

    // 5. Cool down
    { duration: '30s', target: 0 },     // Ramp down
  ],
};

// k6 Script Template
export const k6ScriptTemplate = `
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

// Custom metrics
const errorRate = new Rate('errors');
const responseTime = new Trend('response_time');

export const options = {
  stages: ${JSON.stringify(loadTestConfig.stages, null, 2)},
  thresholds: {
    'http_req_duration{percentile:50}': ['p(50)<${loadTestConfig.thresholds.http_req_duration_p50.replace('ms', '')}'],
    'http_req_duration{percentile:95}': ['p(95)<${loadTestConfig.thresholds.http_req_duration_p95.replace('ms', '')}'],
    'http_req_duration{percentile:99}': ['p(99)<${loadTestConfig.thresholds.http_req_duration_p99.replace('ms', '')}'],
    'http_req_failed': ['rate<${parseFloat(loadTestConfig.thresholds.http_req_failed) / 100}'],
  },
};

const BASE_URL = '${loadTestConfig.baseUrl}';

export default function() {
  // Test scenarios weighted by traffic distribution
  const scenarios = ${JSON.stringify(loadTestConfig.scenarios, null, 2)};

  // Select random scenario based on weight
  const totalWeight = scenarios.reduce((sum, s) => sum + s.weight, 0);
  let random = Math.random() * totalWeight;
  let selectedScenario = scenarios[0];

  for (const scenario of scenarios) {
    random -= scenario.weight;
    if (random <= 0) {
      selectedScenario = scenario;
      break;
    }
  }

  // Execute request
  const url = BASE_URL + selectedScenario.endpoint;
  const params = { headers: selectedScenario.headers || {} };

  let response;
  if (selectedScenario.method === 'GET') {
    response = http.get(url, params);
  } else if (selectedScenario.method === 'POST') {
    response = http.post(url, JSON.stringify(selectedScenario.body), params);
  }

  // Record metrics
  responseTime.add(response.timings.duration);
  errorRate.add(response.status >= 400);

  // Verify response
  check(response, {
    'status is 2xx or 3xx': (r) => r.status >= 200 && r.status < 400,
    'response time < 1s': (r) => r.timings.duration < 1000,
  });

  sleep(Math.random() * 2); // Random think time 0-2s
}
`;

// Artillery Script Template
export const artilleryConfig = {
  config: {
    target: loadTestConfig.baseUrl,
    phases: [
      { duration: 120, arrivalRate: 50, name: 'Warm up' },
      { duration: 300, arrivalRate: 100, name: '5K users' },
      { duration: 300, arrivalRate: 200, name: '10K users' },
      { duration: 120, arrivalRate: 50, name: 'Cool down' },
    ],
    defaults: {
      headers: {
        'Content-Type': 'application/json',
        'X-Tenant-ID': 'default',
      },
    },
  },
  scenarios: [
    {
      name: 'Game Catalog',
      weight: 40,
      flow: [
        { get: { url: '/casino/games' } },
        { think: 2 },
        { get: { url: '/casino/games/search?q=slots' } },
      ],
    },
    {
      name: 'Player Wallet',
      weight: 30,
      flow: [
        { post: { url: '/auth/login', json: { email: '{{ $randomEmail() }}', password: 'test123' } } },
        { think: 1 },
        { get: { url: '/money/wallets/balance' } },
      ],
    },
    {
      name: 'Bonus Check',
      weight: 30,
      flow: [
        { get: { url: '/bonus/available' } },
      ],
    },
  ],
};

// Resource utilization thresholds
export const resourceThresholds = {
  cpu: {
    warning: 70,
    critical: 80, // SUCCESS CRITERIA: <80%
  },
  memory: {
    warning: 60,
    critical: 70, // SUCCESS CRITERIA: <70%
  },
  disk: {
    warning: 80,
    critical: 90,
  },
  connections: {
    database: {
      warning: 80,
      critical: 95,
      maxPool: 100,
    },
    redis: {
      warning: 1000,
      critical: 5000,
    },
  },
};

// Test report template
export interface LoadTestReport {
  testId: string;
  startTime: Date;
  endTime: Date;
  duration: number;
  summary: {
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    errorRate: number;
    throughput: number; // requests/second
  };
  latency: {
    p50: number;
    p95: number;
    p99: number;
    max: number;
    min: number;
    avg: number;
  };
  resources: {
    peakCpu: number;
    peakMemory: number;
    peakConnections: number;
  };
  stages: {
    name: string;
    vus: number;
    duration: number;
    errorRate: number;
    p99Latency: number;
    passed: boolean;
  }[];
  thresholdsPassed: boolean;
  recommendations: string[];
}

export default loadTestConfig;

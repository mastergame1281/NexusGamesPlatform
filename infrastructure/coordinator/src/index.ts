import express from 'express';
import cors from 'cors';
import Redis from 'ioredis';
import { Kafka } from 'kafkajs';
import {
  AgentCoordinator,
  CoordinationEventType,
  MetricsMonitor,
  DEFAULT_THRESHOLDS,
} from '@nexusgames/coordination';

const app = express();
const PORT = process.env.PORT || 9000;

// Middleware
app.use(cors());
app.use(express.json());

// Redis client
const redis = new Redis(process.env.REDIS_URL || 'redis://redis:6379');

// Kafka client
const kafka = new Kafka({
  clientId: 'coordinator-dashboard',
  brokers: (process.env.KAFKA_BROKERS || 'kafka:9092').split(','),
});

// Agent Coordinator
const coordinator = new AgentCoordinator({
  syncIntervalMs: 86400000, // 24 hours
  healthCheckIntervalMs: 30000, // 30 seconds
  enableAutoRecovery: true,
  enableMetrics: true,
  kafkaConfig: {
    brokers: (process.env.KAFKA_BROKERS || 'kafka:9092').split(','),
    clientId: 'coordinator',
  },
  redisConfig: {
    host: process.env.REDIS_HOST || 'redis',
    port: parseInt(process.env.REDIS_PORT || '6379'),
  },
});

// Metrics Monitor
const metricsMonitor = new MetricsMonitor(DEFAULT_THRESHOLDS);

// Store events
const recentEvents: any[] = [];
const MAX_EVENTS = 1000;

// Subscribe to coordination events
Object.values(CoordinationEventType).forEach((eventType) => {
  coordinator.on(eventType, (event) => {
    recentEvents.unshift(event);
    if (recentEvents.length > MAX_EVENTS) {
      recentEvents.pop();
    }

    // Store in Redis for persistence
    redis.lpush('coordination:events', JSON.stringify(event));
    redis.ltrim('coordination:events', 0, MAX_EVENTS - 1);
  });
});

// Routes

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date(),
    uptime: process.uptime(),
  });
});

// Get all agents
app.get('/api/agents', async (req, res) => {
  try {
    const health = await coordinator.getHealthStatus();
    const agents = Array.from(health.entries()).map(([id, status]) => ({
      id,
      ...status,
    }));
    res.json(agents);
  } catch (error) {
    res.status(500).json({ error: String(error) });
  }
});

// Get specific agent
app.get('/api/agents/:agentId', async (req, res) => {
  try {
    const health = await coordinator.getHealthStatus();
    const agentHealth = health.get(req.params.agentId);

    if (!agentHealth) {
      return res.status(404).json({ error: 'Agent not found' });
    }

    const progress = await coordinator.getProgress();
    const agentProgress = progress.get(req.params.agentId);

    res.json({
      health: agentHealth,
      progress: agentProgress,
    });
  } catch (error) {
    res.status(500).json({ error: String(error) });
  }
});

// Get agent metrics
app.get('/api/agents/:agentId/metrics', async (req, res) => {
  try {
    const progress = await coordinator.getProgress();
    const agentProgress = progress.get(req.params.agentId);

    if (!agentProgress) {
      return res.status(404).json({ error: 'Agent not found' });
    }

    const report = metricsMonitor.evaluate(agentProgress);
    res.json(report);
  } catch (error) {
    res.status(500).json({ error: String(error) });
  }
});

// Get dependency graph
app.get('/api/dependency-graph', (req, res) => {
  try {
    const graph = coordinator.getDependencyGraph();
    res.json(graph);
  } catch (error) {
    res.status(500).json({ error: String(error) });
  }
});

// Get system metrics
app.get('/api/metrics', async (req, res) => {
  try {
    const metrics = await coordinator.getMetrics();
    res.json(metrics);
  } catch (error) {
    res.status(500).json({ error: String(error) });
  }
});

// Get recent events
app.get('/api/events', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit as string) || 100;
    const offset = parseInt(req.query.offset as string) || 0;

    const events = recentEvents.slice(offset, offset + limit);
    res.json({
      events,
      total: recentEvents.length,
      limit,
      offset,
    });
  } catch (error) {
    res.status(500).json({ error: String(error) });
  }
});

// Get events by type
app.get('/api/events/:eventType', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit as string) || 100;
    const events = recentEvents
      .filter((e) => e.type === req.params.eventType)
      .slice(0, limit);

    res.json({
      events,
      total: events.length,
      type: req.params.eventType,
    });
  } catch (error) {
    res.status(500).json({ error: String(error) });
  }
});

// Dashboard home
app.get('/', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>NexusGames Agent Coordinator</title>
        <style>
          body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
            max-width: 1200px;
            margin: 0 auto;
            padding: 20px;
            background: #f5f5f5;
          }
          .header {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 30px;
            border-radius: 10px;
            margin-bottom: 20px;
          }
          .card {
            background: white;
            padding: 20px;
            border-radius: 8px;
            margin-bottom: 20px;
            box-shadow: 0 2px 4px rgba(0,0,0,0.1);
          }
          .endpoint {
            background: #f8f9fa;
            padding: 10px;
            margin: 10px 0;
            border-left: 4px solid #667eea;
            font-family: monospace;
          }
          h1 { margin: 0; }
          h2 { color: #333; }
          .method {
            display: inline-block;
            padding: 2px 8px;
            border-radius: 4px;
            font-weight: bold;
            margin-right: 10px;
          }
          .get { background: #61affe; color: white; }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>🎮 NexusGames Agent Coordinator</h1>
          <p>Dashboard for monitoring and coordinating development agents</p>
        </div>

        <div class="card">
          <h2>📊 API Endpoints</h2>

          <div class="endpoint">
            <span class="method get">GET</span>
            <a href="/health">/health</a>
            - Health check
          </div>

          <div class="endpoint">
            <span class="method get">GET</span>
            <a href="/api/agents">/api/agents</a>
            - List all agents
          </div>

          <div class="endpoint">
            <span class="method get">GET</span>
            /api/agents/:agentId
            - Get specific agent details
          </div>

          <div class="endpoint">
            <span class="method get">GET</span>
            /api/agents/:agentId/metrics
            - Get agent metrics report
          </div>

          <div class="endpoint">
            <span class="method get">GET</span>
            <a href="/api/dependency-graph">/api/dependency-graph</a>
            - Get dependency graph
          </div>

          <div class="endpoint">
            <span class="method get">GET</span>
            <a href="/api/metrics">/api/metrics</a>
            - Get system-wide metrics
          </div>

          <div class="endpoint">
            <span class="method get">GET</span>
            <a href="/api/events?limit=10">/api/events</a>
            - Get recent coordination events
          </div>

          <div class="endpoint">
            <span class="method get">GET</span>
            /api/events/:eventType
            - Get events by type
          </div>
        </div>

        <div class="card">
          <h2>📚 Documentation</h2>
          <ul>
            <li><a href="https://github.com/nexusgames">Agent Coordination Guide</a></li>
            <li><a href="https://github.com/nexusgames">API Reference</a></li>
            <li><a href="https://github.com/nexusgames">Quick Start Guide</a></li>
          </ul>
        </div>

        <div class="card">
          <h2>🔗 External Services</h2>
          <ul>
            <li><a href="http://localhost:8080" target="_blank">Kafka UI</a></li>
            <li><a href="http://localhost:8001/health" target="_blank">GamMatrix Health</a></li>
            <li><a href="http://localhost:8002/health" target="_blank">Casino Engine Health</a></li>
          </ul>
        </div>
      </body>
    </html>
  `);
});

// Start coordinator
coordinator.start().then(() => {
  console.log('✅ Agent Coordinator started');
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Coordinator Dashboard running on http://localhost:${PORT}`);
  console.log(`📊 API available at http://localhost:${PORT}/api`);
  console.log(`🏥 Health check at http://localhost:${PORT}/health`);
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('🛑 SIGTERM received, shutting down gracefully');
  await coordinator.stop();
  await redis.quit();
  process.exit(0);
});

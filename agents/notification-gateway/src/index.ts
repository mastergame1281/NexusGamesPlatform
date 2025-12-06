import 'dotenv/config';
import { createServer, IncomingMessage, ServerResponse } from 'http';
import { Server, Socket } from 'socket.io';
import { Kafka, Consumer, logLevel } from 'kafkajs';
import * as jwt from 'jsonwebtoken';
import { Pool } from 'pg';
import { v4 as uuidv4 } from 'uuid';
import pino from 'pino';

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  transport: process.env.NODE_ENV !== 'production' ? { target: 'pino-pretty' } : undefined,
});

// Config
const config = {
  port: parseInt(process.env.PORT || '3007'),
  jwtSecret: process.env.JWT_SECRET || 'your-jwt-secret',
  kafkaBroker: process.env.KAFKA_BROKER || 'localhost:9092',
  kafkaGroupId: process.env.KAFKA_GROUP_ID || 'notification-gateway',
  corsOrigin: process.env.CORS_ORIGIN?.split(',') || '*',
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432'),
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'notifications',
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
  },
};

// PostgreSQL pool
const pool = new Pool({
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.database,
  ssl: config.db.ssl,
  max: 20,
});

// Initialize database schema
async function initDatabase() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id UUID PRIMARY KEY,
        player_id UUID NOT NULL,
        type VARCHAR(50) NOT NULL,
        title VARCHAR(255) NOT NULL,
        message TEXT NOT NULL,
        data JSONB,
        is_read BOOLEAN DEFAULT FALSE,
        read_at TIMESTAMP,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_notifications_player_id ON notifications(player_id);
      CREATE INDEX IF NOT EXISTS idx_notifications_player_created ON notifications(player_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_notifications_player_unread ON notifications(player_id, is_read) WHERE is_read = FALSE;
    `);
    logger.info('Database schema initialized');
  } catch (err) {
    logger.error({ error: err }, 'Failed to initialize database');
  } finally {
    client.release();
  }
}

// Notification repository
const notificationRepo = {
  async create(playerId: string, type: string, title: string, message: string, data: any): Promise<string> {
    const id = uuidv4();
    await pool.query(
      `INSERT INTO notifications (id, player_id, type, title, message, data) VALUES ($1, $2, $3, $4, $5, $6)`,
      [id, playerId, type, title, message, JSON.stringify(data)]
    );
    return id;
  },

  async getByPlayerId(playerId: string, limit = 50, offset = 0) {
    const result = await pool.query(
      `SELECT id, player_id as "playerId", type, title, message, data, is_read as "isRead", read_at as "readAt", created_at as "createdAt"
       FROM notifications WHERE player_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
      [playerId, limit, offset]
    );
    return result.rows;
  },

  async getUnreadCount(playerId: string): Promise<number> {
    const result = await pool.query(
      `SELECT COUNT(*) FROM notifications WHERE player_id = $1 AND is_read = FALSE`,
      [playerId]
    );
    return parseInt(result.rows[0].count, 10);
  },

  async markAsRead(id: string, playerId: string): Promise<boolean> {
    const result = await pool.query(
      `UPDATE notifications SET is_read = TRUE, read_at = NOW() WHERE id = $1 AND player_id = $2`,
      [id, playerId]
    );
    return result.rowCount > 0;
  },

  async markAllAsRead(playerId: string): Promise<number> {
    const result = await pool.query(
      `UPDATE notifications SET is_read = TRUE, read_at = NOW() WHERE player_id = $1 AND is_read = FALSE`,
      [playerId]
    );
    return result.rowCount;
  },

  async delete(id: string, playerId: string): Promise<boolean> {
    const result = await pool.query(
      `DELETE FROM notifications WHERE id = $1 AND player_id = $2`,
      [id, playerId]
    );
    return result.rowCount > 0;
  },
};

// Kafka topics to consume
const NOTIFICATION_TOPICS = [
  'bonus.bonus.claimed',
  'bonus.bonus.completed',
  'bonus.bonus.expired',
  'bonus.wagering.completed',
  'bonus.loyalty.tier_upgraded',
  'bonus.loyalty.cashback_redeemed',
  'bonus.player.level_up',
  'bonus.achievement.unlocked',
  'money.deposit.completed',
  'money.withdrawal.approved',
  'money.withdrawal.rejected',
  'gammatrix.player.verified',
  'system.announcement',
];

// Notification type mapping
const TOPIC_TO_NOTIFICATION: Record<string, { type: string; title: string; getMessage: (data: any) => string }> = {
  'bonus.bonus.claimed': {
    type: 'BONUS_CLAIMED',
    title: 'Bonus Claimed!',
    getMessage: (d) => `You claimed a bonus${d.amount ? ` of ${d.amount}` : ''}`,
  },
  'bonus.bonus.completed': {
    type: 'BONUS_COMPLETED',
    title: 'Bonus Completed!',
    getMessage: (d) => `Your bonus is complete${d.convertedAmount ? `. ${d.convertedAmount} available` : ''}`,
  },
  'bonus.bonus.expired': {
    type: 'BONUS_EXPIRED',
    title: 'Bonus Expired',
    getMessage: () => 'Your bonus has expired',
  },
  'bonus.wagering.completed': {
    type: 'WAGERING_COMPLETED',
    title: 'Wagering Complete!',
    getMessage: (d) => `Wagering done${d.convertedAmount ? `. ${d.convertedAmount} withdrawable` : ''}`,
  },
  'bonus.loyalty.tier_upgraded': {
    type: 'TIER_UPGRADED',
    title: 'Tier Upgraded!',
    getMessage: (d) => `You're now ${d.newTier} tier`,
  },
  'bonus.loyalty.cashback_redeemed': {
    type: 'CASHBACK_AVAILABLE',
    title: 'Cashback Credited!',
    getMessage: (d) => `Cashback of ${d.amount || ''} credited`,
  },
  'bonus.player.level_up': {
    type: 'LEVEL_UP',
    title: 'Level Up!',
    getMessage: (d) => `You reached level ${d.newLevel}`,
  },
  'bonus.achievement.unlocked': {
    type: 'ACHIEVEMENT_UNLOCKED',
    title: 'Achievement Unlocked!',
    getMessage: (d) => `Unlocked "${d.achievementName}"`,
  },
  'money.deposit.completed': {
    type: 'DEPOSIT_SUCCESS',
    title: 'Deposit Successful',
    getMessage: (d) => `Deposit of ${d.amount || ''} completed`,
  },
  'money.withdrawal.approved': {
    type: 'WITHDRAWAL_APPROVED',
    title: 'Withdrawal Approved',
    getMessage: (d) => `Withdrawal of ${d.amount || ''} approved`,
  },
  'money.withdrawal.rejected': {
    type: 'WITHDRAWAL_REJECTED',
    title: 'Withdrawal Rejected',
    getMessage: (d) => `Withdrawal rejected${d.reason ? `: ${d.reason}` : ''}`,
  },
  'gammatrix.player.verified': {
    type: 'ACCOUNT_VERIFIED',
    title: 'Account Verified!',
    getMessage: () => 'Your account has been verified',
  },
  'system.announcement': {
    type: 'SYSTEM_ANNOUNCEMENT',
    title: 'Announcement',
    getMessage: (d) => d.message || 'System announcement',
  },
};

interface AuthSocket extends Socket {
  playerId?: string;
  tenantId?: string;
}

// Connected clients: playerId -> Set<socketId>
const connectedClients = new Map<string, Set<string>>();

// JWT verification helper
function verifyToken(token: string): { sub: string; tenantId?: string } | null {
  try {
    return jwt.verify(token, config.jwtSecret) as any;
  } catch {
    return null;
  }
}

// Extract token from Authorization header
function extractBearerToken(req: IncomingMessage): string | null {
  const auth = req.headers.authorization;
  if (auth?.startsWith('Bearer ')) return auth.slice(7);
  return null;
}

// CORS headers
function setCorsHeaders(res: ServerResponse) {
  const origin = Array.isArray(config.corsOrigin) ? config.corsOrigin[0] : config.corsOrigin;
  res.setHeader('Access-Control-Allow-Origin', origin === '*' ? '*' : origin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
}

// Parse URL path
function parsePath(url: string): { path: string; params: Record<string, string> } {
  const [path] = url.split('?');
  return { path, params: {} };
}

// UUID validation
function isValidUUID(str: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
}

// HTTP server with REST API
const httpServer = createServer(async (req, res) => {
  setCorsHeaders(res);

  // Handle preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const { path } = parsePath(req.url || '');

  // Health check
  if (path === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', service: 'notification-gateway' }));
    return;
  }

  // REST API routes - require auth
  const token = extractBearerToken(req);
  const payload = token ? verifyToken(token) : null;

  if (!payload && path.startsWith('/notifications')) {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Unauthorized', message: 'Valid token required' }));
    return;
  }

  try {
    // GET /notifications/player/:playerId
    const playerMatch = path.match(/^\/notifications\/player\/([^/]+)$/);
    if (playerMatch && req.method === 'GET') {
      const playerId = playerMatch[1];

      if (!isValidUUID(playerId)) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Bad Request', message: 'Invalid player ID format' }));
        return;
      }

      // Verify player can only access their own notifications
      if (payload!.sub !== playerId) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Forbidden', message: 'Access denied' }));
        return;
      }

      const notifications = await notificationRepo.getByPlayerId(playerId);
      const unreadCount = await notificationRepo.getUnreadCount(playerId);

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ notifications, unreadCount }));
      return;
    }

    // PATCH /notifications/:id/read?playerId=xxx
    const readMatch = path.match(/^\/notifications\/([^/]+)\/read$/);
    if (readMatch && req.method === 'PATCH') {
      const id = readMatch[1];
      const playerId = payload!.sub;

      if (!isValidUUID(id)) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Bad Request', message: 'Invalid notification ID' }));
        return;
      }

      const updated = await notificationRepo.markAsRead(id, playerId);
      if (!updated) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Not Found', message: 'Notification not found' }));
        return;
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true }));
      return;
    }

    // PATCH /notifications/player/:playerId/read-all
    const readAllMatch = path.match(/^\/notifications\/player\/([^/]+)\/read-all$/);
    if (readAllMatch && req.method === 'PATCH') {
      const playerId = readAllMatch[1];

      if (payload!.sub !== playerId) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Forbidden', message: 'Access denied' }));
        return;
      }

      const count = await notificationRepo.markAllAsRead(playerId);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ markedAsRead: count }));
      return;
    }

    // DELETE /notifications/:id
    const deleteMatch = path.match(/^\/notifications\/([^/]+)$/);
    if (deleteMatch && req.method === 'DELETE') {
      const id = deleteMatch[1];
      const playerId = payload!.sub;

      const deleted = await notificationRepo.delete(id, playerId);
      if (!deleted) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Not Found', message: 'Notification not found' }));
        return;
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ deleted: true }));
      return;
    }

    // 404 for unknown routes
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not Found' }));
  } catch (err) {
    logger.error({ error: err, path }, 'Request error');
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Internal Server Error' }));
  }
});

// Socket.IO server
const io = new Server(httpServer, {
  cors: {
    origin: config.corsOrigin,
    credentials: true,
  },
  pingTimeout: 60000,
  pingInterval: 25000,
});

// JWT authentication middleware for WebSocket
io.use((socket: AuthSocket, next) => {
  const token = extractSocketToken(socket);
  if (!token) {
    return next(new Error('Authentication required'));
  }

  const payload = verifyToken(token);
  if (!payload) {
    return next(new Error('Invalid token'));
  }

  socket.playerId = payload.sub;
  socket.tenantId = payload.tenantId;
  next();
});

function extractSocketToken(socket: Socket): string | null {
  const auth = socket.handshake.headers.authorization;
  if (auth?.startsWith('Bearer ')) return auth.slice(7);
  if (typeof socket.handshake.query.token === 'string') return socket.handshake.query.token;
  if (socket.handshake.auth?.token) return socket.handshake.auth.token;
  return null;
}

// Connection handling
io.on('connection', (socket: AuthSocket) => {
  const playerId = socket.playerId!;

  // Track connection
  const sockets = connectedClients.get(playerId) || new Set();
  sockets.add(socket.id);
  connectedClients.set(playerId, sockets);

  // Join player room
  socket.join(`player:${playerId}`);

  logger.info({ playerId, socketId: socket.id }, 'Client connected');

  // Handle mark as read via WebSocket
  socket.on('mark_read', async (data: { notificationId: string }) => {
    try {
      await notificationRepo.markAsRead(data.notificationId, playerId);
      socket.emit('marked_read', { notificationId: data.notificationId });
    } catch (err) {
      logger.error({ error: err }, 'Failed to mark as read');
    }
  });

  socket.on('disconnect', () => {
    const sockets = connectedClients.get(playerId);
    if (sockets) {
      sockets.delete(socket.id);
      if (sockets.size === 0) connectedClients.delete(playerId);
    }
    logger.info({ playerId, socketId: socket.id }, 'Client disconnected');
  });
});

// Push notification to player
function pushToPlayer(playerId: string, notification: any) {
  io.to(`player:${playerId}`).emit('notification', notification);
}

// Broadcast to all
function broadcast(notification: any) {
  io.emit('notification', notification);
}

// Kafka consumer
let consumer: Consumer | null = null;

async function startKafkaConsumer() {
  const kafka = new Kafka({
    clientId: 'notification-gateway',
    brokers: config.kafkaBroker.split(','),
    logLevel: logLevel.WARN,
  });

  consumer = kafka.consumer({ groupId: config.kafkaGroupId });

  try {
    await consumer.connect();
    logger.info('Kafka consumer connected');

    for (const topic of NOTIFICATION_TOPICS) {
      await consumer.subscribe({ topic, fromBeginning: false });
    }

    await consumer.run({
      eachMessage: async ({ topic, message }) => {
        if (!message.value) return;

        try {
          const data = JSON.parse(message.value.toString());
          const mapping = TOPIC_TO_NOTIFICATION[topic];

          if (!mapping) {
            logger.warn({ topic }, 'Unknown topic');
            return;
          }

          const notificationMessage = mapping.getMessage(data);

          // System announcements go to everyone (no persistence per-player)
          if (topic === 'system.announcement') {
            const notification = {
              id: uuidv4(),
              type: mapping.type,
              title: mapping.title,
              message: notificationMessage,
              data,
              createdAt: new Date().toISOString(),
              isRead: false,
            };
            broadcast(notification);
            logger.info('Broadcasted system announcement');
          } else if (data.playerId) {
            // Store in database
            const id = await notificationRepo.create(
              data.playerId,
              mapping.type,
              mapping.title,
              notificationMessage,
              data
            );

            const notification = {
              id,
              type: mapping.type,
              title: mapping.title,
              message: notificationMessage,
              data,
              createdAt: new Date().toISOString(),
              isRead: false,
            };

            pushToPlayer(data.playerId, notification);
            logger.debug({ playerId: data.playerId, type: mapping.type }, 'Pushed notification');
          }
        } catch (err) {
          logger.error({ topic, error: err }, 'Failed to process message');
        }
      },
    });

    logger.info({ topics: NOTIFICATION_TOPICS.length }, 'Subscribed to notification topics');
  } catch (err) {
    logger.error({ error: err }, 'Failed to start Kafka consumer');
  }
}

// Graceful shutdown
async function shutdown() {
  logger.info('Shutting down...');
  if (consumer) await consumer.disconnect().catch(() => {});
  await pool.end();
  httpServer.close();
  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

// Start
async function start() {
  await initDatabase();
  httpServer.listen(config.port, () => {
    logger.info({ port: config.port }, 'Notification gateway started');
    startKafkaConsumer();
  });
}

start().catch((err) => {
  logger.error({ error: err }, 'Failed to start');
  process.exit(1);
});

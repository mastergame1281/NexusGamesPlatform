import { WebSocketServer, WebSocket } from 'ws';
import { EventConsumer } from '../consumers/event-consumer';
import { logger } from '../utils/logger';
import { config } from '../config';

interface Client {
  ws: WebSocket;
  topics: Set<string>;
  playerId?: string;
}

export class WebSocketStreamingServer {
  private wss: WebSocketServer;
  private clients: Map<string, Client> = new Map();
  private consumer: EventConsumer;

  constructor() {
    this.wss = new WebSocketServer({ port: config.api.wsPort });
    this.consumer = new EventConsumer();
    this.setupWebSocket();
  }

  private setupWebSocket(): void {
    this.wss.on('connection', (ws: WebSocket) => {
      const clientId = this.generateClientId();
      const client: Client = {
        ws,
        topics: new Set(),
      };

      this.clients.set(clientId, client);
      logger.info(`WebSocket client connected: ${clientId}`);

      ws.on('message', (data: string) => {
        this.handleClientMessage(clientId, data.toString());
      });

      ws.on('close', () => {
        this.clients.delete(clientId);
        logger.info(`WebSocket client disconnected: ${clientId}`);
      });

      ws.on('error', (error) => {
        logger.error(`WebSocket error for client ${clientId}:`, error);
      });

      // Send welcome message
      this.sendToClient(clientId, {
        type: 'connected',
        clientId,
        timestamp: Date.now(),
      });
    });
  }

  private handleClientMessage(clientId: string, message: string): void {
    try {
      const data = JSON.parse(message);
      const client = this.clients.get(clientId);

      if (!client) return;

      switch (data.type) {
        case 'subscribe':
          this.handleSubscribe(clientId, data.topics || []);
          break;

        case 'unsubscribe':
          this.handleUnsubscribe(clientId, data.topics || []);
          break;

        case 'filter':
          client.playerId = data.playerId;
          logger.info(`Client ${clientId} set filter: playerId=${data.playerId}`);
          break;

        default:
          logger.warn(`Unknown message type from client ${clientId}: ${data.type}`);
      }
    } catch (error) {
      logger.error(`Failed to parse message from client ${clientId}:`, error);
    }
  }

  private handleSubscribe(clientId: string, topics: string[]): void {
    const client = this.clients.get(clientId);
    if (!client) return;

    topics.forEach(topic => client.topics.add(topic));

    this.sendToClient(clientId, {
      type: 'subscribed',
      topics: Array.from(client.topics),
      timestamp: Date.now(),
    });

    logger.info(`Client ${clientId} subscribed to: ${topics.join(', ')}`);
  }

  private handleUnsubscribe(clientId: string, topics: string[]): void {
    const client = this.clients.get(clientId);
    if (!client) return;

    topics.forEach(topic => client.topics.delete(topic));

    this.sendToClient(clientId, {
      type: 'unsubscribed',
      topics,
      timestamp: Date.now(),
    });

    logger.info(`Client ${clientId} unsubscribed from: ${topics.join(', ')}`);
  }

  private sendToClient(clientId: string, data: any): void {
    const client = this.clients.get(clientId);

    if (client && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(JSON.stringify(data));
    }
  }

  async start(): Promise<void> {
    // Start consumer and broadcast events to subscribed clients
    await this.consumer.start('ws-consumer-group');

    // Register handlers for all topics
    Object.values(config.topics).forEach(topic => {
      this.consumer.registerHandler(topic, async ({ topic, message }) => {
        this.broadcastToSubscribers(topic, message);
      });
    });

    logger.info(`WebSocket server listening on port ${config.api.wsPort}`);
  }

  private broadcastToSubscribers(topic: string, message: any): void {
    this.clients.forEach((client, clientId) => {
      if (client.topics.has(topic)) {
        // Apply player filter if set
        if (client.playerId && message.playerId !== client.playerId) {
          return;
        }

        this.sendToClient(clientId, {
          type: 'event',
          topic,
          data: message,
          timestamp: Date.now(),
        });
      }
    });
  }

  private generateClientId(): string {
    return `client-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  async stop(): Promise<void> {
    this.wss.close();
    await this.consumer.stop();
    logger.info('WebSocket server stopped');
  }
}

export const wsServer = new WebSocketStreamingServer();

import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { OnEvent } from '@nestjs/event-emitter';
import { DashboardService } from './dashboard.service';
import { Logger } from '@nestjs/common';

interface ClientSubscription {
  affiliateId: string;
  socketId: string;
}

@WebSocketGateway({
  namespace: '/dashboard',
  cors: {
    origin: '*',
    credentials: true,
  },
})
export class DashboardGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(DashboardGateway.name);
  private subscriptions = new Map<string, Set<string>>(); // affiliateId -> Set of socketIds

  constructor(private dashboardService: DashboardService) {}

  handleConnection(client: Socket) {
    this.logger.log(`Client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`);
    // Remove client from all subscriptions
    this.subscriptions.forEach((sockets, affiliateId) => {
      sockets.delete(client.id);
      if (sockets.size === 0) {
        this.subscriptions.delete(affiliateId);
      }
    });
  }

  /**
   * Client subscribes to real-time updates for an affiliate
   */
  @SubscribeMessage('subscribe')
  async handleSubscribe(client: Socket, payload: { affiliateId: string }) {
    const { affiliateId } = payload;

    if (!this.subscriptions.has(affiliateId)) {
      this.subscriptions.set(affiliateId, new Set());
    }

    this.subscriptions.get(affiliateId)!.add(client.id);
    client.join(`affiliate:${affiliateId}`);

    this.logger.log(`Client ${client.id} subscribed to affiliate ${affiliateId}`);

    // Send initial data
    const [stats, breakdown, conversions] = await Promise.all([
      this.dashboardService.getRealtimeStats(affiliateId),
      this.dashboardService.getCommissionBreakdown(affiliateId),
      this.dashboardService.getRecentConversions(affiliateId, 10),
    ]);

    client.emit('initialData', {
      stats,
      breakdown,
      conversions,
    });
  }

  /**
   * Client unsubscribes from updates
   */
  @SubscribeMessage('unsubscribe')
  handleUnsubscribe(client: Socket, payload: { affiliateId: string }) {
    const { affiliateId } = payload;
    const sockets = this.subscriptions.get(affiliateId);

    if (sockets) {
      sockets.delete(client.id);
      if (sockets.size === 0) {
        this.subscriptions.delete(affiliateId);
      }
    }

    client.leave(`affiliate:${affiliateId}`);
    this.logger.log(`Client ${client.id} unsubscribed from affiliate ${affiliateId}`);
  }

  /**
   * Listen for commission calculated events and push to subscribed clients
   */
  @OnEvent('commissions.calculated')
  async handleCommissionCalculated(commissions: any[]) {
    if (!commissions || commissions.length === 0) return;

    // Group commissions by affiliate
    const affiliateCommissions = new Map<string, any[]>();

    for (const commission of commissions) {
      const affiliateId = commission.affiliateId;
      if (!affiliateCommissions.has(affiliateId)) {
        affiliateCommissions.set(affiliateId, []);
      }
      affiliateCommissions.get(affiliateId)!.push(commission);
    }

    // Send updates to subscribed clients
    for (const [affiliateId, affilCommissions] of affiliateCommissions) {
      if (this.subscriptions.has(affiliateId)) {
        try {
          // Fetch updated stats
          const [stats, breakdown, conversions] = await Promise.all([
            this.dashboardService.getRealtimeStats(affiliateId),
            this.dashboardService.getCommissionBreakdown(affiliateId),
            this.dashboardService.getRecentConversions(affiliateId, 10),
          ]);

          // Emit to all clients subscribed to this affiliate
          this.server.to(`affiliate:${affiliateId}`).emit('statsUpdate', {
            stats,
            breakdown,
            conversions,
            newCommissions: affilCommissions.map((c) => ({
              id: c.id,
              amount: parseFloat(c.commissionAmount?.toString() || '0'),
              timestamp: c.createdAt,
            })),
          });

          this.logger.log(`Sent stats update to ${this.subscriptions.get(affiliateId)!.size} clients for affiliate ${affiliateId}`);
        } catch (error) {
          this.logger.error(`Error sending stats update for affiliate ${affiliateId}:`, error);
        }
      }
    }
  }

  /**
   * Request latest stats (manual refresh)
   */
  @SubscribeMessage('refreshStats')
  async handleRefreshStats(client: Socket, payload: { affiliateId: string }) {
    const { affiliateId } = payload;

    try {
      const [stats, breakdown, conversions] = await Promise.all([
        this.dashboardService.getRealtimeStats(affiliateId),
        this.dashboardService.getCommissionBreakdown(affiliateId),
        this.dashboardService.getRecentConversions(affiliateId, 10),
      ]);

      client.emit('statsUpdate', {
        stats,
        breakdown,
        conversions,
      });
    } catch (error) {
      this.logger.error(`Error refreshing stats for affiliate ${affiliateId}:`, error);
      client.emit('error', {
        message: 'Failed to refresh stats',
      });
    }
  }

  /**
   * Request commission trend data
   */
  @SubscribeMessage('getTrend')
  async handleGetTrend(client: Socket, payload: { affiliateId: string; days?: number }) {
    const { affiliateId, days = 7 } = payload;

    try {
      const trend = await this.dashboardService.getCommissionTrend(affiliateId, days);
      client.emit('trendData', trend);
    } catch (error) {
      this.logger.error(`Error getting trend for affiliate ${affiliateId}:`, error);
      client.emit('error', {
        message: 'Failed to get trend data',
      });
    }
  }
}

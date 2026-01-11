import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Logger, UseFilters, UseGuards } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { ConfigService } from '@nestjs/config';

import { NotificationsService } from './notifications.service';
import { ConsentService } from '../consent/consent.service';
import { QuietHoursService } from '../quiet-hours/quiet-hours.service';
import { AuditService } from '../audit/audit.service';
import { WsJwtGuard } from '../common/guards/ws-jwt.guard';
import { WsExceptionFilter } from '../common/filters/ws-exception.filter';
import {
  Notification,
  NotificationCategory,
} from './entities/notification.entity';

interface SendNotificationOptions {
  checkConsent?: boolean;
  checkQuietHours?: boolean;
  category?: NotificationCategory;
  persist?: boolean;
}

@WebSocketGateway({
  cors: {
    origin: process.env.CORS_ORIGINS?.split(',') || ['https://nexusgames.io'],
    credentials: true,
  },
  transports: ['websocket', 'polling'],
  namespace: '/notifications',
  pingTimeout: 60000,
  pingInterval: 25000,
})
@UseFilters(WsExceptionFilter)
export class NotificationsGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(NotificationsGateway.name);
  private readonly connectedClients = new Map<string, Set<string>>();

  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly consentService: ConsentService,
    private readonly quietHoursService: QuietHoursService,
    private readonly auditService: AuditService,
    private readonly configService: ConfigService,
  ) {}

  afterInit() {
    this.logger.log('WebSocket Gateway initialized');
  }

  async handleConnection(client: Socket) {
    try {
      const token = this.extractToken(client);
      if (!token) {
        this.logger.warn(`Client ${client.id} rejected: No token`);
        client.disconnect();
        return;
      }

      const user = await this.notificationsService.validateToken(token);
      client.data.userId = user.sub;
      client.data.tenantId = user.tenantId;

      // Track connection
      const sockets = this.connectedClients.get(user.sub) || new Set();
      sockets.add(client.id);
      this.connectedClients.set(user.sub, sockets);

      // Join player room
      await client.join(`player:${user.sub}`);

      this.logger.log(
        `Client connected: ${client.id} (Player: ${user.sub})`,
      );

      // Send unread notifications count
      const unreadCount = await this.notificationsService.getUnreadCount(
        user.sub,
      );
      client.emit('unread_count', { count: unreadCount });

      // Send any deferred notifications that are now due
      const deferredNotifications =
        await this.notificationsService.getDeferredNotifications(user.sub);
      for (const notification of deferredNotifications) {
        client.emit('notification', this.formatNotification(notification));
      }

      // Audit connection
      await this.auditService.log({
        action: 'websocket_connect',
        playerId: user.sub,
        metadata: { socketId: client.id },
      });
    } catch (error) {
      this.logger.warn(
        `Client ${client.id} rejected: ${(error as Error).message}`,
      );
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    const userId = client.data.userId;
    if (userId) {
      const sockets = this.connectedClients.get(userId);
      if (sockets) {
        sockets.delete(client.id);
        if (sockets.size === 0) {
          this.connectedClients.delete(userId);
        }
      }
    }
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  @SubscribeMessage('mark_read')
  @UseGuards(WsJwtGuard)
  async handleMarkRead(
    @MessageBody() data: { notificationId: string },
    @ConnectedSocket() client: Socket,
  ) {
    const playerId = client.data.userId;
    try {
      await this.notificationsService.markAsRead(data.notificationId, playerId);
      client.emit('marked_read', { notificationId: data.notificationId });

      await this.auditService.log({
        action: 'notification_read',
        playerId,
        metadata: { notificationId: data.notificationId },
      });
    } catch (error) {
      this.logger.error(`Failed to mark as read: ${(error as Error).message}`);
      client.emit('error', { message: 'Failed to mark notification as read' });
    }
  }

  @SubscribeMessage('mark_all_read')
  @UseGuards(WsJwtGuard)
  async handleMarkAllRead(@ConnectedSocket() client: Socket) {
    const playerId = client.data.userId;
    try {
      const count = await this.notificationsService.markAllAsRead(playerId);
      client.emit('all_marked_read', { count });

      await this.auditService.log({
        action: 'notifications_all_read',
        playerId,
        metadata: { count },
      });
    } catch (error) {
      this.logger.error(
        `Failed to mark all as read: ${(error as Error).message}`,
      );
      client.emit('error', {
        message: 'Failed to mark all notifications as read',
      });
    }
  }

  @SubscribeMessage('get_unread_count')
  @UseGuards(WsJwtGuard)
  async handleGetUnreadCount(@ConnectedSocket() client: Socket) {
    const playerId = client.data.userId;
    const count = await this.notificationsService.getUnreadCount(playerId);
    client.emit('unread_count', { count });
  }

  async sendToPlayer(
    playerId: string,
    notification: Partial<Notification>,
    options: SendNotificationOptions = {},
  ): Promise<boolean> {
    const {
      checkConsent = true,
      checkQuietHours = true,
      category = NotificationCategory.TRANSACTIONAL,
      persist = true,
    } = options;

    // Check marketing consent for marketing notifications
    if (checkConsent && category === NotificationCategory.MARKETING) {
      const hasConsent = await this.consentService.hasMarketingConsent(playerId);
      if (!hasConsent) {
        this.logger.debug(
          `Notification blocked for ${playerId}: No marketing consent`,
        );
        return false;
      }
    }

    // Check quiet hours (GLI-19 compliance)
    // RG communications and transactional are exempt from quiet hours
    if (
      checkQuietHours &&
      category === NotificationCategory.MARKETING
    ) {
      const isQuiet = await this.quietHoursService.isQuietHours(playerId);
      if (isQuiet) {
        this.logger.debug(
          `Notification deferred for ${playerId}: Quiet hours active`,
        );

        // Defer marketing notifications until quiet hours end
        if (persist && notification.id) {
          const deferUntil =
            await this.quietHoursService.getQuietHoursEnd(playerId);
          await this.notificationsService.deferNotification(
            notification.id,
            playerId,
            deferUntil,
          );
        }
        return false;
      }
    }

    // Send via WebSocket
    this.server
      .to(`player:${playerId}`)
      .emit('notification', this.formatNotification(notification));

    this.logger.debug(
      `Sent notification to player ${playerId}: ${notification.type}`,
    );

    return true;
  }

  async broadcast(
    notification: Partial<Notification>,
    excludePlayerIds: string[] = [],
  ): Promise<void> {
    const formattedNotification = this.formatNotification(notification);

    if (excludePlayerIds.length === 0) {
      this.server.emit('notification', formattedNotification);
    } else {
      // Send to all except excluded players
      for (const [playerId, sockets] of this.connectedClients) {
        if (!excludePlayerIds.includes(playerId)) {
          for (const socketId of sockets) {
            this.server.to(socketId).emit('notification', formattedNotification);
          }
        }
      }
    }

    this.logger.log('Broadcasted notification to all connected clients');
  }

  isPlayerConnected(playerId: string): boolean {
    return this.connectedClients.has(playerId);
  }

  getConnectedPlayersCount(): number {
    return this.connectedClients.size;
  }

  private extractToken(client: Socket): string | null {
    const auth = client.handshake.headers.authorization;
    if (auth?.startsWith('Bearer ')) {
      return auth.slice(7);
    }

    const queryToken = client.handshake.query.token;
    if (typeof queryToken === 'string') {
      return queryToken;
    }

    if (client.handshake.auth?.token) {
      return client.handshake.auth.token;
    }

    return null;
  }

  private formatNotification(notification: Partial<Notification>) {
    return {
      id: notification.id,
      type: notification.type,
      category: notification.category,
      title: notification.title,
      message: notification.message,
      data: notification.data,
      isRead: notification.isRead ?? false,
      createdAt: notification.createdAt ?? new Date().toISOString(),
    };
  }
}

import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { HealthMetricsService } from '../services/health-metrics.service';
import { CircuitBreakerService } from '../services/circuit-breaker.service';
import { HealthAlertService } from '../services/health-alert.service';

@WebSocketGateway({
  namespace: '/health',
  cors: {
    origin: '*',
  },
})
export class HealthGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(HealthGateway.name);
  private connectedClients: Map<string, Set<string>> = new Map(); // clientId -> subscribed providers

  constructor(
    private readonly metricsService: HealthMetricsService,
    private readonly circuitBreakerService: CircuitBreakerService,
    private readonly alertService: HealthAlertService,
  ) {}

  afterInit(): void {
    this.logger.log('Health WebSocket Gateway initialized');
  }

  handleConnection(client: Socket): void {
    this.logger.log(`Client connected: ${client.id}`);
    this.connectedClients.set(client.id, new Set());
  }

  handleDisconnect(client: Socket): void {
    this.logger.log(`Client disconnected: ${client.id}`);
    this.connectedClients.delete(client.id);
  }

  /**
   * Subscribe to all providers health updates
   */
  @SubscribeMessage('subscribe:all')
  async handleSubscribeAll(client: Socket): Promise<void> {
    const clientSubs = this.connectedClients.get(client.id);
    if (clientSubs) {
      clientSubs.add('*');
    }

    // Send initial snapshot
    const health = await this.metricsService.getAllProvidersHealth();
    const alerts = await this.alertService.getActiveAlerts();
    const circuitStates = await this.circuitBreakerService.getAllStates();

    client.emit('health:snapshot', {
      providers: health,
      alerts,
      circuitStates,
      timestamp: new Date(),
    });

    this.logger.log(`Client ${client.id} subscribed to all providers`);
  }

  /**
   * Subscribe to specific provider health updates
   */
  @SubscribeMessage('subscribe:provider')
  async handleSubscribeProvider(client: Socket, providerId: string): Promise<void> {
    const clientSubs = this.connectedClients.get(client.id);
    if (clientSubs) {
      clientSubs.add(providerId);
    }

    // Send initial snapshot for this provider
    const health = await this.metricsService.getProviderHealth(providerId);
    const state = await this.circuitBreakerService.getState(providerId);
    const alerts = await this.alertService.getActiveAlerts(providerId);

    client.emit('provider:snapshot', {
      providerId,
      health,
      circuitState: state,
      alerts,
      timestamp: new Date(),
    });

    this.logger.log(`Client ${client.id} subscribed to provider ${providerId}`);
  }

  /**
   * Unsubscribe from provider
   */
  @SubscribeMessage('unsubscribe:provider')
  handleUnsubscribeProvider(client: Socket, providerId: string): void {
    const clientSubs = this.connectedClients.get(client.id);
    if (clientSubs) {
      clientSubs.delete(providerId);
    }
  }

  /**
   * Handle metrics update event
   */
  @OnEvent('provider.metrics.updated')
  handleMetricsUpdate(data: {
    providerId: string;
    success: boolean;
    responseTimeMs: number;
    timestamp: Date;
  }): void {
    this.broadcastToSubscribers(data.providerId, 'metrics:update', data);
  }

  /**
   * Handle circuit opened event
   */
  @OnEvent('circuit.opened')
  handleCircuitOpened(data: {
    providerId: string;
    reason: string;
    failureCount: number;
    nextRetryAt: Date;
  }): void {
    this.broadcastToSubscribers(data.providerId, 'circuit:opened', data);
  }

  /**
   * Handle circuit half-open event
   */
  @OnEvent('circuit.half_open')
  handleCircuitHalfOpen(data: { providerId: string }): void {
    this.broadcastToSubscribers(data.providerId, 'circuit:half_open', data);
  }

  /**
   * Handle circuit closed event
   */
  @OnEvent('circuit.closed')
  handleCircuitClosed(data: { providerId: string }): void {
    this.broadcastToSubscribers(data.providerId, 'circuit:closed', data);
  }

  /**
   * Handle alert created event
   */
  @OnEvent('alert.created')
  handleAlertCreated(data: {
    alertId: string;
    providerId: string;
    type: string;
    severity: string;
  }): void {
    this.broadcastToSubscribers(data.providerId, 'alert:created', data);
  }

  /**
   * Broadcast message to subscribed clients
   */
  private broadcastToSubscribers(
    providerId: string,
    event: string,
    data: any,
  ): void {
    for (const [clientId, subscriptions] of this.connectedClients.entries()) {
      if (subscriptions.has('*') || subscriptions.has(providerId)) {
        this.server.to(clientId).emit(event, data);
      }
    }
  }

  /**
   * Get dashboard summary
   */
  @SubscribeMessage('get:dashboard')
  async handleGetDashboard(client: Socket): Promise<void> {
    const [providers, alerts, alertStats] = await Promise.all([
      this.metricsService.getAllProvidersHealth(),
      this.alertService.getActiveAlerts(),
      this.alertService.getAlertStats(),
    ]);

    const healthyCount = providers.filter(p => p.isHealthy).length;
    const unhealthyCount = providers.length - healthyCount;

    client.emit('dashboard:data', {
      summary: {
        totalProviders: providers.length,
        healthyProviders: healthyCount,
        unhealthyProviders: unhealthyCount,
        activeAlerts: alerts.length,
      },
      providers,
      alerts,
      alertStats,
      timestamp: new Date(),
    });
  }
}

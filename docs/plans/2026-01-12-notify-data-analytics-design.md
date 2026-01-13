# Service Refactoring Design: Data-Hub, Notification Gateway, Analytics Platform, Compliance Engine

**Date:** 2026-01-12
**Branch:** `feature/notify-data-analytics`
**Status:** Draft

## Executive Summary

This document outlines the refactoring of four non-production microservices to optimal technology stacks while ensuring full compliance with iGaming industry standards (UKGC LCCP, MGA, GLI-19, EU 4/5/6AMLD, PCI DSS, GDPR, Gamstop).

| Service | Current Stack | Target Stack | Rationale |
|---------|--------------|--------------|-----------|
| data-hub | TypeScript/Node.js | **Go (Golang)** | High throughput (8B events/month), CPU-bound stream processing |
| notification-gateway | Monolithic Node.js | **NestJS (TypeScript)** | WebSocket ecosystem, team familiarity, modular architecture |
| analytics-platform | NestJS skeleton | **Python (FastAPI)** | Data science libraries (pandas, numpy), ML pipeline integration |
| compliance-engine | Express skeleton | **NestJS (TypeScript)** | Consistency with platform, strong typing for regulatory logic |

---

## 1. Data-Hub (Go)

### 1.1 Architecture Overview

```
agents/data-hub-go/
├── cmd/datahub/
│   └── main.go                 # Application entry point
├── internal/
│   ├── config/
│   │   └── config.go           # Viper-based configuration
│   ├── kafka/
│   │   ├── consumer.go         # Kafka consumer groups
│   │   └── producer.go         # Event publishing
│   ├── processor/
│   │   ├── window.go           # Tumbling/sliding/session windows
│   │   ├── aggregator.go       # Real-time aggregations
│   │   └── pipeline.go         # Event processing pipeline
│   ├── storage/
│   │   ├── redis.go            # Hot data cache
│   │   ├── datalake.go         # MinIO/S3 Parquet writer
│   │   └── timescale.go        # TimescaleDB for time-series
│   ├── api/
│   │   ├── rest/               # Chi router REST endpoints
│   │   ├── graphql/            # gqlgen schema & resolvers
│   │   └── websocket/          # Real-time data streaming
│   ├── gdpr/
│   │   ├── anonymizer.go       # GDPR data anonymization
│   │   ├── retention.go        # Data retention enforcement
│   │   └── export.go           # Data portability (Art. 20)
│   ├── audit/
│   │   └── logger.go           # Immutable audit trail
│   └── metrics/
│       └── prometheus.go       # Prometheus metrics
├── Dockerfile
├── go.mod
└── go.sum
```

### 1.2 Core Pipeline

```go
// internal/processor/pipeline.go
package processor

import (
    "context"
    "sync"

    "github.com/nexusgames/data-hub/internal/kafka"
    "github.com/nexusgames/data-hub/internal/storage"
    "github.com/nexusgames/data-hub/internal/gdpr"
    "github.com/nexusgames/data-hub/internal/audit"
)

type Pipeline struct {
    kafka       *kafka.Consumer
    windows     *WindowManager
    aggregator  *Aggregator
    redis       *storage.Redis
    dataLake    *storage.DataLake
    timescale   *storage.TimescaleDB
    websocket   *websocket.Hub
    gdpr        *gdpr.Processor
    audit       *audit.Logger
    metrics     *metrics.Collector
}

func (p *Pipeline) ProcessEvent(ctx context.Context, msg *kafka.Message) error {
    event, err := p.deserialize(msg)
    if err != nil {
        return fmt.Errorf("deserialize: %w", err)
    }

    // GDPR: Anonymize PII for analytics
    anonymizedEvent := p.gdpr.Anonymize(event)

    // Audit: Log data access
    p.audit.LogAccess(ctx, event.PlayerID, "event_processed")

    // Window aggregations
    p.windows.Add(anonymizedEvent)

    // Real-time aggregations
    p.aggregator.Update(anonymizedEvent)

    // Store in Redis (hot data, 24h TTL)
    if err := p.redis.StoreEvent(ctx, anonymizedEvent); err != nil {
        p.metrics.IncrementError("redis_store")
    }

    // Batch to data lake (Parquet, 5min batches)
    p.dataLake.AddToBatch(anonymizedEvent)

    // TimescaleDB for queryable time-series
    if err := p.timescale.Insert(ctx, anonymizedEvent); err != nil {
        p.metrics.IncrementError("timescale_insert")
    }

    // Real-time WebSocket broadcast
    p.websocket.Broadcast(anonymizedEvent)

    return nil
}
```

### 1.3 GDPR Compliance Module

```go
// internal/gdpr/anonymizer.go
package gdpr

import (
    "crypto/sha256"
    "encoding/hex"
)

type Processor struct {
    salt string
}

// Anonymize replaces PII with pseudonymous identifiers
func (p *Processor) Anonymize(event *Event) *AnonymizedEvent {
    return &AnonymizedEvent{
        PlayerHash:     p.hashPII(event.PlayerID),
        SessionHash:    p.hashPII(event.SessionID),
        IPCountry:      event.IPCountry, // Keep country, remove IP
        EventType:      event.EventType,
        Amount:         event.Amount,
        Currency:       event.Currency,
        GameID:         event.GameID,
        Timestamp:      event.Timestamp,
        // PII fields NOT copied: PlayerID, Email, IP, Name
    }
}

func (p *Processor) hashPII(value string) string {
    h := sha256.New()
    h.Write([]byte(value + p.salt))
    return hex.EncodeToString(h.Sum(nil))[:16]
}

// internal/gdpr/retention.go
type RetentionEnforcer struct {
    timescale *storage.TimescaleDB
    dataLake  *storage.DataLake
    audit     *audit.Logger
}

// EnforceRetention runs daily to delete data beyond retention period
func (r *RetentionEnforcer) EnforceRetention(ctx context.Context) error {
    policies := map[string]time.Duration{
        "gaming_events":      365 * 24 * time.Hour,  // 1 year
        "financial_records":  7 * 365 * 24 * time.Hour, // 7 years (AML)
        "session_logs":       90 * 24 * time.Hour,   // 90 days
    }

    for table, retention := range policies {
        cutoff := time.Now().Add(-retention)
        count, err := r.timescale.DeleteBefore(ctx, table, cutoff)
        if err != nil {
            return err
        }
        r.audit.LogRetention(ctx, table, count, cutoff)
    }
    return nil
}
```

### 1.4 Audit Logging

```go
// internal/audit/logger.go
package audit

import (
    "context"
    "encoding/json"
    "time"
)

type Logger struct {
    kafka *kafka.Producer
}

type AuditEntry struct {
    Timestamp   time.Time `json:"timestamp"`
    Action      string    `json:"action"`
    ActorID     string    `json:"actor_id"`
    ActorType   string    `json:"actor_type"` // system, admin, player
    ResourceID  string    `json:"resource_id"`
    ResourceType string   `json:"resource_type"`
    Details     map[string]interface{} `json:"details"`
    IPAddress   string    `json:"ip_address,omitempty"`
    ServiceName string    `json:"service_name"`
}

func (l *Logger) Log(ctx context.Context, entry AuditEntry) error {
    entry.Timestamp = time.Now().UTC()
    entry.ServiceName = "data-hub"

    data, _ := json.Marshal(entry)
    return l.kafka.Produce(ctx, "audit.logs", data)
}

func (l *Logger) LogAccess(ctx context.Context, playerID, action string) {
    l.Log(ctx, AuditEntry{
        Action:       action,
        ActorType:    "system",
        ResourceID:   playerID,
        ResourceType: "player_data",
    })
}

func (l *Logger) LogRetention(ctx context.Context, table string, count int64, cutoff time.Time) {
    l.Log(ctx, AuditEntry{
        Action:       "data_retention_enforced",
        ActorType:    "system",
        ResourceType: table,
        Details: map[string]interface{}{
            "records_deleted": count,
            "cutoff_date":     cutoff,
        },
    })
}
```

### 1.5 Dockerfile

```dockerfile
# agents/data-hub-go/Dockerfile
FROM golang:1.22-alpine AS builder

WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download

COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-w -s" -o /datahub ./cmd/datahub

FROM alpine:3.19
RUN apk --no-cache add ca-certificates tzdata
WORKDIR /app

COPY --from=builder /datahub .

USER 1000:1000
EXPOSE 8000 9090

ENTRYPOINT ["./datahub"]
```

### 1.6 Helm Values Override

```yaml
# infrastructure/helm/data-hub/values.yaml
# Inherits from nexusgames-service chart

image:
  repository: nexusgames/data-hub
  tag: "1.0.0"

service:
  port: 8000
  targetPort: 8000

resources:
  limits:
    cpu: 2000m
    memory: 2Gi
  requests:
    cpu: 500m
    memory: 512Mi

autoscaling:
  enabled: true
  minReplicas: 2
  maxReplicas: 10
  targetCPUUtilizationPercentage: 60

env:
  - name: KAFKA_BROKERS
    valueFrom:
      secretKeyRef:
        name: kafka-credentials
        key: brokers
  - name: REDIS_URL
    valueFrom:
      secretKeyRef:
        name: redis-credentials
        key: url
  - name: TIMESCALE_DSN
    valueFrom:
      secretKeyRef:
        name: timescale-credentials
        key: dsn
  - name: MINIO_ENDPOINT
    valueFrom:
      configMapKeyRef:
        name: data-hub-config
        key: minio_endpoint
```

---

## 2. Notification Gateway (NestJS)

### 2.1 Architecture Overview

```
agents/notification-gateway/
├── src/
│   ├── main.ts
│   ├── app.module.ts
│   ├── config/
│   │   ├── configuration.ts
│   │   └── validation.schema.ts
│   ├── common/
│   │   ├── guards/
│   │   │   ├── ws-jwt.guard.ts
│   │   │   └── consent.guard.ts     # Marketing consent check
│   │   ├── decorators/
│   │   ├── filters/
│   │   └── interceptors/
│   ├── notifications/
│   │   ├── notifications.module.ts
│   │   ├── notifications.controller.ts
│   │   ├── notifications.service.ts
│   │   ├── notifications.gateway.ts  # WebSocket
│   │   ├── notifications.repository.ts
│   │   ├── dto/
│   │   │   ├── create-notification.dto.ts
│   │   │   └── notification-preferences.dto.ts
│   │   └── entities/
│   │       ├── notification.entity.ts
│   │       └── notification-preference.entity.ts
│   ├── consent/
│   │   ├── consent.module.ts
│   │   ├── consent.service.ts
│   │   └── entities/
│   │       └── marketing-consent.entity.ts
│   ├── quiet-hours/
│   │   ├── quiet-hours.module.ts
│   │   ├── quiet-hours.service.ts
│   │   └── quiet-hours.config.ts
│   ├── responsible-gaming/
│   │   ├── rg-messaging.module.ts
│   │   └── rg-messaging.service.ts
│   ├── kafka/
│   │   ├── kafka.module.ts
│   │   └── handlers/
│   │       ├── player-events.handler.ts
│   │       ├── transaction-events.handler.ts
│   │       ├── bonus-events.handler.ts
│   │       └── rg-events.handler.ts
│   ├── audit/
│   │   └── audit.service.ts
│   └── health/
│       └── health.module.ts
├── test/
├── Dockerfile
└── package.json
```

### 2.2 Main Application

```typescript
// src/main.ts
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    rawBody: true,
  });

  const config = app.get(ConfigService);

  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }));

  app.useWebSocketAdapter(new IoAdapter(app));

  app.enableCors({
    origin: config.get('CORS_ORIGINS')?.split(',') || ['https://nexusgames.io'],
    credentials: true,
  });

  await app.listen(config.get('PORT') || 8000);
}
bootstrap();
```

### 2.3 WebSocket Gateway with Consent

```typescript
// src/notifications/notifications.gateway.ts
import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger, UseGuards } from '@nestjs/common';
import { WsJwtGuard } from '@common/guards/ws-jwt.guard';
import { NotificationsService } from './notifications.service';
import { ConsentService } from '../consent/consent.service';
import { QuietHoursService } from '../quiet-hours/quiet-hours.service';
import { AuditService } from '../audit/audit.service';

@WebSocketGateway({
  cors: {
    origin: process.env.CORS_ORIGINS?.split(',') || ['https://nexusgames.io'],
    credentials: true,
  },
  transports: ['websocket'],
  namespace: '/notifications',
})
export class NotificationsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(NotificationsGateway.name);
  private connectedClients = new Map<string, Set<string>>();

  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly consentService: ConsentService,
    private readonly quietHoursService: QuietHoursService,
    private readonly auditService: AuditService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const token = client.handshake.auth?.token;
      const user = await this.notificationsService.validateToken(token);

      client.data.userId = user.sub;
      client.data.tenantId = user.tenantId;

      // Join player-specific room
      client.join(`player:${user.sub}`);
      client.join(`tenant:${user.tenantId}`);

      // Track connected clients
      if (!this.connectedClients.has(user.sub)) {
        this.connectedClients.set(user.sub, new Set());
      }
      this.connectedClients.get(user.sub).add(client.id);

      // Audit log
      await this.auditService.log({
        action: 'websocket_connected',
        actorId: user.sub,
        actorType: 'player',
        resourceType: 'notification_channel',
      });

      // Send unread notifications
      const unread = await this.notificationsService.getUnread(user.sub);
      client.emit('unread_notifications', unread);

      this.logger.log(`Client connected: ${user.sub}`);
    } catch (error) {
      this.logger.error(`Connection rejected: ${error.message}`);
      client.disconnect();
    }
  }

  async handleDisconnect(client: Socket) {
    const userId = client.data?.userId;
    if (userId) {
      this.connectedClients.get(userId)?.delete(client.id);
      if (this.connectedClients.get(userId)?.size === 0) {
        this.connectedClients.delete(userId);
      }
    }
  }

  /**
   * Send notification with consent and quiet hours checks
   */
  async sendToPlayer(
    playerId: string,
    notification: any,
    options: { checkConsent?: boolean; category?: string } = {},
  ) {
    // Check marketing consent for promotional notifications
    if (options.checkConsent && options.category === 'marketing') {
      const hasConsent = await this.consentService.hasMarketingConsent(playerId);
      if (!hasConsent) {
        this.logger.debug(`Skipping marketing notification for ${playerId}: no consent`);
        return { sent: false, reason: 'no_consent' };
      }
    }

    // Check quiet hours (00:00 - 08:00 player local time)
    const isQuietHours = await this.quietHoursService.isQuietHours(playerId);
    if (isQuietHours && notification.priority !== 'critical') {
      // Queue for later delivery
      await this.notificationsService.queueForDelivery(playerId, notification);
      return { sent: false, reason: 'quiet_hours', queued: true };
    }

    // Send via WebSocket
    this.server.to(`player:${playerId}`).emit('notification', notification);

    // Audit log
    await this.auditService.log({
      action: 'notification_sent',
      actorType: 'system',
      resourceId: playerId,
      resourceType: 'player',
      details: { type: notification.type, category: options.category },
    });

    return { sent: true };
  }

  @SubscribeMessage('mark_read')
  async handleMarkRead(client: Socket, notificationId: string) {
    await this.notificationsService.markAsRead(client.data.userId, notificationId);
    return { success: true };
  }
}
```

### 2.4 Consent Service

```typescript
// src/consent/consent.service.ts
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MarketingConsent } from './entities/marketing-consent.entity';

@Injectable()
export class ConsentService {
  private readonly logger = new Logger(ConsentService.name);

  constructor(
    @InjectRepository(MarketingConsent)
    private readonly consentRepo: Repository<MarketingConsent>,
  ) {}

  async hasMarketingConsent(playerId: string): Promise<boolean> {
    const consent = await this.consentRepo.findOne({
      where: { playerId, type: 'marketing' },
      order: { createdAt: 'DESC' },
    });
    return consent?.consented === true;
  }

  async recordConsent(
    playerId: string,
    type: 'marketing' | 'transactional' | 'rg_communications',
    consented: boolean,
    ipAddress: string,
  ): Promise<MarketingConsent> {
    const consent = this.consentRepo.create({
      playerId,
      type,
      consented,
      ipAddress,
      consentedAt: consented ? new Date() : null,
      withdrawnAt: !consented ? new Date() : null,
    });
    return this.consentRepo.save(consent);
  }

  async getConsentHistory(playerId: string): Promise<MarketingConsent[]> {
    return this.consentRepo.find({
      where: { playerId },
      order: { createdAt: 'DESC' },
    });
  }
}
```

### 2.5 Quiet Hours Service (GLI-19 Compliance)

```typescript
// src/quiet-hours/quiet-hours.service.ts
import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

@Injectable()
export class QuietHoursService {
  private readonly logger = new Logger(QuietHoursService.name);

  // Default quiet hours: 00:00 - 08:00 (configurable per jurisdiction)
  private readonly defaultQuietHours = { start: 0, end: 8 };

  constructor(private readonly httpService: HttpService) {}

  async isQuietHours(playerId: string): Promise<boolean> {
    try {
      // Fetch player timezone from player-service
      const response = await firstValueFrom(
        this.httpService.get(`/internal/players/${playerId}/timezone`),
      );
      const timezone = response.data?.timezone || 'UTC';

      // Get current hour in player's timezone
      const playerTime = new Date().toLocaleString('en-US', { timeZone: timezone });
      const playerHour = new Date(playerTime).getHours();

      // Check if within quiet hours
      const { start, end } = this.defaultQuietHours;
      return playerHour >= start && playerHour < end;
    } catch (error) {
      this.logger.error(`Failed to check quiet hours: ${error.message}`);
      return false; // Default to allowing notifications on error
    }
  }
}
```

### 2.6 Responsible Gaming Messaging

```typescript
// src/responsible-gaming/rg-messaging.service.ts
import { Injectable, Logger } from '@nestjs/common';
import { NotificationsGateway } from '../notifications/notifications.gateway';

export enum RGMessageType {
  SESSION_REMINDER = 'session_reminder',
  DEPOSIT_LIMIT_WARNING = 'deposit_limit_warning',
  LOSS_LIMIT_WARNING = 'loss_limit_warning',
  COOLING_OFF_REMINDER = 'cooling_off_reminder',
  SELF_EXCLUSION_NOTICE = 'self_exclusion_notice',
  BREAK_SUGGESTION = 'break_suggestion',
}

@Injectable()
export class RGMessagingService {
  private readonly logger = new Logger(RGMessagingService.name);

  // GLI-19 mandated messages
  private readonly rgMessages: Record<RGMessageType, string> = {
    [RGMessageType.SESSION_REMINDER]:
      'You have been playing for {duration}. Remember to take regular breaks.',
    [RGMessageType.DEPOSIT_LIMIT_WARNING]:
      'You have used {percentage}% of your {period} deposit limit ({amount}/{limit}).',
    [RGMessageType.LOSS_LIMIT_WARNING]:
      'You have reached {percentage}% of your {period} loss limit.',
    [RGMessageType.COOLING_OFF_REMINDER]:
      'Your cooling-off period ends on {date}. You can return to play after this date.',
    [RGMessageType.SELF_EXCLUSION_NOTICE]:
      'Your self-exclusion period is active until {date}. If you need support, contact {helpline}.',
    [RGMessageType.BREAK_SUGGESTION]:
      'Consider taking a break. Gambling should be fun, not stressful.',
  };

  constructor(private readonly notificationsGateway: NotificationsGateway) {}

  async sendRGMessage(
    playerId: string,
    type: RGMessageType,
    params: Record<string, string>,
  ): Promise<void> {
    let message = this.rgMessages[type];

    // Replace placeholders
    for (const [key, value] of Object.entries(params)) {
      message = message.replace(`{${key}}`, value);
    }

    await this.notificationsGateway.sendToPlayer(
      playerId,
      {
        type: 'responsible_gaming',
        subType: type,
        message,
        priority: type === RGMessageType.SELF_EXCLUSION_NOTICE ? 'critical' : 'high',
        timestamp: new Date().toISOString(),
      },
      { checkConsent: false }, // RG messages don't require marketing consent
    );

    this.logger.log(`Sent RG message ${type} to player ${playerId}`);
  }
}
```

### 2.7 Kafka Event Handlers

```typescript
// src/kafka/handlers/rg-events.handler.ts
import { Injectable, Logger } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';
import { RGMessagingService, RGMessageType } from '../../responsible-gaming/rg-messaging.service';

@Injectable()
export class RGEventsHandler {
  private readonly logger = new Logger(RGEventsHandler.name);

  constructor(private readonly rgMessaging: RGMessagingService) {}

  @EventPattern('player.session.duration_warning')
  async handleSessionDurationWarning(@Payload() event: any) {
    await this.rgMessaging.sendRGMessage(
      event.playerId,
      RGMessageType.SESSION_REMINDER,
      { duration: event.duration },
    );
  }

  @EventPattern('player.limit.threshold_reached')
  async handleLimitThreshold(@Payload() event: any) {
    const type = event.limitType === 'deposit'
      ? RGMessageType.DEPOSIT_LIMIT_WARNING
      : RGMessageType.LOSS_LIMIT_WARNING;

    await this.rgMessaging.sendRGMessage(event.playerId, type, {
      percentage: event.percentage.toString(),
      period: event.period,
      amount: event.currentAmount,
      limit: event.limitAmount,
    });
  }

  @EventPattern('player.self_exclusion.activated')
  async handleSelfExclusion(@Payload() event: any) {
    await this.rgMessaging.sendRGMessage(
      event.playerId,
      RGMessageType.SELF_EXCLUSION_NOTICE,
      {
        date: event.excludedUntil,
        helpline: event.jurisdiction === 'UK' ? '0800 8020 133' : 'support@nexusgames.io',
      },
    );
  }
}
```

### 2.8 Dockerfile

```dockerfile
# agents/notification-gateway/Dockerfile
FROM node:20-alpine AS builder

WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production=false

COPY . .
RUN npm run build

FROM node:20-alpine

WORKDIR /app
RUN addgroup -g 1000 nodeapp && adduser -u 1000 -G nodeapp -s /bin/sh -D nodeapp

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package*.json ./

USER nodeapp
EXPOSE 8000

CMD ["node", "dist/main.js"]
```

---

## 3. Analytics Platform (Python/FastAPI)

### 3.1 Architecture Overview

```
agents/analytics-platform-py/
├── app/
│   ├── main.py
│   ├── config.py
│   ├── api/
│   │   ├── __init__.py
│   │   ├── deps.py              # Dependencies (auth, db sessions)
│   │   └── v1/
│   │       ├── __init__.py
│   │       ├── analytics.py     # Analytics endpoints
│   │       ├── dashboards.py    # Dashboard endpoints
│   │       └── reports.py       # Report endpoints
│   ├── api/graphql/
│   │   ├── __init__.py
│   │   ├── schema.py
│   │   └── resolvers/
│   ├── core/
│   │   ├── security.py          # JWT validation
│   │   ├── exceptions.py
│   │   ├── middleware.py        # Tenant, audit middleware
│   │   └── pii_filter.py        # PII redaction
│   ├── services/
│   │   ├── analytics_service.py
│   │   ├── report_service.py
│   │   ├── dashboard_service.py
│   │   └── sar_service.py       # Suspicious Activity Reports
│   ├── models/
│   │   ├── __init__.py
│   │   ├── analytics.py
│   │   └── report.py
│   ├── db/
│   │   ├── session.py
│   │   └── repositories/
│   └── audit/
│       └── logger.py
├── tests/
├── Dockerfile
├── requirements.txt
└── pyproject.toml
```

### 3.2 Main Application

```python
# app/main.py
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from strawberry.fastapi import GraphQLRouter

from app.config import settings
from app.api.v1 import api_router
from app.api.graphql.schema import schema
from app.core.middleware import TenantMiddleware, AuditMiddleware
from app.db.session import init_db, close_db

@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    yield
    await close_db()

app = FastAPI(
    title="Analytics Platform",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/api/v1/docs" if settings.ENVIRONMENT != "production" else None,
)

# Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(TenantMiddleware)
app.add_middleware(AuditMiddleware)

# REST API
app.include_router(api_router, prefix="/api/v1")

# GraphQL
graphql_app = GraphQLRouter(schema)
app.include_router(graphql_app, prefix="/graphql")

@app.get("/api/v1/health")
async def health_check():
    return {"status": "healthy", "service": "analytics-platform"}
```

### 3.3 PII Filter (GDPR Compliance)

```python
# app/core/pii_filter.py
import re
import hashlib
from typing import Any, Dict, List
from functools import lru_cache

class PIIFilter:
    """Filter PII from analytics responses per GDPR requirements."""

    PII_FIELDS = {
        'email', 'phone', 'address', 'ip_address', 'ip',
        'first_name', 'last_name', 'full_name', 'name',
        'date_of_birth', 'dob', 'ssn', 'national_id',
        'bank_account', 'card_number', 'cvv',
    }

    # Regex patterns for PII detection
    EMAIL_PATTERN = re.compile(r'[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}')
    IP_PATTERN = re.compile(r'\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b')
    PHONE_PATTERN = re.compile(r'\+?[\d\s\-\(\)]{10,}')

    def __init__(self, salt: str):
        self.salt = salt

    def filter_response(self, data: Any) -> Any:
        """Recursively filter PII from response data."""
        if isinstance(data, dict):
            return {k: self._filter_value(k, v) for k, v in data.items()}
        elif isinstance(data, list):
            return [self.filter_response(item) for item in data]
        return data

    def _filter_value(self, key: str, value: Any) -> Any:
        key_lower = key.lower()

        # Known PII fields
        if key_lower in self.PII_FIELDS:
            return self._redact(value)

        # Nested structures
        if isinstance(value, (dict, list)):
            return self.filter_response(value)

        # String content scanning
        if isinstance(value, str):
            return self._scan_and_redact(value)

        return value

    def _redact(self, value: Any) -> str:
        """Replace PII with pseudonymous hash."""
        if value is None:
            return None
        str_value = str(value)
        h = hashlib.sha256(f"{str_value}{self.salt}".encode())
        return f"[REDACTED:{h.hexdigest()[:8]}]"

    def _scan_and_redact(self, text: str) -> str:
        """Scan text for PII patterns and redact."""
        text = self.EMAIL_PATTERN.sub('[REDACTED:email]', text)
        text = self.IP_PATTERN.sub('[REDACTED:ip]', text)
        text = self.PHONE_PATTERN.sub('[REDACTED:phone]', text)
        return text

# Usage in middleware
pii_filter = PIIFilter(salt=settings.PII_SALT)
```

### 3.4 Audit Middleware

```python
# app/core/middleware.py
import time
import json
import uuid
from typing import Callable
from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware

from app.audit.logger import AuditLogger

class AuditMiddleware(BaseHTTPMiddleware):
    """Log all data access for compliance audit trail."""

    def __init__(self, app, audit_logger: AuditLogger = None):
        super().__init__(app)
        self.audit_logger = audit_logger or AuditLogger()

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        request_id = str(uuid.uuid4())
        start_time = time.time()

        # Extract user from JWT
        user_id = getattr(request.state, 'user_id', 'anonymous')
        tenant_id = getattr(request.state, 'tenant_id', None)

        response = await call_next(request)

        duration = time.time() - start_time

        # Log data access
        await self.audit_logger.log({
            'request_id': request_id,
            'action': 'api_access',
            'actor_id': user_id,
            'actor_type': 'admin' if '/admin/' in request.url.path else 'system',
            'resource_type': self._extract_resource(request.url.path),
            'method': request.method,
            'path': request.url.path,
            'query_params': str(request.query_params),
            'status_code': response.status_code,
            'duration_ms': int(duration * 1000),
            'tenant_id': tenant_id,
            'ip_address': request.client.host,
            'user_agent': request.headers.get('user-agent'),
        })

        return response

    def _extract_resource(self, path: str) -> str:
        parts = path.strip('/').split('/')
        if len(parts) >= 3:
            return parts[2]  # /api/v1/{resource}
        return 'unknown'
```

### 3.5 SAR Report Service (AML Compliance)

```python
# app/services/sar_service.py
from datetime import datetime, timedelta
from typing import List, Optional
import pandas as pd

from app.db.repositories.transaction_repo import TransactionRepository
from app.db.repositories.player_repo import PlayerRepository
from app.models.report import SARReport, SARStatus

class SARService:
    """Generate Suspicious Activity Reports for AML compliance."""

    def __init__(
        self,
        transaction_repo: TransactionRepository,
        player_repo: PlayerRepository,
    ):
        self.transaction_repo = transaction_repo
        self.player_repo = player_repo

    async def generate_sar(
        self,
        player_id: str,
        alert_id: str,
        reason: str,
        analyst_id: str,
    ) -> SARReport:
        """Generate SAR for regulatory submission."""

        # Fetch player data
        player = await self.player_repo.get_with_kyc(player_id)

        # Fetch transaction history (last 90 days)
        transactions = await self.transaction_repo.get_by_player(
            player_id,
            start_date=datetime.utcnow() - timedelta(days=90),
        )

        # Build SAR content
        sar = SARReport(
            player_id=player_id,
            alert_id=alert_id,
            status=SARStatus.DRAFT,
            reason=reason,
            analyst_id=analyst_id,

            # Player identification
            player_name=f"{player.first_name} {player.last_name}",
            player_dob=player.date_of_birth,
            player_address=player.address,
            player_nationality=player.nationality,
            kyc_status=player.kyc_status,
            kyc_verified_at=player.kyc_verified_at,

            # Transaction summary
            transaction_count=len(transactions),
            total_deposits=sum(t.amount for t in transactions if t.type == 'deposit'),
            total_withdrawals=sum(t.amount for t in transactions if t.type == 'withdrawal'),
            transaction_details=[
                {
                    'id': t.id,
                    'type': t.type,
                    'amount': float(t.amount),
                    'currency': t.currency,
                    'method': t.payment_method,
                    'timestamp': t.created_at.isoformat(),
                }
                for t in transactions
            ],

            # Timestamps
            created_at=datetime.utcnow(),
        )

        return await self.sar_repo.create(sar)

    async def submit_sar(self, sar_id: str, reviewer_id: str) -> SARReport:
        """Mark SAR as submitted to regulator."""
        sar = await self.sar_repo.get(sar_id)
        sar.status = SARStatus.SUBMITTED
        sar.submitted_at = datetime.utcnow()
        sar.submitted_by = reviewer_id
        return await self.sar_repo.update(sar)
```

### 3.6 Dockerfile

```dockerfile
# agents/analytics-platform-py/Dockerfile
FROM python:3.12-slim AS builder

WORKDIR /app
RUN pip install --no-cache-dir poetry

COPY pyproject.toml poetry.lock ./
RUN poetry config virtualenvs.create false && \
    poetry install --no-dev --no-interaction --no-ansi

COPY . .

FROM python:3.12-slim

WORKDIR /app
RUN useradd -m -u 1000 appuser

COPY --from=builder /usr/local/lib/python3.12/site-packages /usr/local/lib/python3.12/site-packages
COPY --from=builder /app .

USER appuser
EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

---

## 4. Compliance Engine (NestJS)

### 4.1 Architecture Overview

```
agents/compliance-engine/
├── src/
│   ├── main.ts
│   ├── app.module.ts
│   ├── config/
│   │   ├── configuration.ts
│   │   └── jurisdictions.ts     # Per-jurisdiction rules
│   ├── common/
│   │   ├── guards/
│   │   ├── decorators/
│   │   └── interceptors/
│   ├── kyc/
│   │   ├── kyc.module.ts
│   │   ├── kyc.service.ts
│   │   ├── kyc.controller.ts
│   │   ├── providers/
│   │   │   ├── provider.interface.ts
│   │   │   ├── onfido.provider.ts
│   │   │   ├── jumio.provider.ts
│   │   │   └── sumsub.provider.ts
│   │   ├── dto/
│   │   └── entities/
│   │       └── kyc-verification.entity.ts
│   ├── aml/
│   │   ├── aml.module.ts
│   │   ├── aml.service.ts
│   │   ├── aml.controller.ts
│   │   ├── rules/
│   │   │   ├── rule-engine.ts
│   │   │   ├── velocity.rules.ts
│   │   │   ├── pattern.rules.ts
│   │   │   └── threshold.rules.ts
│   │   ├── screening/
│   │   │   ├── pep-screening.service.ts    # PEP checks
│   │   │   ├── sanctions-screening.service.ts
│   │   │   └── providers/
│   │   │       ├── world-check.provider.ts
│   │   │       ├── dow-jones.provider.ts
│   │   │       └── complyadvantage.provider.ts
│   │   ├── sof/
│   │   │   └── source-of-funds.service.ts
│   │   ├── dto/
│   │   └── entities/
│   │       ├── aml-alert.entity.ts
│   │       └── screening-result.entity.ts
│   ├── responsible-gaming/
│   │   ├── rg.module.ts
│   │   ├── rg.service.ts
│   │   ├── rg.controller.ts
│   │   ├── gamstop/
│   │   │   └── gamstop.service.ts
│   │   ├── limits/
│   │   │   └── limits.service.ts
│   │   ├── dto/
│   │   └── entities/
│   │       ├── player-limit.entity.ts
│   │       └── self-exclusion.entity.ts
│   ├── fraud/
│   │   ├── fraud.module.ts
│   │   ├── fraud.service.ts
│   │   ├── detectors/
│   │   │   ├── velocity-detector.ts
│   │   │   ├── device-fingerprint.ts
│   │   │   └── bonus-abuse.ts
│   │   └── entities/
│   ├── audit/
│   │   ├── audit.module.ts
│   │   └── audit.service.ts
│   ├── kafka/
│   │   ├── kafka.module.ts
│   │   └── handlers/
│   │       ├── player-events.handler.ts
│   │       ├── transaction-events.handler.ts
│   │       └── gaming-events.handler.ts
│   ├── reporting/
│   │   ├── reporting.module.ts
│   │   └── generators/
│   │       ├── sar-generator.ts
│   │       ├── str-generator.ts
│   │       └── regulatory-report.ts
│   └── health/
│       └── health.module.ts
├── test/
├── Dockerfile
└── package.json
```

### 4.2 AML Rule Engine

```typescript
// src/aml/rules/rule-engine.ts
import { Injectable, Logger } from '@nestjs/common';
import { VelocityRules } from './velocity.rules';
import { PatternRules } from './pattern.rules';
import { ThresholdRules } from './threshold.rules';

export interface TransactionContext {
  playerId: string;
  tenantId: string;
  jurisdiction: string;
  transaction: {
    id: string;
    type: 'deposit' | 'withdrawal';
    amount: number;
    currency: string;
    method: string;
    timestamp: Date;
  };
  player: {
    kycStatus: string;
    accountAge: number;
    totalDeposits: number;
    totalWithdrawals: number;
    riskScore: number;
  };
  history: {
    last24h: number;
    last7d: number;
    last30d: number;
  };
}

export interface RuleResult {
  ruleId: string;
  ruleName: string;
  triggered: boolean;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  score: number;
  reason: string;
  details: Record<string, any>;
}

@Injectable()
export class AmlRuleEngine {
  private readonly logger = new Logger(AmlRuleEngine.name);

  constructor(
    private readonly velocityRules: VelocityRules,
    private readonly patternRules: PatternRules,
    private readonly thresholdRules: ThresholdRules,
  ) {}

  async evaluate(ctx: TransactionContext): Promise<RuleResult[]> {
    this.logger.debug(`Evaluating AML rules for player ${ctx.playerId}`);

    const [velocityResults, patternResults, thresholdResults] = await Promise.all([
      this.velocityRules.evaluate(ctx),
      this.patternRules.evaluate(ctx),
      this.thresholdRules.evaluate(ctx),
    ]);

    const results = [...velocityResults, ...patternResults, ...thresholdResults];
    const triggeredRules = results.filter(r => r.triggered);

    if (triggeredRules.length > 0) {
      this.logger.warn(
        `AML rules triggered for player ${ctx.playerId}: ${triggeredRules.map(r => r.ruleId).join(', ')}`,
      );
    }

    return results;
  }

  calculateRiskScore(results: RuleResult[]): number {
    const triggeredResults = results.filter(r => r.triggered);
    if (triggeredResults.length === 0) return 0;

    const totalScore = triggeredResults.reduce((sum, r) => sum + r.score, 0);
    return Math.min(totalScore, 100);
  }
}
```

### 4.3 PEP/Sanctions Screening

```typescript
// src/aml/screening/pep-screening.service.ts
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WorldCheckProvider } from './providers/world-check.provider';
import { ComplyAdvantageProvider } from './providers/complyadvantage.provider';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ScreeningResult, ScreeningType, ScreeningStatus } from '../entities/screening-result.entity';
import { AuditService } from '../../audit/audit.service';

export interface ScreeningMatch {
  matchId: string;
  matchScore: number;
  matchedName: string;
  categories: string[];
  sources: string[];
  countries: string[];
  details: Record<string, any>;
}

@Injectable()
export class PEPScreeningService {
  private readonly logger = new Logger(PEPScreeningService.name);

  constructor(
    @InjectRepository(ScreeningResult)
    private readonly screeningRepo: Repository<ScreeningResult>,
    private readonly worldCheck: WorldCheckProvider,
    private readonly complyAdvantage: ComplyAdvantageProvider,
    private readonly auditService: AuditService,
    private readonly config: ConfigService,
  ) {}

  async screenPlayer(
    playerId: string,
    playerData: {
      firstName: string;
      lastName: string;
      dateOfBirth: Date;
      nationality: string;
      address?: string;
    },
  ): Promise<ScreeningResult> {
    this.logger.log(`Initiating PEP/Sanctions screening for player ${playerId}`);

    // Check both providers
    const [worldCheckMatches, complyAdvantageMatches] = await Promise.all([
      this.worldCheck.screen(playerData),
      this.complyAdvantage.screen(playerData),
    ]);

    // Merge and deduplicate matches
    const allMatches = this.mergeMatches(worldCheckMatches, complyAdvantageMatches);
    const highestScore = allMatches.length > 0
      ? Math.max(...allMatches.map(m => m.matchScore))
      : 0;

    // Determine status based on matches
    let status: ScreeningStatus;
    if (allMatches.length === 0) {
      status = ScreeningStatus.CLEAR;
    } else if (highestScore >= 90) {
      status = ScreeningStatus.CONFIRMED_MATCH;
    } else if (highestScore >= 70) {
      status = ScreeningStatus.POTENTIAL_MATCH;
    } else {
      status = ScreeningStatus.FALSE_POSITIVE;
    }

    // Save result
    const result = this.screeningRepo.create({
      playerId,
      type: ScreeningType.PEP_SANCTIONS,
      status,
      matchCount: allMatches.length,
      highestMatchScore: highestScore,
      matches: allMatches,
      screenedAt: new Date(),
      providers: ['world-check', 'comply-advantage'],
    });

    await this.screeningRepo.save(result);

    // Audit log
    await this.auditService.log({
      action: 'pep_sanctions_screening',
      actorType: 'system',
      resourceId: playerId,
      resourceType: 'player',
      details: {
        status,
        matchCount: allMatches.length,
        highestScore,
      },
    });

    return result;
  }

  private mergeMatches(
    worldCheckMatches: ScreeningMatch[],
    complyAdvantageMatches: ScreeningMatch[],
  ): ScreeningMatch[] {
    const seen = new Set<string>();
    const merged: ScreeningMatch[] = [];

    for (const match of [...worldCheckMatches, ...complyAdvantageMatches]) {
      const key = `${match.matchedName.toLowerCase()}-${match.categories.sort().join(',')}`;
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(match);
      }
    }

    return merged.sort((a, b) => b.matchScore - a.matchScore);
  }
}
```

### 4.4 Source of Funds Verification

```typescript
// src/aml/sof/source-of-funds.service.ts
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

export enum SOFStatus {
  NOT_REQUIRED = 'not_required',
  PENDING = 'pending',
  UNDER_REVIEW = 'under_review',
  VERIFIED = 'verified',
  REJECTED = 'rejected',
}

export enum SOFSource {
  EMPLOYMENT = 'employment',
  BUSINESS = 'business',
  INHERITANCE = 'inheritance',
  INVESTMENTS = 'investments',
  PROPERTY_SALE = 'property_sale',
  LOTTERY = 'lottery',
  OTHER = 'other',
}

@Injectable()
export class SourceOfFundsService {
  private readonly logger = new Logger(SourceOfFundsService.name);

  // EU AMLD thresholds (per jurisdiction)
  private readonly thresholds: Record<string, number> = {
    UK: 2000,      // GBP
    MT: 2000,      // EUR (MGA)
    GI: 2000,      // GBP (Gibraltar)
    DEFAULT: 2000,
  };

  constructor(
    @InjectRepository(SOFVerification)
    private readonly sofRepo: Repository<SOFVerification>,
    private readonly auditService: AuditService,
  ) {}

  async checkSOFRequired(
    playerId: string,
    jurisdiction: string,
    totalDeposits: number,
    currency: string,
  ): Promise<boolean> {
    const threshold = this.thresholds[jurisdiction] || this.thresholds.DEFAULT;

    // Convert to base currency if needed
    const depositsInBase = await this.convertToBaseCurrency(totalDeposits, currency);

    return depositsInBase >= threshold;
  }

  async requestSOFVerification(
    playerId: string,
    reason: string,
  ): Promise<SOFVerification> {
    const verification = this.sofRepo.create({
      playerId,
      status: SOFStatus.PENDING,
      requestedAt: new Date(),
      reason,
    });

    await this.sofRepo.save(verification);

    // Audit log
    await this.auditService.log({
      action: 'sof_verification_requested',
      actorType: 'system',
      resourceId: playerId,
      resourceType: 'player',
      details: { reason },
    });

    return verification;
  }

  async submitSOFDocuments(
    verificationId: string,
    documents: {
      source: SOFSource;
      documentType: string;
      documentUrl: string;
      description?: string;
    }[],
  ): Promise<SOFVerification> {
    const verification = await this.sofRepo.findOne({ where: { id: verificationId } });

    verification.status = SOFStatus.UNDER_REVIEW;
    verification.declaredSource = documents[0].source;
    verification.documents = documents;
    verification.submittedAt = new Date();

    return this.sofRepo.save(verification);
  }

  async reviewSOF(
    verificationId: string,
    reviewerId: string,
    approved: boolean,
    notes: string,
  ): Promise<SOFVerification> {
    const verification = await this.sofRepo.findOne({ where: { id: verificationId } });

    verification.status = approved ? SOFStatus.VERIFIED : SOFStatus.REJECTED;
    verification.reviewedBy = reviewerId;
    verification.reviewedAt = new Date();
    verification.reviewNotes = notes;

    await this.sofRepo.save(verification);

    // Audit log
    await this.auditService.log({
      action: approved ? 'sof_verification_approved' : 'sof_verification_rejected',
      actorId: reviewerId,
      actorType: 'admin',
      resourceId: verification.playerId,
      resourceType: 'player',
      details: { verificationId, notes },
    });

    return verification;
  }
}
```

### 4.5 Gamstop Integration (UK)

```typescript
// src/responsible-gaming/gamstop/gamstop.service.ts
import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { AuditService } from '../../audit/audit.service';

export interface GamstopCheckResult {
  isExcluded: boolean;
  exclusionEndDate?: Date;
  checkTimestamp: Date;
  referenceId: string;
}

@Injectable()
export class GamstopService {
  private readonly logger = new Logger(GamstopService.name);
  private readonly apiUrl: string;
  private readonly apiKey: string;

  constructor(
    private readonly httpService: HttpService,
    private readonly config: ConfigService,
    private readonly auditService: AuditService,
  ) {
    this.apiUrl = this.config.get('GAMSTOP_API_URL');
    this.apiKey = this.config.get('GAMSTOP_API_KEY');
  }

  /**
   * Check if player is registered with Gamstop self-exclusion scheme
   * Required for UK licensed operators (UKGC LCCP 3.5.3)
   */
  async checkExclusion(
    playerId: string,
    playerData: {
      firstName: string;
      lastName: string;
      dateOfBirth: Date;
      postcode: string;
      email: string;
    },
  ): Promise<GamstopCheckResult> {
    this.logger.log(`Checking Gamstop exclusion for player ${playerId}`);

    try {
      const response = await firstValueFrom(
        this.httpService.post(
          `${this.apiUrl}/exclusion-check`,
          {
            first_name: playerData.firstName,
            last_name: playerData.lastName,
            date_of_birth: playerData.dateOfBirth.toISOString().split('T')[0],
            postcode: playerData.postcode,
            email: playerData.email,
          },
          {
            headers: {
              'Authorization': `Bearer ${this.apiKey}`,
              'Content-Type': 'application/json',
            },
          },
        ),
      );

      const result: GamstopCheckResult = {
        isExcluded: response.data.excluded === true,
        exclusionEndDate: response.data.exclusion_end_date
          ? new Date(response.data.exclusion_end_date)
          : undefined,
        checkTimestamp: new Date(),
        referenceId: response.data.reference_id,
      };

      // Audit log
      await this.auditService.log({
        action: 'gamstop_check',
        actorType: 'system',
        resourceId: playerId,
        resourceType: 'player',
        details: {
          isExcluded: result.isExcluded,
          referenceId: result.referenceId,
        },
      });

      if (result.isExcluded) {
        this.logger.warn(`Player ${playerId} is Gamstop excluded until ${result.exclusionEndDate}`);
      }

      return result;
    } catch (error) {
      this.logger.error(`Gamstop check failed for player ${playerId}: ${error.message}`);

      // Fail closed - treat API errors as potential exclusion
      // UKGC requires blocking access if check cannot be completed
      throw new Error('Unable to verify Gamstop status. Registration blocked.');
    }
  }

  /**
   * Periodic re-check for existing players (UKGC requirement)
   */
  async periodicRecheck(playerId: string, playerData: any): Promise<GamstopCheckResult> {
    return this.checkExclusion(playerId, playerData);
  }
}
```

### 4.6 Jurisdiction-Specific Rules

```typescript
// src/config/jurisdictions.ts
export interface JurisdictionConfig {
  code: string;
  name: string;
  regulator: string;
  aml: {
    reportingThreshold: number;
    currency: string;
    sofThreshold: number;
    pepScreeningRequired: boolean;
    sanctionsScreeningRequired: boolean;
  };
  responsibleGaming: {
    gamstopRequired: boolean;
    realityChecksInterval: number; // minutes
    sessionTimeReminders: boolean;
    depositLimitsRequired: boolean;
    lossLimitsRequired: boolean;
    coolingOffMinHours: number;
    selfExclusionMinDays: number;
  };
  kyc: {
    verificationRequired: boolean;
    verificationDeadlineDays: number;
    documentsRequired: string[];
    ageVerificationRequired: boolean;
  };
}

export const jurisdictions: Record<string, JurisdictionConfig> = {
  UK: {
    code: 'UK',
    name: 'United Kingdom',
    regulator: 'UKGC',
    aml: {
      reportingThreshold: 2000,
      currency: 'GBP',
      sofThreshold: 2000,
      pepScreeningRequired: true,
      sanctionsScreeningRequired: true,
    },
    responsibleGaming: {
      gamstopRequired: true,
      realityChecksInterval: 60,
      sessionTimeReminders: true,
      depositLimitsRequired: true,
      lossLimitsRequired: true,
      coolingOffMinHours: 24,
      selfExclusionMinDays: 180, // 6 months minimum
    },
    kyc: {
      verificationRequired: true,
      verificationDeadlineDays: 72, // Must verify within 72 hours
      documentsRequired: ['id', 'address_proof'],
      ageVerificationRequired: true,
    },
  },
  MT: {
    code: 'MT',
    name: 'Malta',
    regulator: 'MGA',
    aml: {
      reportingThreshold: 2000,
      currency: 'EUR',
      sofThreshold: 2000,
      pepScreeningRequired: true,
      sanctionsScreeningRequired: true,
    },
    responsibleGaming: {
      gamstopRequired: false,
      realityChecksInterval: 60,
      sessionTimeReminders: true,
      depositLimitsRequired: true,
      lossLimitsRequired: true,
      coolingOffMinHours: 24,
      selfExclusionMinDays: 90,
    },
    kyc: {
      verificationRequired: true,
      verificationDeadlineDays: 30,
      documentsRequired: ['id', 'address_proof'],
      ageVerificationRequired: true,
    },
  },
  // Add more jurisdictions as needed
};
```

### 4.7 Dockerfile

```dockerfile
# agents/compliance-engine/Dockerfile
FROM node:20-alpine AS builder

WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production=false

COPY . .
RUN npm run build

FROM node:20-alpine

WORKDIR /app
RUN addgroup -g 1000 nodeapp && adduser -u 1000 -G nodeapp -s /bin/sh -D nodeapp

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package*.json ./

USER nodeapp
EXPOSE 8000

CMD ["node", "dist/main.js"]
```

---

## 5. Industry Standards Compliance Matrix

### 5.1 UKGC LCCP Compliance

| Requirement | Service | Implementation |
|-------------|---------|----------------|
| LCCP 3.5.3 Gamstop | Compliance Engine | `GamstopService.checkExclusion()` |
| LCCP 5.1.1 KYC | Compliance Engine | `KycService` with multi-provider support |
| LCCP 12.1 AML | Compliance Engine | `AmlRuleEngine`, PEP/Sanctions screening |
| LCCP 17.1 Reality Checks | Notification Gateway | `RGMessagingService.SESSION_REMINDER` |

### 5.2 MGA Compliance

| Requirement | Service | Implementation |
|-------------|---------|----------------|
| Player Protection | Compliance Engine | Deposit/loss limits in `LimitsService` |
| Self-Exclusion | Compliance Engine | `rg.service.ts` with minimum periods |
| Transaction Monitoring | Compliance Engine | `AmlRuleEngine` with velocity rules |

### 5.3 GLI-19 Technical Standards

| Requirement | Service | Implementation |
|-------------|---------|----------------|
| §2.5 Session Time | Notification Gateway | Quiet hours (00:00-08:00) |
| §2.6 Activity Statements | Analytics Platform | `ReportService` with player statements |
| §3.4 Audit Trails | All Services | `AuditService` with immutable logs |

### 5.4 EU AMLD 4/5/6 Compliance

| Requirement | Service | Implementation |
|-------------|---------|----------------|
| Art. 13 CDD | Compliance Engine | `KycService` with enhanced due diligence |
| Art. 18 PEP | Compliance Engine | `PEPScreeningService` |
| Art. 33 SAR | Analytics Platform | `SARService.generateSAR()` |
| Art. 40 SOF | Compliance Engine | `SourceOfFundsService` |

### 5.5 GDPR Compliance

| Requirement | Service | Implementation |
|-------------|---------|----------------|
| Art. 5 Data Minimization | Data-Hub | `PIIFilter`, anonymization |
| Art. 17 Right to Erasure | Data-Hub | `RetentionEnforcer` |
| Art. 20 Data Portability | Data-Hub | `gdpr.export.go` |
| Art. 30 Processing Records | All Services | `AuditService` |

---

## 6. Deployment Architecture

### 6.1 Kubernetes Resources

All services use the shared `nexusgames-service` Helm chart with service-specific value overrides:

```
infrastructure/helm/
├── nexusgames-service/          # Shared chart
├── data-hub/
│   └── values.yaml              # Override for data-hub-go
├── notification-gateway/
│   └── values.yaml              # Override for notification-gateway
├── analytics-platform/
│   └── values.yaml              # Override for analytics-platform-py
└── compliance-engine/
    └── values.yaml              # Override for compliance-engine
```

### 6.2 Service Dependencies

```
┌─────────────────────────────────────────────────────────────────┐
│                         Kong Gateway                             │
└─────────────────────────────────────────────────────────────────┘
                                │
        ┌───────────────────────┼───────────────────────┐
        │                       │                       │
        ▼                       ▼                       ▼
┌───────────────┐      ┌───────────────┐      ┌───────────────┐
│ Notification  │      │   Analytics   │      │  Compliance   │
│   Gateway     │      │   Platform    │      │    Engine     │
│   (NestJS)    │      │   (Python)    │      │   (NestJS)    │
└───────────────┘      └───────────────┘      └───────────────┘
        │                       │                       │
        └───────────────────────┼───────────────────────┘
                                │
                                ▼
                    ┌───────────────────────┐
                    │       Data-Hub        │
                    │        (Go)           │
                    └───────────────────────┘
                                │
        ┌───────────────────────┼───────────────────────┐
        │                       │                       │
        ▼                       ▼                       ▼
┌───────────────┐      ┌───────────────┐      ┌───────────────┐
│    Kafka      │      │    Redis      │      │  TimescaleDB  │
└───────────────┘      └───────────────┘      └───────────────┘
```

---

## 7. Implementation Phases

### Phase 1: Data-Hub (Go)
1. Set up Go project structure
2. Implement Kafka consumer pipeline
3. Add GDPR anonymization layer
4. Implement audit logging
5. Add retention enforcement
6. Deploy with Helm

### Phase 2: Notification Gateway (NestJS)
1. Refactor to NestJS modules
2. Implement WebSocket gateway with auth
3. Add consent service
4. Implement quiet hours
5. Add RG messaging service
6. Deploy with Helm

### Phase 3: Analytics Platform (Python)
1. Set up FastAPI project
2. Implement PII filter middleware
3. Add audit middleware
4. Implement SAR report service
5. Add GraphQL endpoints
6. Deploy with Helm

### Phase 4: Compliance Engine (NestJS)
1. Refactor Express to NestJS
2. Implement AML rule engine
3. Add PEP/Sanctions screening
4. Implement Source of Funds
5. Add Gamstop integration
6. Implement jurisdiction config
7. Deploy with Helm

---

## 8. Testing Strategy

### Unit Tests
- Go: `go test ./...`
- NestJS: Jest with `@nestjs/testing`
- Python: pytest with pytest-asyncio

### Integration Tests
- Kafka event flow testing
- Database repository tests
- External API mocking (Gamstop, screening providers)

### Compliance Tests
- Automated GDPR data flow validation
- AML threshold boundary tests
- Gamstop integration verification
- Audit log completeness checks

---

## Appendix A: Glossary

| Term | Definition |
|------|------------|
| AML | Anti-Money Laundering |
| CDD | Customer Due Diligence |
| GDPR | General Data Protection Regulation |
| GLI-19 | Gaming Laboratories International Standard 19 |
| Gamstop | UK self-exclusion scheme |
| KYC | Know Your Customer |
| MGA | Malta Gaming Authority |
| PEP | Politically Exposed Person |
| RG | Responsible Gaming |
| SAR | Suspicious Activity Report |
| SOF | Source of Funds |
| UKGC | UK Gambling Commission |

---

*Document generated: 2026-01-12*
*Branch: feature/notify-data-analytics*

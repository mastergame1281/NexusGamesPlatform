# NexusGamesPlatform System Architecture

## Overview
NexusGamesPlatform is a microservices-based gaming platform deployed on Kubernetes with Kong API Gateway, PostgreSQL, Redis, and Kafka for event-driven architecture.

## Microservices

| Service | Purpose |
|---------|---------|
| **auth-service** | Authentication & authorization |
| **analytics-platform** | Event analytics & reporting |
| **bonus-engine** | Bonus/promotion management |
| **casino-engine** | Core gaming engine orchestration |
| **compliance-engine** | Regulatory compliance monitoring |
| **data-hub** | Data aggregation & pipeline |
| **gammatrix-core** | Game logic & matrix calculations |
| **money-matrix** | Financial transactions & ledger |
| **notification-gateway** | Multi-channel notifications |
| **odds-matrix** | Odds calculations & management |
| **partner-matrix** | Partner integrations |
| **white-label-engine** | White-label platform provisioning |

### Casino Engine Subservices
- **lobby-service** - Game lobby & navigation
- **session-service** - Player session management
- **game-catalog** - Game catalog & metadata
- **free-rounds** - Free spins/rounds distribution
- **content-service** - Content management
- **provider-integration** - Game provider APIs
- **aggregator-integration** - Game aggregator integration

## System Architecture Diagram

```mermaid
graph TB
    Client["Web/Mobile Client"]
    Kong["Kong API Gateway"]

    Client -->|HTTP/REST| Kong

    Kong -->|Routes| Auth["auth-service"]
    Kong -->|Routes| Casino["casino-engine"]
    Kong -->|Routes| Bonus["bonus-engine"]
    Kong -->|Routes| Analytics["analytics-platform"]
    Kong -->|Routes| Money["money-matrix"]
    Kong -->|Routes| Compliance["compliance-engine"]
    Kong -->|Routes| Partner["partner-matrix"]
    Kong -->|Routes| Odds["odds-matrix"]
    Kong -->|Routes| Notification["notification-gateway"]
    Kong -->|Routes| WhiteLabel["white-label-engine"]

    Casino -->|Game Data| Gammatrix["gammatrix-core"]
    Casino -->|Transactions| Money
    Casino -->|Bonuses| Bonus
    Casino -->|Session State| Session["session-service"]
    Casino -->|Game Info| Catalog["game-catalog"]

    Auth -->|Auth Events| Kafka["Kafka Message Queue"]
    Money -->|Transaction Events| Kafka
    Casino -->|Game Events| Kafka
    Bonus -->|Bonus Events| Kafka
    Analytics -->|Consumes Events| Kafka
    Compliance -->|Monitors Events| Kafka

    Auth -->|Credentials| PgSQL["PostgreSQL"]
    Casino -->|Game State| PgSQL
    Money -->|Ledger| PgSQL
    Bonus -->|Promotions| PgSQL
    Partner -->|Integration Data| PgSQL
    WhiteLabel -->|Tenant Config| PgSQL

    Casino -->|Cache| Redis["Redis"]
    Session -->|Sessions| Redis
    Auth -->|Tokens| Redis
    Gammatrix -->|Odds Cache| Redis

    DataHub["data-hub"] -->|Aggregates| PgSQL
    DataHub -->|Reports| Analytics
```

## Component Architecture - Casino Engine

```mermaid
graph LR
    subgraph "Casino Engine"
        CE["casino-engine<br/>Orchestrator"]
        LS["lobby-service<br/>Game Lobby"]
        SS["session-service<br/>Sessions"]
        GC["game-catalog<br/>Metadata"]
        FR["free-rounds<br/>Promotions"]
        CS["content-service<br/>CMS"]
        PI["provider-integration<br/>Game APIs"]
        AI["aggregator-integration<br/>Aggregators"]
    end

    CE -->|Orchestrates| LS
    CE -->|Manages| SS
    CE -->|Queries| GC
    CE -->|Distributes| FR
    CE -->|Delivers| CS
    CE -->|Calls| PI
    CE -->|Aggregates| AI

    PI -->|Game Provider APIs| GameProviders["3rd Party<br/>Providers"]
    AI -->|Aggregator APIs| GameAgg["Game<br/>Aggregators"]

    LS -->|Uses| SS
    LS -->|Queries| GC

    style CE fill:#4CAF50
    style LS fill:#2196F3
    style SS fill:#2196F3
    style GC fill:#2196F3
    style FR fill:#FF9800
    style CS fill:#FF9800
    style PI fill:#9C27B0
    style AI fill:#9C27B0
```

## Technology Stack

- **API Gateway**: Kong (Kubernetes Ingress)
- **Services**: NestJS (TypeScript/Node.js)
- **Databases**: PostgreSQL (primary), Redis (cache/sessions)
- **Message Queue**: Kafka (event streaming)
- **Orchestration**: Kubernetes (K8s 1.33)
- **Service Mesh**: Istio (optional, for advanced routing)
- **Secrets**: HashiCorp Vault (CSI Driver)
- **Monitoring**: Prometheus + Grafana
- **GitOps**: ArgoCD (declarative deployments)

## Data Flow

1. **Client Request** → Kong Gateway → Service Router
2. **Service Processing** → Database/Cache operations
3. **Events Published** → Kafka (async processing)
4. **Subscribers Consume** → Analytics, Compliance, Notifications
5. **Responses** → Client

## Deployment Model

- **Multi-tenant SaaS** with white-label support
- **Kubernetes native** (Helm charts for templating)
- **Auto-scaling** via HPA (Horizontal Pod Autoscaler)
- **Pod Disruption Budgets** (PDB) for high availability
- **GitOps workflow** via ArgoCD application sets

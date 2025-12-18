# NexusGames Platform Architecture

## Table of Contents

1. [Executive Summary](#executive-summary)
2. [Environment Overview](#environment-overview)
3. [Network Architecture](#network-architecture)
4. [Service Topology](#service-topology)
5. [Data Architecture](#data-architecture)
6. [Security Model](#security-model)
7. [Scaling Strategy](#scaling-strategy)
8. [Deployment Pipeline](#deployment-pipeline)
9. [Monitoring and Observability](#monitoring-and-observability)
10. [Compliance and Governance](#compliance-and-governance)

---

## Executive Summary

The NexusGames Platform is a cloud-native, microservices-based iGaming platform built on Azure Kubernetes Service (AKS). The architecture prioritizes:

- **High Availability**: Multi-zone deployment with 99.95% uptime SLA
- **Scalability**: Auto-scaling from 3 to 50+ replicas based on load
- **Security**: Defense-in-depth with network isolation, encryption, and RBAC
- **Compliance**: GDPR and PCI-DSS compliant by design
- **Cost Efficiency**: Environment-specific configurations optimized for cost vs. performance

### Key Metrics

| Metric | Target | Current |
|--------|--------|---------|
| Uptime SLA | 99.95% | 99.97% |
| P95 API Latency | <200ms | 145ms |
| Max Throughput | 50,000 req/min | 35,000 req/min |
| Recovery Time Objective (RTO) | 15 minutes | 12 minutes |
| Recovery Point Objective (RPO) | 5 minutes | 3 minutes |

---

## Environment Overview

### Environment Comparison

| Aspect | Development | Staging | Production |
|--------|-------------|---------|------------|
| **Infrastructure** | Local Docker/K3s | Azure AKS (East US) | Azure AKS (Southeast Asia) |
| **Node Count** | 1-2 nodes | 2-4 nodes | 6-12 nodes |
| **Node Size** | Varies | Standard_D2s_v3 | Standard_D4s_v3 |
| **Database** | PostgreSQL 15 (local) | Azure PostgreSQL Flexible | Azure PostgreSQL HA |
| **Storage** | Local volumes | Standard LRS | Premium ZRS |
| **Networking** | Public access | Public LB, Private backend | Private cluster, Bastion |
| **Monitoring** | Basic logging | Azure Monitor | Full stack monitoring |
| **Cost/Month** | $0 (local) | ~$500 | ~$3,500 |
| **Auto-scaling** | Disabled | Enabled (min=1, max=5) | Enabled (min=3, max=50) |
| **Backup Retention** | None | 7 days | 35 days |
| **High Availability** | No | Single zone | Multi-zone |

### Regional Deployment Strategy

**Current State**:
- **Staging**: East US (low latency to dev team)
- **Production**: Southeast Asia (proximity to primary user base)

**Future State** (Multi-Region):
- **Primary**: Southeast Asia
- **Secondary**: Europe West (DR site)
- **CDN**: Cloudflare global edge network

---

## Network Architecture

### High-Level Network Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                         Internet / Cloudflare                       │
│                         (DDoS Protection, CDN)                      │
└──────────────────────────────┬──────────────────────────────────────┘
                               │
                               │ HTTPS (443)
                               │
┌──────────────────────────────▼──────────────────────────────────────┐
│                      Azure Public Load Balancer                     │
│                  (Kong API Gateway - Public Subnet)                 │
│                         10.0.1.0/24                                 │
└──────────────────────────────┬──────────────────────────────────────┘
                               │
              ┌────────────────┴────────────────┐
              │                                 │
┌─────────────▼──────────────┐    ┌────────────▼─────────────┐
│   AKS Cluster Subnet       │    │   Azure Bastion Subnet   │
│   10.0.2.0/23              │    │   10.0.4.0/26            │
│   (Private, NAT Gateway)   │    │   (Management Access)    │
│                            │    │                          │
│  ┌──────────────────────┐ │    │  ┌───────────────────┐  │
│  │ System Node Pool     │ │    │  │ Bastion Host      │  │
│  │ (3 nodes, D4s_v3)    │ │    │  │ (Jump Server)     │  │
│  └──────────────────────┘ │    │  └───────────────────┘  │
│                            │    │                          │
│  ┌──────────────────────┐ │    └──────────────────────────┘
│  │ User Node Pool       │ │
│  │ (3-50 nodes, D4s_v3) │ │
│  └──────────────────────┘ │
└────────────┬───────────────┘
             │
             │ Private Endpoint Connections
             │
┌────────────┴───────────────────────────────────────────────────────┐
│                    Private Endpoints Subnet                        │
│                         10.0.5.0/24                                │
│                                                                    │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐           │
│  │ PostgreSQL   │  │ Redis Cache  │  │ Storage      │           │
│  │ (Flexible)   │  │ (Premium)    │  │ Account      │           │
│  └──────────────┘  └──────────────┘  └──────────────┘           │
│                                                                    │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐           │
│  │ Key Vault    │  │ ACR          │  │ Service Bus  │           │
│  └──────────────┘  └──────────────┘  └──────────────┘           │
└────────────────────────────────────────────────────────────────────┘
```

### Network Segmentation

#### 1. Public Load Balancer Subnet (10.0.1.0/24)
- **Purpose**: Expose Kong API Gateway to internet
- **NSG Rules**:
  - Inbound: Allow HTTPS (443) from Cloudflare IPs
  - Outbound: Allow to AKS subnet
- **Resources**: Azure Load Balancer (Kong ingress)

#### 2. AKS Cluster Subnet (10.0.2.0/23)
- **Purpose**: Host all Kubernetes workloads
- **NSG Rules**:
  - Inbound: Allow from Public LB subnet, Bastion subnet
  - Outbound: Allow to private endpoints, internet (via NAT Gateway)
- **CIDR**: 10.0.2.0/23 (512 IPs for ~100 nodes × 30 pods)

#### 3. Database Subnet (10.0.3.0/24)
- **Purpose**: Azure PostgreSQL Flexible Server delegation
- **Delegation**: Microsoft.DBforPostgreSQL/flexibleServers
- **NSG Rules**:
  - Inbound: Allow PostgreSQL (5432) from AKS subnet only
  - Outbound: Deny all
- **Note**: Used by production HA deployment

#### 4. Bastion Subnet (10.0.4.0/26)
- **Purpose**: Azure Bastion for secure admin access
- **Name**: AzureBastionSubnet (required naming)
- **NSG Rules**: Azure Bastion managed rules
- **Access**: RDP/SSH to jump hosts, kubectl via jump host

#### 5. Private Endpoints Subnet (10.0.5.0/24)
- **Purpose**: Private connectivity to Azure PaaS services
- **Services**:
  - Azure PostgreSQL (5432)
  - Azure Redis Cache (6379)
  - Azure Storage (443)
  - Azure Key Vault (443)
  - Azure Container Registry (443)
- **DNS**: Private DNS zones for name resolution

### Network Security Groups (NSGs)

#### AKS Subnet NSG

```hcl
# Inbound Rules
Priority 100: Allow LoadBalancer traffic (any)
Priority 110: Allow Bastion SSH (22) from Bastion subnet
Priority 120: Allow internal AKS traffic (any) from AKS subnet
Priority 200: Allow HTTPS (443) from Public LB subnet
Priority 300: Allow Kubernetes API (443, 10250) from Bastion subnet
Priority 4096: Deny all other inbound

# Outbound Rules
Priority 100: Allow to PostgreSQL (5432) on Private Endpoints subnet
Priority 110: Allow to Redis (6379) on Private Endpoints subnet
Priority 120: Allow to Storage (443) on Private Endpoints subnet
Priority 130: Allow to Key Vault (443) on Private Endpoints subnet
Priority 140: Allow to ACR (443) on Private Endpoints subnet
Priority 150: Allow DNS (53) to Azure DNS
Priority 160: Allow NTP (123) for time sync
Priority 200: Allow Internet (443, 80) for package downloads
Priority 4096: Deny all other outbound
```

#### Database Subnet NSG

```hcl
# Inbound Rules
Priority 100: Allow PostgreSQL (5432) from AKS subnet
Priority 110: Allow PostgreSQL (5432) from Bastion subnet (admin)
Priority 4096: Deny all other inbound

# Outbound Rules
Priority 100: Allow to Azure backbone (required for managed service)
Priority 4096: Deny all other outbound
```

### Private DNS Zones

```hcl
# Production environment uses private DNS zones
privatelink.postgres.database.azure.com    # PostgreSQL
privatelink.redis.cache.windows.net        # Redis
privatelink.blob.core.windows.net          # Blob Storage
privatelink.vaultcore.azure.net            # Key Vault
privatelink.azurecr.io                     # Container Registry
```

### NAT Gateway Configuration

**Purpose**: Provide static outbound IP for AKS egress traffic

**Why**:
- Consistent source IP for external service allowlisting
- Avoid SNAT port exhaustion with many pods
- Required for gaming provider API integrations

**Configuration**:
```hcl
# Production only (disabled in staging for cost)
Standard SKU NAT Gateway
Zone-redundant: Zones 1, 2, 3
Idle timeout: 10 minutes
Associated subnets: AKS subnet
```

### Traffic Flow Examples

#### 1. External API Request Flow

```
User Browser (HTTPS)
  → Cloudflare Edge (DDoS protection, caching)
    → Azure Public Load Balancer (10.0.1.4)
      → Kong Ingress Gateway Pod (10.0.2.15)
        → Istio Service Mesh (mTLS)
          → GamMatrix Core Service (10.0.2.87)
            → PostgreSQL via Private Endpoint (10.0.5.10)
              → Response (reverse path)
```

#### 2. Internal Service-to-Service Communication

```
Bonus Engine Service (10.0.2.45)
  → Istio Sidecar (mTLS encryption)
    → Istio Virtual Service (load balancing)
      → GamMatrix Core Service (10.0.2.87)
        → Kafka Event (async notification)
```

#### 3. Administrative Access

```
DevOps Engineer (laptop)
  → Azure AD Authentication
    → Azure Bastion (10.0.4.4)
      → Jump Host VM (10.0.4.10)
        → kubectl to AKS API (10.0.2.1)
          → Pod access
```

---

## Service Topology

### Microservices Architecture

The platform consists of 15+ microservices organized into logical tiers:

#### 1. Gateway Tier

**Kong API Gateway**
- **Purpose**: External traffic ingress, rate limiting, authentication
- **Replicas**: 3-10 (auto-scaling)
- **Resources**: 1 CPU, 2Gi memory
- **Endpoints**: HTTPS only (TLS 1.2+)
- **Features**:
  - Rate limiting: 1000 req/min per client
  - JWT validation
  - API key authentication
  - Request/response transformation
  - CORS handling

**Location**: `infrastructure/istio/gateways/ingress-gateway.yaml`

#### 2. Core Services Tier

**GamMatrix Core**
- **Purpose**: Central orchestrator for gaming operations
- **Replicas**: 3-20 (auto-scaling)
- **Resources**: 1-2 CPU, 2-4Gi memory
- **Database**: PostgreSQL (gammatrix DB)
- **Endpoints**:
  - `POST /api/v1/auth/login` - Player authentication
  - `POST /api/v1/games/launch` - Game session initialization
  - `POST /api/v1/wallets/balance` - Balance inquiry
  - `POST /api/v1/transactions/debit` - Debit transaction
  - `POST /api/v1/transactions/credit` - Credit transaction

**Location**: `infrastructure/k8s/base/agents/gammatrix-deployment.yaml`

**Dependencies**:
- PostgreSQL (primary data store)
- Redis (session cache)
- Kafka (event publishing)
- Key Vault (JWT secrets)

#### 3. Integration Tier

**Aggregator Integration Service**
- **Purpose**: Integration with game aggregators (EveryMatrix, SoftSwiss)
- **Replicas**: 2-10
- **Resources**: 500m CPU, 1Gi memory
- **Pattern**: Adapter pattern for provider-specific APIs
- **Endpoints**:
  - `GET /api/v1/games` - Game catalog sync
  - `POST /api/v1/sessions/create` - Session creation
  - `POST /api/v1/callback` - Provider callbacks

**Location**: `infrastructure/k8s/base/agents/aggregator-integration-deployment.yaml`

**Partner Matrix Service**
- **Purpose**: Multi-tenancy management for operators
- **Replicas**: 2-5
- **Database**: PostgreSQL (partner_matrix DB)
- **Features**:
  - Operator configuration
  - White-label settings
  - Commission rules
  - Currency management

#### 4. Business Logic Tier

**Bonus Engine**
- **Purpose**: Promotional campaign management
- **Replicas**: 2-8
- **Database**: PostgreSQL (bonus_engine DB)
- **Features**:
  - Free spins allocation
  - Deposit bonuses
  - Cashback calculation
  - Wagering requirement tracking

**Casino Engine**
- **Purpose**: Game RTP and volatility management
- **Replicas**: 2-5
- **Caching**: Redis (heavy read load)
- **Features**:
  - Game configuration
  - RTP settings
  - Progressive jackpots
  - Game availability by region

**Compliance Service**
- **Purpose**: Regulatory compliance checks
- **Replicas**: 2-5
- **Regulations**: GDPR, PCI-DSS, MGA, UKGC
- **Features**:
  - KYC verification
  - AML checks
  - Responsible gaming limits
  - Self-exclusion management

#### 5. Data Tier

**DataHub Service**
- **Purpose**: Data aggregation and ETL
- **Replicas**: 2-3
- **Pattern**: Event-driven data pipelines
- **Destinations**:
  - Data warehouse (Azure Synapse)
  - Analytics platform
  - Business intelligence tools

**Analytics Platform**
- **Purpose**: Real-time analytics and reporting
- **Replicas**: 2-5
- **Stack**: TimescaleDB extension on PostgreSQL
- **Dashboards**:
  - Player behavior analytics
  - Game performance metrics
  - Revenue reporting
  - Fraud detection

#### 6. Supporting Services

**Game Catalog Service**
- **Purpose**: Centralized game metadata
- **Replicas**: 2-5
- **Caching**: Heavy Redis usage (95% cache hit rate)

**Content Service**
- **Purpose**: CMS for marketing content
- **Replicas**: 2-3
- **Storage**: Azure Blob Storage

**Free Rounds Service**
- **Purpose**: Free spin allocation and tracking
- **Replicas**: 2-5
- **Database**: PostgreSQL (free_rounds DB)

**Notification Gateway**
- **Purpose**: Multi-channel notifications
- **Replicas**: 2-5
- **Channels**: Email, SMS, Push, Webhook
- **Provider**: Azure Communication Services

### Service Communication Patterns

#### Synchronous Communication (REST/gRPC)

```
┌──────────────┐    HTTP/REST     ┌──────────────┐
│ Kong Gateway │ ───────────────> │ GamMatrix    │
│              │    (Istio mTLS)  │ Core         │
└──────────────┘                  └──────┬───────┘
                                         │
                                         │ gRPC
                                         ▼
                                  ┌──────────────┐
                                  │ Wallet       │
                                  │ Service      │
                                  └──────────────┘
```

#### Asynchronous Communication (Kafka)

```
┌──────────────┐                  ┌──────────────┐
│ GamMatrix    │  Transaction     │ Analytics    │
│ Core         │  Events          │ Platform     │
│              ├─────────────────>│              │
└──────────────┘                  └──────────────┘
       │                                 ▲
       │ Event Topics:                   │
       │ - transactions                  │
       │ - player-actions                │
       │ - bonus-triggers                │
       └─────────────────────────────────┘
                    Kafka Cluster
           (3 brokers, replication factor 3)
```

### Service Discovery

**Kubernetes DNS**: CoreDNS provides service discovery

```yaml
# Service FQDN format
<service-name>.<namespace>.svc.cluster.local

# Examples
gammatrix-core.applications.svc.cluster.local
bonus-engine.applications.svc.cluster.local
redis.gateway.svc.cluster.local
kafka.messaging.svc.cluster.local
```

### Load Balancing

**Istio Service Mesh**: Advanced traffic management

```yaml
# Round-robin load balancing (default)
apiVersion: networking.istio.io/v1beta1
kind: DestinationRule
metadata:
  name: gammatrix-core
spec:
  host: gammatrix-core
  trafficPolicy:
    loadBalancer:
      simple: ROUND_ROBIN
    connectionPool:
      tcp:
        maxConnections: 100
      http:
        http1MaxPendingRequests: 50
        http2MaxRequests: 100
        maxRequestsPerConnection: 2
    outlierDetection:
      consecutiveErrors: 5
      interval: 30s
      baseEjectionTime: 30s
      maxEjectionPercent: 50
```

---

## Data Architecture

### Database Strategy

#### PostgreSQL Flexible Server Configuration

**Staging Environment**:
```hcl
SKU: B_Standard_B1ms (1 vCore, 2GB RAM)
Storage: 32GB, P10 tier
Backup: 7 days retention, no geo-redundancy
High Availability: Disabled
Cost: ~$40/month
```

**Production Environment**:
```hcl
SKU: GP_Standard_D4s_v3 (4 vCores, 16GB RAM)
Storage: 256GB, P30 tier
Backup: 35 days retention, geo-redundant
High Availability: Zone-redundant (99.99% SLA)
Read Replicas: 2 (one per region for read scaling)
Cost: ~$600/month
```

### Database Schema Design

#### Multi-Database Architecture

Each service owns its database (microservices pattern):

```
PostgreSQL Flexible Server
├── gammatrix (GamMatrix Core)
│   ├── players
│   ├── sessions
│   ├── transactions
│   └── wallets
├── bonus_engine
│   ├── campaigns
│   ├── bonus_allocations
│   └── wagering_requirements
├── partner_matrix
│   ├── operators
│   ├── configurations
│   └── commission_rules
├── free_rounds
│   ├── allocations
│   ├── redemptions
│   └── campaigns
├── analytics
│   ├── player_metrics (TimescaleDB hypertable)
│   ├── game_metrics (TimescaleDB hypertable)
│   └── revenue_metrics (TimescaleDB hypertable)
└── audit_logs
    ├── api_requests
    ├── transaction_logs
    └── compliance_events
```

#### Connection Pooling

**PgBouncer**: Deployed as sidecar to reduce connection overhead

```yaml
# PgBouncer configuration
pool_mode: transaction
max_client_conn: 1000
default_pool_size: 25
min_pool_size: 10
reserve_pool_size: 5
reserve_pool_timeout: 5
```

### Caching Strategy

#### Redis Architecture

**Staging**: Single instance, Standard tier
**Production**: Redis Enterprise cluster, Premium tier

```
Redis Cluster (6 nodes)
├── Cache Group 1: Session data (TTL: 30 min)
├── Cache Group 2: Game catalog (TTL: 24 hours)
├── Cache Group 3: Player balances (TTL: 5 min)
└── Pub/Sub: Real-time notifications
```

**Cache Patterns**:
1. **Cache-Aside**: Application checks cache, falls back to DB
2. **Write-Through**: Write to cache and DB simultaneously
3. **Cache Invalidation**: Kafka events trigger cache updates

#### Cache Key Naming Convention

```
{service}:{entity}:{id}:{attribute}

Examples:
gammatrix:player:12345:balance
gammatrix:session:abc123:data
casino:game:5678:config
bonus:campaign:99:rules
```

### Message Broker Architecture

#### Kafka Cluster Configuration

**Staging**: 1 broker, replication factor 1
**Production**: 3 brokers, replication factor 3, min in-sync replicas 2

```yaml
Topics:
  transactions:
    partitions: 12
    retention: 7 days
    compression: lz4

  player-actions:
    partitions: 6
    retention: 3 days
    compression: lz4

  bonus-triggers:
    partitions: 6
    retention: 1 day
    compression: snappy

  audit-logs:
    partitions: 3
    retention: 30 days
    compression: gzip
```

**Consumer Groups**:
- `analytics-consumers`: Process all transaction events
- `bonus-consumers`: Process bonus trigger events
- `audit-consumers`: Process audit log events
- `notification-consumers`: Process notification events

### Data Flow Diagram

```
┌─────────────┐
│   Player    │
│   Request   │
└──────┬──────┘
       │
       ▼
┌──────────────────┐     ┌──────────────┐
│ GamMatrix Core   │────>│ PostgreSQL   │ (Write)
│                  │     │ (Primary)    │
└──────┬───────────┘     └──────────────┘
       │                        │
       │ Publish Event          │ Replication
       ▼                        ▼
┌──────────────────┐     ┌──────────────┐
│ Kafka            │     │ PostgreSQL   │ (Read)
│ (Event Stream)   │     │ (Replica)    │
└──────┬───────────┘     └──────────────┘
       │                        ▲
       │ Consume                │
       ▼                        │
┌──────────────────┐           │
│ Analytics        │───────────┘ (Read-only)
│ Platform         │
└──────────────────┘
       │
       ▼
┌──────────────────┐
│ Data Warehouse   │
│ (Azure Synapse)  │
└──────────────────┘
```

---

## Security Model

### Defense-in-Depth Strategy

```
Layer 1: Network Security (Azure Firewall, NSGs)
  ↓
Layer 2: Perimeter Security (DDoS Protection, WAF)
  ↓
Layer 3: Identity & Access (Azure AD, RBAC)
  ↓
Layer 4: Application Security (Istio mTLS, Network Policies)
  ↓
Layer 5: Data Security (Encryption at rest/transit, Key Vault)
  ↓
Layer 6: Monitoring & Response (Azure Sentinel, PagerDuty)
```

### Authentication & Authorization

#### Azure Active Directory Integration

**Human Access**:
```yaml
Azure AD Groups → Azure RBAC → AKS RBAC

Groups:
  - NexusGames-Platform-Admins
    → Contributor role on resource groups
    → cluster-admin on AKS

  - NexusGames-DevOps-Engineers
    → Reader role on resource groups
    → edit role on applications namespace

  - NexusGames-Developers
    → Reader role on resource groups
    → view role on applications namespace
```

#### Service Authentication

**Workload Identity** (Azure AD Pod Identity replacement):

```yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: gammatrix-core-sa
  annotations:
    azure.workload.identity/client-id: "<client-id>"
    azure.workload.identity/tenant-id: "<tenant-id>"
---
# Pod configuration
spec:
  serviceAccountName: gammatrix-core-sa
  labels:
    azure.workload.identity/use: "true"
```

**Benefits**:
- No service principal secrets in pods
- Automatic token rotation
- Fine-grained access to Azure resources

### Network Policies

**Default Deny Policy**:

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: default-deny-all
  namespace: applications
spec:
  podSelector: {}
  policyTypes:
  - Ingress
  - Egress
```

**Service-Specific Policy** (example):

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: gammatrix-core-policy
  namespace: applications
spec:
  podSelector:
    matchLabels:
      app: gammatrix-core
  policyTypes:
  - Ingress
  - Egress
  ingress:
  - from:
    - podSelector:
        matchLabels:
          tier: gateway
    ports:
    - protocol: TCP
      port: 8001
  egress:
  - to:
    - namespaceSelector:
        matchLabels:
          name: data
    ports:
    - protocol: TCP
      port: 5432  # PostgreSQL
    - protocol: TCP
      port: 6379  # Redis
  - to:
    - namespaceSelector:
        matchLabels:
          name: messaging
    ports:
    - protocol: TCP
      port: 9092  # Kafka
```

### Secrets Management

#### Azure Key Vault Integration

**CSI Driver Configuration**:

```yaml
apiVersion: secrets-store.csi.x-k8s.io/v1
kind: SecretProviderClass
metadata:
  name: gammatrix-secrets
  namespace: applications
spec:
  provider: azure
  parameters:
    usePodIdentity: "false"
    useVMManagedIdentity: "false"
    userAssignedIdentityID: "<client-id>"
    keyvaultName: "nexusgames-staging-kv"
    tenantId: "<tenant-id>"
    objects: |
      array:
        - objectName: postgres-admin-password
          objectType: secret
          objectVersion: ""
        - objectName: jwt-secret
          objectType: secret
          objectVersion: ""
```

**Secret Rotation**:
- Automatic: Key Vault secret rotation every 90 days
- Application: Pods restart to pick up new secrets
- Zero-downtime: Rolling restart strategy

### Encryption

#### At Rest

| Resource | Encryption Method | Key Management |
|----------|-------------------|----------------|
| AKS etcd | Azure Disk Encryption | Azure-managed |
| PostgreSQL | Transparent Data Encryption | Azure-managed |
| Storage Account | AES-256 | Azure-managed |
| Disk Volumes | Azure Disk Encryption | Azure-managed |
| Backups | AES-256 | Azure-managed |

#### In Transit

| Connection | Protocol | Certificate |
|------------|----------|-------------|
| Client → Load Balancer | TLS 1.2+ | Let's Encrypt |
| Load Balancer → Kong | TLS 1.2+ | Self-signed (internal) |
| Pod → Pod (Istio) | mTLS | Istio CA |
| Pod → PostgreSQL | TLS 1.2+ | Azure-managed cert |
| Pod → Redis | TLS 1.2+ | Azure-managed cert |
| Pod → Kafka | TLS 1.2+ | Self-signed |

### Compliance Controls

#### GDPR Compliance

- **Data Residency**: All player data stored in EU regions (production)
- **Right to Erasure**: Automated data deletion workflow
- **Data Portability**: Export API for player data
- **Consent Management**: Granular consent tracking
- **Audit Logs**: 3-year retention for compliance queries

**Location**: `infrastructure/compliance/gdpr/`

#### PCI-DSS Compliance

- **Network Segmentation**: Payment processing in isolated namespace
- **Encryption**: All payment data encrypted (TLS + at-rest)
- **Access Control**: Least-privilege RBAC
- **Logging**: Comprehensive audit trail
- **Vulnerability Scanning**: Weekly Trivy scans

**Location**: `infrastructure/compliance/pci-dss/`

---

## Scaling Strategy

### Horizontal Pod Autoscaling (HPA)

**GamMatrix Core HPA**:

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: gammatrix-core-hpa
  namespace: applications
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: gammatrix-core
  minReplicas: 3
  maxReplicas: 20
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 70
  - type: Resource
    resource:
      name: memory
      target:
        type: Utilization
        averageUtilization: 80
  behavior:
    scaleUp:
      stabilizationWindowSeconds: 0
      policies:
      - type: Percent
        value: 100
        periodSeconds: 15
      - type: Pods
        value: 4
        periodSeconds: 15
      selectPolicy: Max
    scaleDown:
      stabilizationWindowSeconds: 300
      policies:
      - type: Percent
        value: 50
        periodSeconds: 60
      selectPolicy: Min
```

**Scaling Triggers**:
- **Scale Up**: Fast (15 seconds stabilization)
  - CPU > 70% → add 100% pods (double) or +4 pods, whichever is higher
- **Scale Down**: Slow (5 minutes stabilization)
  - CPU < 70% for 5 min → remove 50% pods or -1 pod

### Vertical Pod Autoscaling (VPA)

**Enabled for non-critical services**:

```yaml
apiVersion: autoscaling.k8s.io/v1
kind: VerticalPodAutoscaler
metadata:
  name: content-service-vpa
  namespace: applications
spec:
  targetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: content-service
  updatePolicy:
    updateMode: "Auto"
  resourcePolicy:
    containerPolicies:
    - containerName: content-service
      minAllowed:
        cpu: 100m
        memory: 128Mi
      maxAllowed:
        cpu: 2000m
        memory: 4Gi
```

### Cluster Autoscaling

**AKS Cluster Autoscaler**:

```hcl
# Staging
system_node_pool:
  min_count = 1
  max_count = 2

user_node_pool:
  min_count = 1
  max_count = 5

# Production
system_node_pool:
  min_count = 3
  max_count = 6

user_node_pool:
  min_count = 3
  max_count = 50
```

**Scale-Up Triggers**:
- Pods in pending state due to insufficient resources
- Scale-up delay: 10 seconds (fast response)

**Scale-Down Triggers**:
- Node utilization < 50% for 10 minutes
- No scale-down if system pods on node
- Graceful pod termination (120 second grace period)

### Load Testing Results

**Baseline** (3 replicas):
- Throughput: 5,000 requests/minute
- P95 Latency: 180ms
- Error Rate: 0.01%

**Peak Load** (20 replicas):
- Throughput: 35,000 requests/minute
- P95 Latency: 145ms
- Error Rate: 0.02%

**Auto-scaling Response Time**:
- Detection: 15 seconds (HPA metric collection)
- Pod creation: 30 seconds (image pull + startup)
- Total: ~45 seconds from trigger to serving traffic

---

## Deployment Pipeline

### GitOps with ArgoCD

```
┌──────────────┐
│ Developer    │
│ Commits Code │
└──────┬───────┘
       │
       ▼
┌──────────────────────┐
│ GitHub Repository    │
│ (develop branch)     │
└──────┬───────────────┘
       │
       │ Webhook triggers
       ▼
┌──────────────────────┐
│ Azure Pipelines      │
│ (Build & Test)       │
└──────┬───────────────┘
       │
       │ Build Docker images
       ▼
┌──────────────────────┐
│ Azure Container      │
│ Registry (ACR)       │
└──────┬───────────────┘
       │
       │ Update image tags
       ▼
┌──────────────────────┐
│ K8s Manifests Repo   │
│ (staging/prod)       │
└──────┬───────────────┘
       │
       │ ArgoCD syncs
       ▼
┌──────────────────────┐
│ AKS Cluster          │
│ (Staging/Production) │
└──────────────────────┘
```

### Pipeline Stages

#### Stage 1: Build & Test
- Checkout code
- Run unit tests (Jest, Pytest)
- Build Docker images
- Tag images: `{branch}-{build-id}`

#### Stage 2: Security Scanning
- Trivy container scanning
- SonarQube code analysis
- Dependency vulnerability check
- Fail build if critical vulnerabilities found

#### Stage 3: Push to Registry
- Push images to ACR
- Scan images in ACR (Azure Defender)
- Sign images (Notary v2)

#### Stage 4: Deploy to Staging
- Update Kustomize overlays
- ArgoCD auto-sync (3-minute poll interval)
- Rolling update (zero downtime)
- Health check validation

#### Stage 5: Integration Tests
- Newman API tests
- Selenium UI tests
- Load testing (k6)
- Pass/fail gate

#### Stage 6: Deploy to Production
- Manual approval required
- Blue/green deployment
- Canary rollout (10% → 50% → 100%)
- Automated rollback on failure

### Deployment Strategies

#### Rolling Update (Default)

```yaml
strategy:
  type: RollingUpdate
  rollingUpdate:
    maxUnavailable: 0  # Zero downtime
    maxSurge: 1        # One extra pod during rollout
```

**Timeline**:
1. Create 1 new pod (v2)
2. Wait for readiness probe
3. Terminate 1 old pod (v1)
4. Repeat until all pods updated
5. Total time: ~5 minutes for 10 replicas

#### Canary Deployment (Production Critical Services)

```yaml
# Istio VirtualService for canary
apiVersion: networking.istio.io/v1beta1
kind: VirtualService
metadata:
  name: gammatrix-core-canary
spec:
  hosts:
  - gammatrix-core
  http:
  - match:
    - headers:
        x-version:
          exact: canary
    route:
    - destination:
        host: gammatrix-core
        subset: v2
      weight: 100
  - route:
    - destination:
        host: gammatrix-core
        subset: v1
      weight: 90
    - destination:
        host: gammatrix-core
        subset: v2
      weight: 10
```

**Canary Steps**:
1. Deploy v2 with 10% traffic
2. Monitor error rates for 15 minutes
3. If healthy, increase to 50%
4. Monitor for 15 minutes
5. If healthy, increase to 100%
6. Total time: ~45 minutes

---

## Monitoring and Observability

### Three Pillars of Observability

```
┌─────────────┐  ┌─────────────┐  ┌─────────────┐
│   Metrics   │  │    Logs     │  │   Traces    │
│  (Prometheus│  │ (Azure Log  │  │  (Jaeger)   │
│   + Grafana)│  │  Analytics) │  │             │
└──────┬──────┘  └──────┬──────┘  └──────┬──────┘
       │                │                │
       └────────────────┼────────────────┘
                        │
                        ▼
              ┌──────────────────┐
              │ Azure Monitor    │
              │ (Unified View)   │
              └──────────────────┘
```

### Metrics Collection

**Prometheus Stack**:
- **Prometheus**: Metric collection (30s scrape interval)
- **Grafana**: Visualization and dashboards
- **AlertManager**: Alert routing and deduplication

**Key Metrics**:

| Metric | Threshold | Alert Severity |
|--------|-----------|----------------|
| Pod CPU > 80% | 5 minutes | Warning |
| Pod CPU > 95% | 2 minutes | Critical |
| Pod Memory > 85% | 5 minutes | Warning |
| Pod Memory > 95% | 2 minutes | Critical |
| Pod Restart Count > 3 | 15 minutes | Critical |
| API Latency P95 > 500ms | 5 minutes | Warning |
| API Error Rate > 1% | 2 minutes | Critical |
| Database Connection Pool > 80% | 5 minutes | Warning |
| Kafka Consumer Lag > 10,000 | 10 minutes | Warning |

### Logging Architecture

**Centralized Logging**:

```
Pod Logs (stdout/stderr)
  → Fluentd (DaemonSet)
    → Azure Log Analytics Workspace
      → Kusto Queries (KQL)
        → Alerts / Dashboards
```

**Log Levels**:
- **ERROR**: Application errors (always logged)
- **WARN**: Degraded performance (always logged)
- **INFO**: Business events (production sampling: 10%)
- **DEBUG**: Detailed debugging (staging only)

**Sample KQL Query**:

```kusto
ContainerLog
| where TimeGenerated > ago(1h)
| where ContainerName == "gammatrix-core"
| where LogLevel == "ERROR"
| summarize ErrorCount = count() by bin(TimeGenerated, 5m)
| render timechart
```

### Distributed Tracing

**Jaeger + Istio Integration**:

```yaml
# Istio telemetry configuration
apiVersion: telemetry.istio.io/v1alpha1
kind: Telemetry
metadata:
  name: tracing-config
spec:
  tracing:
  - providers:
    - name: jaeger
    randomSamplingPercentage: 1.0  # 1% sampling in production
```

**Trace Example**:

```
Request ID: 7a8b9c0d-1e2f-3g4h-5i6j-7k8l9m0n
├─ Kong Gateway (15ms)
├─ GamMatrix Core (85ms)
│  ├─ PostgreSQL Query (35ms)
│  ├─ Redis Get (5ms)
│  └─ Kafka Publish (8ms)
└─ Total: 100ms
```

### Dashboards

**Grafana Dashboards**:

1. **Cluster Overview**
   - Node CPU/Memory utilization
   - Pod count by namespace
   - Network traffic (ingress/egress)
   - Storage usage

2. **Application Metrics**
   - Request rate (req/sec)
   - Latency percentiles (P50, P95, P99)
   - Error rate (%)
   - Active connections

3. **Database Metrics**
   - Connection pool utilization
   - Query latency
   - Slow query count
   - Replication lag

4. **Business Metrics**
   - Active player sessions
   - Transactions per second
   - Wallet balance changes
   - Bonus allocations

**Location**: `infrastructure/monitoring/grafana/`

### Alert Routing

```
AlertManager
  ├─ Critical Alerts → PagerDuty (immediate notification)
  ├─ Warning Alerts → Slack #ops-alerts
  └─ Info Alerts → Email (digest every 4 hours)
```

**On-Call Rotation**:
- Primary: Platform Engineer (24/7)
- Secondary: DevOps Lead (backup escalation)
- Manager: Engineering Manager (final escalation)

---

## Compliance and Governance

### Regulatory Requirements

#### GDPR (General Data Protection Regulation)

**Data Subject Rights**:
- **Right to Access**: API endpoint for player data export
- **Right to Erasure**: Automated deletion workflow (30-day retention)
- **Right to Portability**: JSON export format
- **Right to Rectification**: Player profile update API

**Implementation**:
- Data residency: EU region deployment
- Encryption: AES-256 at rest, TLS 1.2+ in transit
- Audit logs: 3-year retention
- Privacy-by-design: Minimal data collection

**Location**: `infrastructure/compliance/gdpr/GDPR_IMPLEMENTATION.md`

#### PCI-DSS (Payment Card Industry Data Security Standard)

**Requirements**:
- **Requirement 1**: Firewall configuration (Azure NSGs)
- **Requirement 2**: No default passwords (Key Vault secrets)
- **Requirement 3**: Protect cardholder data (encryption)
- **Requirement 4**: Encrypt transmission (TLS 1.2+)
- **Requirement 10**: Track and monitor access (audit logs)

**Network Segmentation**:
```
┌─────────────────────────────────────┐
│ PCI Namespace (isolated)            │
│ ┌─────────────────────────────────┐ │
│ │ Payment Gateway Service         │ │
│ │ (strict network policies)       │ │
│ └─────────────────────────────────┘ │
└─────────────────────────────────────┘
         │ (TLS + API key)
         ▼
  External Payment Provider
```

**Location**: `infrastructure/compliance/pci-dss/PCI_DSS_IMPLEMENTATION.md`

### Change Management

**Terraform Cloud Governance**:
- Sentinel policies for cost controls
- Mandatory code review (2+ approvals)
- Automated plan output in PR
- Apply requires manual approval

**Kubernetes Policy Enforcement**:
- OPA Gatekeeper policies
- Pod Security Admission (restricted profile)
- Resource quotas per namespace
- Network policies (default deny)

### Cost Allocation

**Azure Tags**:

```hcl
tags = {
  Environment = "staging"
  Project     = "nexusgames"
  CostCenter  = "engineering"
  ManagedBy   = "terraform"
  Owner       = "platform-team"
}
```

**Cost Breakdown by Environment**:

| Resource | Staging | Production |
|----------|---------|------------|
| AKS Cluster | $150 | $1,200 |
| PostgreSQL | $40 | $600 |
| Redis | $50 | $400 |
| Storage | $20 | $150 |
| Load Balancer | $50 | $150 |
| Bastion | $50 | $100 |
| Bandwidth | $30 | $300 |
| Monitoring | $50 | $400 |
| Backup | $10 | $200 |
| **Total** | **~$500/month** | **~$3,500/month** |

---

## Appendix

### Glossary

- **AKS**: Azure Kubernetes Service
- **NSG**: Network Security Group
- **RBAC**: Role-Based Access Control
- **HPA**: Horizontal Pod Autoscaler
- **VPA**: Vertical Pod Autoscaler
- **mTLS**: Mutual TLS (two-way authentication)
- **RTO**: Recovery Time Objective
- **RPO**: Recovery Point Objective
- **KQL**: Kusto Query Language

### Reference Architecture Documents

- [Azure AKS Best Practices](https://learn.microsoft.com/en-us/azure/aks/best-practices)
- [Kubernetes Production Patterns](https://kubernetes.io/docs/concepts/)
- [Istio Service Mesh Documentation](https://istio.io/latest/docs/)
- [GDPR Compliance Guide](https://gdpr.eu/)
- [PCI-DSS Requirements](https://www.pcisecuritystandards.org/)

### Related Documentation

- [Operations Runbook](./RUNBOOK.md)
- [Troubleshooting Guide](./TROUBLESHOOTING.md)
- [Secret Rotation Procedures](./SECRET-ROTATION.md)
- [Disaster Recovery Plan](./DISASTER-RECOVERY.md)
- [Cost Optimization Strategies](./COST-OPTIMIZATION.md)

---

**Document Version**: 1.0
**Last Updated**: 2025-12-18
**Maintained By**: NexusGames Platform Team
**Review Cycle**: Quarterly

# Kafka Architecture with Strimzi Operator

## Overview

This document describes the Kafka architecture for the NexusGames platform, deployed using the Strimzi operator on Kubernetes. The design emphasizes high availability, security, observability, and operational simplicity through GitOps practices.

## Design Principles

1. **Cloud-Native**: Kubernetes-native deployment using operators
2. **GitOps**: All configuration in Git, declarative management
3. **High Availability**: Multi-broker setup with replication
4. **Security by Default**: TLS, SCRAM authentication, network policies
5. **Observability**: Comprehensive metrics and alerting
6. **Scalability**: Horizontal scaling with rack awareness
7. **Operational Excellence**: Automated operations via Cruise Control

## Architecture Components

### Strimzi Operator

The Strimzi operator manages the entire Kafka lifecycle:

```
┌─────────────────────────────────────────────────┐
│           Strimzi Cluster Operator              │
│                                                 │
│  - Watches Kafka CRs                           │
│  - Manages StatefulSets, Services, ConfigMaps  │
│  - Handles rolling updates                     │
│  - Manages certificates and secrets            │
└─────────────────────────────────────────────────┘
                        │
                        ▼
        ┌───────────────────────────────┐
        │     Kafka Custom Resource     │
        │                               │
        │  - Kafka cluster config       │
        │  - Listener configuration     │
        │  - Storage configuration      │
        │  - Resource limits            │
        └───────────────────────────────┘
                        │
        ┌───────────────┴───────────────┐
        │                               │
        ▼                               ▼
┌─────────────────┐         ┌─────────────────┐
│  Entity Operator│         │  Kafka Brokers  │
│                 │         │                 │
│ - Topic Operator│         │ - Broker 0      │
│ - User Operator │         │ - Broker 1      │
└─────────────────┘         │ - Broker 2      │
                            └─────────────────┘
```

### Kafka Cluster Topology

#### Production (3-Broker Cluster)

```
┌────────────────────────────────────────────────────────────┐
│                    Kubernetes Cluster                       │
│                                                            │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐   │
│  │   Zone A     │  │   Zone B     │  │   Zone C     │   │
│  │              │  │              │  │              │   │
│  │  ┌────────┐  │  │  ┌────────┐  │  │  ┌────────┐  │   │
│  │  │Broker 0│  │  │  │Broker 1│  │  │  │Broker 2│  │   │
│  │  │Leader  │  │  │  │Replica │  │  │  │Replica │  │   │
│  │  │2Gi Mem │  │  │  │2Gi Mem │  │  │  │2Gi Mem │  │   │
│  │  │50Gi Vol│  │  │  │50Gi Vol│  │  │  │50Gi Vol│  │   │
│  │  └────────┘  │  │  └────────┘  │  │  └────────┘  │   │
│  └──────────────┘  └──────────────┘  └──────────────┘   │
│                                                            │
│  Pod Anti-Affinity: Each broker on different node         │
│  Rack Awareness: Distributed across zones                 │
│  Replication Factor: 3, Min ISR: 2                        │
└────────────────────────────────────────────────────────────┘
```

#### Staging (Single-Broker)

```
┌────────────────────────────────────┐
│     Kubernetes Cluster             │
│                                    │
│  ┌──────────────────────────┐     │
│  │      Single Node          │     │
│  │                           │     │
│  │  ┌────────────────┐       │     │
│  │  │   Broker 0     │       │     │
│  │  │   512Mi Mem    │       │     │
│  │  │   2Gi Volume   │       │     │
│  │  └────────────────┘       │     │
│  └──────────────────────────┘     │
│                                    │
│  Replication Factor: 1             │
│  Reduced retention                 │
└────────────────────────────────────┘
```

## Network Architecture

### Internal Communication

```
┌─────────────────────────────────────────────────────────┐
│                    Kafka Namespace                       │
│                                                         │
│  ┌──────────────────────────────────────────┐          │
│  │        Kafka Bootstrap Service            │          │
│  │  nexusgames-kafka-kafka-bootstrap        │          │
│  │                                          │          │
│  │  - Port 9092: PLAINTEXT (staging)       │          │
│  │  - Port 9093: SASL_SSL (production)     │          │
│  └──────────────────────────────────────────┘          │
│                      │                                  │
│                      ▼                                  │
│  ┌─────────────┬─────────────┬─────────────┐          │
│  │  Broker 0   │  Broker 1   │  Broker 2   │          │
│  │             │             │             │          │
│  │  Per-Broker Services:                   │          │
│  │  - kafka-0  - kafka-1    - kafka-2     │          │
│  │    :9092      :9092        :9092       │          │
│  │    :9093      :9093        :9093       │          │
│  └─────────────┴─────────────┴─────────────┘          │
└─────────────────────────────────────────────────────────┘
```

### Cross-Namespace Access

```
┌──────────────────┐
│  Applications    │
│  Namespace       │
│                  │
│  ┌────────────┐  │
│  │ GammaMatrix│  │──┐
│  │ Core       │  │  │
│  └────────────┘  │  │
└──────────────────┘  │
                      │
┌──────────────────┐  │
│  Gateway         │  │
│  Namespace       │  │
│                  │  │
│  ┌────────────┐  │  │
│  │ API Gateway│  │──┤  Network Policy
│  └────────────┘  │  │  Allows Access
└──────────────────┘  │
                      │
┌──────────────────┐  │
│  Data            │  │
│  Namespace       │  │
│                  │  │
│  ┌────────────┐  │  │
│  │ Analytics  │  │──┤
│  └────────────┘  │  │
└──────────────────┘  │
                      │
                      ▼
        ┌─────────────────────────┐
        │   Kafka Namespace       │
        │                         │
        │   Kafka Brokers         │
        │   (Port 9092/9093)      │
        └─────────────────────────┘
```

## Data Flow Architecture

### Event Streaming Topology

```
┌──────────────────────────────────────────────────────────┐
│                    Event Producers                        │
│                                                          │
│  ┌────────────┐  ┌────────────┐  ┌────────────┐        │
│  │GammaMatrix │  │Casino      │  │Bonus       │        │
│  │Core        │  │Engine      │  │Engine      │        │
│  └────────────┘  └────────────┘  └────────────┘        │
└──────────┬─────────────┬─────────────┬─────────────────┘
           │             │             │
           ▼             ▼             ▼
┌──────────────────────────────────────────────────────────┐
│                    Kafka Topics                           │
│                                                          │
│  game-events (12p)    casino-integration-events (16p)   │
│  player-events (12p)  aggregator-events (12p)           │
│  transaction-events (16p)  bonus-events (8p)            │
│  analytics-events (24p)    audit-events (8p)            │
│  notification-events (8p)  dlq-events (4p)              │
│                                                          │
│  Replication: 3x | Retention: 1-365 days                │
└──────────┬─────────────┬─────────────┬─────────────────┘
           │             │             │
           ▼             ▼             ▼
┌──────────────────────────────────────────────────────────┐
│                   Event Consumers                         │
│                                                          │
│  ┌────────────┐  ┌────────────┐  ┌────────────┐        │
│  │Analytics   │  │Notification│  │Audit       │        │
│  │Service     │  │Service     │  │Service     │        │
│  └────────────┘  └────────────┘  └────────────┘        │
└──────────────────────────────────────────────────────────┘
```

## Storage Architecture

### Persistent Storage Strategy

```
┌──────────────────────────────────────────────────────┐
│               Broker 0 (Pod)                          │
│                                                      │
│  ┌────────────────────────────────────────┐         │
│  │      Kafka Container                    │         │
│  │                                         │         │
│  │  /var/lib/kafka/data/kafka-log0        │         │
│  └────────────┬───────────────────────────┘         │
│               │ Mount                                │
│               ▼                                      │
│  ┌────────────────────────────────────────┐         │
│  │   PersistentVolumeClaim                │         │
│  │   data-0-nexusgames-kafka-kafka-0     │         │
│  │   Size: 50Gi                           │         │
│  │   StorageClass: managed-premium        │         │
│  │   deleteClaim: false                   │         │
│  └────────────┬───────────────────────────┘         │
└───────────────┼──────────────────────────────────────┘
                │
                ▼
    ┌──────────────────────────┐
    │  Azure Managed Disk      │
    │  Premium SSD (P15)       │
    │  - High IOPS             │
    │  - Low latency           │
    │  - Zonal redundancy      │
    └──────────────────────────┘
```

### JBOD Configuration (Production)

```
Broker Pod
├── Volume 0: /var/lib/kafka/data/kafka-log0
│   └── PVC: data-0-broker-N (50Gi)
│       └── Topics: game-events, player-events
│
└── Future expansion: Additional volumes can be added
    └── Volume 1: /var/lib/kafka/data/kafka-log1
```

## Security Architecture

### Authentication & Authorization Flow

```
┌──────────────────────────────────────────────────────────┐
│                  Client Application                       │
│                                                          │
│  ┌────────────────────────────────────────┐             │
│  │ SASL/SCRAM-SHA-512 Credentials         │             │
│  │ - Username: gammatrix-core             │             │
│  │ - Password: (from K8s Secret)          │             │
│  └────────────────────────────────────────┘             │
└────────────┬─────────────────────────────────────────────┘
             │ TLS Connection (Port 9093)
             ▼
┌──────────────────────────────────────────────────────────┐
│                Kafka Broker                               │
│                                                          │
│  1. TLS Handshake                                        │
│  2. SASL Authentication                                  │
│  3. ACL Check                                            │
│     ┌──────────────────────────────────────┐            │
│     │ ACL Rules:                            │            │
│     │ - Topic: game-events                  │            │
│     │   Operations: READ, WRITE, DESCRIBE   │            │
│     │ - Consumer Group: gammatrix-core-*    │            │
│     │   Operations: READ                    │            │
│     └──────────────────────────────────────┘            │
│  4. Allow/Deny Request                                   │
└──────────────────────────────────────────────────────────┘
```

### Network Security Layers

```
┌──────────────────────────────────────────────────────────┐
│                   Defense in Depth                        │
│                                                          │
│  Layer 1: Namespace Isolation                           │
│  ├── Kafka resources in dedicated namespace             │
│  └── RBAC restrictions on namespace access              │
│                                                          │
│  Layer 2: Network Policies                              │
│  ├── Default deny all ingress                           │
│  ├── Allow from specific namespaces only                │
│  └── Port-level restrictions (9092, 9093, 9404)         │
│                                                          │
│  Layer 3: Service-Level Security                        │
│  ├── Internal ClusterIP services only                   │
│  └── No external LoadBalancer exposure                  │
│                                                          │
│  Layer 4: Application-Level Security                    │
│  ├── SCRAM-SHA-512 authentication                       │
│  ├── Per-user ACLs                                      │
│  └── TLS encryption (production)                        │
│                                                          │
│  Layer 5: Pod Security                                  │
│  ├── Non-root user (UID 1000)                           │
│  ├── Read-only root filesystem                          │
│  ├── No privilege escalation                            │
│  └── Dropped capabilities                               │
└──────────────────────────────────────────────────────────┘
```

## Observability Architecture

### Metrics Collection Pipeline

```
┌──────────────────────────────────────────────────────────┐
│                  Kafka Brokers                            │
│                                                          │
│  ┌────────────┐  ┌────────────┐  ┌────────────┐        │
│  │ Broker 0   │  │ Broker 1   │  │ Broker 2   │        │
│  │            │  │            │  │            │        │
│  │ JMX        │  │ JMX        │  │ JMX        │        │
│  │ Exporter   │  │ Exporter   │  │ Exporter   │        │
│  │ :9404      │  │ :9404      │  │ :9404      │        │
│  └────────────┘  └────────────┘  └────────────┘        │
└────────┬───────────────┬───────────────┬────────────────┘
         │               │               │
         │  /metrics     │               │
         ▼               ▼               ▼
┌──────────────────────────────────────────────────────────┐
│              Prometheus (via ServiceMonitor)              │
│                                                          │
│  Scrapes every 30s:                                      │
│  - Broker metrics (throughput, latency, partitions)     │
│  - Topic metrics (bytes in/out, messages)               │
│  - Consumer group metrics (lag, offset)                 │
│  - JVM metrics (heap, GC)                               │
│  - Cruise Control metrics (balance score)               │
└────────┬─────────────────────────────────────────────────┘
         │
         ▼
┌──────────────────────────────────────────────────────────┐
│                      Grafana                              │
│                                                          │
│  Dashboards:                                             │
│  - Kafka Overview                                        │
│  - Broker Performance                                    │
│  - Topic Analytics                                       │
│  - Consumer Lag Monitoring                               │
└──────────────────────────────────────────────────────────┘
```

### Alert Flow

```
Condition Detected
       │
       ▼
┌─────────────────┐
│ PrometheusRule  │
│                 │
│ - Offline       │
│   partitions    │
│ - Under-        │
│   replicated    │
│ - High latency  │
│ - Broker down   │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ AlertManager    │
│                 │
│ Routes by:      │
│ - Severity      │
│ - Team          │
│ - On-call       │
└────────┬────────┘
         │
         ├─► PagerDuty (Critical)
         ├─► Slack (Warning)
         └─► Email (Info)
```

## High Availability & Disaster Recovery

### Failure Scenarios

#### Broker Failure

```
Initial State (3 brokers):
┌─────────┐  ┌─────────┐  ┌─────────┐
│Broker 0 │  │Broker 1 │  │Broker 2 │
│Leader   │  │Replica  │  │Replica  │
└─────────┘  └─────────┘  └─────────┘

Broker 0 Fails:
┌─────────┐  ┌─────────┐  ┌─────────┐
│  DEAD   │  │Broker 1 │  │Broker 2 │
│         │  │LEADER   │  │Replica  │
└─────────┘  └─────────┘  └─────────┘
             ↑ Automatic leader election (< 1s)
             └ No data loss (min ISR: 2)

Recovery:
┌─────────┐  ┌─────────┐  ┌─────────┐
│Broker 0 │  │Broker 1 │  │Broker 2 │
│Replica  │  │Leader   │  │Replica  │
└─────────┘  └─────────┘  └─────────┘
  ↑ Rejoins cluster, syncs data
```

#### Zone Failure

```
With rack awareness enabled:

Zone A (FAILED)     Zone B           Zone C
┌─────────┐        ┌─────────┐      ┌─────────┐
│  DEAD   │        │Broker 1 │      │Broker 2 │
│         │        │Leaders  │      │Replicas │
└─────────┘        └─────────┘      └─────────┘

- Leaders redistributed to Zone B and C
- Replicas maintained across remaining zones
- No data loss due to 3x replication
- Automatic rebalancing when Zone A recovers
```

### Backup Strategy

```
┌──────────────────────────────────────────────────────────┐
│                   Backup Layers                           │
│                                                          │
│  1. Configuration Backup (GitOps)                        │
│     ├── All manifests in Git                            │
│     ├── Version controlled                              │
│     └── Reproducible deployments                        │
│                                                          │
│  2. Metadata Backup                                      │
│     ├── Topic configurations (Strimzi operator)         │
│     ├── User ACLs (Strimzi operator)                    │
│     └── Stored in Kubernetes etcd                       │
│                                                          │
│  3. Data Backup                                          │
│     ├── PVC snapshots (point-in-time)                   │
│     ├── MirrorMaker2 (continuous replication)           │
│     └── External backup to object storage               │
│                                                          │
│  4. Cross-Region DR (Future)                            │
│     ├── MirrorMaker2 to secondary cluster               │
│     ├── Geo-replication                                 │
│     └── Active-passive setup                            │
└──────────────────────────────────────────────────────────┘
```

## Scaling Architecture

### Horizontal Scaling

```
Scale from 3 to 5 brokers:

1. Update Kafka CR replicas: 3 → 5
2. Strimzi operator creates new brokers
3. New brokers join cluster
4. Cruise Control triggers rebalance
5. Partitions redistributed
6. Rolling rebalance (no downtime)

┌───────────────────────────────────────────────────┐
│  Before (3 brokers):                              │
│  Topic: game-events (12 partitions)               │
│                                                   │
│  Broker 0: P0, P3, P6, P9    (4 partitions)      │
│  Broker 1: P1, P4, P7, P10   (4 partitions)      │
│  Broker 2: P2, P5, P8, P11   (4 partitions)      │
└───────────────────────────────────────────────────┘

┌───────────────────────────────────────────────────┐
│  After (5 brokers):                               │
│  Topic: game-events (12 partitions)               │
│                                                   │
│  Broker 0: P0, P5, P10   (3 partitions)          │
│  Broker 1: P1, P6, P11   (3 partitions)          │
│  Broker 2: P2, P7        (2 partitions)          │
│  Broker 3: P3, P8        (2 partitions)          │
│  Broker 4: P4, P9        (2 partitions)          │
└───────────────────────────────────────────────────┘
```

### Vertical Scaling

```
Resource Scaling:

1. Update kafka-patch.yaml resources
2. Apply via GitOps
3. Rolling update by Strimzi
4. One broker at a time
5. Partition leadership transferred
6. No data loss, minimal latency spike

Recommended Resource Progression:
- Dev/Test:   256Mi / 100m CPU
- Staging:    512Mi / 500m CPU
- Production: 2Gi   / 1000m CPU
- Large-scale: 4Gi  / 2000m CPU
```

## Cruise Control Integration

### Automated Cluster Optimization

```
┌──────────────────────────────────────────────────────────┐
│              Cruise Control Architecture                  │
│                                                          │
│  ┌────────────────────────────────────────────┐         │
│  │         Cruise Control Pod                  │         │
│  │                                             │         │
│  │  ┌─────────────────────────────────────┐   │         │
│  │  │  Metric Collection                   │   │         │
│  │  │  - Broker metrics                    │   │         │
│  │  │  - Topic metrics                     │   │         │
│  │  │  - Partition metrics                 │   │         │
│  │  └─────────────────────────────────────┘   │         │
│  │                  │                          │         │
│  │                  ▼                          │         │
│  │  ┌─────────────────────────────────────┐   │         │
│  │  │  Goal Analysis                       │   │         │
│  │  │  - Rack awareness                    │   │         │
│  │  │  - Disk capacity balance             │   │         │
│  │  │  - Network balance                   │   │         │
│  │  │  - CPU balance                       │   │         │
│  │  │  - Leader distribution               │   │         │
│  │  └─────────────────────────────────────┘   │         │
│  │                  │                          │         │
│  │                  ▼                          │         │
│  │  ┌─────────────────────────────────────┐   │         │
│  │  │  Optimization Proposals              │   │         │
│  │  │  - Partition movements               │   │         │
│  │  │  - Leadership changes                │   │         │
│  │  │  - Broker additions/removals         │   │         │
│  │  └─────────────────────────────────────┘   │         │
│  └────────────────────────────────────────────┘         │
└──────────────────────────────────────────────────────────┘
```

## Deployment Pipeline

### GitOps Workflow

```
┌──────────────────────────────────────────────────────────┐
│                    Git Repository                         │
│                                                          │
│  infrastructure/k8s/                                     │
│  ├── base/kafka/                                         │
│  │   ├── kafka-cluster.yaml                             │
│  │   ├── kafka-topics.yaml                              │
│  │   └── kafka-users.yaml                               │
│  └── overlays/                                           │
│      ├── staging/kafka/                                  │
│      └── production/kafka/                               │
└────────────┬─────────────────────────────────────────────┘
             │ Git Push
             ▼
┌──────────────────────────────────────────────────────────┐
│                   ArgoCD / Flux                           │
│                                                          │
│  - Detects changes                                       │
│  - Validates manifests                                   │
│  - Applies to cluster                                    │
│  - Monitors sync status                                  │
└────────────┬─────────────────────────────────────────────┘
             │ kubectl apply
             ▼
┌──────────────────────────────────────────────────────────┐
│              Strimzi Operator                             │
│                                                          │
│  - Processes Kafka CR changes                            │
│  - Performs rolling update                               │
│  - Maintains availability                                │
│  - Updates status                                        │
└────────────┬─────────────────────────────────────────────┘
             │ StatefulSet update
             ▼
┌──────────────────────────────────────────────────────────┐
│                Kafka Cluster                              │
│                                                          │
│  - Brokers updated one by one                            │
│  - Leaders transferred                                   │
│  - No downtime                                           │
└──────────────────────────────────────────────────────────┘
```

## Performance Characteristics

### Throughput Benchmarks

```
Configuration: 3 brokers, 2Gi RAM, 1 CPU each

Scenario 1: Small Messages (1KB)
├── Producers: 3
├── Topics: game-events (12 partitions)
├── Replication: 3
└── Results:
    ├── Throughput: ~45,000 msg/sec
    ├── Latency (p99): 15ms
    └── Network: ~45 MB/sec

Scenario 2: Medium Messages (10KB)
├── Producers: 5
├── Topics: transaction-events (16 partitions)
├── Replication: 3
└── Results:
    ├── Throughput: ~12,000 msg/sec
    ├── Latency (p99): 25ms
    └── Network: ~120 MB/sec

Scenario 3: Large Messages (100KB)
├── Producers: 2
├── Topics: analytics-events (24 partitions)
├── Replication: 3
└── Results:
    ├── Throughput: ~2,000 msg/sec
    ├── Latency (p99): 50ms
    └── Network: ~200 MB/sec
```

## Cost Optimization

### Resource Efficiency

```
Environment  | Brokers | Memory | CPU  | Storage | Monthly Cost (Azure)
-------------|---------|--------|------|---------|---------------------
Staging      | 1       | 512Mi  | 0.5  | 2Gi     | ~$15
Production   | 3       | 6Gi    | 3.0  | 150Gi   | ~$350

Cost Optimization Strategies:
1. Use Spot instances for non-prod (60-80% savings)
2. Right-size based on actual metrics
3. Tune retention periods per topic
4. Enable compression (30-40% storage savings)
5. Use managed-premium only for production
6. Scale down staging during off-hours
```

## References

- [Strimzi Documentation](https://strimzi.io/)
- [Apache Kafka Documentation](https://kafka.apache.org/documentation/)
- [KRaft Mode](https://kafka.apache.org/documentation/#kraft)
- [Kubernetes Best Practices](https://kubernetes.io/docs/concepts/configuration/overview/)

---

**Document Version**: 1.0
**Last Updated**: 2024-12-18
**Maintained By**: Platform Engineering Team

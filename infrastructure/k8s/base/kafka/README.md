# Kafka Infrastructure with Strimzi Operator

This directory contains Kubernetes manifests for deploying Apache Kafka using the Strimzi operator in KRaft mode (no Zookeeper dependency). The infrastructure is designed for the NexusGames platform with production-grade security, observability, and high availability.

## Architecture Overview

### Components

- **Strimzi Operator**: Manages Kafka clusters declaratively via Custom Resources
- **Kafka Cluster**: 3-broker cluster (production) using KRaft consensus protocol
- **Entity Operator**: Manages KafkaTopic and KafkaUser resources
- **Kafka Exporter**: Exposes Kafka metrics to Prometheus
- **Cruise Control**: Automated cluster balancing and optimization

### KRaft Mode

Kafka 3.5+ supports KRaft (Kafka Raft) mode, eliminating the Zookeeper dependency:
- Simplified architecture
- Faster metadata propagation
- Reduced operational complexity
- Better scalability

## Directory Structure

```
infrastructure/k8s/base/kafka/
├── namespace.yaml                  # Kafka namespace
├── strimzi-operator.yaml          # Strimzi operator deployment
├── kafka-cluster.yaml             # Kafka CR (base configuration)
├── kafka-topics.yaml              # NexusGames topic definitions
├── kafka-users.yaml               # SCRAM-SHA-512 users with ACLs
├── kafka-metrics-configmap.yaml   # JMX exporter configuration
├── network-policy.yaml            # Network security policies
├── pdb.yaml                       # Pod disruption budgets
├── servicemonitor.yaml            # Prometheus ServiceMonitor
├── kustomization.yaml             # Kustomize base
└── README.md                      # This file

infrastructure/k8s/overlays/staging/kafka/
├── kustomization.yaml             # Staging overlay
├── kafka-patch.yaml               # Single broker config
├── resources-patch.yaml           # Reduced resources
└── topics-patch.yaml              # Reduced replication

infrastructure/k8s/overlays/production/kafka/
├── kustomization.yaml             # Production overlay
├── kafka-patch.yaml               # 3-broker HA config
├── affinity-patch.yaml            # Pod distribution rules
├── tls-config.yaml                # TLS and security
└── pdb-patch.yaml                 # Stricter PDB
```

## Topics

The platform defines the following Kafka topics:

| Topic | Partitions | Replication | Retention | Purpose |
|-------|------------|-------------|-----------|---------|
| `game-events` | 12 | 3 | 7 days | Game round events, outcomes |
| `player-events` | 12 | 3 | 30 days | Player actions, sessions |
| `transaction-events` | 16 | 3 | 90 days | Financial transactions |
| `bonus-events` | 8 | 3 | 30 days | Bonus activations, completions |
| `analytics-events` | 24 | 3 | 14 days | Analytics data streams |
| `audit-events` | 8 | 3 | 365 days | Audit trail (compliance) |
| `notification-events` | 8 | 3 | 7 days | User notifications |
| `casino-integration-events` | 16 | 3 | 30 days | Casino aggregator events |
| `aggregator-events` | 12 | 3 | 14 days | Game aggregator integration |
| `dlq-events` | 4 | 3 | 30 days | Dead letter queue |

## Users and ACLs

Kafka users are created with SCRAM-SHA-512 authentication and ACLs:

- `gammatrix-core`: Game events, player events
- `casino-engine`: Casino integration, transactions
- `bonus-engine`: Bonus events, player events (read)
- `money-matrix`: Transactions, audit events
- `aggregator-integration`: Aggregator and game events
- `analytics-service`: Read-only access to all topics
- `notification-service`: Notification events, player/bonus events (read)
- `audit-service`: Audit events, read-only access to all topics
- `kafka-admin`: Full administrative access
- `dlq-processor`: Dead letter queue processing

## Environment Configurations

### Staging

**Purpose**: Development and testing environment

**Configuration**:
- 1 Kafka broker
- Replication factor: 1
- Storage: 2Gi persistent volume
- Resources: 256Mi memory, 100m CPU
- Retention: Reduced (1-7 days)
- TLS: Disabled (plain only)
- Auto-create topics: Enabled

**Use Cases**:
- Feature development
- Integration testing
- Performance testing with synthetic data

### Production

**Purpose**: Live production workload

**Configuration**:
- 3 Kafka brokers with rack awareness
- Replication factor: 3, min ISR: 2
- Storage: 50Gi JBOD per broker
- Resources: 2Gi memory, 1 CPU per broker
- Retention: Full (7-365 days depending on topic)
- TLS: Enabled with SCRAM-SHA-512
- Auto-create topics: Disabled
- Pod anti-affinity across nodes and zones
- Cruise Control enabled

**High Availability**:
- Pod Disruption Budget: min 2 brokers available
- Multi-AZ distribution via topology spread
- Persistent storage with fast SSD (managed-premium)

## Deployment

### Prerequisites

1. Kubernetes cluster (1.23+)
2. Storage class `managed-premium` available
3. Prometheus Operator (for ServiceMonitor)
4. Namespaces with proper labels (applications, gateway, data)

### Deploy Staging

```bash
# Apply staging Kafka configuration
kubectl apply -k infrastructure/k8s/overlays/staging/kafka

# Wait for Strimzi operator
kubectl wait --for=condition=Ready pod -l name=strimzi-cluster-operator -n kafka --timeout=300s

# Wait for Kafka cluster
kubectl wait kafka/nexusgames-kafka --for=condition=Ready --timeout=600s -n kafka

# Verify brokers
kubectl get kafka -n kafka
kubectl get pods -n kafka

# Check topics
kubectl get kafkatopics -n kafka

# Check users (credentials in secrets)
kubectl get kafkausers -n kafka
```

### Deploy Production

```bash
# Apply production Kafka configuration
kubectl apply -k infrastructure/k8s/overlays/production/kafka

# Wait for operator
kubectl wait --for=condition=Ready pod -l name=strimzi-cluster-operator -n kafka --timeout=300s

# Wait for Kafka cluster (longer timeout for 3 brokers)
kubectl wait kafka/nexusgames-kafka --for=condition=Ready --timeout=900s -n kafka

# Verify broker distribution across nodes
kubectl get pods -n kafka -o wide

# Check all 3 brokers are ready
kubectl get kafka nexusgames-kafka -n kafka -o jsonpath='{.status.conditions[?(@.type=="Ready")].status}'

# Verify topics with replication
kubectl get kafkatopics -n kafka -o custom-columns=NAME:.metadata.name,PARTITIONS:.spec.partitions,REPLICAS:.spec.replicas
```

### Retrieve User Credentials

User credentials are stored in Kubernetes secrets:

```bash
# Get password for a specific user
kubectl get secret gammatrix-core -n kafka -o jsonpath='{.data.password}' | base64 -d

# Get SCRAM-SHA-512 configuration
kubectl get secret gammatrix-core -n kafka -o yaml

# List all Kafka user secrets
kubectl get secrets -n kafka -l strimzi.io/kind=KafkaUser
```

## Operations

### Scaling Brokers

```bash
# Production only - edit kafka-patch.yaml
# Change spec.kafka.replicas to desired count (odd numbers: 3, 5, 7)
kubectl apply -k infrastructure/k8s/overlays/production/kafka

# Monitor scaling
kubectl rollout status statefulset nexusgames-kafka-kafka -n kafka
```

### Adding Topics

Create new topic definition:

```yaml
apiVersion: kafka.strimzi.io/v1beta2
kind: KafkaTopic
metadata:
  name: my-new-topic
  namespace: kafka
  labels:
    strimzi.io/cluster: nexusgames-kafka
spec:
  partitions: 12
  replicas: 3
  config:
    retention.ms: 604800000
    compression.type: snappy
    min.insync.replicas: 2
```

Apply:
```bash
kubectl apply -f my-new-topic.yaml
kubectl get kafkatopic my-new-topic -n kafka
```

### Adding Users

Create new user with ACLs:

```yaml
apiVersion: kafka.strimzi.io/v1beta2
kind: KafkaUser
metadata:
  name: my-service
  namespace: kafka
  labels:
    strimzi.io/cluster: nexusgames-kafka
spec:
  authentication:
    type: scram-sha-512
  authorization:
    type: simple
    acls:
      - resource:
          type: topic
          name: my-topic
          patternType: literal
        operations: [Read, Write, Describe]
        host: "*"
      - resource:
          type: group
          name: my-service
          patternType: prefix
        operations: [Read]
        host: "*"
```

### Cluster Rebalancing

Use Cruise Control for automated rebalancing:

```bash
# Check cluster state
kubectl exec -n kafka nexusgames-kafka-cruise-control-0 -- curl -s http://localhost:9090/kafkacruisecontrol/state

# Generate optimization proposal
kubectl exec -n kafka nexusgames-kafka-cruise-control-0 -- curl -s 'http://localhost:9090/kafkacruisecontrol/rebalance?dryrun=true'

# Execute rebalance (production)
kubectl exec -n kafka nexusgames-kafka-cruise-control-0 -- curl -s 'http://localhost:9090/kafkacruisecontrol/rebalance?dryrun=false'
```

### Upgrade Kafka Version

1. Update Strimzi operator image version in `strimzi-operator.yaml`
2. Update Kafka version in cluster spec:

```yaml
spec:
  kafka:
    version: 3.7.0  # New version
    config:
      inter.broker.protocol.version: "3.7"  # Match version
```

3. Apply and monitor rolling update:

```bash
kubectl apply -k infrastructure/k8s/overlays/production/kafka
kubectl rollout status statefulset nexusgames-kafka-kafka -n kafka
```

## Monitoring

### Metrics

Kafka exports metrics via JMX Exporter to Prometheus:

- Broker metrics (throughput, latency, partition count)
- Topic metrics (bytes in/out, messages, errors)
- Consumer group metrics (lag, offset)
- JVM metrics (heap, GC)
- Cruise Control metrics (cluster balance)

### Grafana Dashboards

Import Strimzi dashboards:
- [Kafka Dashboard](https://github.com/strimzi/strimzi-kafka-operator/tree/main/examples/metrics/grafana-dashboards)

### Alerts

PrometheusRule includes critical alerts:
- `KafkaOfflinePartitions`: Critical - offline partitions detected
- `KafkaUnderReplicatedPartitions`: Warning - replication lag
- `KafkaNoActiveController`: Critical - no cluster controller
- `KafkaBrokerDown`: Critical - broker unavailable
- `KafkaHighRequestLatency`: Warning - slow requests
- `KafkaConsumerLag`: Warning - consumer falling behind
- `KafkaUncleanLeaderElection`: Critical - potential data loss

## Security

### Network Policies

Network policies restrict Kafka access:
- Kafka namespace (operator, entity operators)
- Applications namespace
- Gateway namespace
- Data namespace
- Monitoring namespace (metrics only)

### Authentication

- **Staging**: Plain SASL (no TLS)
- **Production**: SCRAM-SHA-512 over TLS

### Authorization

Simple ACL authorization with per-user permissions:
- Topic-level access control
- Consumer group restrictions
- Admin access for operational users

### TLS Configuration

Production uses TLS 1.3/1.2 with secure cipher suites:
- `TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384`
- `TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256`

## Troubleshooting

### Operator Issues

```bash
# Check operator logs
kubectl logs -n kafka deployment/strimzi-cluster-operator -f

# Check operator status
kubectl get deployment strimzi-cluster-operator -n kafka

# Verify CRDs installed
kubectl get crd | grep strimzi
```

### Broker Issues

```bash
# Check broker logs
kubectl logs -n kafka nexusgames-kafka-kafka-0 -c kafka

# Check broker status
kubectl get kafka nexusgames-kafka -n kafka -o yaml

# Check broker pod events
kubectl describe pod nexusgames-kafka-kafka-0 -n kafka

# Execute into broker for debugging
kubectl exec -it nexusgames-kafka-kafka-0 -n kafka -c kafka -- bash
```

### Topic/User Issues

```bash
# Check topic status
kubectl get kafkatopic -n kafka
kubectl describe kafkatopic game-events -n kafka

# Check user status
kubectl get kafkauser -n kafka
kubectl describe kafkauser gammatrix-core -n kafka

# Check entity operator logs
kubectl logs -n kafka nexusgames-kafka-entity-operator-0 -c topic-operator
kubectl logs -n kafka nexusgames-kafka-entity-operator-0 -c user-operator
```

### Consumer Lag

```bash
# Check consumer groups (requires admin user)
kubectl exec -n kafka nexusgames-kafka-kafka-0 -c kafka -- bin/kafka-consumer-groups.sh \
  --bootstrap-server localhost:9092 \
  --list

# Describe specific group
kubectl exec -n kafka nexusgames-kafka-kafka-0 -c kafka -- bin/kafka-consumer-groups.sh \
  --bootstrap-server localhost:9092 \
  --describe --group gammatrix-core-group
```

### Performance Issues

```bash
# Check broker metrics
kubectl port-forward -n kafka nexusgames-kafka-kafka-0 9404:9404
curl http://localhost:9404/metrics | grep kafka_server

# Check resource utilization
kubectl top pods -n kafka

# Review Cruise Control recommendations
kubectl exec -n kafka nexusgames-kafka-cruise-control-0 -- \
  curl -s 'http://localhost:9090/kafkacruisecontrol/state?verbose=true'
```

## Backup and Disaster Recovery

### Backup Strategy

1. **Configuration Backup**: Store all manifests in Git (GitOps)
2. **Topic Metadata**: Backed up by Strimzi operator in Kubernetes
3. **Data Backup**: Use MirrorMaker2 for cross-cluster replication

### Disaster Recovery

```bash
# Restore from PVC snapshots (if available)
kubectl get volumesnapshot -n kafka

# Recreate cluster from manifests
kubectl apply -k infrastructure/k8s/overlays/production/kafka

# Topics and users will be recreated by entity operator
kubectl wait kafka/nexusgames-kafka --for=condition=Ready --timeout=900s -n kafka
```

## Performance Tuning

### Broker Tuning

- **JVM Heap**: 50% of container memory (2Gi heap for 4Gi limit)
- **Page Cache**: Remaining 50% for OS page cache
- **G1GC**: Optimized for low latency
- **Network Threads**: 3 for moderate load
- **IO Threads**: 8 for disk operations

### Storage Tuning

- **Storage Class**: Use fast SSD (managed-premium on Azure)
- **JBOD**: Multiple volumes for better throughput
- **Segment Size**: 1GB for optimal rolling

### Topic Tuning

- **Partitions**: 2-3x broker count for parallelism
- **Replication**: 3 for production, 1 for staging
- **Compression**: Snappy for general use, LZ4 for high throughput
- **Min ISR**: n-1 for high availability

## References

- [Strimzi Documentation](https://strimzi.io/docs/operators/latest/overview.html)
- [Apache Kafka Documentation](https://kafka.apache.org/documentation/)
- [KRaft Mode](https://kafka.apache.org/documentation/#kraft)
- [Kafka Performance Tuning](https://kafka.apache.org/documentation/#hwandos)
- [Strimzi GitHub](https://github.com/strimzi/strimzi-kafka-operator)

## Support

For issues or questions:
1. Check troubleshooting section above
2. Review Strimzi operator logs
3. Consult Kafka documentation
4. Check Strimzi GitHub issues

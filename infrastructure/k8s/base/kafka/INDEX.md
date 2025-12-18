# Kafka Infrastructure - Documentation Index

This directory contains all Kubernetes manifests and documentation for deploying Apache Kafka using the Strimzi operator for the NexusGames platform.

## Quick Navigation

### Getting Started

1. **[QUICKSTART.md](QUICKSTART.md)** - Start here for quick deployment
   - 5-minute setup guide
   - Testing instructions
   - Application integration examples

2. **[DEPLOYMENT-SUMMARY.md](DEPLOYMENT-SUMMARY.md)** - Deployment overview
   - What was created
   - Resource requirements
   - Quick reference guide

### Operational Documentation

3. **[README.md](README.md)** - Complete operational guide
   - Detailed deployment instructions
   - Topic and user management
   - Monitoring and troubleshooting
   - Performance tuning

4. **[ARCHITECTURE.md](ARCHITECTURE.md)** - Architecture deep-dive
   - System architecture diagrams
   - Network topology
   - Security architecture
   - Performance characteristics

## File Structure

```
infrastructure/k8s/base/kafka/
├── Documentation/
│   ├── INDEX.md                    # This file - Navigation guide
│   ├── QUICKSTART.md              # Quick start guide
│   ├── README.md                  # Complete operational guide
│   ├── ARCHITECTURE.md            # Architecture documentation
│   └── DEPLOYMENT-SUMMARY.md      # Deployment summary
│
├── Core Manifests/
│   ├── namespace.yaml             # Kafka namespace
│   ├── strimzi-operator.yaml      # Strimzi operator with RBAC
│   ├── kafka-cluster.yaml         # Kafka cluster CR (base config)
│   ├── kafka-topics.yaml          # 13 pre-defined topics
│   ├── kafka-users.yaml           # 10 users with ACLs
│   └── kustomization.yaml         # Kustomize base config
│
├── Security/
│   ├── network-policy.yaml        # 5 network policies
│   ├── priority-class.yaml        # High priority class
│   └── resource-quotas.yaml       # Resource limits
│
├── Observability/
│   ├── kafka-metrics-configmap.yaml   # JMX exporter config
│   └── servicemonitor.yaml            # Prometheus monitoring + alerts
│
├── High Availability/
│   └── pdb.yaml                   # Pod disruption budgets
│
└── Optional/
    └── kafka-connect.yaml         # Kafka Connect (commented out)

infrastructure/k8s/overlays/staging/kafka/
├── kustomization.yaml             # Staging overlay config
├── kafka-patch.yaml               # 1 broker, 512Mi, plain auth
├── resources-patch.yaml           # Reduced resources
└── topics-patch.yaml              # 1 replica, reduced retention

infrastructure/k8s/overlays/production/kafka/
├── kustomization.yaml             # Production overlay config
├── kafka-patch.yaml               # 3 brokers, 2Gi, TLS auth
├── affinity-patch.yaml            # Pod distribution rules
├── tls-config.yaml                # TLS/security hardening
└── pdb-patch.yaml                 # Stricter availability

infrastructure/k8s/scripts/
├── deploy-kafka.sh                # Automated deployment
├── validate-kafka.sh              # Health checks (16 validations)
├── get-kafka-credentials.sh       # Retrieve credentials
└── cleanup-kafka.sh               # Safe cleanup
```

## Common Tasks

### Deployment

```bash
# Deploy to staging
./infrastructure/k8s/scripts/deploy-kafka.sh staging

# Deploy to production
./infrastructure/k8s/scripts/deploy-kafka.sh production

# Validate deployment
./infrastructure/k8s/scripts/validate-kafka.sh
```

### Credentials

```bash
# List all users
./infrastructure/k8s/scripts/get-kafka-credentials.sh

# Get specific user credentials
./infrastructure/k8s/scripts/get-kafka-credentials.sh gammatrix-core
```

### Monitoring

```bash
# Check cluster status
kubectl get kafka nexusgames-kafka -n kafka

# View all Kafka resources
kubectl get kafka,kafkatopic,kafkauser -n kafka

# View metrics
kubectl port-forward -n kafka nexusgames-kafka-kafka-0 9404:9404
curl http://localhost:9404/metrics
```

### Troubleshooting

```bash
# Operator logs
kubectl logs -n kafka -l name=strimzi-cluster-operator -f

# Broker logs
kubectl logs -n kafka nexusgames-kafka-kafka-0 -c kafka -f

# Entity operator logs
kubectl logs -n kafka nexusgames-kafka-entity-operator-0 -c topic-operator -f
```

## Key Concepts

### Strimzi Operator

Kubernetes operator that manages Kafka clusters declaratively via Custom Resources (CRs). Handles deployment, scaling, upgrades, and certificate management.

### KRaft Mode

Kafka's new consensus protocol (3.5+) that eliminates Zookeeper dependency. Simplifies operations and improves performance.

### Topics

Pre-defined topics for NexusGames platform:
- `game-events` - Game rounds, outcomes
- `player-events` - Player actions, sessions
- `transaction-events` - Financial transactions
- `bonus-events` - Bonus activations
- `analytics-events` - Analytics data
- `audit-events` - Audit trail (compliance)
- `notification-events` - User notifications
- `casino-integration-events` - Casino aggregator
- `aggregator-events` - Game aggregator
- `dlq-events` - Dead letter queue

### Users

Pre-configured users with SCRAM-SHA-512 authentication:
- `gammatrix-core` - Game service
- `casino-engine` - Casino integration
- `bonus-engine` - Bonus management
- `money-matrix` - Payment processing
- `aggregator-integration` - Game aggregators
- `analytics-service` - Analytics
- `notification-service` - Notifications
- `audit-service` - Audit logging
- `kafka-admin` - Administrative
- `dlq-processor` - Dead letter processing

## Environment Comparison

| Feature | Staging | Production |
|---------|---------|------------|
| Brokers | 1 | 3 |
| Memory | 512Mi | 2Gi per broker |
| CPU | 500m | 1000m per broker |
| Storage | 2Gi | 50Gi per broker |
| Replication | 1 | 3 |
| TLS | Disabled | Enabled |
| Retention | 1-7 days | 7-365 days |
| Cost (Azure) | ~$15/month | ~$350/month |

## Architecture Highlights

### High Availability
- 3-broker production cluster
- Rack awareness (multi-AZ)
- Replication factor 3, min ISR 2
- Pod anti-affinity rules
- Pod disruption budgets

### Security
- SCRAM-SHA-512 authentication
- TLS encryption (production)
- Network policies (namespace isolation)
- Topic-level ACLs per user
- Pod security standards

### Observability
- Prometheus metrics export
- 11 pre-configured alerts
- Grafana dashboard support
- JMX metrics
- Cruise Control monitoring

### Operations
- GitOps-ready (ArgoCD/Flux)
- Automated deployments
- Rolling updates (zero downtime)
- Cruise Control optimization
- Backup strategies

## Connection Details

### Staging
```
Bootstrap: nexusgames-kafka-kafka-bootstrap.kafka.svc.cluster.local:9092
Protocol: PLAINTEXT
Auth: SCRAM-SHA-512
```

### Production
```
Bootstrap: nexusgames-kafka-kafka-bootstrap.kafka.svc.cluster.local:9093
Protocol: SASL_SSL
Auth: SCRAM-SHA-512
TLS: Enabled
```

## Monitoring Endpoints

```
Broker Metrics:     :9404/metrics (JMX Exporter)
Kafka Exporter:     :9404/metrics
Cruise Control:     :9090 (UI and API)
Operator Health:    :8080/healthy
```

## Performance Targets

### Production Throughput
- 50,000+ msg/sec (1KB messages)
- 12,000+ msg/sec (10KB messages)
- 2,000+ msg/sec (100KB messages)

### Latency (p99)
- Producer: < 25ms
- Consumer: < 50ms
- End-to-end: < 100ms

## Support Resources

### Internal Documentation
- [QUICKSTART.md](QUICKSTART.md) - Quick start guide
- [README.md](README.md) - Complete guide
- [ARCHITECTURE.md](ARCHITECTURE.md) - Architecture details
- [DEPLOYMENT-SUMMARY.md](DEPLOYMENT-SUMMARY.md) - Deployment summary

### External Resources
- [Strimzi Documentation](https://strimzi.io/docs/)
- [Kafka Documentation](https://kafka.apache.org/documentation/)
- [KRaft Mode Guide](https://kafka.apache.org/documentation/#kraft)
- [Strimzi GitHub](https://github.com/strimzi/strimzi-kafka-operator)

## Frequently Asked Questions

**Q: Which environment should I deploy first?**
A: Deploy to staging first to validate configuration and test integrations.

**Q: How do I get Kafka credentials?**
A: Run `./infrastructure/k8s/scripts/get-kafka-credentials.sh <username>`

**Q: Can I use this with existing Kafka?**
A: No, this deploys a new Strimzi-managed cluster. Migration from existing Kafka requires MirrorMaker2.

**Q: How do I add a new topic?**
A: Create a KafkaTopic CR and apply it. See README.md for examples.

**Q: What happens if a broker fails?**
A: With replication factor 3 and min ISR 2, the cluster continues operating with automatic failover (< 1 second).

**Q: How do I scale brokers?**
A: Update `spec.kafka.replicas` in the kafka-patch.yaml and apply. Cruise Control handles rebalancing.

**Q: Where are my credentials stored?**
A: In Kubernetes secrets (one per user). Mount them as environment variables in your pods.

**Q: How do I monitor consumer lag?**
A: Use Prometheus metrics `kafka_server_fetcher_lag_consumer_lag` or Grafana dashboards.

**Q: Can I use this in development?**
A: Yes, use the staging configuration locally with minikube or kind.

**Q: How do I upgrade Kafka version?**
A: Update version in kafka-cluster.yaml, apply via GitOps. Strimzi handles rolling upgrade.

## Change Log

### Version 1.0 (2024-12-18)
- Initial Kafka infrastructure with Strimzi operator
- KRaft mode (no Zookeeper)
- 13 pre-defined topics for NexusGames
- 10 users with SCRAM-SHA-512 and ACLs
- Staging and production overlays
- Complete documentation suite
- Operational scripts (deploy, validate, credentials, cleanup)
- Prometheus monitoring with 11 alerts
- Network policies and security hardening

---

**Version**: 1.0
**Last Updated**: 2024-12-18
**Status**: Production Ready
**Maintained By**: Platform Engineering Team

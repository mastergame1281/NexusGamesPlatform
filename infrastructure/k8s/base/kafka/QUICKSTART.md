# Kafka Quick Start Guide

This guide helps you quickly deploy Kafka on Kubernetes using Strimzi operator.

## Prerequisites

- Kubernetes cluster (1.23+)
- kubectl configured
- 4Gi+ available memory (staging), 12Gi+ (production)
- Storage class available

## Quick Deploy - Staging

Deploy a single-broker Kafka cluster for development:

```bash
# 1. Deploy Kafka (staging configuration)
kubectl apply -k infrastructure/k8s/overlays/staging/kafka

# 2. Wait for operator (2-3 minutes)
kubectl wait --for=condition=Ready pod -l name=strimzi-cluster-operator -n kafka --timeout=300s

# 3. Wait for Kafka cluster (5-7 minutes)
kubectl wait kafka/nexusgames-kafka --for=condition=Ready --timeout=600s -n kafka

# 4. Verify deployment
kubectl get pods -n kafka
```

Expected output:
```
NAME                                          READY   STATUS    RESTARTS   AGE
nexusgames-kafka-entity-operator-...          3/3     Running   0          3m
nexusgames-kafka-kafka-0                      1/1     Running   0          5m
strimzi-cluster-operator-...                  1/1     Running   0          7m
```

## Test Kafka Connection

### Get User Credentials

```bash
# Get password for gammatrix-core user
kubectl get secret gammatrix-core -n kafka -o jsonpath='{.data.password}' | base64 -d
echo ""
```

### Port Forward to Kafka

```bash
# Forward Kafka port to localhost
kubectl port-forward -n kafka nexusgames-kafka-kafka-0 9092:9092
```

### Test with kafka-console (from another terminal)

```bash
# Download Kafka tools (if not installed)
# wget https://archive.apache.org/dist/kafka/3.6.1/kafka_2.13-3.6.1.tgz
# tar -xzf kafka_2.13-3.6.1.tgz
# cd kafka_2.13-3.6.1

# Produce test message
echo "Hello NexusGames" | bin/kafka-console-producer.sh \
  --bootstrap-server localhost:9092 \
  --topic game-events

# Consume test message
bin/kafka-console-consumer.sh \
  --bootstrap-server localhost:9092 \
  --topic game-events \
  --from-beginning
```

### Test from Pod

```bash
# Execute into Kafka broker
kubectl exec -it nexusgames-kafka-kafka-0 -n kafka -c kafka -- bash

# List topics
bin/kafka-topics.sh --bootstrap-server localhost:9092 --list

# Describe topic
bin/kafka-topics.sh --bootstrap-server localhost:9092 --describe --topic game-events

# Produce message
echo "test message" | bin/kafka-console-producer.sh --bootstrap-server localhost:9092 --topic game-events

# Consume message
bin/kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic game-events --from-beginning --max-messages 1
```

## Application Integration

### Connection Details

**Staging Environment**:
- Bootstrap servers: `nexusgames-kafka-kafka-bootstrap.kafka.svc.cluster.local:9092`
- Protocol: PLAINTEXT (no TLS)
- Authentication: SCRAM-SHA-512

**Production Environment**:
- Bootstrap servers: `nexusgames-kafka-kafka-bootstrap.kafka.svc.cluster.local:9093`
- Protocol: SASL_SSL (TLS enabled)
- Authentication: SCRAM-SHA-512

### Node.js Example

```javascript
const { Kafka } = require('kafkajs');

// Get credentials from Kubernetes secret mounted as environment variables
const kafka = new Kafka({
  clientId: 'gammatrix-core',
  brokers: [process.env.KAFKA_BOOTSTRAP_SERVERS],
  ssl: process.env.KAFKA_SSL_ENABLED === 'true',
  sasl: {
    mechanism: 'scram-sha-512',
    username: process.env.KAFKA_USERNAME,
    password: process.env.KAFKA_PASSWORD,
  },
});

// Producer
const producer = kafka.producer();
await producer.connect();
await producer.send({
  topic: 'game-events',
  messages: [
    {
      key: 'game-123',
      value: JSON.stringify({ gameId: '123', event: 'round_completed' }),
    },
  ],
});

// Consumer
const consumer = kafka.consumer({ groupId: 'gammatrix-core-group' });
await consumer.connect();
await consumer.subscribe({ topic: 'game-events' });
await consumer.run({
  eachMessage: async ({ topic, partition, message }) => {
    console.log({
      topic,
      partition,
      offset: message.offset,
      value: message.value.toString(),
    });
  },
});
```

### Kubernetes Secret for Application

Mount Kafka credentials in your application pod:

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: my-app
spec:
  containers:
    - name: app
      image: my-app:latest
      env:
        # Bootstrap servers
        - name: KAFKA_BOOTSTRAP_SERVERS
          value: "nexusgames-kafka-kafka-bootstrap.kafka.svc.cluster.local:9092"

        # Authentication
        - name: KAFKA_USERNAME
          value: "gammatrix-core"

        - name: KAFKA_PASSWORD
          valueFrom:
            secretKeyRef:
              name: gammatrix-core
              key: password

        # SSL configuration (production)
        - name: KAFKA_SSL_ENABLED
          value: "false"  # true for production
```

## Common Operations

### Check Cluster Status

```bash
# Kafka cluster status
kubectl get kafka nexusgames-kafka -n kafka

# All Kafka resources
kubectl get kafka,kafkatopic,kafkauser -n kafka

# Broker pods
kubectl get pods -l strimzi.io/cluster=nexusgames-kafka -n kafka
```

### View Logs

```bash
# Operator logs
kubectl logs -n kafka -l name=strimzi-cluster-operator -f

# Broker logs
kubectl logs -n kafka nexusgames-kafka-kafka-0 -c kafka -f

# Entity operator logs
kubectl logs -n kafka nexusgames-kafka-entity-operator-0 -c topic-operator -f
```

### List Topics

```bash
kubectl get kafkatopics -n kafka

# Or from broker pod
kubectl exec -n kafka nexusgames-kafka-kafka-0 -c kafka -- \
  bin/kafka-topics.sh --bootstrap-server localhost:9092 --list
```

### List Users

```bash
kubectl get kafkausers -n kafka

# Get user credentials
kubectl get secret <username> -n kafka -o yaml
```

### Check Metrics

```bash
# Port forward Prometheus metrics
kubectl port-forward -n kafka nexusgames-kafka-kafka-0 9404:9404

# Fetch metrics
curl http://localhost:9404/metrics
```

## Cleanup

### Delete Kafka Cluster (Keep Operator)

```bash
kubectl delete kafka nexusgames-kafka -n kafka
```

### Delete Everything

```bash
# Delete all Kafka resources
kubectl delete -k infrastructure/k8s/overlays/staging/kafka

# Note: PVCs are retained by default for data safety
# To delete PVCs:
kubectl delete pvc -n kafka -l strimzi.io/cluster=nexusgames-kafka
```

## Troubleshooting

### Operator Not Starting

```bash
# Check operator pod
kubectl get pods -n kafka -l name=strimzi-cluster-operator

# Check logs
kubectl logs -n kafka -l name=strimzi-cluster-operator

# Check events
kubectl get events -n kafka --sort-by='.lastTimestamp'
```

### Kafka Cluster Not Ready

```bash
# Check Kafka CR status
kubectl describe kafka nexusgames-kafka -n kafka

# Check broker pod
kubectl describe pod nexusgames-kafka-kafka-0 -n kafka

# Check broker logs
kubectl logs -n kafka nexusgames-kafka-kafka-0 -c kafka
```

### Topics Not Created

```bash
# Check topic status
kubectl describe kafkatopic game-events -n kafka

# Check topic operator logs
kubectl logs -n kafka nexusgames-kafka-entity-operator-0 -c topic-operator
```

### Connection Issues

```bash
# Verify service
kubectl get svc -n kafka nexusgames-kafka-kafka-bootstrap

# Test connectivity from another pod
kubectl run kafka-test -it --rm --restart=Never --image=ubuntu -- bash
apt-get update && apt-get install -y telnet
telnet nexusgames-kafka-kafka-bootstrap.kafka.svc.cluster.local 9092
```

## Next Steps

1. **Production Deployment**: Review [README.md](README.md) for production configuration
2. **Monitoring**: Set up Prometheus and Grafana dashboards
3. **Backup Strategy**: Configure MirrorMaker2 for cross-cluster replication
4. **Performance Tuning**: Adjust partitions, replicas, and resources based on load
5. **Security**: Enable TLS and proper ACLs for production

## Resources

- [Full Documentation](README.md)
- [Strimzi Docs](https://strimzi.io/docs/operators/latest/overview.html)
- [Kafka Docs](https://kafka.apache.org/documentation/)

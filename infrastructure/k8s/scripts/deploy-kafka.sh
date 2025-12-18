#!/bin/bash
# Deploy Kafka with Strimzi Operator
# Usage: ./deploy-kafka.sh [staging|production]

set -euo pipefail

ENVIRONMENT="${1:-staging}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../../.." && pwd)"
KAFKA_OVERLAY="${REPO_ROOT}/infrastructure/k8s/overlays/${ENVIRONMENT}/kafka"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo_info() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

echo_warn() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

echo_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Validate environment
if [[ ! "$ENVIRONMENT" =~ ^(staging|production)$ ]]; then
    echo_error "Invalid environment: $ENVIRONMENT"
    echo "Usage: $0 [staging|production]"
    exit 1
fi

# Check if overlay exists
if [[ ! -d "$KAFKA_OVERLAY" ]]; then
    echo_error "Kafka overlay not found: $KAFKA_OVERLAY"
    exit 1
fi

echo_info "Deploying Kafka to ${ENVIRONMENT} environment..."
echo_info "Using overlay: ${KAFKA_OVERLAY}"

# Check kubectl connectivity
if ! kubectl cluster-info &>/dev/null; then
    echo_error "Cannot connect to Kubernetes cluster"
    exit 1
fi

# Validate kustomization
echo_info "Validating Kustomization..."
if ! kubectl kustomize "$KAFKA_OVERLAY" >/dev/null; then
    echo_error "Kustomization validation failed"
    exit 1
fi

# Apply Kafka manifests
echo_info "Applying Kafka manifests..."
kubectl apply -k "$KAFKA_OVERLAY"

# Wait for Strimzi operator
echo_info "Waiting for Strimzi operator to be ready..."
if ! kubectl wait --for=condition=Ready pod \
    -l name=strimzi-cluster-operator \
    -n kafka \
    --timeout=300s; then
    echo_error "Strimzi operator failed to become ready"
    echo_info "Checking operator logs:"
    kubectl logs -n kafka -l name=strimzi-cluster-operator --tail=50
    exit 1
fi

echo_info "Strimzi operator is ready"

# Wait for Kafka cluster
echo_info "Waiting for Kafka cluster to be ready (this may take 5-10 minutes)..."
TIMEOUT=600
if [[ "$ENVIRONMENT" == "production" ]]; then
    TIMEOUT=900  # Longer timeout for production (3 brokers)
fi

if ! kubectl wait kafka/nexusgames-kafka \
    --for=condition=Ready \
    --timeout=${TIMEOUT}s \
    -n kafka; then
    echo_error "Kafka cluster failed to become ready"
    echo_info "Checking Kafka cluster status:"
    kubectl describe kafka nexusgames-kafka -n kafka
    echo_info "Checking broker pod logs:"
    kubectl logs -n kafka nexusgames-kafka-kafka-0 -c kafka --tail=50 2>/dev/null || true
    exit 1
fi

echo_info "Kafka cluster is ready"

# Verify topics
echo_info "Verifying Kafka topics..."
TOPIC_COUNT=$(kubectl get kafkatopics -n kafka --no-headers 2>/dev/null | wc -l)
echo_info "Found ${TOPIC_COUNT} topics"

# Verify users
echo_info "Verifying Kafka users..."
USER_COUNT=$(kubectl get kafkausers -n kafka --no-headers 2>/dev/null | wc -l)
echo_info "Found ${USER_COUNT} users"

# Display cluster information
echo ""
echo_info "========================================="
echo_info "Kafka Deployment Complete"
echo_info "========================================="
echo_info "Environment: ${ENVIRONMENT}"
echo_info "Namespace: kafka"
echo ""

# Get broker count
BROKER_COUNT=$(kubectl get pods -n kafka -l strimzi.io/kind=Kafka --no-headers 2>/dev/null | wc -l)
echo_info "Kafka Brokers: ${BROKER_COUNT}"

# Get bootstrap service
BOOTSTRAP_SVC=$(kubectl get svc -n kafka nexusgames-kafka-kafka-bootstrap -o jsonpath='{.metadata.name}' 2>/dev/null || echo "N/A")
echo_info "Bootstrap Service: ${BOOTSTRAP_SVC}.kafka.svc.cluster.local"

if [[ "$ENVIRONMENT" == "staging" ]]; then
    echo_info "Plain Port: 9092"
else
    echo_info "Plain Port: 9092"
    echo_info "TLS Port: 9093"
fi

echo ""
echo_info "========================================="
echo_info "Useful Commands"
echo_info "========================================="
echo ""
echo "# View Kafka cluster status"
echo "kubectl get kafka nexusgames-kafka -n kafka"
echo ""
echo "# List all Kafka resources"
echo "kubectl get kafka,kafkatopic,kafkauser -n kafka"
echo ""
echo "# View broker pods"
echo "kubectl get pods -n kafka -l strimzi.io/cluster=nexusgames-kafka"
echo ""
echo "# View operator logs"
echo "kubectl logs -n kafka -l name=strimzi-cluster-operator -f"
echo ""
echo "# View broker logs"
echo "kubectl logs -n kafka nexusgames-kafka-kafka-0 -c kafka -f"
echo ""
echo "# Get user credentials"
echo "kubectl get secret <username> -n kafka -o jsonpath='{.data.password}' | base64 -d"
echo ""
echo "# Port forward to Kafka"
echo "kubectl port-forward -n kafka nexusgames-kafka-kafka-0 9092:9092"
echo ""

echo_info "Deployment completed successfully!"

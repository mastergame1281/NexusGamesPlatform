#!/bin/bash
# Get Kafka user credentials
# Usage: ./get-kafka-credentials.sh [username]

set -euo pipefail

NAMESPACE="kafka"
USERNAME="${1:-}"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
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

# Function to display credentials for a user
show_credentials() {
    local user=$1

    echo ""
    echo -e "${BLUE}=========================================${NC}"
    echo -e "${BLUE}User: ${user}${NC}"
    echo -e "${BLUE}=========================================${NC}"

    # Check if secret exists
    if ! kubectl get secret "$user" -n $NAMESPACE &>/dev/null; then
        echo_error "Secret for user '$user' not found"
        return 1
    fi

    # Get password
    PASSWORD=$(kubectl get secret "$user" -n $NAMESPACE -o jsonpath='{.data.password}' 2>/dev/null | base64 -d)

    # Get SASL mechanism
    SASL_MECHANISM=$(kubectl get kafkauser "$user" -n $NAMESPACE -o jsonpath='{.spec.authentication.type}' 2>/dev/null)

    # Get bootstrap servers
    BOOTSTRAP_PLAIN="nexusgames-kafka-kafka-bootstrap.kafka.svc.cluster.local:9092"
    BOOTSTRAP_TLS="nexusgames-kafka-kafka-bootstrap.kafka.svc.cluster.local:9093"

    # Display connection details
    echo ""
    echo "Authentication Type: ${SASL_MECHANISM}"
    echo "Username: ${user}"
    echo "Password: ${PASSWORD}"
    echo ""
    echo "Bootstrap Servers (Plain): ${BOOTSTRAP_PLAIN}"
    echo "Bootstrap Servers (TLS): ${BOOTSTRAP_TLS}"
    echo ""

    # Display connection string examples
    echo -e "${GREEN}Connection Examples:${NC}"
    echo ""

    # Java/Spring Boot
    echo "# Java/Spring Boot (application.properties)"
    echo "spring.kafka.bootstrap-servers=${BOOTSTRAP_PLAIN}"
    echo "spring.kafka.properties.sasl.mechanism=SCRAM-SHA-512"
    echo "spring.kafka.properties.security.protocol=SASL_PLAINTEXT"
    echo "spring.kafka.properties.sasl.jaas.config=org.apache.kafka.common.security.scram.ScramLoginModule required username=\"${user}\" password=\"${PASSWORD}\";"
    echo ""

    # Node.js (KafkaJS)
    echo "# Node.js (KafkaJS)"
    cat <<EOF
const kafka = new Kafka({
  clientId: '${user}',
  brokers: ['${BOOTSTRAP_PLAIN}'],
  sasl: {
    mechanism: 'scram-sha-512',
    username: '${user}',
    password: '${PASSWORD}',
  },
});
EOF
    echo ""

    # Python (kafka-python)
    echo "# Python (kafka-python)"
    cat <<EOF
from kafka import KafkaProducer, KafkaConsumer

producer = KafkaProducer(
    bootstrap_servers=['${BOOTSTRAP_PLAIN}'],
    security_protocol='SASL_PLAINTEXT',
    sasl_mechanism='SCRAM-SHA-512',
    sasl_plain_username='${user}',
    sasl_plain_password='${PASSWORD}'
)
EOF
    echo ""

    # Environment variables for K8s deployment
    echo "# Kubernetes Deployment (Environment Variables)"
    cat <<EOF
env:
  - name: KAFKA_BOOTSTRAP_SERVERS
    value: "${BOOTSTRAP_PLAIN}"
  - name: KAFKA_USERNAME
    value: "${user}"
  - name: KAFKA_PASSWORD
    valueFrom:
      secretKeyRef:
        name: ${user}
        key: password
  - name: KAFKA_SASL_MECHANISM
    value: "SCRAM-SHA-512"
  - name: KAFKA_SECURITY_PROTOCOL
    value: "SASL_PLAINTEXT"
EOF
    echo ""

    # Display ACLs
    echo -e "${GREEN}Authorized Topics:${NC}"
    kubectl get kafkauser "$user" -n $NAMESPACE -o jsonpath='{range .spec.authorization.acls[*]}{.resource.name}{"\t"}{.operations}{"\n"}{end}' 2>/dev/null | grep -v "^$" | sort -u
    echo ""
}

# Main logic
if [[ -z "$USERNAME" ]]; then
    # No username provided, list all users
    echo_info "Available Kafka users:"
    echo ""
    kubectl get kafkausers -n $NAMESPACE -o custom-columns=NAME:.metadata.name,TYPE:.spec.authentication.type,READY:.status.conditions[0].status 2>/dev/null
    echo ""
    echo "Usage: $0 <username>"
    echo "Example: $0 gammatrix-core"
    exit 0
fi

# Check if user exists
if ! kubectl get kafkauser "$USERNAME" -n $NAMESPACE &>/dev/null; then
    echo_error "Kafka user '$USERNAME' not found"
    echo_info "Available users:"
    kubectl get kafkausers -n $NAMESPACE -o custom-columns=NAME:.metadata.name 2>/dev/null
    exit 1
fi

# Show credentials for the specified user
show_credentials "$USERNAME"

# Security warning
echo ""
echo_warn "========================================="
echo_warn "SECURITY WARNING"
echo_warn "========================================="
echo_warn "These credentials provide access to Kafka."
echo_warn "Store them securely and never commit to version control."
echo_warn "Use Kubernetes secrets in applications."
echo ""

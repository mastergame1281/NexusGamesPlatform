#!/bin/bash

# NexusGames - Minikube Local Development Setup
# Optimized for desktop Kubernetes development

set -e

echo "🎮 NexusGames Minikube Setup"
echo "================================"

# Configuration
MINIKUBE_CPUS=${MINIKUBE_CPUS:-6}
MINIKUBE_MEMORY=${MINIKUBE_MEMORY:-12288}  # 12GB
MINIKUBE_DISK=${MINIKUBE_DISK:-40g}
MINIKUBE_DRIVER=${MINIKUBE_DRIVER:-docker}
MINIKUBE_HOME=${MINIKUBE_HOME:-$HOME/.minikube}

# Set Minikube home directory
export MINIKUBE_HOME

# Create directory if it doesn't exist
if [ ! -d "$MINIKUBE_HOME" ]; then
    echo "📁 Creating Minikube home directory at $MINIKUBE_HOME..."
    mkdir -p "$MINIKUBE_HOME"
fi

echo "💾 Using Minikube home: $MINIKUBE_HOME"

# Check prerequisites
command -v minikube >/dev/null 2>&1 || { echo "❌ minikube not installed. Download from https://minikube.sigs.k8s.io/"; exit 1; }
command -v kubectl >/dev/null 2>&1 || { echo "❌ kubectl not installed."; exit 1; }
command -v helm >/dev/null 2>&1 || { echo "⚠️  helm not installed - optional but recommended"; }

echo "✅ Prerequisites checked"

# Start Minikube
echo "🚀 Starting Minikube cluster..."
minikube start \
  --cpus=$MINIKUBE_CPUS \
  --memory=$MINIKUBE_MEMORY \
  --disk-size=$MINIKUBE_DISK \
  --driver=$MINIKUBE_DRIVER \
  --kubernetes-version=v1.28.3 \
  --addons=ingress,metrics-server,dashboard,storage-provisioner

echo "✅ Minikube started"

# Enable addons
echo "📦 Enabling addons..."
minikube addons enable ingress
minikube addons enable metrics-server
minikube addons enable dashboard
minikube addons enable storage-provisioner

echo "✅ Addons enabled"

# Set context
kubectl config use-context minikube

# Create namespaces
echo "📁 Creating namespaces..."
kubectl apply -f infrastructure/kubernetes/namespaces/namespaces.yaml

# Apply storage classes
echo "💾 Setting up storage..."
kubectl apply -f infrastructure/local/storage/storage-classes.yaml

# Deploy infrastructure services
echo "🗄️  Deploying data layer..."
kubectl apply -f infrastructure/local/data/postgres.yaml
kubectl apply -f infrastructure/local/data/redis.yaml

echo "📨 Deploying messaging..."
kubectl apply -f infrastructure/local/messaging/zookeeper.yaml
kubectl apply -f infrastructure/local/messaging/kafka.yaml

# Wait for data layer
echo "⏳ Waiting for data layer to be ready..."
kubectl wait --for=condition=ready pod -l app=postgres -n data --timeout=120s
kubectl wait --for=condition=ready pod -l app=redis -n data --timeout=120s
kubectl wait --for=condition=ready pod -l app=kafka -n messaging --timeout=180s

echo "✅ Infrastructure services ready"

# Display cluster info
echo ""
echo "================================"
echo "🎉 Minikube cluster ready!"
echo "================================"
echo ""
echo "📊 Cluster Info:"
kubectl cluster-info
echo ""
echo "💾 Minikube Location:"
echo "  MINIKUBE_HOME: $MINIKUBE_HOME"
echo ""
echo "📝 Useful Commands:"
echo "  minikube dashboard          - Open Kubernetes dashboard"
echo "  minikube tunnel             - Expose LoadBalancer services"
echo "  kubectl get all -A          - View all resources"
echo "  minikube stop               - Stop cluster"
echo "  minikube delete             - Delete cluster"
echo ""
echo "🚀 Next Steps:"
echo "  1. Deploy agents: ./scripts/deploy-agents-local.sh"
echo "  2. Access services: minikube service list"
echo "  3. View logs: kubectl logs -f <pod-name> -n <namespace>"
echo ""

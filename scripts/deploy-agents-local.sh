#!/bin/bash

# Deploy NexusGames agents to local Minikube cluster

set -e

echo "🚀 Deploying NexusGames Agents to Minikube"
echo "==========================================="

# Check if minikube is running
if ! minikube status | grep -q "Running"; then
    echo "❌ Minikube is not running. Start it with: ./scripts/minikube-setup.sh"
    exit 1
fi

# Set context
kubectl config use-context minikube

# Ensure we're using minikube's docker daemon for local builds
echo "🔧 Configuring Docker to use Minikube daemon..."
eval $(minikube docker-env)

echo "🏗️  Building Docker images..."

# Build images directly in minikube
docker build -t nexusgames/gammatrix-core:local ./agents/gammatrix-core
docker build -t nexusgames/casino-engine:local ./agents/casino-engine
docker build -t nexusgames/money-matrix:local ./agents/money-matrix
docker build -t nexusgames/partner-matrix:local ./agents/partner-matrix
docker build -t nexusgames/data-hub:local ./agents/data-hub

echo "✅ Images built"

# Deploy agents
echo "📦 Deploying agents to Kubernetes..."
kubectl apply -f infrastructure/local/agents/

# Wait for deployments
echo "⏳ Waiting for agents to be ready..."
kubectl wait --for=condition=available deployment/gammatrix-core -n applications --timeout=120s || true

echo ""
echo "================================"
echo "✅ Deployment complete!"
echo "================================"
echo ""
echo "📊 Service Status:"
kubectl get pods -n applications
echo ""
echo "🌐 Access services:"
echo "  GamMatrix Core:  http://$(minikube ip):30001"
echo "  Kafka UI:        http://$(minikube ip):30080"
echo ""
echo "💡 Port forwarding (optional):"
echo "  kubectl port-forward -n applications svc/gammatrix-core 8001:8001"
echo ""

#!/bin/bash
set -e

NAMESPACE=${NAMESPACE:-applications}
RELEASE=${RELEASE:-kong-gateway}

echo "=== Kong Gateway Validation ==="
echo "Namespace: $NAMESPACE"
echo "Release: $RELEASE"
echo ""

# Check Kong deployment
echo "1. Checking Kong deployment..."
kubectl get deployment -n $NAMESPACE ${RELEASE}-kong
echo "✓ Deployment exists"
echo ""

# Check Kong pods
echo "2. Checking Kong pods..."
POD_COUNT=$(kubectl get pods -n $NAMESPACE -l app.kubernetes.io/name=kong -o json | jq '.items | length')
if [ "$POD_COUNT" -gt 0 ]; then
  echo "✓ Found $POD_COUNT Kong pod(s)"
else
  echo "✗ No Kong pods found"
  exit 1
fi
echo ""

# Check Kong health
echo "3. Checking Kong health..."
kubectl exec -n $NAMESPACE deployment/${RELEASE}-kong -- kong health
echo "✓ Kong is healthy"
echo ""

# Check declarative config
echo "4. Checking declarative config loaded..."
POD_NAME=$(kubectl get pods -n $NAMESPACE -l app.kubernetes.io/name=kong -o jsonpath='{.items[0].metadata.name}')
CONFIG_HASH=$(kubectl exec -n $NAMESPACE $POD_NAME -- curl -s http://localhost:8001/status | jq -r '.configuration_hash')
if [ -n "$CONFIG_HASH" ] && [ "$CONFIG_HASH" != "null" ]; then
  echo "✓ Declarative config loaded (hash: $CONFIG_HASH)"
else
  echo "✗ Declarative config not loaded"
  exit 1
fi
echo ""

# Check services count
echo "5. Checking backend services..."
SERVICES_COUNT=$(kubectl exec -n $NAMESPACE $POD_NAME -- curl -s http://localhost:8001/services | jq '.data | length')
echo "✓ Found $SERVICES_COUNT backend services"
echo ""

# Check routes count
echo "6. Checking routes..."
ROUTES_COUNT=$(kubectl exec -n $NAMESPACE $POD_NAME -- curl -s http://localhost:8001/routes | jq '.data | length')
echo "✓ Found $ROUTES_COUNT routes"
echo ""

# Check plugins
echo "7. Checking global plugins..."
PLUGINS_COUNT=$(kubectl exec -n $NAMESPACE $POD_NAME -- curl -s http://localhost:8001/plugins | jq '.data | length')
echo "✓ Found $PLUGINS_COUNT plugins enabled"
echo ""

echo "=== Validation Complete ==="
echo "All checks passed ✓"

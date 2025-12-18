#!/bin/bash
# infrastructure/pipelines/scripts/wait-argocd-sync.sh
# Wait for ArgoCD App-of-Apps to sync all applications

set -e

APP_NAME=${1:-"nexusgames-apps"}
TIMEOUT=${2:-600}
INTERVAL=10

echo "Waiting for ArgoCD application '$APP_NAME' to sync..."

start_time=$(date +%s)

while true; do
  current_time=$(date +%s)
  elapsed=$((current_time - start_time))

  if [ $elapsed -ge $TIMEOUT ]; then
    echo "ERROR: Timeout waiting for sync after ${TIMEOUT}s"
    exit 1
  fi

  # Get sync status
  SYNC_STATUS=$(kubectl get application $APP_NAME -n argocd -o jsonpath='{.status.sync.status}' 2>/dev/null || echo "Unknown")
  HEALTH_STATUS=$(kubectl get application $APP_NAME -n argocd -o jsonpath='{.status.health.status}' 2>/dev/null || echo "Unknown")

  echo "[$elapsed s] Sync: $SYNC_STATUS, Health: $HEALTH_STATUS"

  if [ "$SYNC_STATUS" == "Synced" ] && [ "$HEALTH_STATUS" == "Healthy" ]; then
    echo "SUCCESS: Application is synced and healthy!"
    exit 0
  fi

  if [ "$HEALTH_STATUS" == "Degraded" ]; then
    echo "WARNING: Application health is degraded, checking child apps..."
    kubectl get applications -n argocd -o wide
  fi

  sleep $INTERVAL
done

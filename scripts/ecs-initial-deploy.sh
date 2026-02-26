#!/usr/bin/env bash
# scripts/ecs-initial-deploy.sh
# One-time bootstrap: build all service images, push to ECR, deploy to ECS
#
# Usage:
#   ./scripts/ecs-initial-deploy.sh                   # Deploy all services
#   ./scripts/ecs-initial-deploy.sh auth-service       # Deploy single service
#   ./scripts/ecs-initial-deploy.sh --create-databases # Create RDS databases only
#
# Prerequisites:
#   - AWS CLI configured with jamesbond-prod-cicd credentials
#   - Docker running
#   - Run from repo root (G:/nativeHub/NexusGamesPlatform)

set -euo pipefail

# ─── Configuration ───────────────────────────────────────────────────────────
AWS_REGION="ap-south-1"
ECR_REGISTRY="085122411184.dkr.ecr.ap-south-1.amazonaws.com"
ECR_PREFIX="jamesbond-prod/app/jamesbond"
ECS_CLUSTER="jamesbond-prod-cluster"
RDS_HOST="jamesbond-prod-db.cb4aumygw2e9.ap-south-1.rds.amazonaws.com"
RDS_PORT="5432"
RDS_USER="postgres"

# Service definitions: name|dockerfile|context|database
# Casino-engine sub-services use the casino-engine build context
declare -a SERVICES=(
  "auth-service|agents/auth-service/Dockerfile|.|auth_db"
  "gammatrix-core|agents/gammatrix-core/Dockerfile|.|gammatrix_db"
  "money-matrix|agents/money-matrix/Dockerfile|.|money_db"
  "partner-matrix|agents/partner-matrix/Dockerfile|.|partner_db"
  "bonus-engine|agents/bonus-engine/Dockerfile|.|bonus_db"
  "white-label-engine|agents/white-label-engine/Dockerfile|.|whitelabel_db"
  "compliance-engine|agents/compliance-engine/Dockerfile|.|compliance_db"
  "notification-gateway|agents/notification-gateway/Dockerfile|.|notification_db"
  "analytics-platform|agents/analytics-platform/Dockerfile|.|analytics_db"
  "data-hub-go|agents/data-hub-go/Dockerfile|.|datahub_db"
  "game-catalog|agents/casino-engine/services/game-catalog/Dockerfile|agents/casino-engine|casino_db"
  "provider-integration|agents/casino-engine/services/provider-integration/Dockerfile|agents/casino-engine|casino_db"
  "lobby-service|agents/casino-engine/services/lobby-service/Dockerfile|agents/casino-engine|casino_db"
  "session-service|agents/casino-engine/services/session-service/Dockerfile|agents/casino-engine|casino_db"
  "free-rounds|agents/casino-engine/services/free-rounds/Dockerfile|agents/casino-engine|casino_db"
  "content-service|agents/casino-engine/services/content-service/Dockerfile|agents/casino-engine|casino_db"
  "aggregator-integration|agents/casino-engine/services/aggregator-integration/Dockerfile|agents/casino-engine|casino_db"
)

# Unique databases to create
declare -a DATABASES=(
  "auth_db"
  "gammatrix_db"
  "money_db"
  "partner_db"
  "bonus_db"
  "whitelabel_db"
  "compliance_db"
  "notification_db"
  "analytics_db"
  "datahub_db"
  "casino_db"
)

# ─── Functions ───────────────────────────────────────────────────────────────

log() { echo "[$(date '+%H:%M:%S')] $*"; }
err() { echo "[$(date '+%H:%M:%S')] ERROR: $*" >&2; }

ecr_login() {
  log "Logging into ECR: $ECR_REGISTRY..."
  aws ecr get-login-password --region "$AWS_REGION" | \
    docker login --username AWS --password-stdin "$ECR_REGISTRY"
}

build_and_push() {
  local name="$1" dockerfile="$2" context="$3"
  local image="${ECR_REGISTRY}/${ECR_PREFIX}/${name}:latest"

  log "Building $name..."
  docker build -t "$image" -f "$dockerfile" "$context" || {
    err "Build failed for $name"
    return 1
  }

  log "Pushing $name..."
  docker push "$image" || {
    err "Push failed for $name"
    return 1
  }

  log "Successfully pushed $image"
}

deploy_ecs_service() {
  local name="$1"
  local ecs_service="jamesbond-prod-${name}"

  log "Forcing new deployment for $ecs_service..."
  aws ecs update-service \
    --region "$AWS_REGION" \
    --cluster "$ECS_CLUSTER" \
    --service "$ecs_service" \
    --force-new-deployment \
    --query 'service.serviceName' \
    --output text 2>/dev/null || {
    err "Failed to update ECS service: $ecs_service (may not exist yet)"
    return 1
  }
}

create_databases() {
  if [ -z "${RDS_PASSWORD:-}" ]; then
    echo -n "Enter RDS master password: "
    read -rs RDS_PASSWORD
    echo
  fi

  log "Creating databases on $RDS_HOST..."
  for db in "${DATABASES[@]}"; do
    log "  Creating database: $db"
    PGPASSWORD="$RDS_PASSWORD" psql \
      -h "$RDS_HOST" -p "$RDS_PORT" -U "$RDS_USER" -d "postgres" \
      -c "CREATE DATABASE $db;" 2>/dev/null || {
      log "  Database $db already exists (or error) — skipping"
    }
  done
  log "Database creation complete."
}

# ─── Main ────────────────────────────────────────────────────────────────────

TARGET="${1:-all}"

if [ "$TARGET" = "--create-databases" ]; then
  create_databases
  exit 0
fi

ecr_login

FAILED=()
SUCCEEDED=()

for entry in "${SERVICES[@]}"; do
  IFS='|' read -r name dockerfile context database <<< "$entry"

  # If targeting a specific service, skip others
  if [ "$TARGET" != "all" ] && [ "$TARGET" != "$name" ]; then
    continue
  fi

  log "━━━ Processing: $name ━━━"

  if build_and_push "$name" "$dockerfile" "$context"; then
    if deploy_ecs_service "$name"; then
      SUCCEEDED+=("$name")
    else
      FAILED+=("$name (push ok, deploy failed)")
    fi
  else
    FAILED+=("$name (build failed)")
  fi

  echo ""
done

# Summary
echo "=========================================="
echo "DEPLOYMENT SUMMARY"
echo "=========================================="
echo "Succeeded: ${#SUCCEEDED[@]}"
for s in "${SUCCEEDED[@]}"; do echo "  ✓ $s"; done
if [ ${#FAILED[@]} -gt 0 ]; then
  echo "Failed: ${#FAILED[@]}"
  for f in "${FAILED[@]}"; do echo "  ✗ $f"; done
  exit 1
fi
echo "=========================================="
echo "All services deployed successfully!"

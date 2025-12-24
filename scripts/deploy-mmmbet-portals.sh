#!/bin/bash

################################################################################
# NexusGames mmmbet Portal Deployment Script
# Deploys admin-portal and affiliator-portal to Kubernetes
# Usage: ./scripts/deploy-mmmbet-portals.sh [--build] [--ingress] [--affiliate]
################################################################################

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Configuration
REGISTRY="nexusgames-staging.azurecr.io"
NAMESPACE="applications"
TENANT="mmmbet"
ENVIRONMENT="staging"

# Flags
BUILD_IMAGES=false
DEPLOY_INGRESS=false
CREATE_AFFILIATE=false

# Parse arguments
while [[ $# -gt 0 ]]; do
  case $1 in
    --build)
      BUILD_IMAGES=true
      shift
      ;;
    --ingress)
      DEPLOY_INGRESS=true
      shift
      ;;
    --affiliate)
      CREATE_AFFILIATE=true
      shift
      ;;
    *)
      echo "Unknown option: $1"
      echo "Usage: $0 [--build] [--ingress] [--affiliate]"
      exit 1
      ;;
  esac
done

################################################################################
# Helper Functions
################################################################################

log_info() {
  echo -e "${GREEN}[INFO]${NC} $1"
}

log_warn() {
  echo -e "${YELLOW}[WARN]${NC} $1"
}

log_error() {
  echo -e "${RED}[ERROR]${NC} $1"
}

check_command() {
  if ! command -v $1 &> /dev/null; then
    log_error "$1 is not installed"
    exit 1
  fi
}

################################################################################
# Pre-flight Checks
################################################################################

log_info "Performing pre-flight checks..."

check_command "docker"
check_command "kubectl"
check_command "helm"

# Check Kubernetes access
if ! kubectl cluster-info &> /dev/null; then
  log_error "Cannot connect to Kubernetes cluster"
  exit 1
fi

log_info "✓ All prerequisites met"

################################################################################
# Step 1: Build Docker Images (Optional)
################################################################################

if [ "$BUILD_IMAGES" = true ]; then
  log_info "Building Docker images..."

  # Admin Portal
  log_info "Building admin-portal..."
  cd "../NexusGamesFrontend/nexus-admin-portal"
  docker build -t ${REGISTRY}/admin-portal:latest .
  docker push ${REGISTRY}/admin-portal:latest
  log_info "✓ admin-portal image pushed"
  cd - > /dev/null

  # Affiliator Portal
  log_info "Building affiliator-portal..."
  cd "../NexusGamesFrontend/nexus-affiliator-portal"
  docker build -t ${REGISTRY}/affiliator-portal:latest .
  docker push ${REGISTRY}/affiliator-portal:latest
  log_info "✓ affiliator-portal image pushed"
  cd - > /dev/null
fi

################################################################################
# Step 2: Deploy Portals
################################################################################

log_info "Deploying portals to Kubernetes..."

cd "infrastructure"

# Deploy Admin Portal
log_info "Deploying admin-portal-${TENANT}..."
helm upgrade --install admin-portal-${TENANT} \
  ./helm/frontend-app \
  --namespace ${NAMESPACE} \
  --values ./helm/frontend-app/values-admin-${TENANT}-${ENVIRONMENT}.yaml \
  --set image.repository=${REGISTRY}/admin-portal \
  --set image.tag=latest \
  --wait

log_info "✓ admin-portal deployed"

# Deploy Affiliator Portal
log_info "Deploying affiliator-portal-${TENANT}..."
helm upgrade --install affiliator-portal-${TENANT} \
  ./helm/frontend-app \
  --namespace ${NAMESPACE} \
  --values ./helm/frontend-app/values-affiliator-${TENANT}-${ENVIRONMENT}.yaml \
  --set image.repository=${REGISTRY}/affiliator-portal \
  --set image.tag=latest \
  --wait

log_info "✓ affiliator-portal deployed"

################################################################################
# Step 3: Deploy Ingress Routes (Optional)
################################################################################

if [ "$DEPLOY_INGRESS" = true ]; then
  log_info "Deploying ingress routes..."

  helm upgrade --install nexusgames-ingress \
    ./helm/ingress \
    --namespace ${NAMESPACE} \
    --values ./helm/ingress/values.yaml \
    --values ./helm/ingress/values-${ENVIRONMENT}.yaml \
    --wait

  log_info "✓ Ingress routes deployed"

  # Wait for TLS certificates
  log_info "Waiting for TLS certificates to be issued (max 5 minutes)..."
  for i in {1..60}; do
    ADMIN_CERT=$(kubectl get certificate -n ${NAMESPACE} admin-${TENANT}-${ENVIRONMENT}-tls 2>/dev/null | grep True || echo "")
    AFFILIATE_CERT=$(kubectl get certificate -n ${NAMESPACE} affiliator-${TENANT}-${ENVIRONMENT}-tls 2>/dev/null | grep True || echo "")

    if [ ! -z "$ADMIN_CERT" ] && [ ! -z "$AFFILIATE_CERT" ]; then
      log_info "✓ TLS certificates issued"
      break
    fi

    echo -ne "."
    sleep 5
  done
fi

################################################################################
# Step 4: Verify Deployment
################################################################################

log_info "Verifying deployments..."

# Check pods
ADMIN_PODS=$(kubectl get pods -n ${NAMESPACE} -l app.kubernetes.io/name=admin-portal-${TENANT} -o jsonpath='{.items[*].status.phase}' | grep -o Running | wc -l)
AFFILIATE_PODS=$(kubectl get pods -n ${NAMESPACE} -l app.kubernetes.io/name=affiliator-portal-${TENANT} -o jsonpath='{.items[*].status.phase}' | grep -o Running | wc -l)

if [ $ADMIN_PODS -gt 0 ]; then
  log_info "✓ admin-portal pod running (${ADMIN_PODS} replica)"
else
  log_warn "admin-portal pod not yet running"
fi

if [ $AFFILIATE_PODS -gt 0 ]; then
  log_info "✓ affiliator-portal pod running (${AFFILIATE_PODS} replica)"
else
  log_warn "affiliator-portal pod not yet running"
fi

# Check services
log_info ""
log_info "Services:"
kubectl get svc -n ${NAMESPACE} -l app.kubernetes.io/instance=admin-portal-${TENANT} || true
kubectl get svc -n ${NAMESPACE} -l app.kubernetes.io/instance=affiliator-portal-${TENANT} || true

# Check ingress
if [ "$DEPLOY_INGRESS" = true ]; then
  log_info ""
  log_info "Ingress routes:"
  kubectl get ingress -n ${NAMESPACE} -l app.kubernetes.io/component=admin-portal || true
  kubectl get ingress -n ${NAMESPACE} -l app.kubernetes.io/component=affiliator-portal || true
fi

################################################################################
# Step 5: Create Affiliate User (Optional)
################################################################################

if [ "$CREATE_AFFILIATE" = true ]; then
  log_warn "Affiliate user creation requires manual steps"
  log_info "Run one of these commands:"
  log_info ""
  log_info "Option 1: Direct SQL"
  log_info "  PGPASSWORD=<PASSWORD> psql -h <HOST> -U <USER> -d <DB> -f ./scripts/create-mmmbet-affiliate.sql"
  log_info ""
  log_info "Option 2: Admin Portal (Manual)"
  log_info "  1. Navigate to mmmbet.admin.staging.nexusgames.xyz"
  log_info "  2. Login as tenant admin"
  log_info "  3. Go to Partners → Create Affiliate"
  log_info "  4. Email: affiliate@mmmbet.xyz, Code: AFFILIATE_MMMBET"
fi

################################################################################
# Summary
################################################################################

log_info ""
log_info "======================================"
log_info "Deployment Summary"
log_info "======================================"
log_info "Namespace: ${NAMESPACE}"
log_info "Tenant: ${TENANT}"
log_info "Environment: ${ENVIRONMENT}"
log_info ""
log_info "Admin Portal:"
log_info "  URL: https://${TENANT}.admin.${ENVIRONMENT}.nexusgames.xyz"
log_info "  Service: admin-portal-${TENANT}"
log_info ""
log_info "Affiliator Portal:"
log_info "  URL: https://affiliate.${TENANT}.xyz"
log_info "  Service: affiliator-portal-${TENANT}"
log_info ""
log_info "Next steps:"
log_info "1. Verify DNS propagation: nslookup ${TENANT}.admin.${ENVIRONMENT}.nexusgames.xyz"
log_info "2. Check TLS certificates: kubectl get certificate -n ${NAMESPACE}"
log_info "3. Test endpoints: curl -v https://${TENANT}.admin.${ENVIRONMENT}.nexusgames.xyz/health"
log_info ""
log_info "======================================"

cd - > /dev/null
log_info "✓ Deployment complete!"

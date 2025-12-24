#!/bin/bash

################################################################################
# Deploy mmmbet Portals via ArgoCD - One Command
# Usage: ./scripts/deploy-via-argocd.sh
################################################################################

set -e

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

echo -e "${BLUE}╔════════════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║  Deploy mmmbet Portals via ArgoCD                     ║${NC}"
echo -e "${BLUE}╚════════════════════════════════════════════════════════╝${NC}"
echo ""

# Check git
if ! git rev-parse --git-dir > /dev/null 2>&1; then
  echo "❌ Not in a git repository"
  exit 1
fi

echo -e "${GREEN}✓${NC} Git repository detected"

# Check kubectl
if ! command -v kubectl &> /dev/null; then
  echo "❌ kubectl not found"
  exit 1
fi

echo -e "${GREEN}✓${NC} kubectl installed"

# Check ArgoCD
if ! kubectl get namespace argocd &> /dev/null; then
  echo "❌ ArgoCD not found in cluster"
  exit 1
fi

echo -e "${GREEN}✓${NC} ArgoCD detected in cluster"
echo ""

# Show what will be committed
echo -e "${YELLOW}Files to be committed:${NC}"
echo "  infrastructure/argocd/applications/admin-portal-mmmbet.yaml"
echo "  infrastructure/argocd/applications/affiliator-portal-mmmbet.yaml"
echo "  infrastructure/argocd/applications/player-portal-mmmbet.yaml"
echo "  infrastructure/argocd/applications/nexusgames-ingress.yaml"
echo "  infrastructure/helm/frontend-app/values-admin-mmmbet-staging.yaml"
echo "  infrastructure/helm/frontend-app/values-affiliator-mmmbet-staging.yaml"
echo "  infrastructure/helm/frontend-app/values-player-mmmbet-staging.yaml"
echo "  infrastructure/helm/ingress/values-staging.yaml"
echo "  infrastructure/helm/ingress/templates/frontend-portal-ingress.yaml"
echo "  scripts/create-mmmbet-affiliate.sql"
echo ""

# Confirm
read -p "Continue with deployment? (y/n) " -n 1 -r
echo
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
  echo "❌ Deployment cancelled"
  exit 1
fi

echo ""
echo -e "${YELLOW}Step 1/4: Staging files...${NC}"
git add infrastructure/argocd/applications/
git add infrastructure/helm/frontend-app/values-admin-mmmbet-staging.yaml
git add infrastructure/helm/frontend-app/values-affiliator-mmmbet-staging.yaml
git add infrastructure/helm/frontend-app/values-player-mmmbet-staging.yaml
git add infrastructure/helm/ingress/values-staging.yaml
git add infrastructure/helm/ingress/templates/frontend-portal-ingress.yaml
git add scripts/create-mmmbet-affiliate.sql
echo -e "${GREEN}✓${NC} Files staged"

echo ""
echo -e "${YELLOW}Step 2/4: Committing changes...${NC}"
git commit -m "feat: deploy mmmbet portals via ArgoCD

- Admin Portal: mmmbet.admin.staging.nexusgames.xyz
- Affiliator Portal: affiliate.mmmbet.xyz
- Player Portal: staging.mmmbet.xyz
- Ingress routes and TLS configured
- Uses existing AKS container images"
echo -e "${GREEN}✓${NC} Changes committed"

echo ""
echo -e "${YELLOW}Step 3/4: Pushing to staging branch...${NC}"
git push origin staging
echo -e "${GREEN}✓${NC} Pushed to Git"

echo ""
echo -e "${YELLOW}Step 4/4: Verifying ArgoCD deployment...${NC}"

# Wait a moment for ArgoCD to detect changes
echo "Waiting for ArgoCD to detect changes..."
sleep 3

# Check if applications exist
ADMIN_APP=$(kubectl get application admin-portal-mmmbet -n argocd 2>/dev/null || echo "")
if [ -z "$ADMIN_APP" ]; then
  echo "⚠️  ArgoCD applications not yet created (this may take a minute)"
  echo "Run: kubectl get applications -n argocd -w"
else
  echo -e "${GREEN}✓${NC} ArgoCD applications detected"
fi

echo ""
echo -e "${BLUE}╔════════════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║                   DEPLOYMENT STARTED                  ║${NC}"
echo -e "${BLUE}╚════════════════════════════════════════════════════════╝${NC}"
echo ""

echo -e "${GREEN}✅ Configuration pushed to Git!${NC}"
echo ""
echo "Next steps:"
echo "1. Monitor ArgoCD sync:"
echo "   ${YELLOW}kubectl get applications -n argocd -w${NC}"
echo ""
echo "2. Once synced, create affiliate user:"
echo "   ${YELLOW}PGPASSWORD=<PWD> psql -h <HOST> -U <USER> -d <DB> \\${NC}"
echo "   ${YELLOW}  -f ./scripts/create-mmmbet-affiliate.sql${NC}"
echo ""
echo "3. Test portals:"
echo "   ${YELLOW}curl https://mmmbet.admin.staging.nexusgames.xyz/health${NC}"
echo "   ${YELLOW}curl https://affiliate.mmmbet.xyz/health${NC}"
echo "   ${YELLOW}curl https://staging.mmmbet.xyz/health${NC}"
echo ""
echo "4. Open in browser:"
echo "   ${YELLOW}https://mmmbet.admin.staging.nexusgames.xyz${NC}"
echo "   ${YELLOW}https://affiliate.mmmbet.xyz${NC}"
echo "   ${YELLOW}https://staging.mmmbet.xyz${NC}"
echo ""
echo -e "${BLUE}ArgoCD will automatically deploy your portals!${NC}"

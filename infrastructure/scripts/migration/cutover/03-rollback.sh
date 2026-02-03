#!/bin/bash
# ==================================================
# Rollback from Linode to Azure
# ==================================================

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Configuration
CLOUDFLARE_ZONE_ID="${CLOUDFLARE_ZONE_ID:-}"
CLOUDFLARE_API_TOKEN="${CLOUDFLARE_API_TOKEN:-}"
DOMAIN="${DOMAIN:-api.nexusgames.xyz}"
ROLLBACK_IP="${ROLLBACK_IP:-}"
TTL="${TTL:-60}"
ROLLBACK_LOG="./rollback_$(date +%Y%m%d_%H%M%S).log"

# Try to get rollback IP from file
if [ -z "$ROLLBACK_IP" ] && [ -f "./rollback_ip.txt" ]; then
    ROLLBACK_IP=$(cat ./rollback_ip.txt)
fi

# Validate
if [ -z "$CLOUDFLARE_ZONE_ID" ] || [ -z "$CLOUDFLARE_API_TOKEN" ]; then
    echo -e "${RED}Error: CLOUDFLARE_ZONE_ID and CLOUDFLARE_API_TOKEN are required${NC}"
    exit 1
fi

if [ -z "$ROLLBACK_IP" ]; then
    echo -e "${RED}Error: ROLLBACK_IP (Azure IP) is required${NC}"
    echo "Set ROLLBACK_IP environment variable or ensure rollback_ip.txt exists"
    exit 1
fi

echo -e "${RED}============================================${NC}"
echo -e "${RED}  EMERGENCY ROLLBACK${NC}"
echo -e "${RED}============================================${NC}"
echo ""
echo -e "Domain:      ${YELLOW}$DOMAIN${NC}"
echo -e "Rollback IP: ${YELLOW}$ROLLBACK_IP${NC} (Azure)"
echo ""

# Log function
log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" | tee -a "$ROLLBACK_LOG"
}

log "Starting emergency rollback"

# Confirm rollback
echo -e "${RED}This will revert traffic back to Azure!${NC}"
read -p "Type 'ROLLBACK' to proceed: " CONFIRM
if [ "$CONFIRM" != "ROLLBACK" ]; then
    echo -e "${YELLOW}Rollback cancelled${NC}"
    exit 0
fi

log "Rollback confirmed by operator"

# Step 1: Get DNS record ID
echo -e "${YELLOW}Step 1: Getting DNS record...${NC}"
log "Step 1: Getting DNS record"

DNS_RECORD=$(curl -s -X GET "https://api.cloudflare.com/client/v4/zones/$CLOUDFLARE_ZONE_ID/dns_records?name=$DOMAIN&type=A" \
    -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
    -H "Content-Type: application/json")

RECORD_ID=$(echo "$DNS_RECORD" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
CURRENT_IP=$(echo "$DNS_RECORD" | grep -o '"content":"[^"]*"' | head -1 | cut -d'"' -f4)

echo -e "  Current IP: ${BLUE}$CURRENT_IP${NC}"
log "  Current IP: $CURRENT_IP"

# Step 2: Update DNS to Azure
echo -e "${YELLOW}Step 2: Updating DNS to Azure...${NC}"
log "Step 2: Updating DNS to Azure ($ROLLBACK_IP)"

UPDATE_RESULT=$(curl -s -X PUT "https://api.cloudflare.com/client/v4/zones/$CLOUDFLARE_ZONE_ID/dns_records/$RECORD_ID" \
    -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
    -H "Content-Type: application/json" \
    --data "{\"type\":\"A\",\"name\":\"$DOMAIN\",\"content\":\"$ROLLBACK_IP\",\"ttl\":$TTL,\"proxied\":true}")

if echo "$UPDATE_RESULT" | grep -q '"success":true'; then
    echo -e "${GREEN}  DNS updated to Azure${NC}"
    log "  DNS updated to Azure"
else
    echo -e "${RED}Error: DNS update failed${NC}"
    log "ERROR: DNS update failed"
    exit 1
fi

# Step 3: Clear cache
echo -e "${YELLOW}Step 3: Clearing Cloudflare cache...${NC}"
log "Step 3: Clearing cache"

curl -s -X POST "https://api.cloudflare.com/client/v4/zones/$CLOUDFLARE_ZONE_ID/purge_cache" \
    -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
    -H "Content-Type: application/json" \
    --data '{"purge_everything":true}' > /dev/null

echo -e "${GREEN}  Cache cleared${NC}"

# Step 4: Wait and verify
echo -e "${YELLOW}Step 4: Waiting for DNS propagation...${NC}"
sleep $TTL

echo -e "${YELLOW}Step 5: Verifying Azure endpoint...${NC}"
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "https://$DOMAIN/status" --connect-timeout 10 2>/dev/null || echo "000")

if [ "$HTTP_CODE" == "200" ] || [ "$HTTP_CODE" == "401" ] || [ "$HTTP_CODE" == "403" ]; then
    echo -e "${GREEN}  Azure endpoint responding (HTTP $HTTP_CODE)${NC}"
    log "  Azure endpoint verified (HTTP $HTTP_CODE)"
else
    echo -e "${YELLOW}  Warning: Azure endpoint returned HTTP $HTTP_CODE${NC}"
    log "  Warning: Azure endpoint returned HTTP $HTTP_CODE"
fi

echo ""
echo -e "${GREEN}============================================${NC}"
echo -e "${GREEN}  Rollback Complete${NC}"
echo -e "${GREEN}============================================${NC}"
echo ""
echo -e "Traffic is now routing to: ${YELLOW}$ROLLBACK_IP${NC} (Azure)"
echo ""
echo -e "Log saved to: ${YELLOW}$ROLLBACK_LOG${NC}"
echo ""
log "Rollback completed"

echo -e "${YELLOW}Next steps:${NC}"
echo "  1. Verify Azure services are healthy"
echo "  2. Investigate why Linode migration failed"
echo "  3. Plan next migration attempt after fixing issues"

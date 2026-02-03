#!/bin/bash
# ==================================================
# Execute production cutover from Azure to Linode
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
NEW_IP="${NEW_IP:-}"  # Linode NodeBalancer IP
TTL="${TTL:-60}"
CUTOVER_LOG="./cutover_$(date +%Y%m%d_%H%M%S).log"

# Validate
if [ -z "$CLOUDFLARE_ZONE_ID" ] || [ -z "$CLOUDFLARE_API_TOKEN" ]; then
    echo -e "${RED}Error: CLOUDFLARE_ZONE_ID and CLOUDFLARE_API_TOKEN are required${NC}"
    exit 1
fi

if [ -z "$NEW_IP" ]; then
    echo -e "${RED}Error: NEW_IP (Linode NodeBalancer IP) is required${NC}"
    exit 1
fi

echo -e "${BLUE}============================================${NC}"
echo -e "${BLUE}  Production Cutover Execution${NC}"
echo -e "${BLUE}============================================${NC}"
echo ""
echo -e "Domain:     ${YELLOW}$DOMAIN${NC}"
echo -e "New IP:     ${YELLOW}$NEW_IP${NC}"
echo -e "TTL:        ${YELLOW}$TTL seconds${NC}"
echo ""

# Log function
log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" | tee -a "$CUTOVER_LOG"
}

log "Starting cutover process"

# Confirm cutover
echo -e "${RED}╔════════════════════════════════════════════════════════════╗${NC}"
echo -e "${RED}║  WARNING: This will switch production traffic to Linode!  ║${NC}"
echo -e "${RED}╚════════════════════════════════════════════════════════════╝${NC}"
echo ""
read -p "Type 'CUTOVER' to proceed: " CONFIRM
if [ "$CONFIRM" != "CUTOVER" ]; then
    echo -e "${YELLOW}Cutover cancelled${NC}"
    exit 0
fi

echo ""
log "Cutover confirmed by operator"

# Step 1: Enable maintenance page
echo -e "${YELLOW}Step 1: Enabling maintenance page...${NC}"
log "Step 1: Enabling maintenance page"

# Enable Cloudflare "Under Attack" mode or maintenance page
curl -s -X PATCH "https://api.cloudflare.com/client/v4/zones/$CLOUDFLARE_ZONE_ID/settings/security_level" \
    -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
    -H "Content-Type: application/json" \
    --data '{"value":"under_attack"}' > /dev/null

echo -e "${GREEN}  Maintenance mode enabled${NC}"
log "  Maintenance mode enabled"

# Step 2: Get current DNS record
echo -e "${YELLOW}Step 2: Getting current DNS record...${NC}"
log "Step 2: Getting current DNS record"

DNS_RECORD=$(curl -s -X GET "https://api.cloudflare.com/client/v4/zones/$CLOUDFLARE_ZONE_ID/dns_records?name=$DOMAIN&type=A" \
    -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
    -H "Content-Type: application/json")

RECORD_ID=$(echo "$DNS_RECORD" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
OLD_IP=$(echo "$DNS_RECORD" | grep -o '"content":"[^"]*"' | head -1 | cut -d'"' -f4)

if [ -z "$RECORD_ID" ]; then
    echo -e "${RED}Error: DNS record not found for $DOMAIN${NC}"
    log "ERROR: DNS record not found"
    exit 1
fi

echo -e "  Record ID: ${BLUE}$RECORD_ID${NC}"
echo -e "  Current IP: ${BLUE}$OLD_IP${NC}"
log "  Current IP: $OLD_IP"

# Save rollback info
echo "$OLD_IP" > ./rollback_ip.txt
log "  Rollback IP saved to rollback_ip.txt"

# Step 3: Update DNS to Linode
echo -e "${YELLOW}Step 3: Updating DNS to Linode...${NC}"
log "Step 3: Updating DNS to Linode ($NEW_IP)"

UPDATE_RESULT=$(curl -s -X PUT "https://api.cloudflare.com/client/v4/zones/$CLOUDFLARE_ZONE_ID/dns_records/$RECORD_ID" \
    -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
    -H "Content-Type: application/json" \
    --data "{\"type\":\"A\",\"name\":\"$DOMAIN\",\"content\":\"$NEW_IP\",\"ttl\":$TTL,\"proxied\":true}")

if echo "$UPDATE_RESULT" | grep -q '"success":true'; then
    echo -e "${GREEN}  DNS updated successfully${NC}"
    log "  DNS updated successfully to $NEW_IP"
else
    echo -e "${RED}Error: DNS update failed${NC}"
    echo "$UPDATE_RESULT"
    log "ERROR: DNS update failed - $UPDATE_RESULT"
    exit 1
fi

# Step 4: Clear Cloudflare cache
echo -e "${YELLOW}Step 4: Clearing Cloudflare cache...${NC}"
log "Step 4: Clearing Cloudflare cache"

curl -s -X POST "https://api.cloudflare.com/client/v4/zones/$CLOUDFLARE_ZONE_ID/purge_cache" \
    -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
    -H "Content-Type: application/json" \
    --data '{"purge_everything":true}' > /dev/null

echo -e "${GREEN}  Cache cleared${NC}"
log "  Cache cleared"

# Step 5: Wait for DNS propagation
echo -e "${YELLOW}Step 5: Waiting for DNS propagation (${TTL}s)...${NC}"
log "Step 5: Waiting for DNS propagation"
sleep $TTL

# Step 6: Verify new endpoint
echo -e "${YELLOW}Step 6: Verifying Linode endpoint...${NC}"
log "Step 6: Verifying Linode endpoint"

for i in {1..5}; do
    HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "https://$DOMAIN/status" --connect-timeout 10 2>/dev/null || echo "000")

    if [ "$HTTP_CODE" == "200" ] || [ "$HTTP_CODE" == "401" ] || [ "$HTTP_CODE" == "403" ]; then
        echo -e "${GREEN}  Endpoint responding (HTTP $HTTP_CODE)${NC}"
        log "  Endpoint responding (HTTP $HTTP_CODE)"
        break
    else
        echo -e "  Attempt $i: HTTP $HTTP_CODE"
        log "  Verification attempt $i: HTTP $HTTP_CODE"
        sleep 5
    fi
done

# Step 7: Disable maintenance mode
echo -e "${YELLOW}Step 7: Disabling maintenance mode...${NC}"
log "Step 7: Disabling maintenance mode"

curl -s -X PATCH "https://api.cloudflare.com/client/v4/zones/$CLOUDFLARE_ZONE_ID/settings/security_level" \
    -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
    -H "Content-Type: application/json" \
    --data '{"value":"medium"}' > /dev/null

echo -e "${GREEN}  Maintenance mode disabled${NC}"
log "  Maintenance mode disabled"

# Summary
echo ""
echo -e "${GREEN}============================================${NC}"
echo -e "${GREEN}  Cutover Complete!${NC}"
echo -e "${GREEN}============================================${NC}"
echo ""
echo -e "  Domain: ${YELLOW}$DOMAIN${NC}"
echo -e "  Old IP: ${BLUE}$OLD_IP${NC} (Azure)"
echo -e "  New IP: ${GREEN}$NEW_IP${NC} (Linode)"
echo ""
echo -e "Log saved to: ${YELLOW}$CUTOVER_LOG${NC}"
echo ""
log "Cutover completed successfully"

echo -e "${YELLOW}IMPORTANT: Monitor the following for the next hour:${NC}"
echo "  - Error rates in Grafana Cloud"
echo "  - Application logs: kubectl logs -n applications -l app"
echo "  - Customer reports"
echo ""
echo -e "If issues occur, run ${RED}03-rollback.sh${NC} to revert to Azure"

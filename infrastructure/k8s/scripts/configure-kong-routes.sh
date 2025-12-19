#!/bin/bash
set -e

# Configure Kong routes for all backend services
# This script waits for Kong to be ready, then configures services and routes

KONG_ADMIN_URL="${KONG_ADMIN_URL:-http://kong-admin.gateway:8001}"
NAMESPACE="${NAMESPACE:-applications}"
MAX_RETRIES=30
RETRY_INTERVAL=10

echo "=========================================="
echo "Kong Route Configuration"
echo "=========================================="
echo ""

# Wait for Kong admin API to be ready
echo "[1/3] Waiting for Kong admin API..."
RETRIES=0
until curl -sf "${KONG_ADMIN_URL}/status" > /dev/null 2>&1; do
  RETRIES=$((RETRIES + 1))
  if [ $RETRIES -ge $MAX_RETRIES ]; then
    echo "✗ Kong admin API not ready after ${MAX_RETRIES} attempts"
    exit 1
  fi
  echo "  Waiting for Kong... (${RETRIES}/${MAX_RETRIES})"
  sleep $RETRY_INTERVAL
done
echo "✓ Kong admin API ready"
echo ""

# Service definitions
declare -A SERVICES=(
  ["gammatrix-core"]="8001"
  ["casino-engine"]="8002"
  ["odds-matrix"]="8003"
  ["bonus-engine"]="8004"
  ["money-matrix"]="3005"
  ["partner-matrix"]="8006"
  ["data-hub"]="8007"
  ["compliance-engine"]="8008"
  ["analytics-platform"]="8009"
  ["white-label-engine"]="8010"
  ["aggregator-integration"]="3007"
  ["game-catalog"]="3001"
  ["auth-service"]="3000"
)

declare -A ROUTE_PATHS=(
  ["gammatrix-core"]="/gammatrix"
  ["casino-engine"]="/casino"
  ["odds-matrix"]="/odds"
  ["bonus-engine"]="/bonus"
  ["money-matrix"]="/money"
  ["partner-matrix"]="/partner"
  ["data-hub"]="/datahub"
  ["compliance-engine"]="/compliance"
  ["analytics-platform"]="/analytics"
  ["white-label-engine"]="/whitelabel"
  ["aggregator-integration"]="/v1/api/seamless"
  ["game-catalog"]="/game-catalog"
  ["auth-service"]="/auth-api"
)

# Services that should NOT strip the path prefix
declare -A NO_STRIP_PATH=(
  ["aggregator-integration"]="true"
)

# Additional routes that map to existing services
# These are configured after the main service routes
declare -A ADDITIONAL_ROUTES=(
  # API v1 routes
  ["api-v1-admin"]="/api/v1/admin|gammatrix-core|false"
  ["api-v1-players"]="/api/v1/players|gammatrix-core|false"
  ["api-v1-wallets"]="/api/v1/wallets|money-matrix|false"
  ["api-v1-transactions"]="/api/v1/transactions|money-matrix|false"
  ["api-v1-auth"]="/api/v1/auth/|gammatrix-core|false"
  ["api-v1-internal-tokens"]="/api/v1/internal/tokens|auth-service|false"
  ["api-v1-compliance"]="/api/v1/compliance|gammatrix-core|false"
  # Money Matrix API v1 routes
  ["api-v1-payments"]="/api/v1/payments|money-matrix|false"
  ["api-v1-approval-queue"]="/api/v1/approval-queue|money-matrix|false"
  ["api-v1-approval-rules"]="/api/v1/approval-rules|money-matrix|false"
  ["api-v1-disputes"]="/api/v1/disputes|money-matrix|false"
  ["api-v1-provider-health"]="/api/v1/provider-health|money-matrix|false"
  ["api-v1-providers"]="/api/v1/providers|money-matrix|false"
  # Aggregator route
  ["aggregator"]="/aggregator|aggregator-integration|true"
  # Game launch route
  ["game-launch"]="/v1/api/launch|aggregator-integration|false"
  # Internal gammatrix routes
  ["loyalty"]="/loyalty|gammatrix-core|true"
  ["campaign"]="/campaign|gammatrix-core|true"
  ["gamification"]="/gamification|gammatrix-core|true"
  # Affiliates alias for partner-matrix
  ["affiliates"]="/affiliates|partner-matrix|true"
  # Auth route (without /api/v1 prefix) for frontend compatibility
  ["auth"]="/auth|auth-service|true"
  # Providers route to game-catalog (casino-engine microservice)
  ["providers"]="/providers|game-catalog|true"
  # Partners route for partner-matrix
  ["partners"]="/partners|partner-matrix|true"
  # Compliance routes
  ["aml"]="/aml|compliance-engine|true"
  ["responsible-gaming"]="/responsible-gaming|compliance-engine|true"
  # Frontend admin portal routes - gammatrix-core
  ["players"]="/players|gammatrix-core|true"
  ["wallets"]="/wallets|gammatrix-core|true"
  ["transactions"]="/transactions|gammatrix-core|true"
  # Frontend admin portal routes - game-catalog
  ["games"]="/games|game-catalog|true"
  # Frontend admin portal routes - money-matrix
  ["withdrawals"]="/withdrawals|money-matrix|true"
  # Frontend admin portal routes - white-label-engine
  ["tenants"]="/tenants|white-label-engine|true"
  # Bonus route - use /bonus prefix which Kong strips, then forward to bonus-engine
  # But actual campaigns are on gammatrix-core at /campaign
  # Partner matrix reports/commissions/payments
  ["reports"]="/reports|partner-matrix|true"
  ["commissions"]="/commissions|partner-matrix|true"
  ["payments"]="/payments|partner-matrix|true"
)

# Create Kong services and routes
echo "[2/3] Configuring Kong services and routes..."
SUCCESS_COUNT=0
TOTAL_SERVICES=${#SERVICES[@]}

for SERVICE_NAME in "${!SERVICES[@]}"; do
  PORT="${SERVICES[$SERVICE_NAME]}"
  ROUTE_PATH="${ROUTE_PATHS[$SERVICE_NAME]}"
  HOST="${SERVICE_NAME}.${NAMESPACE}.svc.cluster.local"

  echo "  Configuring ${SERVICE_NAME}..."

  # Create or update service
  SERVICE_ID=$(curl -sf "${KONG_ADMIN_URL}/services/${SERVICE_NAME}" 2>/dev/null | jq -r '.id' 2>/dev/null || echo "")

  if [ -n "$SERVICE_ID" ] && [ "$SERVICE_ID" != "null" ]; then
    # Update existing service
    curl -sf -X PATCH "${KONG_ADMIN_URL}/services/${SERVICE_NAME}" \
      -H "Content-Type: application/json" \
      -d "{
        \"name\": \"${SERVICE_NAME}\",
        \"url\": \"http://${HOST}:${PORT}\"
      }" > /dev/null
  else
    # Create new service
    curl -sf -X POST "${KONG_ADMIN_URL}/services" \
      -H "Content-Type: application/json" \
      -d "{
        \"name\": \"${SERVICE_NAME}\",
        \"url\": \"http://${HOST}:${PORT}\"
      }" > /dev/null
  fi

  # Create or update route
  ROUTE_NAME="${SERVICE_NAME}-route"
  ROUTE_ID=$(curl -sf "${KONG_ADMIN_URL}/routes?name=${ROUTE_NAME}" 2>/dev/null | jq -r '.data[0].id' 2>/dev/null || echo "")

  # Check if this service should NOT strip the path
  STRIP_PATH="true"
  if [ "${NO_STRIP_PATH[$SERVICE_NAME]}" == "true" ]; then
    STRIP_PATH="false"
  fi

  if [ -n "$ROUTE_ID" ] && [ "$ROUTE_ID" != "null" ]; then
    # Update existing route
    curl -sf -X PATCH "${KONG_ADMIN_URL}/routes/${ROUTE_ID}" \
      -H "Content-Type: application/json" \
      -d "{
        \"name\": \"${ROUTE_NAME}\",
        \"paths\": [\"${ROUTE_PATH}\"],
        \"strip_path\": ${STRIP_PATH},
        \"protocols\": [\"http\", \"https\"]
      }" > /dev/null
  else
    # Create new route
    curl -sf -X POST "${KONG_ADMIN_URL}/services/${SERVICE_NAME}/routes" \
      -H "Content-Type: application/json" \
      -d "{
        \"name\": \"${ROUTE_NAME}\",
        \"paths\": [\"${ROUTE_PATH}\"],
        \"strip_path\": ${STRIP_PATH},
        \"protocols\": [\"http\", \"https\"]
      }" > /dev/null
  fi

  SUCCESS_COUNT=$((SUCCESS_COUNT + 1))
  echo "  ✓ ${SERVICE_NAME} → ${ROUTE_PATH}"
done

echo ""
echo "✓ Configured ${SUCCESS_COUNT}/${TOTAL_SERVICES} services"
echo ""

# Configure additional routes (aliases to existing services)
echo "[2.5/3] Configuring additional routes..."
ADDITIONAL_SUCCESS=0
ADDITIONAL_TOTAL=${#ADDITIONAL_ROUTES[@]}

for ROUTE_NAME in "${!ADDITIONAL_ROUTES[@]}"; do
  IFS='|' read -r ROUTE_PATH SERVICE_NAME STRIP_PATH <<< "${ADDITIONAL_ROUTES[$ROUTE_NAME]}"

  echo "  Configuring ${ROUTE_NAME}..."

  ROUTE_ID=$(curl -sf "${KONG_ADMIN_URL}/routes?name=${ROUTE_NAME}" 2>/dev/null | jq -r '.data[0].id' 2>/dev/null || echo "")

  if [ -n "$ROUTE_ID" ] && [ "$ROUTE_ID" != "null" ]; then
    # Update existing route
    curl -sf -X PATCH "${KONG_ADMIN_URL}/routes/${ROUTE_ID}" \
      -H "Content-Type: application/json" \
      -d "{
        \"name\": \"${ROUTE_NAME}\",
        \"paths\": [\"${ROUTE_PATH}\"],
        \"strip_path\": ${STRIP_PATH},
        \"protocols\": [\"http\", \"https\"]
      }" > /dev/null
  else
    # Create new route on existing service
    curl -sf -X POST "${KONG_ADMIN_URL}/services/${SERVICE_NAME}/routes" \
      -H "Content-Type: application/json" \
      -d "{
        \"name\": \"${ROUTE_NAME}\",
        \"paths\": [\"${ROUTE_PATH}\"],
        \"strip_path\": ${STRIP_PATH},
        \"protocols\": [\"http\", \"https\"]
      }" > /dev/null
  fi

  ADDITIONAL_SUCCESS=$((ADDITIONAL_SUCCESS + 1))
  echo "  ✓ ${ROUTE_NAME} → ${ROUTE_PATH} (service: ${SERVICE_NAME})"
done

echo ""
echo "✓ Configured ${ADDITIONAL_SUCCESS}/${ADDITIONAL_TOTAL} additional routes"
echo ""

# Configure Kong plugins (CORS, rate limiting)
echo "[3/3] Configuring Kong plugins..."

# Enable CORS plugin globally
# CORS origins - production and development
CORS_ORIGINS='[
  "https://nexusgamesdev.netlify.app",
  "https://*.netlify.app",
  "https://*.nexusgames.xyz",
  "https://mmmbet.xyz",
  "https://www.mmmbet.xyz",
  "https://*.mmmbet.xyz",
  "https://nexusgames.com",
  "https://www.nexusgames.com",
  "http://localhost:3000",
  "http://localhost:3001",
  "http://localhost:3002",
  "http://localhost:3003",
  "http://localhost:3004",
  "http://localhost:3005",
  "http://localhost:5173",
  "http://localhost:5174",
  "http://localhost:8080"
]'

CORS_PLUGIN=$(curl -sf "${KONG_ADMIN_URL}/plugins?name=cors" 2>/dev/null | jq -r '.data[0].id' 2>/dev/null || echo "")
if [ -z "$CORS_PLUGIN" ] || [ "$CORS_PLUGIN" == "null" ]; then
  curl -sf -X POST "${KONG_ADMIN_URL}/plugins" \
    -H "Content-Type: application/json" \
    -d "{
      \"name\": \"cors\",
      \"config\": {
        \"origins\": ${CORS_ORIGINS},
        \"methods\": [\"GET\", \"POST\", \"PUT\", \"PATCH\", \"DELETE\", \"OPTIONS\"],
        \"headers\": [\"Accept\", \"Accept-Version\", \"Content-Length\", \"Content-MD5\", \"Content-Type\", \"Date\", \"Authorization\", \"X-Request-ID\", \"X-Player-Token\", \"X-Player-ID\", \"X-Internal-Api-Key\", \"X-Tenant-ID\", \"DNT\", \"Keep-Alive\", \"User-Agent\", \"X-Requested-With\", \"If-Modified-Since\", \"Cache-Control\", \"Range\"],
        \"exposed_headers\": [\"X-Auth-Token\", \"X-Request-ID\"],
        \"credentials\": true,
        \"max_age\": 3600
      }
    }" > /dev/null
  echo "  ✓ CORS plugin enabled"
else
  # Update existing CORS plugin with correct config
  curl -sf -X PATCH "${KONG_ADMIN_URL}/plugins/${CORS_PLUGIN}" \
    -H "Content-Type: application/json" \
    -d "{
      \"config\": {
        \"origins\": ${CORS_ORIGINS},
        \"methods\": [\"GET\", \"POST\", \"PUT\", \"PATCH\", \"DELETE\", \"OPTIONS\"],
        \"headers\": [\"Accept\", \"Accept-Version\", \"Content-Length\", \"Content-MD5\", \"Content-Type\", \"Date\", \"Authorization\", \"X-Request-ID\", \"X-Player-Token\", \"X-Player-ID\", \"X-Internal-Api-Key\", \"X-Tenant-ID\", \"DNT\", \"Keep-Alive\", \"User-Agent\", \"X-Requested-With\", \"If-Modified-Since\", \"Cache-Control\", \"Range\"],
        \"exposed_headers\": [\"X-Auth-Token\", \"X-Request-ID\"],
        \"credentials\": true,
        \"max_age\": 3600
      }
    }" > /dev/null
  echo "  ✓ CORS plugin updated"
fi

# Enable rate limiting plugin globally
RATE_LIMIT_PLUGIN=$(curl -sf "${KONG_ADMIN_URL}/plugins?name=rate-limiting" 2>/dev/null | jq -r '.data[0].id' 2>/dev/null || echo "")
if [ -z "$RATE_LIMIT_PLUGIN" ] || [ "$RATE_LIMIT_PLUGIN" == "null" ]; then
  curl -sf -X POST "${KONG_ADMIN_URL}/plugins" \
    -H "Content-Type: application/json" \
    -d '{
      "name": "rate-limiting",
      "config": {
        "minute": 100,
        "hour": 5000,
        "policy": "redis",
        "redis_host": "redis.gateway.svc.cluster.local",
        "redis_port": 6379
      }
    }' > /dev/null
  echo "  ✓ Rate limiting plugin enabled"
else
  echo "  ✓ Rate limiting plugin already enabled"
fi

echo ""
echo "=========================================="
echo "Kong Configuration Complete!"
echo "=========================================="
echo ""

# Display configured routes
echo "Configured Routes:"
curl -sf "${KONG_ADMIN_URL}/routes" | jq -r '.data[] | "  \(.paths[0]) → \(.service.name)"' 2>/dev/null || echo "  (Unable to fetch routes)"

echo ""
echo "Test endpoints through Kong proxy:"
echo "  http://KONG_IP/casino/health"
echo "  http://KONG_IP/gammatrix/health"
echo "  http://KONG_IP/bonus/health"
echo ""

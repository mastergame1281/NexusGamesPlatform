#!/bin/bash
# Add Affiliate Tiers Kong Route
# Run this AFTER deploying partner-matrix with tier endpoints

set -e

echo "=== Adding Affiliate Tiers Route to Kong ==="

# Check if port-forward is needed
KONG_ADMIN_URL="${KONG_ADMIN_URL:-http://localhost:8001}"

echo "Using Kong Admin URL: $KONG_ADMIN_URL"

# Check if route already exists
EXISTING=$(curl -s "$KONG_ADMIN_URL/routes/affiliate-tiers" | grep -c '"id"' || true)

if [ "$EXISTING" -gt 0 ]; then
    echo "Route 'affiliate-tiers' already exists. Updating..."
    METHOD="PATCH"
    URL="$KONG_ADMIN_URL/routes/affiliate-tiers"
else
    echo "Creating new route 'affiliate-tiers'..."
    METHOD="POST"
    URL="$KONG_ADMIN_URL/routes"
fi

# Get partner-matrix service ID
SERVICE_ID=$(curl -s "$KONG_ADMIN_URL/services/partner-matrix" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)

if [ -z "$SERVICE_ID" ]; then
    echo "ERROR: partner-matrix service not found in Kong"
    exit 1
fi

echo "Found partner-matrix service: $SERVICE_ID"

# Create/Update route
curl -s -X $METHOD "$URL" \
    -H "Content-Type: application/json" \
    -d "{
        \"name\": \"affiliate-tiers\",
        \"service\": { \"id\": \"$SERVICE_ID\" },
        \"paths\": [\"/partner/api/v1/tiers\", \"/partner/api/v1/tiers/.*\"],
        \"methods\": [\"GET\", \"POST\", \"PUT\", \"DELETE\"],
        \"strip_path\": false,
        \"preserve_host\": true,
        \"protocols\": [\"https\", \"http\"]
    }" | python -m json.tool

echo ""
echo "=== Route added successfully ==="
echo ""
echo "Test with:"
echo "  curl -H 'Authorization: Bearer \$TOKEN' https://api.staging.nexusgames.xyz/partner/api/v1/tiers"

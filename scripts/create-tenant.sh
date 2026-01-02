#!/bin/bash
# ============================================================================
# NEXUSGAMES TENANT CREATION SCRIPT
# ============================================================================
# Usage:
#   ./create-tenant.sh                    # Interactive mode
#   ./create-tenant.sh goldplay           # Create GoldPlay tenant
#   ./create-tenant.sh <name> <slug> <owner_email> <owner_name> <player_domain> <affiliate_domain> <admin_domain>
# ============================================================================

set -e

API_BASE_URL="${API_BASE_URL:-https://api.staging.nexusgames.xyz}"
ADMIN_EMAIL="${ADMIN_EMAIL:-superadmin@nexusgames.com}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-SuperAdmin123!}"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

print_header() {
    echo -e "\n${BLUE}══════════════════════════════════════════════════════════════════════${NC}"
    echo -e "${BLUE}  $1${NC}"
    echo -e "${BLUE}══════════════════════════════════════════════════════════════════════${NC}"
}

print_success() { echo -e "${GREEN}✅ $1${NC}"; }
print_error() { echo -e "${RED}❌ $1${NC}"; }
print_warning() { echo -e "${YELLOW}⚠️  $1${NC}"; }
print_info() { echo -e "   ${BLUE}→${NC} $1"; }

# ============================================================================
# PREDEFINED TENANTS
# ============================================================================

setup_goldplay() {
    TENANT_NAME="GoldPlay"
    TENANT_SLUG="goldplay"
    OWNER_EMAIL="admin@goldplay.net"
    OWNER_NAME="GoldPlay Admin"
    COMPANY_NAME="GoldPlay Gaming Ltd"
    COUNTRY="MT"
    TIER="PROFESSIONAL"
    PLAYER_DOMAIN="goldplay.net"
    AFFILIATE_DOMAIN="affiliate.goldplay.net"
    ADMIN_DOMAIN="goldplay.backoffice.nexusgames.xyz"
}

setup_jb007() {
    TENANT_NAME="JB007"
    TENANT_SLUG="jb007"
    OWNER_EMAIL="admin@jb007.live"
    OWNER_NAME="JB007 Admin"
    COMPANY_NAME="JB007 Gaming"
    COUNTRY="BD"
    TIER="PROFESSIONAL"
    PLAYER_DOMAIN="jb007.live"
    AFFILIATE_DOMAIN="affiliate.jb007.live"
    ADMIN_DOMAIN="jb007.backoffice.nexusgames.xyz"
}

# ============================================================================
# AUTHENTICATION
# ============================================================================

authenticate() {
    echo -e "\n⏳ Authenticating as ${ADMIN_EMAIL}..."

    RESPONSE=$(curl -s -X POST "${API_BASE_URL}/auth/login" \
        -H "Content-Type: application/json" \
        -d "{\"email\":\"${ADMIN_EMAIL}\",\"password\":\"${ADMIN_PASSWORD}\"}")

    TOKEN=$(echo "$RESPONSE" | jq -r '.accessToken // .access_token // empty')

    if [ -z "$TOKEN" ] || [ "$TOKEN" = "null" ]; then
        print_error "Authentication failed"
        echo "$RESPONSE" | jq .
        exit 1
    fi

    print_success "Authenticated"
}

# ============================================================================
# CREATE TENANT
# ============================================================================

create_tenant() {
    echo -e "\n⏳ Creating tenant '${TENANT_NAME}'..."

    RESPONSE=$(curl -s -X POST "${API_BASE_URL}/whitelabel/api/v1/tenants" \
        -H "Authorization: Bearer ${TOKEN}" \
        -H "Content-Type: application/json" \
        -d "{
            \"name\": \"${TENANT_NAME}\",
            \"slug\": \"${TENANT_SLUG}\",
            \"subdomain\": \"${TENANT_SLUG}\",
            \"ownerEmail\": \"${OWNER_EMAIL}\",
            \"ownerName\": \"${OWNER_NAME}\",
            \"companyName\": \"${COMPANY_NAME}\",
            \"country\": \"${COUNTRY}\",
            \"tier\": \"${TIER}\"
        }")

    TENANT_ID=$(echo "$RESPONSE" | jq -r '.id // .data.id // empty')

    if [ -z "$TENANT_ID" ] || [ "$TENANT_ID" = "null" ]; then
        print_error "Failed to create tenant"
        echo "$RESPONSE" | jq .
        exit 1
    fi

    print_success "Tenant created: ${TENANT_ID}"
}

# ============================================================================
# ADD DOMAINS
# ============================================================================

add_domain() {
    local DOMAIN=$1
    local PORTAL_TYPE=$2

    print_info "Adding ${PORTAL_TYPE} domain: ${DOMAIN}"

    RESPONSE=$(curl -s -X POST "${API_BASE_URL}/whitelabel/api/v1/tenants/${TENANT_ID}/domains" \
        -H "Authorization: Bearer ${TOKEN}" \
        -H "Content-Type: application/json" \
        -d "{
            \"domain\": \"${DOMAIN}\",
            \"isPrimary\": true,
            \"portalType\": \"${PORTAL_TYPE}\"
        }")

    STATUS=$(echo "$RESPONSE" | jq -r '.id // .statusCode // "error"')

    if [ "$STATUS" = "error" ] || [ "$STATUS" = "409" ]; then
        print_warning "Domain may already exist: ${DOMAIN}"
    else
        print_success "${PORTAL_TYPE} domain added"
    fi
}

# ============================================================================
# PROVISION & ACTIVATE
# ============================================================================

trigger_provisioning() {
    echo -e "\n⏳ Triggering provisioning..."

    curl -s -X POST "${API_BASE_URL}/whitelabel/api/v1/admin/tenants/${TENANT_ID}/provision" \
        -H "Authorization: Bearer ${TOKEN}" \
        -H "Content-Type: application/json" > /dev/null

    print_success "Provisioning triggered"
}

activate_tenant() {
    echo -e "\n⏳ Activating tenant..."

    curl -s -X POST "${API_BASE_URL}/whitelabel/api/v1/tenants/${TENANT_ID}/activate" \
        -H "Authorization: Bearer ${TOKEN}" \
        -H "Content-Type: application/json" > /dev/null

    print_success "Tenant activated"
}

# ============================================================================
# PRINT SUMMARY
# ============================================================================

print_summary() {
    print_header "TENANT CREATED SUCCESSFULLY!"
    echo ""
    echo "  Tenant ID:        ${TENANT_ID}"
    echo "  Name:             ${TENANT_NAME}"
    echo "  Slug:             ${TENANT_SLUG}"
    echo ""
    echo "  PORTALS:"
    echo "  ────────────────────────────────────────────────────────────────────"
    echo "  Player Portal:    https://${PLAYER_DOMAIN}"
    echo "  Affiliate Portal: https://${AFFILIATE_DOMAIN}"
    echo "  Admin Portal:     https://${ADMIN_DOMAIN}"
    echo ""
    echo "  DNS RECORDS REQUIRED:"
    echo "  ────────────────────────────────────────────────────────────────────"
    echo "  ${PLAYER_DOMAIN}              CNAME  → nexusgames.xyz"
    echo "  ${AFFILIATE_DOMAIN}           CNAME  → nexusgames.xyz"
    echo ""
    echo "  NEXT STEPS:"
    echo "  ────────────────────────────────────────────────────────────────────"
    echo "  1. Configure DNS records for custom domains"
    echo "  2. Wait for SSL certificate provisioning"
    echo "  3. Configure payment gateways"
    echo "  4. Set up game providers"
    echo "  5. Create tenant admin user"
    echo ""
    echo "══════════════════════════════════════════════════════════════════════"
}

# ============================================================================
# MAIN
# ============================================================================

print_header "NEXUSGAMES TENANT CREATION TOOL"

# Check for predefined tenant or parse arguments
if [ "$1" = "goldplay" ]; then
    setup_goldplay
elif [ "$1" = "jb007" ]; then
    setup_jb007
elif [ $# -ge 7 ]; then
    TENANT_NAME="$1"
    TENANT_SLUG="$2"
    OWNER_EMAIL="$3"
    OWNER_NAME="$4"
    PLAYER_DOMAIN="$5"
    AFFILIATE_DOMAIN="$6"
    ADMIN_DOMAIN="$7"
    COMPANY_NAME="${8:-}"
    COUNTRY="${9:-MT}"
    TIER="${10:-PROFESSIONAL}"
else
    echo ""
    echo "Usage:"
    echo "  $0 goldplay                    # Create GoldPlay tenant"
    echo "  $0 jb007                       # Create JB007 tenant"
    echo "  $0 <name> <slug> <owner_email> <owner_name> <player_domain> <affiliate_domain> <admin_domain>"
    echo ""
    echo "Predefined tenants: goldplay, jb007"
    echo ""
    echo "Environment variables:"
    echo "  API_BASE_URL     API endpoint (default: https://api.staging.nexusgames.xyz)"
    echo "  ADMIN_EMAIL      Admin email for authentication"
    echo "  ADMIN_PASSWORD   Admin password for authentication"
    echo ""
    exit 0
fi

# Display configuration
echo ""
echo "Configuration:"
echo "  Name:             ${TENANT_NAME}"
echo "  Slug:             ${TENANT_SLUG}"
echo "  Owner:            ${OWNER_NAME} <${OWNER_EMAIL}>"
echo "  Tier:             ${TIER}"
echo "  Player Portal:    ${PLAYER_DOMAIN}"
echo "  Affiliate Portal: ${AFFILIATE_DOMAIN}"
echo "  Admin Portal:     ${ADMIN_DOMAIN}"

# Execute
authenticate
create_tenant
echo -e "\n⏳ Configuring domains..."
add_domain "$PLAYER_DOMAIN" "PLAYER"
add_domain "$AFFILIATE_DOMAIN" "AFFILIATE"
add_domain "$ADMIN_DOMAIN" "ADMIN"
trigger_provisioning
activate_tenant
print_summary

echo -e "\n${GREEN}Done!${NC}\n"

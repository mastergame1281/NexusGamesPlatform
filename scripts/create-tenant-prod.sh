#!/bin/bash
# ============================================================================
# NEXUSGAMES PRODUCTION TENANT CREATION SCRIPT
# ============================================================================
# Creates tenants with payment provider configuration for production
#
# Usage:
#   ./create-tenant-prod.sh goldplay    # Create GoldPlay tenant
#   ./create-tenant-prod.sh jb007       # Create JB007 tenant
#   ./create-tenant-prod.sh all         # Create both tenants
#
# Environment Variables (Required for production):
#   API_BASE_URL        - Production API URL (default: https://api.nexusgames.xyz)
#   ADMIN_EMAIL         - Super admin email
#   ADMIN_PASSWORD      - Super admin password
#   PAY2LOCAL_ACCESS_KEY - Pay2Local API access key
#   PAY2LOCAL_PUBLIC_KEY - Pay2Local API public key
#   PAY2LOCAL_BASE_URL   - Pay2Local API URL (default: https://api.pay2local.com/api/v1)
# ============================================================================

set -e

# ============================================================================
# CONFIGURATION
# ============================================================================

API_BASE_URL="${API_BASE_URL:-https://api.prod.nexusgames.xyz}"
ADMIN_EMAIL="${ADMIN_EMAIL:-}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-}"

# Pay2Local credentials (REQUIRED for production)
PAY2LOCAL_ACCESS_KEY="${PAY2LOCAL_ACCESS_KEY:-}"
PAY2LOCAL_PUBLIC_KEY="${PAY2LOCAL_PUBLIC_KEY:-}"
PAY2LOCAL_BASE_URL="${PAY2LOCAL_BASE_URL:-https://api.pay2local.com/api/v1}"

# Pay2Local provider ID (from global catalog)
PAY2LOCAL_PROVIDER_ID="225eeeaa-5cc9-4bbf-a0e9-f1456519af4f"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m'

# ============================================================================
# HELPER FUNCTIONS
# ============================================================================

print_header() {
    echo -e "\n${BLUE}══════════════════════════════════════════════════════════════════════${NC}"
    echo -e "${BLUE}  $1${NC}"
    echo -e "${BLUE}══════════════════════════════════════════════════════════════════════${NC}"
}

print_section() {
    echo -e "\n${CYAN}─── $1 ───${NC}"
}

print_success() { echo -e "${GREEN}✅ $1${NC}"; }
print_error() { echo -e "${RED}❌ $1${NC}"; }
print_warning() { echo -e "${YELLOW}⚠️  $1${NC}"; }
print_info() { echo -e "   ${BLUE}→${NC} $1"; }

check_required_vars() {
    local missing=0

    if [ -z "$ADMIN_EMAIL" ]; then
        print_error "ADMIN_EMAIL is required"
        missing=1
    fi

    if [ -z "$ADMIN_PASSWORD" ]; then
        print_error "ADMIN_PASSWORD is required"
        missing=1
    fi

    if [ -z "$PAY2LOCAL_ACCESS_KEY" ]; then
        print_error "PAY2LOCAL_ACCESS_KEY is required for production"
        missing=1
    fi

    if [ -z "$PAY2LOCAL_PUBLIC_KEY" ]; then
        print_error "PAY2LOCAL_PUBLIC_KEY is required for production"
        missing=1
    fi

    if [ $missing -eq 1 ]; then
        echo ""
        echo "Please set the required environment variables:"
        echo "  export ADMIN_EMAIL='your-admin@email.com'"
        echo "  export ADMIN_PASSWORD='your-password'"
        echo "  export PAY2LOCAL_ACCESS_KEY='your-access-key'"
        echo "  export PAY2LOCAL_PUBLIC_KEY='your-public-key'"
        exit 1
    fi
}

# ============================================================================
# TENANT CONFIGURATIONS
# ============================================================================

setup_goldplay() {
    TENANT_NAME="GoldPlay"
    TENANT_SLUG="goldplay"
    OWNER_EMAIL="admin@goldplay.net"
    OWNER_NAME="GoldPlay Admin"
    COMPANY_NAME="GoldPlay Gaming Ltd"
    COUNTRY="MT"
    TIER="PROFESSIONAL"

    # Domains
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

    # Domains
    PLAYER_DOMAIN="jb007.live"
    AFFILIATE_DOMAIN="affiliate.jb007.live"
    ADMIN_DOMAIN="jb007.backoffice.nexusgames.xyz"
}

# ============================================================================
# API FUNCTIONS
# ============================================================================

authenticate() {
    print_section "Authentication"
    print_info "Authenticating as ${ADMIN_EMAIL}..."

    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "${API_BASE_URL}/auth/login" \
        -H "Content-Type: application/json" \
        -d "{\"email\":\"${ADMIN_EMAIL}\",\"password\":\"${ADMIN_PASSWORD}\"}")

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)
    BODY=$(echo "$RESPONSE" | sed '$d')

    if [ "$HTTP_CODE" != "200" ] && [ "$HTTP_CODE" != "201" ]; then
        print_error "Authentication failed (HTTP $HTTP_CODE)"
        echo "$BODY" | jq . 2>/dev/null || echo "$BODY"
        exit 1
    fi

    TOKEN=$(echo "$BODY" | jq -r '.accessToken // .access_token // empty')

    if [ -z "$TOKEN" ] || [ "$TOKEN" = "null" ]; then
        print_error "Failed to extract token from response"
        echo "$BODY" | jq . 2>/dev/null || echo "$BODY"
        exit 1
    fi

    print_success "Authenticated successfully"
}

create_tenant() {
    print_section "Creating Tenant: ${TENANT_NAME}"

    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "${API_BASE_URL}/whitelabel/api/v1/admin/tenants" \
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

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)
    BODY=$(echo "$RESPONSE" | sed '$d')

    if [ "$HTTP_CODE" = "409" ]; then
        print_warning "Tenant '${TENANT_NAME}' already exists, fetching existing..."

        # Try to get existing tenant by slug
        EXISTING=$(curl -s "${API_BASE_URL}/whitelabel/api/v1/admin/tenants?slug=${TENANT_SLUG}" \
            -H "Authorization: Bearer ${TOKEN}")

        TENANT_ID=$(echo "$EXISTING" | jq -r '.[0].id // .data[0].id // empty')

        if [ -z "$TENANT_ID" ] || [ "$TENANT_ID" = "null" ]; then
            print_error "Could not find existing tenant"
            exit 1
        fi

        print_info "Found existing tenant: ${TENANT_ID}"
        return 0
    fi

    if [ "$HTTP_CODE" != "200" ] && [ "$HTTP_CODE" != "201" ]; then
        print_error "Failed to create tenant (HTTP $HTTP_CODE)"
        echo "$BODY" | jq . 2>/dev/null || echo "$BODY"
        exit 1
    fi

    TENANT_ID=$(echo "$BODY" | jq -r '.id // .data.id // empty')

    if [ -z "$TENANT_ID" ] || [ "$TENANT_ID" = "null" ]; then
        print_error "Failed to extract tenant ID"
        echo "$BODY" | jq . 2>/dev/null || echo "$BODY"
        exit 1
    fi

    print_success "Tenant created: ${TENANT_ID}"
}

activate_tenant() {
    print_section "Activating Tenant"

    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "${API_BASE_URL}/whitelabel/api/v1/admin/tenants/${TENANT_ID}/activate" \
        -H "Authorization: Bearer ${TOKEN}" \
        -H "Content-Type: application/json")

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)
    BODY=$(echo "$RESPONSE" | sed '$d')

    if [ "$HTTP_CODE" != "200" ] && [ "$HTTP_CODE" != "201" ]; then
        # Check if already active
        STATUS=$(echo "$BODY" | jq -r '.status // empty')
        if [ "$STATUS" = "ACTIVE" ]; then
            print_info "Tenant already active"
            return 0
        fi
        print_warning "Activation returned HTTP $HTTP_CODE (may already be active)"
    else
        print_success "Tenant activated"
    fi
}

add_custom_domain() {
    local DOMAIN=$1
    local PORTAL_TYPE=$2

    print_info "Adding ${PORTAL_TYPE} domain: ${DOMAIN}"

    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "${API_BASE_URL}/whitelabel/api/v1/admin/tenants/${TENANT_ID}/domains" \
        -H "Authorization: Bearer ${TOKEN}" \
        -H "Content-Type: application/json" \
        -d "{
            \"domain\": \"${DOMAIN}\",
            \"isPrimary\": true,
            \"portalType\": \"${PORTAL_TYPE}\"
        }")

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "409" ]; then
        print_info "Domain already exists: ${DOMAIN}"
    elif [ "$HTTP_CODE" != "200" ] && [ "$HTTP_CODE" != "201" ]; then
        print_warning "Could not add domain ${DOMAIN} (HTTP $HTTP_CODE)"
    else
        print_success "Domain added: ${DOMAIN}"
    fi
}

configure_domains() {
    print_section "Configuring Custom Domains"

    add_custom_domain "$PLAYER_DOMAIN" "PLAYER"
    add_custom_domain "$AFFILIATE_DOMAIN" "AFFILIATE"
    add_custom_domain "$ADMIN_DOMAIN" "ADMIN"
}

enable_payment_provider() {
    print_section "Enabling Pay2Local Payment Provider"

    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "${API_BASE_URL}/money/api/v1/tenant-providers/${PAY2LOCAL_PROVIDER_ID}/enable" \
        -H "Authorization: Bearer ${TOKEN}" \
        -H "Content-Type: application/json" \
        -H "X-Tenant-Id: ${TENANT_ID}" \
        -d "{
            \"credentials\": {
                \"accessKey\": \"${PAY2LOCAL_ACCESS_KEY}\",
                \"publicKey\": \"${PAY2LOCAL_PUBLIC_KEY}\",
                \"baseUrl\": \"${PAY2LOCAL_BASE_URL}\"
            },
            \"enabledCurrencies\": [\"BDT\"],
            \"enabledCountries\": [\"BD\"],
            \"enabledMethods\": [\"bkash\", \"nagad\", \"upay\", \"rocket\"],
            \"isDefault\": true,
            \"priority\": 1
        }")

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)
    BODY=$(echo "$RESPONSE" | sed '$d')

    if [ "$HTTP_CODE" = "409" ]; then
        print_info "Payment provider already configured"
        return 0
    fi

    if [ "$HTTP_CODE" != "200" ] && [ "$HTTP_CODE" != "201" ]; then
        print_error "Failed to enable payment provider (HTTP $HTTP_CODE)"
        echo "$BODY" | jq . 2>/dev/null || echo "$BODY"
        return 1
    fi

    print_success "Pay2Local payment provider enabled"
}

verify_tenant() {
    print_section "Verifying Tenant Configuration"

    # Get tenant details
    TENANT_DETAILS=$(curl -s "${API_BASE_URL}/whitelabel/api/v1/admin/tenants/${TENANT_ID}" \
        -H "Authorization: Bearer ${TOKEN}")

    TENANT_STATUS=$(echo "$TENANT_DETAILS" | jq -r '.status // "UNKNOWN"')

    # Get payment providers
    PROVIDERS=$(curl -s "${API_BASE_URL}/money/api/v1/tenant-providers" \
        -H "Authorization: Bearer ${TOKEN}" \
        -H "X-Tenant-Id: ${TENANT_ID}")

    PROVIDER_COUNT=$(echo "$PROVIDERS" | jq -r '.data | length // 0')

    echo ""
    echo "  Tenant ID:        ${TENANT_ID}"
    echo "  Name:             ${TENANT_NAME}"
    echo "  Status:           ${TENANT_STATUS}"
    echo "  Payment Providers: ${PROVIDER_COUNT}"
}

print_summary() {
    print_header "TENANT SETUP COMPLETE: ${TENANT_NAME}"
    echo ""
    echo "  ┌─────────────────────────────────────────────────────────────────┐"
    echo "  │  TENANT DETAILS                                                 │"
    echo "  ├─────────────────────────────────────────────────────────────────┤"
    echo "  │  Tenant ID:     ${TENANT_ID}"
    echo "  │  Name:          ${TENANT_NAME}"
    echo "  │  Slug:          ${TENANT_SLUG}"
    echo "  │  Status:        ACTIVE"
    echo "  │  Tier:          ${TIER}"
    echo "  │  Country:       ${COUNTRY}"
    echo "  └─────────────────────────────────────────────────────────────────┘"
    echo ""
    echo "  ┌─────────────────────────────────────────────────────────────────┐"
    echo "  │  DOMAINS                                                        │"
    echo "  ├─────────────────────────────────────────────────────────────────┤"
    echo "  │  Player Portal:    https://${PLAYER_DOMAIN}"
    echo "  │  Affiliate Portal: https://${AFFILIATE_DOMAIN}"
    echo "  │  Admin Portal:     https://${ADMIN_DOMAIN}"
    echo "  └─────────────────────────────────────────────────────────────────┘"
    echo ""
    echo "  ┌─────────────────────────────────────────────────────────────────┐"
    echo "  │  PAYMENT PROVIDER                                               │"
    echo "  ├─────────────────────────────────────────────────────────────────┤"
    echo "  │  Provider:     Pay2Local"
    echo "  │  Status:       ACTIVE"
    echo "  │  Currency:     BDT"
    echo "  │  Methods:      Bkash, Nagad, Upay, Rocket"
    echo "  └─────────────────────────────────────────────────────────────────┘"
    echo ""
    echo "  ┌─────────────────────────────────────────────────────────────────┐"
    echo "  │  DNS RECORDS REQUIRED                                           │"
    echo "  ├─────────────────────────────────────────────────────────────────┤"
    echo "  │  ${PLAYER_DOMAIN}    CNAME → nexusgames.xyz"
    echo "  │  ${AFFILIATE_DOMAIN} CNAME → nexusgames.xyz"
    echo "  └─────────────────────────────────────────────────────────────────┘"
    echo ""
}

create_single_tenant() {
    local tenant_type=$1

    case $tenant_type in
        goldplay)
            setup_goldplay
            ;;
        jb007)
            setup_jb007
            ;;
        *)
            print_error "Unknown tenant: $tenant_type"
            exit 1
            ;;
    esac

    create_tenant
    activate_tenant
    configure_domains
    enable_payment_provider
    verify_tenant
    print_summary
}

# ============================================================================
# MAIN EXECUTION
# ============================================================================

print_header "NEXUSGAMES PRODUCTION TENANT CREATOR"

# Check arguments
if [ $# -eq 0 ]; then
    echo ""
    echo "Usage: $0 <tenant_name|all>"
    echo ""
    echo "Available tenants:"
    echo "  goldplay  - GoldPlay Gaming (goldplay.net)"
    echo "  jb007     - JB007 Gaming (jb007.live)"
    echo "  all       - Create both tenants"
    echo ""
    echo "Required environment variables:"
    echo "  ADMIN_EMAIL         - Super admin email"
    echo "  ADMIN_PASSWORD      - Super admin password"
    echo "  PAY2LOCAL_ACCESS_KEY - Pay2Local API access key"
    echo "  PAY2LOCAL_PUBLIC_KEY - Pay2Local API public key"
    echo ""
    echo "Optional:"
    echo "  API_BASE_URL        - API URL (default: https://api.nexusgames.xyz)"
    echo "  PAY2LOCAL_BASE_URL  - Pay2Local URL (default: https://api.pay2local.com/api/v1)"
    echo ""
    exit 0
fi

# Check required environment variables
check_required_vars

# Authenticate
authenticate

# Process command
case $1 in
    goldplay)
        create_single_tenant goldplay
        ;;
    jb007)
        create_single_tenant jb007
        ;;
    all)
        echo ""
        print_info "Creating all tenants..."
        create_single_tenant goldplay
        create_single_tenant jb007
        print_header "ALL TENANTS CREATED SUCCESSFULLY"
        ;;
    *)
        print_error "Unknown command: $1"
        echo "Use 'goldplay', 'jb007', or 'all'"
        exit 1
        ;;
esac

echo -e "\n${GREEN}Done!${NC}\n"

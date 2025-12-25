#!/bin/bash

# Auth Service E2E Test Runner
# This script runs the comprehensive E2E tests against the auth-service

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}Auth Service E2E Test Runner${NC}"
echo -e "${BLUE}========================================${NC}\n"

# Configuration
AUTH_SERVICE_URL="${AUTH_SERVICE_URL:-http://localhost:3000}"
TENANT_ID="${TENANT_ID:-default}"

echo -e "${YELLOW}Configuration:${NC}"
echo -e "  Auth Service URL: ${GREEN}${AUTH_SERVICE_URL}${NC}"
echo -e "  Tenant ID: ${GREEN}${TENANT_ID}${NC}\n"

# Check if service is running
echo -e "${YELLOW}Checking service health...${NC}"
if curl -f -s "${AUTH_SERVICE_URL}/health" > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Service is running${NC}\n"
else
    echo -e "${RED}✗ Service is not responding at ${AUTH_SERVICE_URL}${NC}"
    echo -e "${YELLOW}Please ensure the auth-service is running:${NC}"
    echo -e "  ${BLUE}npm run start:dev${NC} (for local development)"
    echo -e "  or set ${BLUE}AUTH_SERVICE_URL${NC} to your staging environment\n"
    exit 1
fi

# Run tests
echo -e "${YELLOW}Running E2E tests...${NC}\n"

cd "$(dirname "$0")/.."

export AUTH_SERVICE_URL
export TENANT_ID

npm run test:e2e -- --verbose --detectOpenHandles

TEST_EXIT_CODE=$?

echo -e "\n${BLUE}========================================${NC}"
if [ $TEST_EXIT_CODE -eq 0 ]; then
    echo -e "${GREEN}✓ All tests passed!${NC}"
else
    echo -e "${RED}✗ Some tests failed${NC}"
fi
echo -e "${BLUE}========================================${NC}\n"

exit $TEST_EXIT_CODE

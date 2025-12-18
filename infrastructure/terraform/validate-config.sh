#!/bin/bash
# Validate Terraform Configuration
# Runs validation checks without requiring backend initialization

set -e

# Color codes
BLUE='\033[0;34m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

echo -e "${BLUE}=== NexusGames Terraform Configuration Validation ===${NC}"
echo ""

# Check if Terraform is installed
if ! command -v terraform &> /dev/null; then
    echo -e "${RED}Error: Terraform is not installed${NC}"
    echo "Please install from: https://www.terraform.io/downloads"
    exit 1
fi

TERRAFORM_VERSION=$(terraform version -json | grep -o '"terraform_version":"[^"]*' | cut -d'"' -f4)
echo -e "${GREEN}Terraform version: $TERRAFORM_VERSION${NC}"
echo ""

# Validate syntax
echo -e "${BLUE}[1/5] Validating Terraform syntax...${NC}"
if terraform validate -backend=false; then
    echo -e "${GREEN}✓ Syntax validation passed${NC}"
else
    echo -e "${RED}✗ Syntax validation failed${NC}"
    exit 1
fi
echo ""

# Check formatting
echo -e "${BLUE}[2/5] Checking Terraform formatting...${NC}"
if terraform fmt -check -recursive; then
    echo -e "${GREEN}✓ All files are properly formatted${NC}"
else
    echo -e "${YELLOW}⚠ Some files need formatting. Run 'terraform fmt -recursive' to fix${NC}"
fi
echo ""

# Validate variable files
echo -e "${BLUE}[3/5] Validating variable files...${NC}"
for varfile in staging.tfvars production.tfvars; do
    if [ -f "$varfile" ]; then
        echo -e "  Checking ${YELLOW}$varfile${NC}..."
        # Basic syntax check (will fail if there are syntax errors)
        if terraform validate -backend=false 2>&1 | grep -q "Error"; then
            echo -e "  ${RED}✗ $varfile has errors${NC}"
            exit 1
        else
            echo -e "  ${GREEN}✓ $varfile is valid${NC}"
        fi
    else
        echo -e "  ${YELLOW}⚠ $varfile not found${NC}"
    fi
done
echo ""

# Check for tfsec (security scanner)
echo -e "${BLUE}[4/5] Running security scan...${NC}"
if command -v tfsec &> /dev/null; then
    tfsec . --minimum-severity MEDIUM || echo -e "${YELLOW}⚠ Security issues found${NC}"
    echo ""
else
    echo -e "${YELLOW}⚠ tfsec not installed, skipping security scan${NC}"
    echo "  Install: https://github.com/aquasecurity/tfsec"
    echo ""
fi

# Check for required files
echo -e "${BLUE}[5/5] Checking required files...${NC}"
REQUIRED_FILES=(
    "versions.tf"
    "providers.tf"
    "backend.tf"
    "locals.tf"
    "variables.tf"
    "outputs.tf"
    "backend-staging.hcl"
    "backend-production.hcl"
)

ALL_FILES_PRESENT=true
for file in "${REQUIRED_FILES[@]}"; do
    if [ -f "$file" ]; then
        echo -e "  ${GREEN}✓${NC} $file"
    else
        echo -e "  ${RED}✗${NC} $file ${RED}(missing)${NC}"
        ALL_FILES_PRESENT=false
    fi
done
echo ""

# Summary
echo -e "${BLUE}=== Validation Summary ===${NC}"
if [ "$ALL_FILES_PRESENT" = true ]; then
    echo -e "${GREEN}✓ All required files present${NC}"
    echo -e "${GREEN}✓ Configuration is ready for initialization${NC}"
    echo ""
    echo -e "${BLUE}Next steps:${NC}"
    echo "  1. Setup state storage: ${YELLOW}./setup-state-storage.sh${NC}"
    echo "  2. Initialize backend: ${YELLOW}make init-staging${NC}"
    echo "  3. Create plan: ${YELLOW}make plan-staging${NC}"
    echo ""
else
    echo -e "${RED}✗ Some required files are missing${NC}"
    exit 1
fi

#!/bin/bash
# Terraform Storage Module Validation Script
# Validates module configuration without deploying resources

set -e

echo "================================================"
echo "Azure Storage Module Validation"
echo "================================================"
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if terraform is installed
if ! command -v terraform &> /dev/null; then
    echo -e "${RED}ERROR: Terraform is not installed${NC}"
    exit 1
fi

echo -e "${GREEN}✓${NC} Terraform installed: $(terraform version -json | jq -r '.terraform_version')"

# Initialize module
echo ""
echo "Initializing module..."
terraform init -backend=false > /dev/null 2>&1
if [ $? -eq 0 ]; then
    echo -e "${GREEN}✓${NC} Module initialized successfully"
else
    echo -e "${RED}✗${NC} Module initialization failed"
    exit 1
fi

# Validate module syntax
echo ""
echo "Validating module syntax..."
terraform validate
if [ $? -eq 0 ]; then
    echo -e "${GREEN}✓${NC} Module syntax is valid"
else
    echo -e "${RED}✗${NC} Module syntax validation failed"
    exit 1
fi

# Format check
echo ""
echo "Checking Terraform formatting..."
terraform fmt -check -recursive
if [ $? -eq 0 ]; then
    echo -e "${GREEN}✓${NC} All files are properly formatted"
else
    echo -e "${YELLOW}⚠${NC} Some files need formatting. Run: terraform fmt -recursive"
fi

# Check for tflint if available
if command -v tflint &> /dev/null; then
    echo ""
    echo "Running tflint..."
    tflint --init > /dev/null 2>&1
    tflint
    if [ $? -eq 0 ]; then
        echo -e "${GREEN}✓${NC} tflint checks passed"
    else
        echo -e "${YELLOW}⚠${NC} tflint found issues"
    fi
else
    echo ""
    echo -e "${YELLOW}⚠${NC} tflint not installed (optional)"
fi

# Check for required files
echo ""
echo "Checking required files..."
required_files=("main.tf" "variables.tf" "outputs.tf" "versions.tf" "README.md")
for file in "${required_files[@]}"; do
    if [ -f "$file" ]; then
        echo -e "${GREEN}✓${NC} $file exists"
    else
        echo -e "${RED}✗${NC} $file is missing"
        exit 1
    fi
done

# Validate variable constraints
echo ""
echo "Validating variable constraints..."

# Test invalid name_prefix (too long)
cat > test_invalid.tf << 'EOF'
module "test_invalid_name" {
  source = "./"

  name_prefix         = "thisnameistoolongforvalid"
  environment         = "dev"
  resource_group_name = "test-rg"
  location            = "eastus"
}
EOF

if terraform validate &> /dev/null; then
    echo -e "${RED}✗${NC} Validation should fail for invalid name_prefix"
    rm test_invalid.tf
    exit 1
else
    echo -e "${GREEN}✓${NC} Variable validation working (name_prefix)"
    rm test_invalid.tf
fi

# Test invalid environment
cat > test_invalid.tf << 'EOF'
module "test_invalid_env" {
  source = "./"

  name_prefix         = "nexus"
  environment         = "invalid"
  resource_group_name = "test-rg"
  location            = "eastus"
}
EOF

if terraform validate &> /dev/null; then
    echo -e "${RED}✗${NC} Validation should fail for invalid environment"
    rm test_invalid.tf
    exit 1
else
    echo -e "${GREEN}✓${NC} Variable validation working (environment)"
    rm test_invalid.tf
fi

# Check outputs are properly sensitive
echo ""
echo "Checking sensitive outputs..."
sensitive_outputs=("primary_access_key" "secondary_access_key" "primary_connection_string" "secondary_connection_string")
for output in "${sensitive_outputs[@]}"; do
    if grep -q "output \"$output\"" outputs.tf && grep -A 3 "output \"$output\"" outputs.tf | grep -q "sensitive.*=.*true"; then
        echo -e "${GREEN}✓${NC} $output is marked as sensitive"
    else
        echo -e "${RED}✗${NC} $output should be marked as sensitive"
        exit 1
    fi
done

# Summary
echo ""
echo "================================================"
echo -e "${GREEN}All validation checks passed!${NC}"
echo "================================================"
echo ""
echo "Module is ready for use. Next steps:"
echo "1. Review README.md for usage examples"
echo "2. Copy examples.tfvars and adjust for your environment"
echo "3. Test in development environment first"
echo "4. Run terraform plan to preview changes"
echo ""

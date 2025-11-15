#!/bin/bash

# SDK Generation Script for Nexus Games API Gateway
# This script generates client SDKs for multiple programming languages

set -e

echo "🚀 Nexus Games SDK Generator"
echo "============================"
echo ""

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Configuration
OPENAPI_SPEC="../docs/openapi.yml"
OUTPUT_DIR="./output"

# Check if OpenAPI spec exists
if [ ! -f "$OPENAPI_SPEC" ]; then
    echo "❌ Error: OpenAPI spec not found at $OPENAPI_SPEC"
    exit 1
fi

echo -e "${BLUE}📋 Validating OpenAPI specification...${NC}"
npm run validate

echo -e "${GREEN}✓ OpenAPI spec is valid${NC}"
echo ""

# Clean output directory
echo -e "${BLUE}🧹 Cleaning output directory...${NC}"
npm run clean
mkdir -p "$OUTPUT_DIR"

# Generate TypeScript SDK
echo -e "${BLUE}📦 Generating TypeScript SDK...${NC}"
npm run generate:typescript
echo -e "${GREEN}✓ TypeScript SDK generated${NC}"
echo ""

# Generate JavaScript SDK
echo -e "${BLUE}📦 Generating JavaScript SDK...${NC}"
npm run generate:javascript
echo -e "${GREEN}✓ JavaScript SDK generated${NC}"
echo ""

# Generate Python SDK
echo -e "${BLUE}📦 Generating Python SDK...${NC}"
npm run generate:python
echo -e "${GREEN}✓ Python SDK generated${NC}"
echo ""

# Generate Go SDK
echo -e "${BLUE}📦 Generating Go SDK...${NC}"
npm run generate:go
echo -e "${GREEN}✓ Go SDK generated${NC}"
echo ""

# Summary
echo -e "${GREEN}✅ All SDKs generated successfully!${NC}"
echo ""
echo "📁 Generated SDKs location:"
echo "   - TypeScript: $OUTPUT_DIR/typescript"
echo "   - JavaScript: $OUTPUT_DIR/javascript"
echo "   - Python:     $OUTPUT_DIR/python"
echo "   - Go:         $OUTPUT_DIR/go"
echo ""
echo -e "${YELLOW}📖 Next steps:${NC}"
echo "   1. Review generated SDKs"
echo "   2. Test SDKs with example code"
echo "   3. Publish to package registries"
echo ""

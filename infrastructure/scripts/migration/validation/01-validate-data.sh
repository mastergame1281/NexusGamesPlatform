#!/bin/bash
# ==================================================
# Validate data migration between Azure and Linode
# ==================================================

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Configuration
AZURE_DB_HOST="${AZURE_DB_HOST:-}"
AZURE_DB_PORT="${AZURE_DB_PORT:-5432}"
AZURE_DB_USER="${AZURE_DB_USER:-pgadmin}"
AZURE_DB_NAME="${AZURE_DB_NAME:-gammatrix}"

LINODE_DB_HOST="${LINODE_DB_HOST:-}"
LINODE_DB_PORT="${LINODE_DB_PORT:-5432}"
LINODE_DB_USER="${LINODE_DB_USER:-linroot}"
LINODE_DB_NAME="${LINODE_DB_NAME:-gammatrix}"

VALIDATION_REPORT="./validation_report_$(date +%Y%m%d_%H%M%S).txt"

# Validate required variables
if [ -z "$AZURE_DB_HOST" ] || [ -z "$LINODE_DB_HOST" ]; then
    echo -e "${RED}Error: Both AZURE_DB_HOST and LINODE_DB_HOST are required${NC}"
    exit 1
fi

if [ -z "$AZURE_DB_PASSWORD" ] || [ -z "$LINODE_DB_PASSWORD" ]; then
    echo -e "${RED}Error: Both AZURE_DB_PASSWORD and LINODE_DB_PASSWORD are required${NC}"
    exit 1
fi

echo -e "${BLUE}============================================${NC}"
echo -e "${BLUE}  Data Migration Validation${NC}"
echo -e "${BLUE}============================================${NC}"
echo ""

# Initialize report
cat > "$VALIDATION_REPORT" << EOF
==============================================
Data Migration Validation Report
==============================================
Date: $(date)
Azure: $AZURE_DB_HOST/$AZURE_DB_NAME
Linode: $LINODE_DB_HOST/$LINODE_DB_NAME
==============================================

EOF

ERRORS=0
WARNINGS=0

# Function to run query on Azure
azure_query() {
    PGPASSWORD="$AZURE_DB_PASSWORD" psql -h "$AZURE_DB_HOST" -p "$AZURE_DB_PORT" \
        -U "$AZURE_DB_USER" -d "$AZURE_DB_NAME" -t -c "$1" 2>/dev/null | tr -d ' '
}

# Function to run query on Linode
linode_query() {
    PGPASSWORD="$LINODE_DB_PASSWORD" psql -h "$LINODE_DB_HOST" -p "$LINODE_DB_PORT" \
        -U "$LINODE_DB_USER" -d "$LINODE_DB_NAME" -t -c "$1" 2>/dev/null | tr -d ' '
}

# Test connections
echo -e "${YELLOW}Testing connections...${NC}"
if ! PGPASSWORD="$AZURE_DB_PASSWORD" pg_isready -h "$AZURE_DB_HOST" -p "$AZURE_DB_PORT" -U "$AZURE_DB_USER" > /dev/null 2>&1; then
    echo -e "${RED}Error: Cannot connect to Azure PostgreSQL${NC}"
    exit 1
fi
echo -e "  Azure:  ${GREEN}OK${NC}"

if ! PGPASSWORD="$LINODE_DB_PASSWORD" pg_isready -h "$LINODE_DB_HOST" -p "$LINODE_DB_PORT" -U "$LINODE_DB_USER" > /dev/null 2>&1; then
    echo -e "${RED}Error: Cannot connect to Linode PostgreSQL${NC}"
    exit 1
fi
echo -e "  Linode: ${GREEN}OK${NC}"
echo ""

# 1. Compare table counts
echo -e "${YELLOW}1. Comparing row counts...${NC}"
echo "" >> "$VALIDATION_REPORT"
echo "1. ROW COUNT COMPARISON" >> "$VALIDATION_REPORT"
echo "------------------------" >> "$VALIDATION_REPORT"

TABLES=$(azure_query "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename;")

for TABLE in $TABLES; do
    AZURE_COUNT=$(azure_query "SELECT COUNT(*) FROM $TABLE;")
    LINODE_COUNT=$(linode_query "SELECT COUNT(*) FROM $TABLE;")

    if [ "$AZURE_COUNT" == "$LINODE_COUNT" ]; then
        STATUS="${GREEN}✓${NC}"
        STATUS_TEXT="MATCH"
    else
        STATUS="${RED}✗${NC}"
        STATUS_TEXT="MISMATCH"
        ((ERRORS++))
    fi

    printf "  %-30s Azure: %10s  Linode: %10s  [%b]\n" "$TABLE" "$AZURE_COUNT" "$LINODE_COUNT" "$STATUS"
    echo "  $TABLE: Azure=$AZURE_COUNT, Linode=$LINODE_COUNT [$STATUS_TEXT]" >> "$VALIDATION_REPORT"
done

echo ""

# 2. Compare database sizes
echo -e "${YELLOW}2. Comparing database sizes...${NC}"
echo "" >> "$VALIDATION_REPORT"
echo "2. DATABASE SIZE COMPARISON" >> "$VALIDATION_REPORT"
echo "----------------------------" >> "$VALIDATION_REPORT"

AZURE_SIZE=$(azure_query "SELECT pg_size_pretty(pg_database_size('$AZURE_DB_NAME'));")
LINODE_SIZE=$(linode_query "SELECT pg_size_pretty(pg_database_size('$LINODE_DB_NAME'));")

echo -e "  Azure:  ${BLUE}$AZURE_SIZE${NC}"
echo -e "  Linode: ${BLUE}$LINODE_SIZE${NC}"
echo "  Azure: $AZURE_SIZE" >> "$VALIDATION_REPORT"
echo "  Linode: $LINODE_SIZE" >> "$VALIDATION_REPORT"
echo ""

# 3. Compare schema (tables and columns)
echo -e "${YELLOW}3. Comparing schema...${NC}"
echo "" >> "$VALIDATION_REPORT"
echo "3. SCHEMA COMPARISON" >> "$VALIDATION_REPORT"
echo "---------------------" >> "$VALIDATION_REPORT"

AZURE_COLUMNS=$(azure_query "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema='public';")
LINODE_COLUMNS=$(linode_query "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema='public';")

if [ "$AZURE_COLUMNS" == "$LINODE_COLUMNS" ]; then
    echo -e "  Total columns: ${GREEN}MATCH ($AZURE_COLUMNS)${NC}"
    echo "  Total columns: MATCH ($AZURE_COLUMNS)" >> "$VALIDATION_REPORT"
else
    echo -e "  Total columns: ${RED}MISMATCH (Azure: $AZURE_COLUMNS, Linode: $LINODE_COLUMNS)${NC}"
    echo "  Total columns: MISMATCH (Azure: $AZURE_COLUMNS, Linode: $LINODE_COLUMNS)" >> "$VALIDATION_REPORT"
    ((ERRORS++))
fi

AZURE_INDEXES=$(azure_query "SELECT COUNT(*) FROM pg_indexes WHERE schemaname='public';")
LINODE_INDEXES=$(linode_query "SELECT COUNT(*) FROM pg_indexes WHERE schemaname='public';")

if [ "$AZURE_INDEXES" == "$LINODE_INDEXES" ]; then
    echo -e "  Total indexes: ${GREEN}MATCH ($AZURE_INDEXES)${NC}"
    echo "  Total indexes: MATCH ($AZURE_INDEXES)" >> "$VALIDATION_REPORT"
else
    echo -e "  Total indexes: ${YELLOW}MISMATCH (Azure: $AZURE_INDEXES, Linode: $LINODE_INDEXES)${NC}"
    echo "  Total indexes: MISMATCH (Azure: $AZURE_INDEXES, Linode: $LINODE_INDEXES)" >> "$VALIDATION_REPORT"
    ((WARNINGS++))
fi

echo ""

# 4. Compare critical data checksums
echo -e "${YELLOW}4. Validating critical data integrity...${NC}"
echo "" >> "$VALIDATION_REPORT"
echo "4. DATA INTEGRITY CHECKS" >> "$VALIDATION_REPORT"
echo "-------------------------" >> "$VALIDATION_REPORT"

# Check players table
if azure_query "SELECT 1 FROM information_schema.tables WHERE table_name='players' LIMIT 1;" | grep -q "1"; then
    AZURE_PLAYERS_HASH=$(azure_query "SELECT md5(string_agg(id::text || email || COALESCE(created_at::text,''), '')) FROM (SELECT id, email, created_at FROM players ORDER BY id LIMIT 1000) t;")
    LINODE_PLAYERS_HASH=$(linode_query "SELECT md5(string_agg(id::text || email || COALESCE(created_at::text,''), '')) FROM (SELECT id, email, created_at FROM players ORDER BY id LIMIT 1000) t;")

    if [ "$AZURE_PLAYERS_HASH" == "$LINODE_PLAYERS_HASH" ]; then
        echo -e "  players (first 1000): ${GREEN}MATCH${NC}"
        echo "  players (first 1000): MATCH" >> "$VALIDATION_REPORT"
    else
        echo -e "  players (first 1000): ${RED}MISMATCH${NC}"
        echo "  players (first 1000): MISMATCH" >> "$VALIDATION_REPORT"
        ((ERRORS++))
    fi
fi

# Check transactions table
if azure_query "SELECT 1 FROM information_schema.tables WHERE table_name='transactions' LIMIT 1;" | grep -q "1"; then
    AZURE_TXN_COUNT=$(azure_query "SELECT COUNT(*) FROM transactions WHERE created_at > NOW() - INTERVAL '7 days';")
    LINODE_TXN_COUNT=$(linode_query "SELECT COUNT(*) FROM transactions WHERE created_at > NOW() - INTERVAL '7 days';")

    if [ "$AZURE_TXN_COUNT" == "$LINODE_TXN_COUNT" ]; then
        echo -e "  transactions (last 7 days): ${GREEN}MATCH ($AZURE_TXN_COUNT)${NC}"
        echo "  transactions (last 7 days): MATCH ($AZURE_TXN_COUNT)" >> "$VALIDATION_REPORT"
    else
        echo -e "  transactions (last 7 days): ${RED}MISMATCH (Azure: $AZURE_TXN_COUNT, Linode: $LINODE_TXN_COUNT)${NC}"
        echo "  transactions (last 7 days): MISMATCH" >> "$VALIDATION_REPORT"
        ((ERRORS++))
    fi
fi

echo ""

# 5. Summary
echo -e "${BLUE}============================================${NC}"
echo -e "${BLUE}  Validation Summary${NC}"
echo -e "${BLUE}============================================${NC}"
echo "" >> "$VALIDATION_REPORT"
echo "============================================" >> "$VALIDATION_REPORT"
echo "SUMMARY" >> "$VALIDATION_REPORT"
echo "============================================" >> "$VALIDATION_REPORT"

if [ $ERRORS -eq 0 ] && [ $WARNINGS -eq 0 ]; then
    echo -e "${GREEN}All validations passed!${NC}"
    echo "Status: ALL PASSED" >> "$VALIDATION_REPORT"
elif [ $ERRORS -eq 0 ]; then
    echo -e "${YELLOW}Validation completed with $WARNINGS warning(s)${NC}"
    echo "Status: PASSED WITH WARNINGS ($WARNINGS warnings)" >> "$VALIDATION_REPORT"
else
    echo -e "${RED}Validation failed with $ERRORS error(s) and $WARNINGS warning(s)${NC}"
    echo "Status: FAILED ($ERRORS errors, $WARNINGS warnings)" >> "$VALIDATION_REPORT"
fi

echo ""
echo -e "Full report saved to: ${YELLOW}$VALIDATION_REPORT${NC}"
echo ""

if [ $ERRORS -gt 0 ]; then
    echo -e "${RED}DO NOT proceed with cutover until errors are resolved!${NC}"
    exit 1
else
    echo -e "Next step: Run ${BLUE}02-validate-services.sh${NC} or proceed to cutover"
fi

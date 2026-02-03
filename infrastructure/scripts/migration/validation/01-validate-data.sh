#!/bin/bash
# ==================================================
# Validate data migration between Azure and Linode
# Supports multiple databases (one per microservice)
# ==================================================

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Script directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Configuration
AZURE_DB_HOST="${AZURE_DB_HOST:-}"
AZURE_DB_PORT="${AZURE_DB_PORT:-5432}"
AZURE_DB_USER="${AZURE_DB_USER:-pgadmin}"

LINODE_DB_HOST="${LINODE_DB_HOST:-}"
LINODE_DB_PORT="${LINODE_DB_PORT:-5432}"
LINODE_DB_USER="${LINODE_DB_USER:-linroot}"

DATABASES_CONF="${DATABASES_CONF:-${SCRIPT_DIR}/../database/databases.conf}"
SINGLE_DB="${SINGLE_DB:-}"
VALIDATION_DIR="./validation_reports_$(date +%Y%m%d_%H%M%S)"

# Parse Azure connection string
parse_azure_connection() {
    local conn_str="$1"
    if [[ "$conn_str" =~ ^postgresql://([^:]+):([^@]+)@([^:]+):([0-9]+)/([^?]+) ]]; then
        AZURE_DB_USER="${BASH_REMATCH[1]}"
        AZURE_DB_PASSWORD="${BASH_REMATCH[2]}"
        AZURE_DB_HOST="${BASH_REMATCH[3]}"
        AZURE_DB_PORT="${BASH_REMATCH[4]}"
        return 0
    fi
    return 1
}

# Parse Linode connection string
parse_linode_connection() {
    local conn_str="$1"
    if [[ "$conn_str" =~ ^postgresql://([^:]+):([^@]+)@([^:]+):([0-9]+)/([^?]+) ]]; then
        LINODE_DB_USER="${BASH_REMATCH[1]}"
        LINODE_DB_PASSWORD="${BASH_REMATCH[2]}"
        LINODE_DB_HOST="${BASH_REMATCH[3]}"
        LINODE_DB_PORT="${BASH_REMATCH[4]}"
        return 0
    fi
    return 1
}

# Check for connection strings as arguments
if [ -n "$AZURE_CONN_STRING" ]; then
    parse_azure_connection "$AZURE_CONN_STRING"
fi

if [ -n "$LINODE_CONN_STRING" ]; then
    parse_linode_connection "$LINODE_CONN_STRING"
fi

# Validate required variables
if [ -z "$AZURE_DB_HOST" ] || [ -z "$LINODE_DB_HOST" ]; then
    echo -e "${RED}Error: Both AZURE_DB_HOST and LINODE_DB_HOST are required${NC}"
    echo ""
    echo "Usage:"
    echo "  Option 1 - Environment variables:"
    echo "    AZURE_DB_HOST=xxx AZURE_DB_PASSWORD=xxx LINODE_DB_HOST=xxx LINODE_DB_PASSWORD=xxx $0"
    echo ""
    echo "  Option 2 - Connection strings:"
    echo "    AZURE_CONN_STRING='postgresql://...' LINODE_CONN_STRING='postgresql://...' $0"
    echo ""
    echo "  Option 3 - Validate single database:"
    echo "    AZURE_DB_HOST=xxx ... SINGLE_DB=gammatrix $0"
    exit 1
fi

if [ -z "$AZURE_DB_PASSWORD" ] || [ -z "$LINODE_DB_PASSWORD" ]; then
    echo -e "${RED}Error: Both AZURE_DB_PASSWORD and LINODE_DB_PASSWORD are required${NC}"
    exit 1
fi

echo -e "${BLUE}============================================${NC}"
echo -e "${BLUE}  Multi-Database Migration Validation${NC}"
echo -e "${BLUE}============================================${NC}"
echo ""
echo -e "Azure:  ${YELLOW}$AZURE_DB_HOST${NC}"
echo -e "Linode: ${YELLOW}$LINODE_DB_HOST${NC}"
echo ""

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

# Build list of databases to validate
DATABASES=()

if [ -n "$SINGLE_DB" ]; then
    DATABASES=("$SINGLE_DB")
    echo -e "${YELLOW}Mode: Single database validation${NC}"
elif [ -f "$DATABASES_CONF" ]; then
    while IFS=: read -r db_name service_name || [ -n "$db_name" ]; do
        [[ "$db_name" =~ ^#.*$ ]] && continue
        [[ -z "$db_name" ]] && continue
        DATABASES+=("$db_name")
    done < "$DATABASES_CONF"
    echo -e "${YELLOW}Mode: Config-based validation (${#DATABASES[@]} databases)${NC}"
else
    # List databases from Linode server
    echo -e "${YELLOW}Mode: Auto-discovery from Linode${NC}"
    DATABASES=($(PGPASSWORD="$LINODE_DB_PASSWORD" psql -h "$LINODE_DB_HOST" -p "$LINODE_DB_PORT" -U "$LINODE_DB_USER" -d postgres -t -c \
        "SELECT datname FROM pg_database WHERE datistemplate = false AND datname NOT IN ('postgres', 'defaultdb');" 2>/dev/null | tr -d ' '))
fi

echo ""
echo -e "${BLUE}Databases to validate (${#DATABASES[@]}):${NC}"
for db in "${DATABASES[@]}"; do
    echo -e "  - ${GREEN}$db${NC}"
done

# Create validation directory
mkdir -p "$VALIDATION_DIR"

# Initialize summary report
SUMMARY_REPORT="${VALIDATION_DIR}/summary.txt"
cat > "$SUMMARY_REPORT" << EOF
==============================================
Multi-Database Migration Validation Summary
==============================================
Date: $(date)
Azure: $AZURE_DB_HOST
Linode: $LINODE_DB_HOST
==============================================

EOF

# Validate each database
TOTAL_ERRORS=0
TOTAL_WARNINGS=0
VALIDATED=0
SKIPPED=0

for db_name in "${DATABASES[@]}"; do
    echo ""
    echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo -e "${BLUE}  Validating: $db_name${NC}"
    echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

    REPORT_FILE="${VALIDATION_DIR}/${db_name}_validation.txt"
    ERRORS=0
    WARNINGS=0

    # Check if database exists on both sides
    AZURE_EXISTS=$(PGPASSWORD="$AZURE_DB_PASSWORD" psql -h "$AZURE_DB_HOST" -p "$AZURE_DB_PORT" -U "$AZURE_DB_USER" -d postgres -t -c \
        "SELECT 1 FROM pg_database WHERE datname='$db_name';" 2>/dev/null | tr -d ' ')

    LINODE_EXISTS=$(PGPASSWORD="$LINODE_DB_PASSWORD" psql -h "$LINODE_DB_HOST" -p "$LINODE_DB_PORT" -U "$LINODE_DB_USER" -d postgres -t -c \
        "SELECT 1 FROM pg_database WHERE datname='$db_name';" 2>/dev/null | tr -d ' ')

    if [ "$AZURE_EXISTS" != "1" ]; then
        echo -e "  ${YELLOW}Skipping: Database not found on Azure${NC}"
        echo "$db_name: SKIPPED (not found on Azure)" >> "$SUMMARY_REPORT"
        ((SKIPPED++))
        continue
    fi

    if [ "$LINODE_EXISTS" != "1" ]; then
        echo -e "  ${RED}ERROR: Database not found on Linode${NC}"
        echo "$db_name: ERROR (not found on Linode)" >> "$SUMMARY_REPORT"
        ((TOTAL_ERRORS++))
        continue
    fi

    # Initialize report
    cat > "$REPORT_FILE" << EOF
==============================================
Validation Report: $db_name
==============================================
Date: $(date)
Azure: $AZURE_DB_HOST/$db_name
Linode: $LINODE_DB_HOST/$db_name
==============================================

EOF

    # Helper functions
    azure_query() {
        PGPASSWORD="$AZURE_DB_PASSWORD" psql -h "$AZURE_DB_HOST" -p "$AZURE_DB_PORT" \
            -U "$AZURE_DB_USER" -d "$db_name" -t -c "$1" 2>/dev/null | tr -d ' '
    }

    linode_query() {
        PGPASSWORD="$LINODE_DB_PASSWORD" psql -h "$LINODE_DB_HOST" -p "$LINODE_DB_PORT" \
            -U "$LINODE_DB_USER" -d "$db_name" -t -c "$1" 2>/dev/null | tr -d ' '
    }

    # 1. Compare row counts
    echo -e "  ${YELLOW}Comparing row counts...${NC}"
    echo "1. ROW COUNT COMPARISON" >> "$REPORT_FILE"
    echo "------------------------" >> "$REPORT_FILE"

    TABLES=$(azure_query "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename;")
    TABLE_COUNT=0
    MISMATCH_COUNT=0

    for TABLE in $TABLES; do
        AZURE_COUNT=$(azure_query "SELECT COUNT(*) FROM \"$TABLE\";")
        LINODE_COUNT=$(linode_query "SELECT COUNT(*) FROM \"$TABLE\";")

        ((TABLE_COUNT++))

        if [ "$AZURE_COUNT" == "$LINODE_COUNT" ]; then
            echo "  $TABLE: MATCH ($AZURE_COUNT rows)" >> "$REPORT_FILE"
        else
            echo "  $TABLE: MISMATCH (Azure=$AZURE_COUNT, Linode=$LINODE_COUNT)" >> "$REPORT_FILE"
            ((MISMATCH_COUNT++))
            ((ERRORS++))
        fi
    done

    if [ $MISMATCH_COUNT -eq 0 ]; then
        echo -e "    ${GREEN}✓ All $TABLE_COUNT tables match${NC}"
    else
        echo -e "    ${RED}✗ $MISMATCH_COUNT of $TABLE_COUNT tables have mismatches${NC}"
    fi

    # 2. Compare database sizes
    echo -e "  ${YELLOW}Comparing sizes...${NC}"
    echo "" >> "$REPORT_FILE"
    echo "2. DATABASE SIZE" >> "$REPORT_FILE"
    echo "-----------------" >> "$REPORT_FILE"

    AZURE_SIZE=$(azure_query "SELECT pg_size_pretty(pg_database_size('$db_name'));")
    LINODE_SIZE=$(linode_query "SELECT pg_size_pretty(pg_database_size('$db_name'));")

    echo "  Azure: $AZURE_SIZE" >> "$REPORT_FILE"
    echo "  Linode: $LINODE_SIZE" >> "$REPORT_FILE"
    echo -e "    Azure: ${BLUE}$AZURE_SIZE${NC}, Linode: ${BLUE}$LINODE_SIZE${NC}"

    # 3. Compare schema
    echo -e "  ${YELLOW}Comparing schema...${NC}"
    echo "" >> "$REPORT_FILE"
    echo "3. SCHEMA COMPARISON" >> "$REPORT_FILE"
    echo "---------------------" >> "$REPORT_FILE"

    AZURE_COLUMNS=$(azure_query "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema='public';")
    LINODE_COLUMNS=$(linode_query "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema='public';")

    if [ "$AZURE_COLUMNS" == "$LINODE_COLUMNS" ]; then
        echo "  Columns: MATCH ($AZURE_COLUMNS)" >> "$REPORT_FILE"
        echo -e "    ${GREEN}✓ Columns match ($AZURE_COLUMNS)${NC}"
    else
        echo "  Columns: MISMATCH (Azure=$AZURE_COLUMNS, Linode=$LINODE_COLUMNS)" >> "$REPORT_FILE"
        echo -e "    ${RED}✗ Column count mismatch${NC}"
        ((ERRORS++))
    fi

    AZURE_INDEXES=$(azure_query "SELECT COUNT(*) FROM pg_indexes WHERE schemaname='public';")
    LINODE_INDEXES=$(linode_query "SELECT COUNT(*) FROM pg_indexes WHERE schemaname='public';")

    if [ "$AZURE_INDEXES" == "$LINODE_INDEXES" ]; then
        echo "  Indexes: MATCH ($AZURE_INDEXES)" >> "$REPORT_FILE"
        echo -e "    ${GREEN}✓ Indexes match ($AZURE_INDEXES)${NC}"
    else
        echo "  Indexes: MISMATCH (Azure=$AZURE_INDEXES, Linode=$LINODE_INDEXES)" >> "$REPORT_FILE"
        echo -e "    ${YELLOW}⚠ Index count mismatch (Azure=$AZURE_INDEXES, Linode=$LINODE_INDEXES)${NC}"
        ((WARNINGS++))
    fi

    # 4. Sample data integrity check
    echo -e "  ${YELLOW}Checking data integrity...${NC}"
    echo "" >> "$REPORT_FILE"
    echo "4. DATA INTEGRITY" >> "$REPORT_FILE"
    echo "------------------" >> "$REPORT_FILE"

    # Get first table with an id column for sample check
    SAMPLE_TABLE=$(azure_query "SELECT tablename FROM pg_tables WHERE schemaname='public' LIMIT 1;")

    if [ -n "$SAMPLE_TABLE" ]; then
        AZURE_SAMPLE=$(azure_query "SELECT md5(string_agg(t::text, '')) FROM (SELECT * FROM \"$SAMPLE_TABLE\" ORDER BY 1 LIMIT 100) t;")
        LINODE_SAMPLE=$(linode_query "SELECT md5(string_agg(t::text, '')) FROM (SELECT * FROM \"$SAMPLE_TABLE\" ORDER BY 1 LIMIT 100) t;")

        if [ "$AZURE_SAMPLE" == "$LINODE_SAMPLE" ]; then
            echo "  Sample check ($SAMPLE_TABLE, first 100 rows): MATCH" >> "$REPORT_FILE"
            echo -e "    ${GREEN}✓ Sample data matches${NC}"
        else
            echo "  Sample check ($SAMPLE_TABLE, first 100 rows): MISMATCH" >> "$REPORT_FILE"
            echo -e "    ${RED}✗ Sample data mismatch${NC}"
            ((ERRORS++))
        fi
    fi

    # Write summary to report
    echo "" >> "$REPORT_FILE"
    echo "============================================" >> "$REPORT_FILE"
    echo "SUMMARY: $ERRORS errors, $WARNINGS warnings" >> "$REPORT_FILE"
    echo "============================================" >> "$REPORT_FILE"

    # Update summary
    if [ $ERRORS -eq 0 ] && [ $WARNINGS -eq 0 ]; then
        echo -e "  ${GREEN}✓ Validation PASSED${NC}"
        echo "$db_name: PASSED" >> "$SUMMARY_REPORT"
    elif [ $ERRORS -eq 0 ]; then
        echo -e "  ${YELLOW}⚠ Validation PASSED with $WARNINGS warning(s)${NC}"
        echo "$db_name: PASSED ($WARNINGS warnings)" >> "$SUMMARY_REPORT"
    else
        echo -e "  ${RED}✗ Validation FAILED ($ERRORS errors, $WARNINGS warnings)${NC}"
        echo "$db_name: FAILED ($ERRORS errors, $WARNINGS warnings)" >> "$SUMMARY_REPORT"
    fi

    TOTAL_ERRORS=$((TOTAL_ERRORS + ERRORS))
    TOTAL_WARNINGS=$((TOTAL_WARNINGS + WARNINGS))
    ((VALIDATED++))
done

# Final summary
echo ""
echo -e "${BLUE}============================================${NC}"
echo -e "${BLUE}  Validation Summary${NC}"
echo -e "${BLUE}============================================${NC}"
echo ""
echo -e "  Validated: ${GREEN}$VALIDATED${NC}"
echo -e "  Skipped:   ${YELLOW}$SKIPPED${NC}"
echo -e "  Errors:    ${RED}$TOTAL_ERRORS${NC}"
echo -e "  Warnings:  ${YELLOW}$TOTAL_WARNINGS${NC}"
echo ""
echo -e "  Reports:   ${YELLOW}$VALIDATION_DIR${NC}"
echo ""

# Write final summary
cat >> "$SUMMARY_REPORT" << EOF

==============================================
FINAL SUMMARY
==============================================
Validated: $VALIDATED
Skipped: $SKIPPED
Total Errors: $TOTAL_ERRORS
Total Warnings: $TOTAL_WARNINGS
==============================================
EOF

if [ $TOTAL_ERRORS -eq 0 ]; then
    echo -e "${GREEN}All validations passed!${NC}"
    echo -e "You may proceed with cutover: ${BLUE}../cutover/01-dns-cutover.sh${NC}"
    exit 0
else
    echo -e "${RED}Validation failed! DO NOT proceed with cutover.${NC}"
    echo "Review the reports in $VALIDATION_DIR for details."
    exit 1
fi

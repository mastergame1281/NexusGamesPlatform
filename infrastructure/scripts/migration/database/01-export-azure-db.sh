#!/bin/bash
# ==================================================
# Export PostgreSQL databases from Azure
# Supports multiple databases (one per microservice)
# ==================================================

# set -e  # Disabled to allow loop to continue on errors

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
AZURE_DB_PASSWORD="${AZURE_DB_PASSWORD:-}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
DATABASES_CONF="${DATABASES_CONF:-${SCRIPT_DIR}/databases.conf}"

# Parse connection string if provided
parse_connection_string() {
    local conn_str="$1"
    # Format: postgresql://user:password@host:port/database?sslmode=require
    if [[ "$conn_str" =~ ^postgresql://([^:]+):([^@]+)@([^:]+):([0-9]+)/([^?]+) ]]; then
        AZURE_DB_USER="${BASH_REMATCH[1]}"
        AZURE_DB_PASSWORD="${BASH_REMATCH[2]}"
        AZURE_DB_HOST="${BASH_REMATCH[3]}"
        AZURE_DB_PORT="${BASH_REMATCH[4]}"
        # Don't set DB name from connection string - we'll iterate over all
        return 0
    fi
    return 1
}

# Check if connection string provided as argument
if [ -n "$1" ]; then
    if parse_connection_string "$1"; then
        echo -e "${GREEN}Parsed connection string successfully${NC}"
    else
        echo -e "${YELLOW}Could not parse connection string, using environment variables${NC}"
    fi
fi

# Validate required variables
if [ -z "$AZURE_DB_HOST" ]; then
    echo -e "${RED}Error: AZURE_DB_HOST is required${NC}"
    echo ""
    echo "Usage:"
    echo "  Option 1 - Environment variables:"
    echo "    AZURE_DB_HOST=xxx AZURE_DB_USER=xxx AZURE_DB_PASSWORD=xxx $0"
    echo ""
    echo "  Option 2 - Connection string:"
    echo "    $0 'postgresql://user:pass@host:5432/dbname?sslmode=require'"
    echo ""
    echo "  Option 3 - Export single database:"
    echo "    AZURE_DB_HOST=xxx AZURE_DB_PASSWORD=xxx SINGLE_DB=gammatrix $0"
    exit 1
fi

if [ -z "$AZURE_DB_PASSWORD" ]; then
    echo -e "${RED}Error: AZURE_DB_PASSWORD is required${NC}"
    exit 1
fi

# Create backup directory
mkdir -p "$BACKUP_DIR"

echo -e "${BLUE}============================================${NC}"
echo -e "${BLUE}  Azure PostgreSQL Multi-Database Export${NC}"
echo -e "${BLUE}============================================${NC}"
echo ""
echo -e "Host:       ${YELLOW}$AZURE_DB_HOST${NC}"
echo -e "Port:       ${YELLOW}$AZURE_DB_PORT${NC}"
echo -e "User:       ${YELLOW}$AZURE_DB_USER${NC}"
echo -e "Config:     ${YELLOW}$DATABASES_CONF${NC}"
echo -e "Output dir: ${YELLOW}$BACKUP_DIR${NC}"
echo ""

# Test connection
echo -e "${YELLOW}Testing connection to Azure PostgreSQL...${NC}"
export PGPASSWORD="$AZURE_DB_PASSWORD"
export PGSSLMODE="require"

if ! psql -h "$AZURE_DB_HOST" -p "$AZURE_DB_PORT" -U "$AZURE_DB_USER" -d postgres -c "SELECT 1;" > /dev/null 2>&1; then
    echo -e "${RED}Error: Cannot connect to Azure PostgreSQL${NC}"
    echo "Check your credentials and network access."
    exit 1
fi
echo -e "${GREEN}Connection successful${NC}"
echo ""

# Get list of databases
if [ -n "$SINGLE_DB" ]; then
    # Export single database
    DATABASES=("$SINGLE_DB")
    echo -e "${YELLOW}Exporting single database: $SINGLE_DB${NC}"
elif [ -f "$DATABASES_CONF" ]; then
    # Read from config file
    DATABASES=()
    while IFS=: read -r db_name service_name || [ -n "$db_name" ]; do
        # Skip comments and empty lines
        [[ "$db_name" =~ ^#.*$ ]] && continue
        [[ -z "$db_name" ]] && continue
        DATABASES+=("$db_name")
    done < "$DATABASES_CONF"
    echo -e "${YELLOW}Found ${#DATABASES[@]} databases in config${NC}"
else
    # List databases from server
    echo -e "${YELLOW}No config file found, listing databases from server...${NC}"
    DATABASES=($(psql -h "$AZURE_DB_HOST" -p "$AZURE_DB_PORT" -U "$AZURE_DB_USER" -d postgres -t -c \
        "SELECT datname FROM pg_database WHERE datistemplate = false AND datname NOT IN ('postgres', 'azure_maintenance', 'azure_sys');" 2>/dev/null | tr -d ' '))
fi

echo ""
echo -e "${BLUE}Databases to export:${NC}"
for db in "${DATABASES[@]}"; do
    # Check if database exists
    EXISTS=$(psql -h "$AZURE_DB_HOST" -p "$AZURE_DB_PORT" -U "$AZURE_DB_USER" -d postgres -t -c \
        "SELECT 1 FROM pg_database WHERE datname='$db';" 2>/dev/null | tr -d ' ')
    if [ "$EXISTS" == "1" ]; then
        SIZE=$(psql -h "$AZURE_DB_HOST" -p "$AZURE_DB_PORT" -U "$AZURE_DB_USER" -d "$db" -t -c \
            "SELECT pg_size_pretty(pg_database_size('$db'));" 2>/dev/null | tr -d ' ')
        echo -e "  - ${GREEN}$db${NC} ($SIZE)"
    else
        echo -e "  - ${RED}$db${NC} (not found - skipping)"
    fi
done

echo ""
read -p "Proceed with export? (y/n) " -n 1 -r
echo ""
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    echo -e "${YELLOW}Export cancelled${NC}"
    exit 0
fi

# Export each database
TOTAL_START=$(date +%s)
EXPORTED=0
FAILED=0
MANIFEST_FILE="${BACKUP_DIR}/manifest_${TIMESTAMP}.txt"

echo "# Export Manifest - $TIMESTAMP" > "$MANIFEST_FILE"
echo "# Host: $AZURE_DB_HOST" >> "$MANIFEST_FILE"
echo "" >> "$MANIFEST_FILE"

for db in "${DATABASES[@]}"; do
    echo ""
    echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo -e "${BLUE}  Exporting: $db${NC}"
    echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

    # Check if database exists
    EXISTS=$(psql -h "$AZURE_DB_HOST" -p "$AZURE_DB_PORT" -U "$AZURE_DB_USER" -d postgres -t -c \
        "SELECT 1 FROM pg_database WHERE datname='$db';" 2>/dev/null | tr -d ' ')

    if [ "$EXISTS" != "1" ]; then
        echo -e "${YELLOW}Database $db not found, skipping${NC}"
        echo "$db:SKIPPED:not_found" >> "$MANIFEST_FILE"
        continue
    fi

    BACKUP_FILE="${BACKUP_DIR}/${db}_${TIMESTAMP}.dump"

    # Get database size
    DB_SIZE=$(psql -h "$AZURE_DB_HOST" -p "$AZURE_DB_PORT" -U "$AZURE_DB_USER" -d "$db" -t -c \
        "SELECT pg_size_pretty(pg_database_size('$db'));" 2>/dev/null | tr -d ' ')
    echo -e "  Size: ${YELLOW}$DB_SIZE${NC}"

    # Get table count
    TABLE_COUNT=$(psql -h "$AZURE_DB_HOST" -p "$AZURE_DB_PORT" -U "$AZURE_DB_USER" -d "$db" -t -c \
        "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='public';" 2>/dev/null | tr -d ' ')
    echo -e "  Tables: ${YELLOW}$TABLE_COUNT${NC}"

    START_TIME=$(date +%s)

    # Export database (custom format for single-file backup)
    if pg_dump \
        -h "$AZURE_DB_HOST" \
        -p "$AZURE_DB_PORT" \
        -U "$AZURE_DB_USER" \
        -d "$db" \
        -Fc \
        --no-owner \
        --no-privileges \
        -f "$BACKUP_FILE" 2>&1; then

        END_TIME=$(date +%s)
        DURATION=$((END_TIME - START_TIME))
        BACKUP_SIZE=$(ls -lh "$BACKUP_FILE" | awk '{print $5}')

        # Generate checksum
        sha256sum "$BACKUP_FILE" > "${BACKUP_FILE}.sha256"

        echo -e "  ${GREEN}✓ Exported successfully${NC}"
        echo -e "    Output: $BACKUP_FILE"
        echo -e "    Size: $BACKUP_SIZE"
        echo -e "    Duration: ${DURATION}s"

        echo "$db:SUCCESS:$BACKUP_FILE:$BACKUP_SIZE:${DURATION}s" >> "$MANIFEST_FILE"
        ((EXPORTED++))
    else
        echo -e "  ${RED}✗ Export failed${NC}"
        echo "$db:FAILED" >> "$MANIFEST_FILE"
        ((FAILED++))
    fi
done

TOTAL_END=$(date +%s)
TOTAL_DURATION=$((TOTAL_END - TOTAL_START))

echo ""
echo -e "${GREEN}============================================${NC}"
echo -e "${GREEN}  Export Summary${NC}"
echo -e "${GREEN}============================================${NC}"
echo ""
echo -e "  Exported:  ${GREEN}$EXPORTED${NC}"
echo -e "  Failed:    ${RED}$FAILED${NC}"
echo -e "  Duration:  ${YELLOW}${TOTAL_DURATION}s${NC}"
echo -e "  Manifest:  ${YELLOW}$MANIFEST_FILE${NC}"
echo ""

# List backup files
echo -e "${BLUE}Backup files:${NC}"
ls -lh "${BACKUP_DIR}"/*_${TIMESTAMP}.dump 2>/dev/null || echo "  No files found"

echo ""
if [ $FAILED -eq 0 ]; then
    echo -e "${GREEN}All databases exported successfully!${NC}"
    echo -e "Next step: Run ${BLUE}02-transfer-to-linode.sh${NC}"
else
    echo -e "${YELLOW}Some exports failed. Check the manifest for details.${NC}"
fi

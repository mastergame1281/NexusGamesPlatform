#!/bin/bash
# ==================================================
# Import PostgreSQL databases to Linode Managed DB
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
LINODE_DB_HOST="${LINODE_DB_HOST:-}"
LINODE_DB_PORT="${LINODE_DB_PORT:-5432}"
LINODE_DB_USER="${LINODE_DB_USER:-linroot}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
MANIFEST_FILE="${MANIFEST_FILE:-}"
SINGLE_DB="${SINGLE_DB:-}"
SINGLE_FILE="${SINGLE_FILE:-}"
PARALLEL_JOBS="${PARALLEL_JOBS:-4}"
DATABASES_CONF="${DATABASES_CONF:-${SCRIPT_DIR}/databases.conf}"

# Parse connection string if provided
parse_connection_string() {
    local conn_str="$1"
    # Format: postgresql://user:password@host:port/database?sslmode=require
    if [[ "$conn_str" =~ ^postgresql://([^:]+):([^@]+)@([^:]+):([0-9]+)/([^?]+) ]]; then
        LINODE_DB_USER="${BASH_REMATCH[1]}"
        LINODE_DB_PASSWORD="${BASH_REMATCH[2]}"
        LINODE_DB_HOST="${BASH_REMATCH[3]}"
        LINODE_DB_PORT="${BASH_REMATCH[4]}"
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
if [ -z "$LINODE_DB_HOST" ]; then
    echo -e "${RED}Error: LINODE_DB_HOST is required${NC}"
    echo ""
    echo "Usage:"
    echo "  Option 1 - Environment variables with manifest:"
    echo "    LINODE_DB_HOST=xxx LINODE_DB_PASSWORD=xxx MANIFEST_FILE=./backups/manifest_xxx.txt $0"
    echo ""
    echo "  Option 2 - Connection string:"
    echo "    $0 'postgresql://user:pass@host:5432/dbname?sslmode=require'"
    echo ""
    echo "  Option 3 - Import single database:"
    echo "    LINODE_DB_HOST=xxx LINODE_DB_PASSWORD=xxx SINGLE_DB=gammatrix SINGLE_FILE=./backups/gammatrix_xxx.dump $0"
    echo ""
    echo "  Option 4 - Import all databases from backup directory:"
    echo "    LINODE_DB_HOST=xxx LINODE_DB_PASSWORD=xxx BACKUP_DIR=./backups $0"
    exit 1
fi

if [ -z "$LINODE_DB_PASSWORD" ]; then
    echo -e "${RED}Error: LINODE_DB_PASSWORD is required${NC}"
    exit 1
fi

echo -e "${BLUE}============================================${NC}"
echo -e "${BLUE}  Linode PostgreSQL Multi-Database Import${NC}"
echo -e "${BLUE}============================================${NC}"
echo ""
echo -e "Host:     ${YELLOW}$LINODE_DB_HOST${NC}"
echo -e "Port:     ${YELLOW}$LINODE_DB_PORT${NC}"
echo -e "User:     ${YELLOW}$LINODE_DB_USER${NC}"
echo -e "Parallel: ${YELLOW}$PARALLEL_JOBS jobs${NC}"
echo ""

# Test connection
echo -e "${YELLOW}Testing connection to Linode PostgreSQL...${NC}"
export PGPASSWORD="$LINODE_DB_PASSWORD"

if ! pg_isready -h "$LINODE_DB_HOST" -p "$LINODE_DB_PORT" -U "$LINODE_DB_USER" > /dev/null 2>&1; then
    echo -e "${RED}Error: Cannot connect to Linode PostgreSQL${NC}"
    echo "Check your credentials and ensure your IP is in the allow list."
    exit 1
fi
echo -e "${GREEN}Connection successful${NC}"
echo ""

# Build list of databases and files to import
declare -A DB_FILES

if [ -n "$SINGLE_DB" ] && [ -n "$SINGLE_FILE" ]; then
    # Import single database
    if [ ! -f "$SINGLE_FILE" ]; then
        echo -e "${RED}Error: Backup file not found: $SINGLE_FILE${NC}"
        exit 1
    fi
    DB_FILES["$SINGLE_DB"]="$SINGLE_FILE"
    echo -e "${YELLOW}Mode: Single database import${NC}"

elif [ -n "$MANIFEST_FILE" ]; then
    # Read from export manifest
    if [ ! -f "$MANIFEST_FILE" ]; then
        echo -e "${RED}Error: Manifest file not found: $MANIFEST_FILE${NC}"
        exit 1
    fi

    echo -e "${YELLOW}Mode: Manifest-based import${NC}"
    echo -e "Manifest: ${YELLOW}$MANIFEST_FILE${NC}"
    echo ""

    while IFS=: read -r db_name status filepath rest || [ -n "$db_name" ]; do
        # Skip comments and header lines
        [[ "$db_name" =~ ^#.*$ ]] && continue
        [[ -z "$db_name" ]] && continue

        # Only process successful exports
        if [ "$status" == "SUCCESS" ] && [ -n "$filepath" ]; then
            if [ -f "$filepath" ]; then
                DB_FILES["$db_name"]="$filepath"
            else
                echo -e "${YELLOW}Warning: Backup file not found for $db_name: $filepath${NC}"
            fi
        fi
    done < "$MANIFEST_FILE"

else
    # Scan backup directory and match with databases.conf
    echo -e "${YELLOW}Mode: Directory scan with config matching${NC}"
    echo -e "Directory: ${YELLOW}$BACKUP_DIR${NC}"

    if [ ! -d "$BACKUP_DIR" ]; then
        echo -e "${RED}Error: Backup directory not found: $BACKUP_DIR${NC}"
        exit 1
    fi

    # Get latest backup for each database
    for dump_file in "$BACKUP_DIR"/*.dump; do
        [ -f "$dump_file" ] || continue
        FILENAME=$(basename "$dump_file")
        # Extract database name (everything before first underscore or timestamp)
        DB_NAME="${FILENAME%%_[0-9]*}"

        # Check if this is a newer backup than existing
        if [ -z "${DB_FILES[$DB_NAME]:-}" ] || [ "$dump_file" -nt "${DB_FILES[$DB_NAME]}" ]; then
            DB_FILES["$DB_NAME"]="$dump_file"
        fi
    done
fi

# Check if we have databases to import
if [ ${#DB_FILES[@]} -eq 0 ]; then
    echo -e "${RED}Error: No databases found to import${NC}"
    exit 1
fi

echo ""
echo -e "${BLUE}Databases to import (${#DB_FILES[@]}):${NC}"
for db_name in "${!DB_FILES[@]}"; do
    FILE="${DB_FILES[$db_name]}"
    FILE_SIZE=$(ls -lh "$FILE" | awk '{print $5}')
    echo -e "  - ${GREEN}$db_name${NC} <- $(basename "$FILE") ($FILE_SIZE)"
done

# Confirm import
echo ""
echo -e "${YELLOW}WARNING: This will import data into Linode databases.${NC}"
echo -e "${YELLOW}Existing data in target databases may be overwritten.${NC}"
read -p "Proceed with import? (y/n) " -n 1 -r
echo ""
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    echo -e "${YELLOW}Import cancelled${NC}"
    exit 0
fi

# Import databases
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
IMPORT_MANIFEST="${BACKUP_DIR}/import_manifest_${TIMESTAMP}.txt"
LOG_DIR="${BACKUP_DIR}/import_logs_${TIMESTAMP}"
mkdir -p "$LOG_DIR"

TOTAL_START=$(date +%s)
IMPORTED=0
FAILED=0

echo "# Import Manifest - $TIMESTAMP" > "$IMPORT_MANIFEST"
echo "# Target: $LINODE_DB_HOST" >> "$IMPORT_MANIFEST"
echo "" >> "$IMPORT_MANIFEST"

for db_name in "${!DB_FILES[@]}"; do
    BACKUP_FILE="${DB_FILES[$db_name]}"
    LOG_FILE="${LOG_DIR}/${db_name}_import.log"

    echo ""
    echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo -e "${BLUE}  Importing: $db_name${NC}"
    echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo -e "  Source: $(basename "$BACKUP_FILE")"

    # Check if database exists
    DB_EXISTS=$(psql -h "$LINODE_DB_HOST" -p "$LINODE_DB_PORT" -U "$LINODE_DB_USER" -d postgres -t -c \
        "SELECT 1 FROM pg_database WHERE datname='$db_name';" 2>/dev/null | tr -d ' ')

    if [ "$DB_EXISTS" != "1" ]; then
        echo -e "  ${YELLOW}Creating database...${NC}"
        psql -h "$LINODE_DB_HOST" -p "$LINODE_DB_PORT" -U "$LINODE_DB_USER" -d postgres -c \
            "CREATE DATABASE $db_name;" 2>/dev/null
        echo -e "  ${GREEN}Database created${NC}"
    else
        echo -e "  ${YELLOW}Database exists, will merge/overwrite data${NC}"
    fi

    START_TIME=$(date +%s)

    # Import database
    if pg_restore \
        -h "$LINODE_DB_HOST" \
        -p "$LINODE_DB_PORT" \
        -U "$LINODE_DB_USER" \
        -d "$db_name" \
        -j "$PARALLEL_JOBS" \
        --no-owner \
        --no-privileges \
        --if-exists \
        --clean \
        "$BACKUP_FILE" > "$LOG_FILE" 2>&1; then

        END_TIME=$(date +%s)
        DURATION=$((END_TIME - START_TIME))

        # Get imported database size
        DB_SIZE=$(psql -h "$LINODE_DB_HOST" -p "$LINODE_DB_PORT" -U "$LINODE_DB_USER" -d "$db_name" -t -c \
            "SELECT pg_size_pretty(pg_database_size('$db_name'));" 2>/dev/null | tr -d ' ')

        # Get table count
        TABLE_COUNT=$(psql -h "$LINODE_DB_HOST" -p "$LINODE_DB_PORT" -U "$LINODE_DB_USER" -d "$db_name" -t -c \
            "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='public';" 2>/dev/null | tr -d ' ')

        echo -e "  ${GREEN}✓ Imported successfully${NC}"
        echo -e "    Size: $DB_SIZE"
        echo -e "    Tables: $TABLE_COUNT"
        echo -e "    Duration: ${DURATION}s"

        echo "$db_name:SUCCESS:$DB_SIZE:$TABLE_COUNT tables:${DURATION}s" >> "$IMPORT_MANIFEST"
        ((IMPORTED++))
    else
        END_TIME=$(date +%s)
        DURATION=$((END_TIME - START_TIME))

        # Check if it's just warnings (pg_restore often exits non-zero for warnings)
        if grep -q "ERROR" "$LOG_FILE" 2>/dev/null; then
            echo -e "  ${RED}✗ Import failed${NC}"
            echo -e "    See log: $LOG_FILE"
            echo "$db_name:FAILED:see $LOG_FILE" >> "$IMPORT_MANIFEST"
            ((FAILED++))
        else
            # Likely just warnings, consider success
            DB_SIZE=$(psql -h "$LINODE_DB_HOST" -p "$LINODE_DB_PORT" -U "$LINODE_DB_USER" -d "$db_name" -t -c \
                "SELECT pg_size_pretty(pg_database_size('$db_name'));" 2>/dev/null | tr -d ' ')

            echo -e "  ${GREEN}✓ Imported with warnings${NC}"
            echo -e "    Size: $DB_SIZE"
            echo -e "    Duration: ${DURATION}s"
            echo -e "    Warnings: $LOG_FILE"

            echo "$db_name:SUCCESS_WITH_WARNINGS:$DB_SIZE:${DURATION}s" >> "$IMPORT_MANIFEST"
            ((IMPORTED++))
        fi
    fi
done

TOTAL_END=$(date +%s)
TOTAL_DURATION=$((TOTAL_END - TOTAL_START))

echo ""
echo -e "${GREEN}============================================${NC}"
echo -e "${GREEN}  Import Summary${NC}"
echo -e "${GREEN}============================================${NC}"
echo ""
echo -e "  Imported: ${GREEN}$IMPORTED${NC}"
echo -e "  Failed:   ${RED}$FAILED${NC}"
echo -e "  Duration: ${YELLOW}${TOTAL_DURATION}s${NC}"
echo -e "  Manifest: ${YELLOW}$IMPORT_MANIFEST${NC}"
echo -e "  Logs:     ${YELLOW}$LOG_DIR${NC}"
echo ""

# Show database sizes
echo -e "${BLUE}Imported databases:${NC}"
for db_name in "${!DB_FILES[@]}"; do
    DB_SIZE=$(psql -h "$LINODE_DB_HOST" -p "$LINODE_DB_PORT" -U "$LINODE_DB_USER" -d "$db_name" -t -c \
        "SELECT pg_size_pretty(pg_database_size('$db_name'));" 2>/dev/null | tr -d ' ')
    echo -e "  - ${GREEN}$db_name${NC}: $DB_SIZE"
done

echo ""
if [ $FAILED -eq 0 ]; then
    echo -e "${GREEN}All databases imported successfully!${NC}"
    echo -e "Next step: Run ${BLUE}../validation/01-validate-data.sh${NC}"
else
    echo -e "${YELLOW}Some imports failed. Check the logs for details.${NC}"
fi

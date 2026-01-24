#!/bin/bash
# ==================================================
# Import PostgreSQL database to Linode Managed DB
# ==================================================

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Configuration
LINODE_DB_HOST="${LINODE_DB_HOST:-}"
LINODE_DB_PORT="${LINODE_DB_PORT:-5432}"
LINODE_DB_USER="${LINODE_DB_USER:-linroot}"
LINODE_DB_NAME="${LINODE_DB_NAME:-gammatrix}"
BACKUP_FILE="${BACKUP_FILE:-}"
PARALLEL_JOBS="${PARALLEL_JOBS:-4}"

# Validate required variables
if [ -z "$LINODE_DB_HOST" ]; then
    echo -e "${RED}Error: LINODE_DB_HOST is required${NC}"
    echo "Usage: LINODE_DB_HOST=xxx LINODE_DB_PASSWORD=xxx BACKUP_FILE=xxx $0"
    exit 1
fi

if [ -z "$LINODE_DB_PASSWORD" ]; then
    echo -e "${RED}Error: LINODE_DB_PASSWORD is required${NC}"
    exit 1
fi

if [ -z "$BACKUP_FILE" ]; then
    echo -e "${RED}Error: BACKUP_FILE is required${NC}"
    exit 1
fi

if [ ! -f "$BACKUP_FILE" ]; then
    echo -e "${RED}Error: Backup file not found: $BACKUP_FILE${NC}"
    exit 1
fi

echo -e "${BLUE}============================================${NC}"
echo -e "${BLUE}  Linode PostgreSQL Database Import${NC}"
echo -e "${BLUE}============================================${NC}"
echo ""
echo -e "Host:     ${YELLOW}$LINODE_DB_HOST${NC}"
echo -e "Port:     ${YELLOW}$LINODE_DB_PORT${NC}"
echo -e "Database: ${YELLOW}$LINODE_DB_NAME${NC}"
echo -e "User:     ${YELLOW}$LINODE_DB_USER${NC}"
echo -e "Input:    ${YELLOW}$BACKUP_FILE${NC}"
echo -e "Parallel: ${YELLOW}$PARALLEL_JOBS jobs${NC}"
echo ""

# Check connection
echo -e "${YELLOW}Testing connection...${NC}"
export PGPASSWORD="$LINODE_DB_PASSWORD"

if ! pg_isready -h "$LINODE_DB_HOST" -p "$LINODE_DB_PORT" -U "$LINODE_DB_USER" > /dev/null 2>&1; then
    echo -e "${RED}Error: Cannot connect to Linode PostgreSQL${NC}"
    exit 1
fi
echo -e "${GREEN}Connection successful${NC}"

# Check if database exists
DB_EXISTS=$(psql -h "$LINODE_DB_HOST" -p "$LINODE_DB_PORT" -U "$LINODE_DB_USER" -d postgres -t -c \
    "SELECT 1 FROM pg_database WHERE datname='$LINODE_DB_NAME';" 2>/dev/null | tr -d ' ')

if [ "$DB_EXISTS" != "1" ]; then
    echo -e "${YELLOW}Creating database $LINODE_DB_NAME...${NC}"
    psql -h "$LINODE_DB_HOST" -p "$LINODE_DB_PORT" -U "$LINODE_DB_USER" -d postgres -c \
        "CREATE DATABASE $LINODE_DB_NAME;"
    echo -e "${GREEN}Database created${NC}"
else
    echo -e "${YELLOW}Database $LINODE_DB_NAME already exists${NC}"
    echo ""
    read -p "Drop and recreate? This will DELETE ALL DATA. (y/n) " -n 1 -r
    echo ""
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        # Terminate connections
        psql -h "$LINODE_DB_HOST" -p "$LINODE_DB_PORT" -U "$LINODE_DB_USER" -d postgres -c \
            "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='$LINODE_DB_NAME' AND pid <> pg_backend_pid();" > /dev/null

        psql -h "$LINODE_DB_HOST" -p "$LINODE_DB_PORT" -U "$LINODE_DB_USER" -d postgres -c \
            "DROP DATABASE $LINODE_DB_NAME;"
        psql -h "$LINODE_DB_HOST" -p "$LINODE_DB_PORT" -U "$LINODE_DB_USER" -d postgres -c \
            "CREATE DATABASE $LINODE_DB_NAME;"
        echo -e "${GREEN}Database recreated${NC}"
    fi
fi

# Confirm import
echo ""
echo -e "${YELLOW}WARNING: This will import data into the Linode database.${NC}"
read -p "Proceed with import? (y/n) " -n 1 -r
echo ""
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    echo -e "${YELLOW}Import cancelled${NC}"
    exit 0
fi

# Import database
echo -e "${YELLOW}Starting database import...${NC}"
echo -e "This may take a while depending on database size."
echo ""

START_TIME=$(date +%s)

pg_restore \
    -h "$LINODE_DB_HOST" \
    -p "$LINODE_DB_PORT" \
    -U "$LINODE_DB_USER" \
    -d "$LINODE_DB_NAME" \
    -j "$PARALLEL_JOBS" \
    -v \
    --no-owner \
    --no-privileges \
    --if-exists \
    --clean \
    "$BACKUP_FILE" 2>&1 | tee import.log

END_TIME=$(date +%s)
DURATION=$((END_TIME - START_TIME))

echo ""
echo -e "${GREEN}============================================${NC}"
echo -e "${GREEN}  Import Complete!${NC}"
echo -e "${GREEN}============================================${NC}"
echo ""
echo -e "Duration: ${YELLOW}${DURATION}s${NC}"
echo ""

# Get imported database size
DB_SIZE=$(psql -h "$LINODE_DB_HOST" -p "$LINODE_DB_PORT" -U "$LINODE_DB_USER" -d "$LINODE_DB_NAME" -t -c \
    "SELECT pg_size_pretty(pg_database_size('$LINODE_DB_NAME'));")
echo -e "Database size: ${BLUE}$DB_SIZE${NC}"

# Show table counts
echo ""
echo -e "${YELLOW}Table statistics:${NC}"
psql -h "$LINODE_DB_HOST" -p "$LINODE_DB_PORT" -U "$LINODE_DB_USER" -d "$LINODE_DB_NAME" -c \
    "SELECT schemaname, relname as table_name, n_live_tup as row_count
     FROM pg_stat_user_tables
     ORDER BY n_live_tup DESC
     LIMIT 10;"

echo ""
echo -e "Next step: Run ${BLUE}../validation/01-validate-data.sh${NC}"

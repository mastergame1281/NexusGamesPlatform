#!/bin/bash
# ==================================================
# Export PostgreSQL database from Azure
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
BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="${BACKUP_DIR}/azure_${AZURE_DB_NAME}_${TIMESTAMP}.dump"

# Validate required variables
if [ -z "$AZURE_DB_HOST" ]; then
    echo -e "${RED}Error: AZURE_DB_HOST is required${NC}"
    echo "Usage: AZURE_DB_HOST=xxx AZURE_DB_PASSWORD=xxx $0"
    exit 1
fi

if [ -z "$AZURE_DB_PASSWORD" ]; then
    echo -e "${RED}Error: AZURE_DB_PASSWORD is required${NC}"
    exit 1
fi

# Create backup directory
mkdir -p "$BACKUP_DIR"

echo -e "${BLUE}============================================${NC}"
echo -e "${BLUE}  Azure PostgreSQL Database Export${NC}"
echo -e "${BLUE}============================================${NC}"
echo ""
echo -e "Host:     ${YELLOW}$AZURE_DB_HOST${NC}"
echo -e "Port:     ${YELLOW}$AZURE_DB_PORT${NC}"
echo -e "Database: ${YELLOW}$AZURE_DB_NAME${NC}"
echo -e "User:     ${YELLOW}$AZURE_DB_USER${NC}"
echo -e "Output:   ${YELLOW}$BACKUP_FILE${NC}"
echo ""

# Check connection
echo -e "${YELLOW}Testing connection...${NC}"
export PGPASSWORD="$AZURE_DB_PASSWORD"

if ! pg_isready -h "$AZURE_DB_HOST" -p "$AZURE_DB_PORT" -U "$AZURE_DB_USER" -d "$AZURE_DB_NAME" > /dev/null 2>&1; then
    echo -e "${RED}Error: Cannot connect to Azure PostgreSQL${NC}"
    exit 1
fi
echo -e "${GREEN}Connection successful${NC}"

# Get database size
echo -e "${YELLOW}Getting database size...${NC}"
DB_SIZE=$(psql -h "$AZURE_DB_HOST" -p "$AZURE_DB_PORT" -U "$AZURE_DB_USER" -d "$AZURE_DB_NAME" -t -c \
    "SELECT pg_size_pretty(pg_database_size('$AZURE_DB_NAME'));")
echo -e "Database size: ${BLUE}$DB_SIZE${NC}"

# Get table counts
echo -e "${YELLOW}Getting table statistics...${NC}"
psql -h "$AZURE_DB_HOST" -p "$AZURE_DB_PORT" -U "$AZURE_DB_USER" -d "$AZURE_DB_NAME" -c \
    "SELECT schemaname, relname as table_name, n_live_tup as row_count
     FROM pg_stat_user_tables
     ORDER BY n_live_tup DESC
     LIMIT 10;"

# Confirm export
echo ""
read -p "Proceed with export? (y/n) " -n 1 -r
echo ""
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    echo -e "${YELLOW}Export cancelled${NC}"
    exit 0
fi

# Export database
echo -e "${YELLOW}Starting database export...${NC}"
echo -e "This may take a while depending on database size."
echo ""

START_TIME=$(date +%s)

pg_dump \
    -h "$AZURE_DB_HOST" \
    -p "$AZURE_DB_PORT" \
    -U "$AZURE_DB_USER" \
    -d "$AZURE_DB_NAME" \
    -Fc \
    -j 4 \
    -v \
    --no-owner \
    --no-privileges \
    -f "$BACKUP_FILE"

END_TIME=$(date +%s)
DURATION=$((END_TIME - START_TIME))

# Get backup file size
BACKUP_SIZE=$(ls -lh "$BACKUP_FILE" | awk '{print $5}')

echo ""
echo -e "${GREEN}============================================${NC}"
echo -e "${GREEN}  Export Complete!${NC}"
echo -e "${GREEN}============================================${NC}"
echo ""
echo -e "Backup file: ${YELLOW}$BACKUP_FILE${NC}"
echo -e "Backup size: ${YELLOW}$BACKUP_SIZE${NC}"
echo -e "Duration:    ${YELLOW}${DURATION}s${NC}"
echo ""

# Generate checksum
echo -e "${YELLOW}Generating checksum...${NC}"
sha256sum "$BACKUP_FILE" > "${BACKUP_FILE}.sha256"
echo -e "Checksum:    ${YELLOW}${BACKUP_FILE}.sha256${NC}"

# Save export metadata
cat > "${BACKUP_FILE}.meta" << EOF
{
  "source": "azure",
  "host": "$AZURE_DB_HOST",
  "database": "$AZURE_DB_NAME",
  "timestamp": "$TIMESTAMP",
  "duration_seconds": $DURATION,
  "backup_file": "$BACKUP_FILE",
  "original_size": "$DB_SIZE"
}
EOF

echo ""
echo -e "${GREEN}Export metadata saved to: ${BACKUP_FILE}.meta${NC}"
echo ""
echo -e "Next step: Run ${BLUE}02-transfer-to-linode.sh${NC}"

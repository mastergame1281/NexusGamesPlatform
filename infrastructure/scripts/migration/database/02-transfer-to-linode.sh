#!/bin/bash
# ==================================================
# Transfer database backup to Linode Object Storage
# ==================================================

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Configuration
BACKUP_FILE="${BACKUP_FILE:-}"
LINODE_BUCKET="${LINODE_BUCKET:-nexusgames-prod-backups}"
LINODE_REGION="${LINODE_REGION:-ap-south-1}"
LINODE_ENDPOINT="https://${LINODE_REGION}.linodeobjects.com"

# Validate required variables
if [ -z "$BACKUP_FILE" ]; then
    echo -e "${RED}Error: BACKUP_FILE is required${NC}"
    echo "Usage: BACKUP_FILE=./backups/xxx.dump $0"
    exit 1
fi

if [ ! -f "$BACKUP_FILE" ]; then
    echo -e "${RED}Error: Backup file not found: $BACKUP_FILE${NC}"
    exit 1
fi

if [ -z "$LINODE_ACCESS_KEY" ] || [ -z "$LINODE_SECRET_KEY" ]; then
    echo -e "${RED}Error: LINODE_ACCESS_KEY and LINODE_SECRET_KEY are required${NC}"
    exit 1
fi

echo -e "${BLUE}============================================${NC}"
echo -e "${BLUE}  Transfer to Linode Object Storage${NC}"
echo -e "${BLUE}============================================${NC}"
echo ""
echo -e "Source:   ${YELLOW}$BACKUP_FILE${NC}"
echo -e "Bucket:   ${YELLOW}$LINODE_BUCKET${NC}"
echo -e "Endpoint: ${YELLOW}$LINODE_ENDPOINT${NC}"
echo ""

# Get file size
FILE_SIZE=$(ls -lh "$BACKUP_FILE" | awk '{print $5}')
echo -e "File size: ${YELLOW}$FILE_SIZE${NC}"

# Verify checksum
if [ -f "${BACKUP_FILE}.sha256" ]; then
    echo -e "${YELLOW}Verifying checksum...${NC}"
    if sha256sum -c "${BACKUP_FILE}.sha256" > /dev/null 2>&1; then
        echo -e "${GREEN}Checksum verified${NC}"
    else
        echo -e "${RED}Checksum verification failed!${NC}"
        exit 1
    fi
fi

# Configure AWS CLI for Linode
export AWS_ACCESS_KEY_ID="$LINODE_ACCESS_KEY"
export AWS_SECRET_ACCESS_KEY="$LINODE_SECRET_KEY"

# Check if aws cli is available
if ! command -v aws &> /dev/null; then
    echo -e "${RED}Error: AWS CLI is required for S3-compatible upload${NC}"
    echo "Install with: pip install awscli"
    exit 1
fi

# Confirm transfer
echo ""
read -p "Start transfer to Linode? (y/n) " -n 1 -r
echo ""
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    echo -e "${YELLOW}Transfer cancelled${NC}"
    exit 0
fi

# Upload to Linode Object Storage
echo -e "${YELLOW}Starting upload...${NC}"
echo ""

FILENAME=$(basename "$BACKUP_FILE")
DEST_PATH="s3://${LINODE_BUCKET}/migrations/${FILENAME}"

START_TIME=$(date +%s)

aws s3 cp "$BACKUP_FILE" "$DEST_PATH" \
    --endpoint-url "$LINODE_ENDPOINT" \
    --progress

# Upload checksum and metadata if available
if [ -f "${BACKUP_FILE}.sha256" ]; then
    aws s3 cp "${BACKUP_FILE}.sha256" "${DEST_PATH}.sha256" \
        --endpoint-url "$LINODE_ENDPOINT"
fi

if [ -f "${BACKUP_FILE}.meta" ]; then
    aws s3 cp "${BACKUP_FILE}.meta" "${DEST_PATH}.meta" \
        --endpoint-url "$LINODE_ENDPOINT"
fi

END_TIME=$(date +%s)
DURATION=$((END_TIME - START_TIME))

echo ""
echo -e "${GREEN}============================================${NC}"
echo -e "${GREEN}  Transfer Complete!${NC}"
echo -e "${GREEN}============================================${NC}"
echo ""
echo -e "Destination: ${YELLOW}$DEST_PATH${NC}"
echo -e "Duration:    ${YELLOW}${DURATION}s${NC}"
echo ""

# Verify upload
echo -e "${YELLOW}Verifying upload...${NC}"
aws s3 ls "$DEST_PATH" --endpoint-url "$LINODE_ENDPOINT"

echo ""
echo -e "${GREEN}Upload verified successfully${NC}"
echo ""
echo -e "Next step: Run ${BLUE}03-import-to-linode.sh${NC}"

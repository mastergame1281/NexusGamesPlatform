#!/bin/bash
# ==================================================
# Transfer database backups to Linode Object Storage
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
BACKUP_DIR="${BACKUP_DIR:-./backups}"
MANIFEST_FILE="${MANIFEST_FILE:-}"
SINGLE_FILE="${SINGLE_FILE:-}"
LINODE_BUCKET="${LINODE_BUCKET:-nexusgames-prod-backups}"
LINODE_REGION="${LINODE_REGION:-ap-south-1}"
LINODE_ENDPOINT="https://${LINODE_REGION}.linodeobjects.com"

# Validate credentials
if [ -z "$LINODE_ACCESS_KEY" ] || [ -z "$LINODE_SECRET_KEY" ]; then
    echo -e "${RED}Error: LINODE_ACCESS_KEY and LINODE_SECRET_KEY are required${NC}"
    echo ""
    echo "Usage:"
    echo "  Option 1 - Using manifest file (recommended):"
    echo "    LINODE_ACCESS_KEY=xxx LINODE_SECRET_KEY=xxx MANIFEST_FILE=./backups/manifest_xxx.txt $0"
    echo ""
    echo "  Option 2 - Transfer single file:"
    echo "    LINODE_ACCESS_KEY=xxx LINODE_SECRET_KEY=xxx SINGLE_FILE=./backups/gammatrix_xxx.dump $0"
    echo ""
    echo "  Option 3 - Transfer all .dump files in backup directory:"
    echo "    LINODE_ACCESS_KEY=xxx LINODE_SECRET_KEY=xxx BACKUP_DIR=./backups $0"
    exit 1
fi

# Check if aws cli is available
if ! command -v aws &> /dev/null; then
    echo -e "${RED}Error: AWS CLI is required for S3-compatible upload${NC}"
    echo "Install with: pip install awscli"
    exit 1
fi

# Configure AWS CLI for Linode
export AWS_ACCESS_KEY_ID="$LINODE_ACCESS_KEY"
export AWS_SECRET_ACCESS_KEY="$LINODE_SECRET_KEY"

echo -e "${BLUE}============================================${NC}"
echo -e "${BLUE}  Transfer to Linode Object Storage${NC}"
echo -e "${BLUE}============================================${NC}"
echo ""
echo -e "Bucket:   ${YELLOW}$LINODE_BUCKET${NC}"
echo -e "Endpoint: ${YELLOW}$LINODE_ENDPOINT${NC}"
echo ""

# Build list of files to transfer
FILES_TO_TRANSFER=()

if [ -n "$SINGLE_FILE" ]; then
    # Transfer single file
    if [ ! -f "$SINGLE_FILE" ]; then
        echo -e "${RED}Error: File not found: $SINGLE_FILE${NC}"
        exit 1
    fi
    FILES_TO_TRANSFER+=("$SINGLE_FILE")
    echo -e "${YELLOW}Mode: Single file transfer${NC}"

elif [ -n "$MANIFEST_FILE" ]; then
    # Read from manifest file
    if [ ! -f "$MANIFEST_FILE" ]; then
        echo -e "${RED}Error: Manifest file not found: $MANIFEST_FILE${NC}"
        exit 1
    fi

    echo -e "${YELLOW}Mode: Manifest-based transfer${NC}"
    echo -e "Manifest: ${YELLOW}$MANIFEST_FILE${NC}"
    echo ""

    while IFS=: read -r db_name status filepath rest || [ -n "$db_name" ]; do
        # Skip comments and header lines
        [[ "$db_name" =~ ^#.*$ ]] && continue
        [[ -z "$db_name" ]] && continue

        # Only process successful exports
        if [ "$status" == "SUCCESS" ] && [ -n "$filepath" ] && [ -f "$filepath" ]; then
            FILES_TO_TRANSFER+=("$filepath")
        fi
    done < "$MANIFEST_FILE"

else
    # Transfer all .dump files in backup directory
    echo -e "${YELLOW}Mode: Directory scan${NC}"
    echo -e "Directory: ${YELLOW}$BACKUP_DIR${NC}"

    if [ ! -d "$BACKUP_DIR" ]; then
        echo -e "${RED}Error: Backup directory not found: $BACKUP_DIR${NC}"
        exit 1
    fi

    while IFS= read -r -d '' file; do
        FILES_TO_TRANSFER+=("$file")
    done < <(find "$BACKUP_DIR" -maxdepth 1 -name "*.dump" -print0 2>/dev/null)
fi

# Check if we have files to transfer
if [ ${#FILES_TO_TRANSFER[@]} -eq 0 ]; then
    echo -e "${RED}Error: No backup files found to transfer${NC}"
    exit 1
fi

echo ""
echo -e "${BLUE}Files to transfer (${#FILES_TO_TRANSFER[@]}):${NC}"
TOTAL_SIZE=0
for file in "${FILES_TO_TRANSFER[@]}"; do
    FILE_SIZE=$(stat -c%s "$file" 2>/dev/null || stat -f%z "$file" 2>/dev/null)
    FILE_SIZE_HUMAN=$(ls -lh "$file" | awk '{print $5}')
    TOTAL_SIZE=$((TOTAL_SIZE + FILE_SIZE))
    echo -e "  - ${GREEN}$(basename "$file")${NC} ($FILE_SIZE_HUMAN)"

    # Verify checksum if available
    if [ -f "${file}.sha256" ]; then
        if sha256sum -c "${file}.sha256" > /dev/null 2>&1; then
            echo -e "    Checksum: ${GREEN}OK${NC}"
        else
            echo -e "    Checksum: ${RED}FAILED${NC}"
        fi
    fi
done

TOTAL_SIZE_HUMAN=$(numfmt --to=iec $TOTAL_SIZE 2>/dev/null || echo "${TOTAL_SIZE} bytes")
echo ""
echo -e "Total size: ${YELLOW}$TOTAL_SIZE_HUMAN${NC}"

# Confirm transfer
echo ""
read -p "Start transfer to Linode? (y/n) " -n 1 -r
echo ""
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    echo -e "${YELLOW}Transfer cancelled${NC}"
    exit 0
fi

# Transfer files
echo ""
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
TRANSFER_MANIFEST="${BACKUP_DIR}/transfer_manifest_${TIMESTAMP}.txt"
TOTAL_START=$(date +%s)
TRANSFERRED=0
FAILED=0

echo "# Transfer Manifest - $TIMESTAMP" > "$TRANSFER_MANIFEST"
echo "# Destination: s3://${LINODE_BUCKET}/migrations/" >> "$TRANSFER_MANIFEST"
echo "" >> "$TRANSFER_MANIFEST"

for file in "${FILES_TO_TRANSFER[@]}"; do
    FILENAME=$(basename "$file")
    DB_NAME="${FILENAME%%_*}"

    echo ""
    echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo -e "${BLUE}  Transferring: $FILENAME${NC}"
    echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

    DEST_PATH="s3://${LINODE_BUCKET}/migrations/${FILENAME}"
    START_TIME=$(date +%s)

    if aws s3 cp "$file" "$DEST_PATH" \
        --endpoint-url "$LINODE_ENDPOINT" \
        --progress 2>&1; then

        # Upload checksum if available
        if [ -f "${file}.sha256" ]; then
            aws s3 cp "${file}.sha256" "${DEST_PATH}.sha256" \
                --endpoint-url "$LINODE_ENDPOINT" 2>/dev/null
        fi

        END_TIME=$(date +%s)
        DURATION=$((END_TIME - START_TIME))

        echo -e "${GREEN}✓ Transferred successfully${NC}"
        echo -e "  Duration: ${DURATION}s"

        echo "$DB_NAME:SUCCESS:$DEST_PATH:${DURATION}s" >> "$TRANSFER_MANIFEST"
        ((TRANSFERRED++))
    else
        echo -e "${RED}✗ Transfer failed${NC}"
        echo "$DB_NAME:FAILED:$file" >> "$TRANSFER_MANIFEST"
        ((FAILED++))
    fi
done

TOTAL_END=$(date +%s)
TOTAL_DURATION=$((TOTAL_END - TOTAL_START))

echo ""
echo -e "${GREEN}============================================${NC}"
echo -e "${GREEN}  Transfer Summary${NC}"
echo -e "${GREEN}============================================${NC}"
echo ""
echo -e "  Transferred: ${GREEN}$TRANSFERRED${NC}"
echo -e "  Failed:      ${RED}$FAILED${NC}"
echo -e "  Duration:    ${YELLOW}${TOTAL_DURATION}s${NC}"
echo -e "  Manifest:    ${YELLOW}$TRANSFER_MANIFEST${NC}"
echo ""

# Verify uploads
echo -e "${YELLOW}Verifying uploads...${NC}"
aws s3 ls "s3://${LINODE_BUCKET}/migrations/" --endpoint-url "$LINODE_ENDPOINT" | tail -10

echo ""
if [ $FAILED -eq 0 ]; then
    echo -e "${GREEN}All files transferred successfully!${NC}"
    echo -e "Next step: Run ${BLUE}03-import-to-linode.sh${NC}"
else
    echo -e "${YELLOW}Some transfers failed. Check the manifest for details.${NC}"
fi

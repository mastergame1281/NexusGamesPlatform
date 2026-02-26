#!/usr/bin/env bash
# Download RDS database backups from S3
# Usage: ./scripts/download-db-backup.sh [DATE|latest] [DB_NAME]
#
# Examples:
#   ./scripts/download-db-backup.sh                  # Download today's backups
#   ./scripts/download-db-backup.sh 2026-02-25       # Download specific date
#   ./scripts/download-db-backup.sh latest            # Download most recent backup
#   ./scripts/download-db-backup.sh latest auth_db    # Download latest auth_db only
#   ./scripts/download-db-backup.sh 2026-02-25 casino_db  # Download specific date + DB

set -euo pipefail

BUCKET="jamesbond-prod-db-backups"
PROFILE="jamesbond-prod"
DOWNLOAD_DIR="./db-backups"

DATE_ARG="${1:-today}"
DB_FILTER="${2:-}"

# Resolve the backup date
resolve_date() {
  case "$DATE_ARG" in
    today)
      date -u '+%Y-%m-%d'
      ;;
    latest)
      # Find the most recent date prefix in the bucket
      LATEST=$(aws s3 ls "s3://$BUCKET/" --profile "$PROFILE" \
        | grep 'PRE' \
        | awk '{print $2}' \
        | tr -d '/' \
        | sort -r \
        | head -1)
      if [ -z "$LATEST" ]; then
        echo "ERROR: No backups found in bucket" >&2
        exit 1
      fi
      echo "$LATEST"
      ;;
    *)
      # Validate date format
      if [[ ! "$DATE_ARG" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]]; then
        echo "ERROR: Invalid date format. Use YYYY-MM-DD, 'today', or 'latest'" >&2
        exit 1
      fi
      echo "$DATE_ARG"
      ;;
  esac
}

BACKUP_DATE=$(resolve_date)
S3_PREFIX="s3://$BUCKET/$BACKUP_DATE/"
LOCAL_DIR="$DOWNLOAD_DIR/$BACKUP_DATE"

echo "=========================================="
echo "  Download RDS Backups"
echo "=========================================="
echo "  Date: $BACKUP_DATE"
echo "  Source: $S3_PREFIX"
echo "  Dest: $LOCAL_DIR/"
if [ -n "$DB_FILTER" ]; then
  echo "  Filter: $DB_FILTER"
fi
echo "=========================================="
echo ""

# Check if backup date exists
FILE_COUNT=$(aws s3 ls "$S3_PREFIX" --profile "$PROFILE" 2>/dev/null | grep -c '\.dump$' || true)
if [ "$FILE_COUNT" -eq 0 ]; then
  echo "ERROR: No backup files found for $BACKUP_DATE"
  echo ""
  echo "Available dates:"
  aws s3 ls "s3://$BUCKET/" --profile "$PROFILE" | grep 'PRE' | awk '{print "  " $2}' | tr -d '/'
  exit 1
fi

echo "Found $FILE_COUNT backup file(s)"
echo ""

# Create download directory
mkdir -p "$LOCAL_DIR"

# Download
if [ -n "$DB_FILTER" ]; then
  echo "Downloading $DB_FILTER backups..."
  aws s3 sync "$S3_PREFIX" "$LOCAL_DIR/" \
    --profile "$PROFILE" \
    --exclude "*" \
    --include "${DB_FILTER}_*.dump"
else
  echo "Downloading all backups..."
  aws s3 sync "$S3_PREFIX" "$LOCAL_DIR/" \
    --profile "$PROFILE"
fi

echo ""
echo "=========================================="
echo "  Download Complete"
echo "=========================================="
echo "  Location: $LOCAL_DIR/"
echo ""
echo "  Files:"
ls -lh "$LOCAL_DIR/"*.dump 2>/dev/null || echo "  (no files matched)"
echo ""
echo "  Restore example:"
echo "    pg_restore -h localhost -U postgres -d <dbname> $LOCAL_DIR/<file>.dump"
echo "=========================================="

#!/bin/bash
# Velero Backup Verification Script
# Verifies backup health and compliance

set -e

# Color codes
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Configuration
REQUIRED_SCHEDULES=("daily-backup" "weekly-full-backup" "hourly-critical-backup")
REQUIRED_STORAGE_LOCATIONS=("azure-primary" "azure-secondary")
MAX_BACKUP_AGE_HOURS=25  # Daily backup should not be older than 25 hours

print_header() {
    echo -e "\n${BLUE}========================================${NC}"
    echo -e "${BLUE}  $1${NC}"
    echo -e "${BLUE}========================================${NC}\n"
}

print_section() {
    echo -e "\n${YELLOW}>>> $1${NC}\n"
}

print_success() {
    echo -e "${GREEN}✓${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}⚠${NC} $1"
}

print_error() {
    echo -e "${RED}✗${NC} $1"
}

# Track overall status
ERRORS=0
WARNINGS=0

print_header "Velero Backup Verification"

# Check Velero is running
print_section "1. Checking Velero Status"

if ! kubectl get namespace velero >/dev/null 2>&1; then
    print_error "Velero namespace not found"
    exit 1
fi

VELERO_PODS=$(kubectl get pods -n velero -l app.kubernetes.io/name=velero --field-selector=status.phase=Running --no-headers 2>/dev/null | wc -l)
if [ "$VELERO_PODS" -eq 0 ]; then
    print_error "Velero pod is not running"
    ERRORS=$((ERRORS + 1))
else
    print_success "Velero pod is running"
fi

NODE_AGENT_PODS=$(kubectl get pods -n velero -l app.kubernetes.io/component=node-agent --field-selector=status.phase=Running --no-headers 2>/dev/null | wc -l)
TOTAL_NODES=$(kubectl get nodes --no-headers | wc -l)
if [ "$NODE_AGENT_PODS" -ne "$TOTAL_NODES" ]; then
    print_warning "Node-agent running on $NODE_AGENT_PODS/$TOTAL_NODES nodes"
    WARNINGS=$((WARNINGS + 1))
else
    print_success "Node-agent running on all $TOTAL_NODES nodes"
fi

# Check backup storage locations
print_section "2. Checking Backup Storage Locations"

for location in "${REQUIRED_STORAGE_LOCATIONS[@]}"; do
    if kubectl get backupstoragelocation "$location" -n velero >/dev/null 2>&1; then
        STATUS=$(kubectl get backupstoragelocation "$location" -n velero -o jsonpath='{.status.phase}')
        if [ "$STATUS" == "Available" ]; then
            print_success "Storage location '$location' is available"
        else
            print_error "Storage location '$location' status: $STATUS"
            ERRORS=$((ERRORS + 1))
        fi
    else
        print_error "Storage location '$location' not found"
        ERRORS=$((ERRORS + 1))
    fi
done

# Check volume snapshot locations
print_section "3. Checking Volume Snapshot Locations"

VSL_COUNT=$(kubectl get volumesnapshotlocation -n velero --no-headers 2>/dev/null | wc -l)
if [ "$VSL_COUNT" -eq 0 ]; then
    print_warning "No volume snapshot locations configured"
    WARNINGS=$((WARNINGS + 1))
else
    print_success "$VSL_COUNT volume snapshot location(s) configured"
    kubectl get volumesnapshotlocation -n velero -o custom-columns=NAME:.metadata.name,PROVIDER:.spec.provider
fi

# Check backup schedules
print_section "4. Checking Backup Schedules"

for schedule in "${REQUIRED_SCHEDULES[@]}"; do
    if kubectl get schedule "$schedule" -n velero >/dev/null 2>&1; then
        PAUSED=$(kubectl get schedule "$schedule" -n velero -o jsonpath='{.spec.paused}')
        SCHEDULE_CRON=$(kubectl get schedule "$schedule" -n velero -o jsonpath='{.spec.schedule}')

        if [ "$PAUSED" == "true" ]; then
            print_warning "Schedule '$schedule' is paused"
            WARNINGS=$((WARNINGS + 1))
        else
            print_success "Schedule '$schedule' is active ($SCHEDULE_CRON)"
        fi
    else
        print_error "Schedule '$schedule' not found"
        ERRORS=$((ERRORS + 1))
    fi
done

# Check recent backups
print_section "5. Checking Recent Backups"

TOTAL_BACKUPS=$(kubectl get backup -n velero --no-headers 2>/dev/null | wc -l)
print_success "Total backups: $TOTAL_BACKUPS"

COMPLETED_BACKUPS=$(kubectl get backup -n velero --field-selector status.phase=Completed --no-headers 2>/dev/null | wc -l)
FAILED_BACKUPS=$(kubectl get backup -n velero --field-selector status.phase=Failed --no-headers 2>/dev/null | wc -l)
INPROGRESS_BACKUPS=$(kubectl get backup -n velero --field-selector status.phase=InProgress --no-headers 2>/dev/null | wc -l)

echo "  Completed: $COMPLETED_BACKUPS"
echo "  Failed: $FAILED_BACKUPS"
echo "  In Progress: $INPROGRESS_BACKUPS"

if [ "$FAILED_BACKUPS" -gt 0 ]; then
    print_error "$FAILED_BACKUPS failed backup(s) found"
    ERRORS=$((ERRORS + 1))
    echo -e "\nFailed backups:"
    kubectl get backup -n velero --field-selector status.phase=Failed -o custom-columns=NAME:.metadata.name,STARTED:.status.startTimestamp,ERRORS:.status.errors
fi

# Check backup freshness
print_section "6. Checking Backup Freshness"

LATEST_DAILY_BACKUP=$(kubectl get backup -n velero -l nexusgames.io/backup-type=daily --sort-by=.status.startTimestamp -o jsonpath='{.items[-1:].metadata.name}' 2>/dev/null)

if [ -n "$LATEST_DAILY_BACKUP" ]; then
    BACKUP_TIME=$(kubectl get backup "$LATEST_DAILY_BACKUP" -n velero -o jsonpath='{.status.startTimestamp}')
    BACKUP_TIMESTAMP=$(date -d "$BACKUP_TIME" +%s 2>/dev/null || date -j -f "%Y-%m-%dT%H:%M:%SZ" "$BACKUP_TIME" +%s 2>/dev/null)
    CURRENT_TIMESTAMP=$(date +%s)
    AGE_HOURS=$(( (CURRENT_TIMESTAMP - BACKUP_TIMESTAMP) / 3600 ))

    if [ "$AGE_HOURS" -gt "$MAX_BACKUP_AGE_HOURS" ]; then
        print_error "Latest daily backup is $AGE_HOURS hours old (threshold: $MAX_BACKUP_AGE_HOURS hours)"
        ERRORS=$((ERRORS + 1))
    else
        print_success "Latest daily backup is $AGE_HOURS hours old"
    fi
else
    print_warning "No daily backups found"
    WARNINGS=$((WARNINGS + 1))
fi

# Check restore operations
print_section "7. Checking Recent Restore Operations"

TOTAL_RESTORES=$(kubectl get restore -n velero --no-headers 2>/dev/null | wc -l)

if [ "$TOTAL_RESTORES" -eq 0 ]; then
    print_success "No restore operations (normal state)"
else
    echo "Total restores: $TOTAL_RESTORES"

    FAILED_RESTORES=$(kubectl get restore -n velero --field-selector status.phase=Failed --no-headers 2>/dev/null | wc -l)
    INPROGRESS_RESTORES=$(kubectl get restore -n velero --field-selector status.phase=InProgress --no-headers 2>/dev/null | wc -l)

    if [ "$FAILED_RESTORES" -gt 0 ]; then
        print_error "$FAILED_RESTORES failed restore(s) found"
        ERRORS=$((ERRORS + 1))
        echo -e "\nFailed restores:"
        kubectl get restore -n velero --field-selector status.phase=Failed -o custom-columns=NAME:.metadata.name,STARTED:.status.startTimestamp,ERRORS:.status.errors
    fi

    if [ "$INPROGRESS_RESTORES" -gt 0 ]; then
        print_warning "$INPROGRESS_RESTORES restore(s) in progress"
        WARNINGS=$((WARNINGS + 1))
    fi
fi

# Check resource usage
print_section "8. Checking Resource Usage"

VELERO_CPU=$(kubectl top pod -n velero -l app.kubernetes.io/name=velero --no-headers 2>/dev/null | awk '{print $2}' | sed 's/m//')
VELERO_MEM=$(kubectl top pod -n velero -l app.kubernetes.io/name=velero --no-headers 2>/dev/null | awk '{print $3}' | sed 's/Mi//')

if [ -n "$VELERO_CPU" ] && [ -n "$VELERO_MEM" ]; then
    echo "Velero pod resource usage:"
    echo "  CPU: ${VELERO_CPU}m"
    echo "  Memory: ${VELERO_MEM}Mi"

    if [ "$VELERO_CPU" -gt 900 ]; then
        print_warning "Velero CPU usage is high (${VELERO_CPU}m)"
        WARNINGS=$((WARNINGS + 1))
    fi

    if [ "$VELERO_MEM" -gt 450 ]; then
        print_warning "Velero memory usage is high (${VELERO_MEM}Mi)"
        WARNINGS=$((WARNINGS + 1))
    fi
else
    print_warning "Could not retrieve resource metrics (metrics-server may not be installed)"
fi

# Check backup size and growth
print_section "9. Checking Backup Statistics"

echo "Recent backups by type:"
kubectl get backup -n velero -o custom-columns=TYPE:.metadata.labels.nexusgames\\.io/backup-type,COUNT:metadata.name --no-headers 2>/dev/null | sort | uniq -c

echo -e "\nBackup retention:"
kubectl get backup -n velero -o custom-columns=NAME:.metadata.name,RETENTION:.metadata.labels.nexusgames\\.io/retention,EXPIRES:.status.expiration --sort-by=.status.expiration | head -10

# Check for upcoming expirations
EXPIRING_SOON=$(kubectl get backup -n velero -o json 2>/dev/null | jq -r --arg now "$(date -u +%Y-%m-%dT%H:%M:%SZ)" '.items[] | select(.status.expiration != null and .status.expiration < ($now | fromdateiso8601 + 86400 | todateiso8601)) | .metadata.name' | wc -l)

if [ "$EXPIRING_SOON" -gt 0 ]; then
    print_warning "$EXPIRING_SOON backup(s) expiring within 24 hours"
fi

# Generate summary
print_header "Verification Summary"

if [ "$ERRORS" -eq 0 ] && [ "$WARNINGS" -eq 0 ]; then
    print_success "All checks passed! Backup system is healthy."
    exit 0
elif [ "$ERRORS" -eq 0 ]; then
    print_warning "Checks completed with $WARNINGS warning(s)"
    exit 0
else
    print_error "Checks completed with $ERRORS error(s) and $WARNINGS warning(s)"
    echo -e "\n${RED}Action required: Review errors above and take corrective action${NC}"
    exit 1
fi

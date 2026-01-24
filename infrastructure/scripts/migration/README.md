# Azure to Linode Migration Scripts

Scripts for migrating NexusGames Platform from Azure to Linode.

## Overview

```
migration/
├── database/           # Database export/import scripts
│   ├── 01-export-azure-db.sh
│   ├── 02-transfer-to-linode.sh
│   └── 03-import-to-linode.sh
├── validation/         # Data and service validation
│   ├── 01-validate-data.sh
│   └── 02-validate-services.sh
├── cutover/            # Production cutover scripts
│   ├── 01-pre-cutover-checks.sh
│   ├── 02-execute-cutover.sh
│   └── 03-rollback.sh
└── README.md
```

## Prerequisites

- `psql` and `pg_dump` (PostgreSQL client tools)
- `aws` CLI (for Linode Object Storage S3-compatible API)
- `kubectl` with Linode kubeconfig
- `curl` for API calls
- Cloudflare API token with DNS edit permissions

## Environment Variables

```bash
# Azure Database
export AZURE_DB_HOST="your-azure-db.postgres.database.azure.com"
export AZURE_DB_PORT="5432"
export AZURE_DB_USER="pgadmin"
export AZURE_DB_PASSWORD="your-password"
export AZURE_DB_NAME="gammatrix"

# Linode Database
export LINODE_DB_HOST="your-linode-db.linodedb.net"
export LINODE_DB_PORT="5432"
export LINODE_DB_USER="linroot"
export LINODE_DB_PASSWORD="your-password"
export LINODE_DB_NAME="gammatrix"

# Linode Object Storage
export LINODE_ACCESS_KEY="your-access-key"
export LINODE_SECRET_KEY="your-secret-key"
export LINODE_BUCKET="nexusgames-prod-backups"
export LINODE_REGION="ap-south-1"

# Linode Kubernetes
export LINODE_KUBECONFIG="$HOME/.kube/nexusgames-linode-prod"

# Cloudflare
export CLOUDFLARE_ZONE_ID="your-zone-id"
export CLOUDFLARE_API_TOKEN="your-api-token"
export DOMAIN="api.nexusgames.xyz"
export NEW_IP="your-linode-nodebalancer-ip"
```

## Migration Steps

### Phase 1: Database Migration

```bash
# 1. Export from Azure (run during low traffic)
cd scripts/migration/database
./01-export-azure-db.sh

# 2. Transfer backup to Linode Object Storage
BACKUP_FILE=./backups/azure_gammatrix_*.dump ./02-transfer-to-linode.sh

# 3. Import to Linode Managed PostgreSQL
BACKUP_FILE=./backups/azure_gammatrix_*.dump ./03-import-to-linode.sh
```

### Phase 2: Validation

```bash
cd scripts/migration/validation

# 1. Validate data integrity
./01-validate-data.sh

# 2. Validate service connectivity
./02-validate-services.sh
```

### Phase 3: Production Cutover

```bash
cd scripts/migration/cutover

# 1. Run pre-cutover checks
./01-pre-cutover-checks.sh

# 2. Execute cutover (switches DNS to Linode)
NEW_IP="your-nodebalancer-ip" ./02-execute-cutover.sh

# 3. If issues occur, rollback to Azure
./03-rollback.sh
```

## Detailed Script Documentation

### Database Scripts

#### `01-export-azure-db.sh`
- Connects to Azure PostgreSQL
- Creates compressed backup using `pg_dump -Fc`
- Uses parallel jobs for faster export
- Generates SHA256 checksum
- Saves metadata (size, duration, timestamp)

**Output:** `./backups/azure_gammatrix_YYYYMMDD_HHMMSS.dump`

#### `02-transfer-to-linode.sh`
- Verifies backup checksum
- Uploads to Linode Object Storage using S3-compatible API
- Uploads checksum and metadata files

**Requires:** AWS CLI configured for Linode

#### `03-import-to-linode.sh`
- Creates database if not exists
- Uses `pg_restore` with parallel jobs
- Validates table counts after import

### Validation Scripts

#### `01-validate-data.sh`
- Compares row counts between Azure and Linode
- Compares database sizes
- Validates schema (tables, columns, indexes)
- Checks data integrity with checksums
- Generates validation report

#### `02-validate-services.sh`
- Checks pod status for all services
- Validates service endpoints
- Tests database connectivity from pods
- Verifies Redis connectivity
- Checks Kong Gateway external IP
- Validates cert-manager status

### Cutover Scripts

#### `01-pre-cutover-checks.sh`
- Validates all configuration variables
- Checks LKE cluster accessibility
- Verifies all services are running
- Tests database connectivity
- Validates Cloudflare API token

#### `02-execute-cutover.sh`
1. Enables Cloudflare maintenance mode
2. Gets current DNS record
3. Saves rollback IP
4. Updates DNS to Linode NodeBalancer
5. Clears Cloudflare cache
6. Waits for DNS propagation
7. Verifies new endpoint
8. Disables maintenance mode

**Creates:** `rollback_ip.txt` for emergency rollback

#### `03-rollback.sh`
- Reads rollback IP from file or environment
- Updates DNS back to Azure
- Clears Cloudflare cache
- Verifies Azure endpoint

## Monitoring During Cutover

After cutover, monitor:

```bash
# Watch pod status
kubectl --kubeconfig=$LINODE_KUBECONFIG get pods -n applications -w

# Tail application logs
kubectl --kubeconfig=$LINODE_KUBECONFIG logs -n applications -l app.kubernetes.io/name=gammatrix-core -f

# Check error rates
# (Use Grafana Cloud dashboard)
```

## Rollback Criteria

Execute rollback if any of these occur:
- Error rate > 5% for 5+ minutes
- P95 latency > 500ms sustained
- Multiple service crashes
- Database connection failures

## Troubleshooting

### Database Export Fails
```bash
# Check Azure DB connectivity
pg_isready -h $AZURE_DB_HOST -p 5432 -U $AZURE_DB_USER

# Check firewall rules allow your IP
```

### Import Fails
```bash
# Check Linode DB connectivity
pg_isready -h $LINODE_DB_HOST -p 5432 -U $LINODE_DB_USER

# Check DB allow list includes your IP
```

### Services Not Starting
```bash
# Check pod events
kubectl describe pod -n applications <pod-name>

# Check secrets exist
kubectl get secrets -n applications
```

### DNS Not Updating
```bash
# Check Cloudflare API response
curl -X GET "https://api.cloudflare.com/client/v4/zones/$CLOUDFLARE_ZONE_ID/dns_records" \
    -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN"

# Check DNS propagation
dig $DOMAIN +short
```

## Post-Migration

After successful cutover:

1. **Monitor for 24 hours** - Watch error rates and latency
2. **Keep Azure running for 7 days** - Rollback safety net
3. **Update documentation** - Reflect new infrastructure
4. **Decommission Azure** - After 7 days with no issues

```bash
# After 7 days, clean up Azure resources
# (Manual step - review carefully before executing)
```

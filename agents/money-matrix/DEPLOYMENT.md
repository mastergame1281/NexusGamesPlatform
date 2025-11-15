# MoneyMatrix Deployment Guide

## Quick Start (Docker)

The fastest way to get MoneyMatrix running:

```bash
# Start all services
docker-compose up -d

# View logs
docker-compose logs -f moneymatrix

# Stop services
docker-compose down
```

Access the API at `http://localhost:3005/api/v1`

## Manual Setup

### Prerequisites

- Node.js 18+
- PostgreSQL 14+
- Redis 6+
- npm or yarn

### Step 1: Install Dependencies

```bash
npm install
```

### Step 2: Configure Environment

```bash
cp .env.example .env
```

Edit `.env` with your configuration:
```env
NODE_ENV=development
PORT=3005

DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=moneymatrix
DB_PASSWORD=your_secure_password
DB_DATABASE=moneymatrix

REDIS_HOST=localhost
REDIS_PORT=6379

JWT_SECRET=your-super-secret-jwt-key
ENCRYPTION_KEY=32-character-encryption-key!
```

### Step 3: Create Database

```bash
# Using psql
psql -U postgres -c "CREATE DATABASE moneymatrix;"
psql -U postgres -d moneymatrix -c "CREATE EXTENSION IF NOT EXISTS \"uuid-ossp\";"
```

### Step 4: Run Migrations

```bash
# In development, TypeORM auto-syncs
npm run start:dev

# For production, use migrations:
npm run migrate
```

### Step 5: Seed Initial Data

```bash
npm run seed
```

This creates:
- 3 payment providers (Stripe, PayPal, Crypto)
- Default routing rules
- Sample configurations

### Step 6: Start Application

```bash
# Development
npm run start:dev

# Production
npm run build
npm run start:prod
```

## Production Deployment

### Environment Configuration

**Required Changes for Production**:

```env
NODE_ENV=production

# Strong secrets (use openssl rand -base64 32)
JWT_SECRET=<generate-strong-secret>
ENCRYPTION_KEY=<32-char-key>
PCI_TOKENIZATION_KEY=<tokenization-key>

# Production database
DB_HOST=<production-db-host>
DB_SSL=true

# Fraud detection tuning
FRAUD_SCORE_THRESHOLD=70
MAX_TRANSACTIONS_PER_HOUR=20
MAX_AMOUNT_PER_DAY=50000

# Enable all compliance
KYC_VERIFICATION_REQUIRED=true
AML_SCREENING_ENABLED=true
TRANSACTION_MONITORING_ENABLED=true
```

### Scaling Considerations

**Horizontal Scaling**:
```bash
# Run multiple instances behind load balancer
npm run start:prod &
npm run start:prod &
npm run start:prod &
```

**Load Balancer**: Nginx or AWS ALB
```nginx
upstream moneymatrix {
    least_conn;
    server 10.0.1.10:3005;
    server 10.0.1.11:3005;
    server 10.0.1.12:3005;
}

server {
    listen 443 ssl http2;
    server_name payments.yourdomain.com;

    ssl_certificate /path/to/cert.pem;
    ssl_certificate_key /path/to/key.pem;

    location / {
        proxy_pass http://moneymatrix;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

### Database Optimization

**Production Settings**:
```sql
-- PostgreSQL tuning
ALTER SYSTEM SET shared_buffers = '4GB';
ALTER SYSTEM SET effective_cache_size = '12GB';
ALTER SYSTEM SET maintenance_work_mem = '1GB';
ALTER SYSTEM SET max_connections = 200;

-- Read replicas for reporting
-- Use connection pooling (pgBouncer)
```

### Monitoring Setup

**Health Check Endpoint**:
```bash
# Add to main.ts
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date() });
});
```

**Monitoring Tools**:
- **Metrics**: Prometheus + Grafana
- **Logging**: ELK Stack or CloudWatch
- **APM**: New Relic or Datadog
- **Uptime**: Pingdom or UptimeRobot

### Backup Strategy

**Automated Backups**:
```bash
#!/bin/bash
# daily-backup.sh

DATE=$(date +%Y%m%d_%H%M%S)
BACKUP_DIR=/backups/moneymatrix

# Database backup
pg_dump -U moneymatrix -h localhost moneymatrix | \
  gzip > $BACKUP_DIR/db_$DATE.sql.gz

# Upload to S3
aws s3 cp $BACKUP_DIR/db_$DATE.sql.gz s3://moneymatrix-backups/

# Retain 30 days
find $BACKUP_DIR -name "db_*.sql.gz" -mtime +30 -delete
```

**Cron Schedule**:
```cron
# Daily at 2 AM
0 2 * * * /opt/moneymatrix/daily-backup.sh
```

### Security Hardening

**Firewall Rules**:
```bash
# Allow only necessary ports
ufw allow 22/tcp    # SSH (from specific IPs)
ufw allow 443/tcp   # HTTPS
ufw allow 3005/tcp  # App (internal only)
ufw enable
```

**Application Security**:
```typescript
// main.ts additions

// Helmet security headers
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
    },
  },
}));

// Strict rate limiting in production
if (process.env.NODE_ENV === 'production') {
  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 50, // 50 requests per 15min
    })
  );
}
```

## Kubernetes Deployment

**Deployment YAML**:
```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: moneymatrix
spec:
  replicas: 3
  selector:
    matchLabels:
      app: moneymatrix
  template:
    metadata:
      labels:
        app: moneymatrix
    spec:
      containers:
      - name: moneymatrix
        image: moneymatrix:latest
        ports:
        - containerPort: 3005
        env:
        - name: NODE_ENV
          value: "production"
        - name: DB_HOST
          valueFrom:
            secretKeyRef:
              name: moneymatrix-secrets
              key: db-host
        resources:
          requests:
            memory: "512Mi"
            cpu: "500m"
          limits:
            memory: "2Gi"
            cpu: "2000m"
        livenessProbe:
          httpGet:
            path: /health
            port: 3005
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /health
            port: 3005
          initialDelaySeconds: 10
          periodSeconds: 5
---
apiVersion: v1
kind: Service
metadata:
  name: moneymatrix-service
spec:
  selector:
    app: moneymatrix
  ports:
  - protocol: TCP
    port: 80
    targetPort: 3005
  type: LoadBalancer
```

## PCI DSS Compliance Checklist

Before going live with real payments:

- [ ] Complete PCI DSS Self-Assessment Questionnaire (SAQ)
- [ ] Implement network segmentation
- [ ] Set up audit logging (all transactions)
- [ ] Configure SSL/TLS certificates
- [ ] Enable database encryption at rest
- [ ] Implement key management procedures
- [ ] Set up intrusion detection (IDS)
- [ ] Conduct vulnerability scanning
- [ ] Perform penetration testing
- [ ] Train staff on security procedures
- [ ] Document all security policies
- [ ] Schedule quarterly security reviews

## Maintenance

### Daily Tasks
- Monitor error rates
- Check fraud detection alerts
- Review reconciliation reports

### Weekly Tasks
- Analyze provider performance
- Review manual KYC cases
- Check system health metrics

### Monthly Tasks
- Rotate encryption keys
- Update dependencies
- Security vulnerability scan
- PCI compliance review
- Backup verification

### Quarterly Tasks
- Provider contract review
- Disaster recovery drill
- Performance optimization
- Capacity planning

## Troubleshooting

### High Fraud Detection Rate
```bash
# Check fraud threshold
echo $FRAUD_SCORE_THRESHOLD

# Review recent fraud checks
psql -d moneymatrix -c "
  SELECT AVG(risk_score), result, COUNT(*)
  FROM fraud_checks
  WHERE created_at > NOW() - INTERVAL '1 day'
  GROUP BY result;
"
```

### Provider Failures
```bash
# Check provider health
psql -d moneymatrix -c "
  SELECT code, success_rate, status, avg_processing_time
  FROM payment_providers
  WHERE is_active = true;
"

# Review recent failures
psql -d moneymatrix -c "
  SELECT provider_id, COUNT(*), error_code
  FROM transactions
  WHERE status = 'failed'
    AND created_at > NOW() - INTERVAL '1 hour'
  GROUP BY provider_id, error_code;
"
```

### Performance Issues
```bash
# Check slow queries
psql -d moneymatrix -c "
  SELECT query, calls, mean_exec_time
  FROM pg_stat_statements
  ORDER BY mean_exec_time DESC
  LIMIT 10;
"

# Monitor connection pool
psql -d moneymatrix -c "
  SELECT count(*), state
  FROM pg_stat_activity
  GROUP BY state;
"
```

## Support

For deployment issues or questions:
- Check logs: `docker-compose logs -f` or `pm2 logs`
- Review documentation in `/docs`
- Contact DevOps team

---

**Last Updated**: November 15, 2025

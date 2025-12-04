# Auth Service Deployment Guide

Complete guide for deploying the centralized authentication service to NexusGames platform.

## Prerequisites

- Kubernetes cluster (AKS) access
- `kubectl` configured
- Azure Container Registry access
- Redis instance
- PostgreSQL database

## Step 1: Build and Push Docker Image

```bash
# Navigate to auth-service directory
cd agents/auth-service

# Build Docker image
docker build -t nexusgamesstaging.azurecr.io/auth-service:v1.0.0 .

# Login to Azure Container Registry
az acr login --name nexusgamesstaging

# Push image
docker push nexusgamesstaging.azurecr.io/auth-service:v1.0.0

# Tag as latest
docker tag nexusgamesstaging.azurecr.io/auth-service:v1.0.0 nexusgamesstaging.azurecr.io/auth-service:latest
docker push nexusgamesstaging.azurecr.io/auth-service:latest
```

## Step 2: Create Kubernetes Secrets

### 2.1 Generate Secrets

```bash
# Generate JWT secrets (32+ characters)
JWT_SECRET=$(openssl rand -base64 32)
JWT_REFRESH_SECRET=$(openssl rand -base64 32)
INTERNAL_API_KEY=$(openssl rand -base64 32)

# Create secrets YAML from template
cat > /tmp/auth-secrets.yaml <<EOF
apiVersion: v1
kind: Secret
metadata:
  name: auth-secrets
  namespace: applications
type: Opaque
stringData:
  jwt-secret: "${JWT_SECRET}"
  jwt-refresh-secret: "${JWT_REFRESH_SECRET}"
  internal-api-key: "${INTERNAL_API_KEY}"
  gsc-secret-key: "YOUR_GSC_SECRET_KEY"
EOF

# Apply secrets
kubectl apply -f /tmp/auth-secrets.yaml -n applications

# Clean up temporary file
rm /tmp/auth-secrets.yaml
```

### 2.2 OAuth Secrets (Optional)

```bash
kubectl create secret generic oauth-secrets -n applications \
  --from-literal=google-client-id="YOUR_GOOGLE_CLIENT_ID" \
  --from-literal=google-client-secret="YOUR_GOOGLE_CLIENT_SECRET" \
  --from-literal=facebook-app-id="YOUR_FACEBOOK_APP_ID" \
  --from-literal=facebook-app-secret="YOUR_FACEBOOK_APP_SECRET"
```

### 2.3 ConfigMap

```bash
kubectl create configmap auth-config -n applications \
  --from-literal=gsc-operator-code="YOUR_OPERATOR_CODE" \
  --from-literal=gsc-ip-whitelist="103.x.x.x,104.x.x.x"
```

## Step 3: Deploy Auth Service

```bash
# Apply deployment
kubectl apply -f infrastructure/k8s/base/auth-service/deployment.yaml -n applications

# Verify deployment
kubectl get pods -n applications -l app=auth-service

# Check logs
kubectl logs -n applications -l app=auth-service --tail=100 -f
```

## Step 4: Expose Service (Kong Route)

### 4.1 Add Auth Service Route to Kong

```bash
# Get Kong admin service
KONG_ADMIN_URL=$(kubectl get svc -n applications kong-kong-admin -o jsonpath='{.status.loadBalancer.ingress[0].ip}')

# Add auth-service route
curl -X POST http://${KONG_ADMIN_URL}:8001/services \
  -d name=auth-service \
  -d url='http://auth-service.applications.svc.cluster.local:3000'

curl -X POST http://${KONG_ADMIN_URL}:8001/services/auth-service/routes \
  -d 'paths[]=/auth' \
  -d name=auth-route \
  -d strip_path=true
```

### 4.2 Configure JWT Plugin (for internal routes)

```bash
# Enable JWT plugin for gammatrix route
curl -X POST http://${KONG_ADMIN_URL}:8001/routes/gammatrix-route/plugins \
  -d "name=jwt" \
  -d "config.claims_to_verify[]=exp" \
  -d "config.key_claim_name=sub"

# Repeat for other protected routes
```

## Step 5: Verify Deployment

### 5.1 Health Check

```bash
# Get auth-service pod
AUTH_POD=$(kubectl get pod -n applications -l app=auth-service -o jsonpath='{.items[0].metadata.name}')

# Port forward for testing
kubectl port-forward -n applications $AUTH_POD 3000:3000

# Test health endpoint
curl http://localhost:3000/health
```

### 5.2 Test Public Endpoints

```bash
# Test registration
curl -X POST http://localhost:3000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "TestPassword123!",
    "username": "testuser"
  }'

# Test login
curl -X POST http://localhost:3000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "TestPassword123!"
  }'
```

### 5.3 Test Internal Endpoints

```bash
# Get internal API key from secret
INTERNAL_KEY=$(kubectl get secret auth-secrets -n applications -o jsonpath='{.data.internal-api-key}' | base64 -d)

# Test token introspection
curl -X POST http://localhost:3000/api/v1/internal/tokens/introspect \
  -H "X-Internal-Api-Key: $INTERNAL_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "token": "YOUR_JWT_TOKEN"
  }'
```

## Step 6: Update Existing Services

### 6.1 Update Service Environment Variables

For each microservice (gammatrix-core, partner-matrix, etc.):

```yaml
env:
  - name: AUTH_SERVICE_URL
    value: "http://auth-service.applications.svc.cluster.local:3000"
  - name: INTERNAL_API_KEY
    valueFrom:
      secretKeyRef:
        name: auth-secrets
        key: internal-api-key
```

### 6.2 Update Service Code

1. Install shared library:
   ```bash
   npm install @nexusgames/auth-common
   ```

2. Replace auth logic with auth-service calls
3. Use Kong headers for user context

## Step 7: Configure GSC Callback Routing

### 7.1 Update Kong Routes for GSC Callbacks

```bash
# Add route for GSC callbacks that bypass JWT
curl -X POST http://${KONG_ADMIN_URL}:8001/services \
  -d name=gsc-callback-service \
  -d url='http://auth-service.applications.svc.cluster.local:3000'

curl -X POST http://${KONG_ADMIN_URL}:8001/services/gsc-callback-service/routes \
  -d 'paths[]=/callbacks/gsc' \
  -d name=gsc-callback-route \
  -d strip_path=false

# No JWT plugin for this route - auth-service handles verification
```

## Step 8: Monitoring and Logging

### 8.1 View Logs

```bash
# Real-time logs
kubectl logs -n applications -l app=auth-service -f

# Last 100 lines
kubectl logs -n applications -l app=auth-service --tail=100

# Previous instance logs
kubectl logs -n applications -l app=auth-service --previous
```

### 8.2 Metrics

```bash
# Get pod metrics
kubectl top pod -n applications -l app=auth-service

# Describe pod for events
kubectl describe pod -n applications -l app=auth-service
```

## Step 9: Scaling

### 9.1 Horizontal Scaling

```bash
# Scale to 3 replicas
kubectl scale deployment auth-service -n applications --replicas=3

# Verify scaling
kubectl get pods -n applications -l app=auth-service
```

### 9.2 Autoscaling

```bash
# Create HPA
kubectl autoscale deployment auth-service -n applications \
  --cpu-percent=70 \
  --min=2 \
  --max=10

# Check HPA status
kubectl get hpa -n applications
```

## Step 10: Rollout Strategy

### 10.1 Rolling Update

```bash
# Update image
kubectl set image deployment/auth-service -n applications \
  auth-service=nexusgamesstaging.azurecr.io/auth-service:v1.1.0

# Watch rollout status
kubectl rollout status deployment/auth-service -n applications

# Check rollout history
kubectl rollout history deployment/auth-service -n applications
```

### 10.2 Rollback

```bash
# Rollback to previous version
kubectl rollout undo deployment/auth-service -n applications

# Rollback to specific revision
kubectl rollout undo deployment/auth-service -n applications --to-revision=2
```

## Troubleshooting

### Pod Not Starting

```bash
# Check pod status
kubectl describe pod -n applications <pod-name>

# Check logs
kubectl logs -n applications <pod-name>

# Common issues:
# - Missing secrets
# - Invalid environment variables
# - Database/Redis connection issues
```

### Database Connection Issues

```bash
# Test database connectivity from pod
kubectl exec -it -n applications <pod-name> -- sh
# Inside pod:
# apt-get update && apt-get install -y postgresql-client
# psql -h postgres-service -U postgres -d auth_service
```

### Redis Connection Issues

```bash
# Test Redis connectivity
kubectl exec -it -n applications <pod-name> -- sh
# Inside pod:
# redis-cli -h redis-service ping
```

## Production Checklist

- [ ] Secrets generated with strong randomness
- [ ] Database connection pooling configured
- [ ] Redis persistence enabled
- [ ] Resource limits set appropriately
- [ ] Health checks configured
- [ ] Logging aggregation setup
- [ ] Monitoring and alerting configured
- [ ] Backup strategy in place
- [ ] Disaster recovery plan documented
- [ ] Load testing completed
- [ ] Security audit completed
- [ ] Documentation updated

## Rollback Plan

If issues occur after deployment:

1. Immediately rollback deployment:
   ```bash
   kubectl rollout undo deployment/auth-service -n applications
   ```

2. Disable Kong JWT plugin:
   ```bash
   curl -X PATCH http://${KONG_ADMIN_URL}:8001/plugins/<plugin-id> \
     -d "enabled=false"
   ```

3. Restore service-level authentication temporarily

4. Investigate and fix issues

5. Redeploy with fixes

## Post-Deployment

1. Monitor logs for errors
2. Check session creation/termination
3. Verify token issuance rates
4. Monitor Redis memory usage
5. Check database query performance
6. Validate provider callbacks working
7. Test OAuth flows
8. Verify MFA enrollment

## Support

For deployment issues, contact DevOps team or create an incident ticket.

# 🔴 Troubleshoot 503 Bad Gateway Errors

**Portals Getting 503:**
- `mmmbet.admin.staging.nexusgames.xyz`
- `affiliate.mmmbet.xyz`

**What 503 Means:** Ingress can't reach the backend service (pods not responding or endpoints missing)

---

## 🔍 DIAGNOSTIC CHECKLIST

### Step 1: Check if Pods are Running

```bash
# List all pods for mmmbet portals
kubectl get pods -n applications | grep -E 'admin-portal-mmmbet|affiliator-portal-mmmbet|player-portal-mmmbet'

# Expected output:
# admin-portal-mmmbet-xxxxxx           1/1     Running
# affiliator-portal-mmmbet-xxxxxx      1/1     Running
# player-portal-mmmbet-xxxxxx          1/1     Running
```

**If pods are NOT running:**
```bash
# Check pod status
kubectl describe pod <POD_NAME> -n applications

# Check logs
kubectl logs <POD_NAME> -n applications

# Common issues:
# - ImagePullBackOff = Docker image not found
# - CrashLoopBackOff = App crashing on startup
# - Pending = Waiting for resources
```

---

### Step 2: Check if Services Have Endpoints

```bash
# Check if services exist
kubectl get svc -n applications | grep -E 'admin-portal|affiliator-portal|player-portal'

# Expected output:
# admin-portal-mmmbet           ClusterIP   10.x.x.x   <none>   80/TCP
# affiliator-portal-mmmbet      ClusterIP   10.x.x.x   <none>   80/TCP
# player-portal-mmmbet          ClusterIP   10.x.x.x   <none>   80/TCP

# Check if services have endpoints (pods assigned)
kubectl get endpoints -n applications | grep -E 'admin-portal|affiliator-portal|player-portal'

# Expected output:
# admin-portal-mmmbet           10.x.x.x:8080,10.x.x.x:8080
# affiliator-portal-mmmbet      10.x.x.x:8080,10.x.x.x:8080
# player-portal-mmmbet          10.x.x.x:3000,10.x.x.x:3000
```

**If endpoints are EMPTY:**
- Services exist but pods not ready
- Go back to Step 1 - fix pod issues first

---

### Step 3: Check Ingress Routes

```bash
# Check if ingress exists
kubectl get ingress -n applications | grep -E 'admin-portal|affiliator-portal|player-portal'

# Expected output:
# admin-portal-mmmbet              nginx   mmmbet.admin.staging.nexusgames.xyz
# affiliator-portal-mmmbet         nginx   affiliate.mmmbet.xyz
# player-portal-mmmbet             nginx   staging.mmmbet.xyz

# Check ingress details
kubectl describe ingress admin-portal-mmmbet -n applications

# Look for:
# - Rules pointing to correct service name
# - Correct port (80 for service)
# - TLS certificate configured
```

---

### Step 4: Port Forwarding Test (Bypass Ingress)

```bash
# Test if pod itself works (bypass ingress)
kubectl port-forward -n applications deployment/admin-portal-mmmbet 8080:8080

# In another terminal:
curl -v http://localhost:8080/health

# If this works → problem is ingress routing
# If this fails → problem is the pod/app itself
```

---

### Step 5: Check ArgoCD Application Status

```bash
# Check if applications are synced
argocd app get admin-portal-mmmbet
argocd app get affiliator-portal-mmmbet

# Look for:
# SYNC STATUS: Synced (or OutOfSync)
# HEALTH STATUS: Healthy (or Degraded)

# If OutOfSync, manually sync:
argocd app sync admin-portal-mmmbet
argocd app sync affiliator-portal-mmmbet
```

---

## 🔧 COMMON FIXES

### Issue 1: Pods Not Running (CrashLoopBackOff)

```bash
# Check logs
kubectl logs deployment/admin-portal-mmmbet -n applications

# Common errors:
# - "port already in use" → change port in values
# - "connection refused" → backend service down
# - "health check failed" → increase initialDelaySeconds

# Fix: Check logs and adjust values-admin-mmmbet-staging.yaml
# Then:
git add infrastructure/helm/frontend-app/values-admin-mmmbet-staging.yaml
git commit -m "Fix admin portal configuration"
git push origin staging
# ArgoCD will auto-update
```

### Issue 2: Service Has No Endpoints

```bash
# Pods exist but service not seeing them
# Check selector labels match

kubectl get pods -n applications -l app.kubernetes.io/name=admin-portal-mmmbet

# If no pods, labels are wrong
# Check values file: app.kubernetes.io/name must match deployment selector

# Fix: Check Helm template and values file
# Redeploy:
kubectl delete deployment admin-portal-mmmbet -n applications
# ArgoCD will recreate with correct labels
```

### Issue 3: Ingress Not Routing to Service

```bash
# Verify ingress has correct service name and port
kubectl describe ingress admin-portal-mmmbet -n applications

# Should show:
# Paths:
#   /  admin-portal-mmmbet:80

# If service name is wrong:
# Edit ingress manually (temporary):
kubectl edit ingress admin-portal-mmmbet -n applications

# Or redeploy ingress:
helm upgrade nexusgames-ingress ./helm/ingress \
  -n applications \
  -f ./helm/ingress/values.yaml \
  -f ./helm/ingress/values-staging.yaml
```

---

## 🧪 QUICK DIAGNOSTIC COMMANDS

```bash
# Run all checks at once:
echo "=== APPLICATIONS ===" && \
argocd app list | grep -E 'admin-portal|affiliator-portal|player-portal' && \
echo "" && \
echo "=== DEPLOYMENTS ===" && \
kubectl get deployments -n applications | grep -E 'admin-portal|affiliator-portal|player-portal' && \
echo "" && \
echo "=== PODS ===" && \
kubectl get pods -n applications | grep -E 'admin-portal|affiliator-portal|player-portal' && \
echo "" && \
echo "=== SERVICES ===" && \
kubectl get svc -n applications | grep -E 'admin-portal|affiliator-portal|player-portal' && \
echo "" && \
echo "=== ENDPOINTS ===" && \
kubectl get endpoints -n applications | grep -E 'admin-portal|affiliator-portal|player-portal' && \
echo "" && \
echo "=== INGRESS ===" && \
kubectl get ingress -n applications | grep -E 'admin-portal|affiliator-portal|player-portal'
```

---

## 🔥 NUCLEAR OPTIONS (If All Else Fails)

### Option 1: Delete and Redeploy (Clean State)

```bash
# Delete all resources for admin portal
kubectl delete deployment admin-portal-mmmbet -n applications
kubectl delete svc admin-portal-mmmbet -n applications
kubectl delete ingress admin-portal-mmmbet -n applications

# Wait 1 minute then check ArgoCD:
kubectl get applications -n argocd | grep admin-portal-mmmbet

# ArgoCD will recreate everything
# Monitor:
kubectl get pods -n applications -w | grep admin-portal-mmmbet
```

### Option 2: Redeploy via Helm

```bash
# Delete and redeploy Helm release
helm uninstall admin-portal-mmmbet -n applications

# Wait for ArgoCD to recreate it, or manually:
helm upgrade --install admin-portal-mmmbet ./helm/frontend-app \
  -n applications \
  -f ./helm/frontend-app/values-admin-mmmbet-staging.yaml \
  --set image.repository=nexusgames-staging.azurecr.io/admin-portal:latest \
  --wait
```

### Option 3: Check Image Exists in Registry

```bash
# Verify Docker image is in Azure Container Registry
az acr repository list --resource-group <RG> --name nexusgames-staging | grep admin-portal

# If not found, image needs to be built and pushed
docker pull nexusgames-staging.azurecr.io/admin-portal:latest
```

---

## 📋 STEP-BY-STEP DEBUGGING

**Run these commands in order:**

```bash
# 1. Check ArgoCD apps
kubectl get applications -n argocd | grep -E 'admin-portal|affiliator-portal'

# 2. Check deployments exist
kubectl get deployments -n applications | grep -E 'admin-portal|affiliator-portal'

# 3. Check pods running
kubectl get pods -n applications | grep -E 'admin-portal|affiliator-portal'

# If pods NOT running:
kubectl describe pod <POD_NAME> -n applications
kubectl logs <POD_NAME> -n applications

# If pods running:
# 4. Check services
kubectl get svc -n applications | grep -E 'admin-portal|affiliator-portal'

# 5. Check endpoints
kubectl get endpoints -n applications | grep -E 'admin-portal|affiliator-portal'

# If endpoints EMPTY:
# Services exist but pods not ready - check pod logs (step 3)

# If endpoints NOT empty:
# 6. Check ingress
kubectl describe ingress admin-portal-mmmbet -n applications

# Look for errors in ingress status
# Verify service name and port match

# 7. Test with port-forward (bypass ingress)
kubectl port-forward svc/admin-portal-mmmbet 8080:80 -n applications
# In another terminal:
curl http://localhost:8080/health
```

---

## 💡 MOST LIKELY CAUSES

1. **Pods Not Running** (40% chance)
   - Check: `kubectl logs deployment/admin-portal-mmmbet -n applications`
   - Fix: Review logs, update values, redeploy

2. **Wrong Service Port** (30% chance)
   - Check: Service port should be 80, target port should be 8080 or 3000
   - Fix: Verify in values file, redeploy

3. **Image Not in Registry** (20% chance)
   - Check: `docker pull nexusgames-staging.azurecr.io/admin-portal:latest`
   - Fix: Build and push image to registry

4. **Ingress Not Routing** (10% chance)
   - Check: `kubectl describe ingress admin-portal-mmmbet -n applications`
   - Fix: Verify service name, port, and ingress class

---

## 🚨 EMERGENCY: Get Full Cluster State

```bash
# Export entire cluster state for analysis
kubectl get all -n applications -o yaml > /tmp/applications-state.yaml

# Get ingress details
kubectl get ingress -n applications -o yaml > /tmp/ingress-state.yaml

# Get events
kubectl get events -n applications --sort-by='.lastTimestamp' > /tmp/events.log

# Share these files for debugging
```

---

**Start with Step 1 and work through systematically.
Let me know what you find and we'll fix it!**

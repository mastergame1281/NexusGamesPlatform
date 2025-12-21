# ACR Authentication Fix Report

## Root Cause
Multiple ACR-related issues found:

1. **Wrong ACR name in old deployments**: Old Kustomize deployments used `nexusgamesstaging.azurecr.io` (missing "acr" suffix)
2. **Correct ACR**: `nexusgamesstagingacr.azurecr.io`
3. **Non-existent prod ACR**: ApplicationSet referenced `nexusgamesprodacr.azurecr.io` which doesn't exist
4. **Missing ACR integration**: AKS was not attached to ACR, causing 401 Unauthorized errors
5. **Missing images**: Only 4 images exist in ACR (api-gateway, auth-service, bonus-engine, partner-matrix)

## Fixes Applied

### 1. Deleted Old Kustomize Deployments
Removed 17 old deployments with incorrect ACR name:
- aggregator-integration, analytics-platform, bonus-engine, compliance-engine
- content-service, data-hub, free-rounds, game-catalog, gammatrix-core
- lobby-service, money-matrix, notification-gateway, odds-matrix
- partner-matrix, provider-integration, session-service, white-label-engine

### 2. Updated ApplicationSet
- Removed non-existent prod environment (nexusgamesprodacr)
- Only staging environment active with correct ACR: `nexusgamesstagingacr.azurecr.io`
- ApplicationSet now generates only staging apps

### 3. Attached ACR to AKS
Executed: `az aks update --attach-acr nexusgamesstagingacr`
This grants AKS kubelet identity access to pull from ACR.

## Files Created/Modified

### Created:
- `G:/nexdev/NexusGamesPlatform/infrastructure/argocd/applicationset-services.yaml`
  - Source-controlled version of ApplicationSet
  - Prod environment commented out until ACR exists

### Modified:
- ApplicationSet `nexusgames-services` in cluster (patched)

## Verification Needed

### 1. Check ACR Attachment Completed
```bash
az aks show -n nexusgames-staging-aks -g nexusgames-staging-rg --query "servicePrincipalProfile"
```

### 2. Verify Pods Can Pull Images
```bash
kubectl get pods -n applications
```
Services with existing images should now work:
- api-gateway
- auth-service
- bonus-engine
- partner-matrix

### 3. Build Missing Images
These services need images pushed to ACR:
- analytics-platform
- casino-engine
- compliance-engine
- data-hub
- free-rounds
- game-catalog
- gammatrix-core
- lobby-service
- money-matrix
- notification-gateway
- odds-matrix
- white-label-engine
- aggregator-integration
- provider-integration
- session-service
- content-service

### 4. Monitor ArgoCD Applications
```bash
kubectl get applications -n argocd | grep staging
```

### 5. Future: Create Production ACR
When ready for prod:
1. Create ACR: `az acr create -n nexusgamesprodacr -g nexusgames-prod-rg`
2. Attach to prod AKS cluster
3. Uncomment prod environment in applicationset-services.yaml
4. Apply: `kubectl apply -f infrastructure/argocd/applicationset-services.yaml`

## Summary
- Correct ACR name: `nexusgamesstagingacr.azurecr.io`
- Old incorrect name: `nexusgamesstaging.azurecr.io`
- Fixed by: deleting old deployments, attaching ACR to AKS
- Remaining work: Build and push missing service images to ACR

# Kubectl Commands Reference

Essential kubectl commands for managing and troubleshooting NexusGames deployment on AKS.

## Table of Contents
- [Getting Started](#getting-started)
- [Viewing Resources](#viewing-resources)
- [Logs and Debugging](#logs-and-debugging)
- [Executing Commands](#executing-commands)
- [Port Forwarding](#port-forwarding)
- [Scaling](#scaling)
- [Updates and Rollbacks](#updates-and-rollbacks)
- [Secrets Management](#secrets-management)
- [Troubleshooting](#troubleshooting)

## Getting Started

### Configure kubectl
```bash
# Get AKS credentials
az aks get-credentials \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks

# Verify connection
kubectl cluster-info
kubectl get nodes
```

### Set Default Namespace
```bash
# Set default namespace to applications
kubectl config set-context --current --namespace=applications

# Verify
kubectl config view --minify | grep namespace
```

## Viewing Resources

### Pods
```bash
# List all pods in all namespaces
kubectl get pods --all-namespaces

# List pods in specific namespace
kubectl get pods -n gateway
kubectl get pods -n applications

# Detailed pod information
kubectl get pods -o wide -n applications

# Watch pods in real-time
kubectl get pods -n applications --watch

# Get pod with custom columns
kubectl get pods -n applications \
  -o custom-columns=NAME:.metadata.name,STATUS:.status.phase,NODE:.spec.nodeName,IP:.status.podIP
```

### Deployments
```bash
# List deployments
kubectl get deployments -n applications

# Deployment details
kubectl describe deployment casino-engine -n applications

# Deployment status
kubectl rollout status deployment/casino-engine -n applications
```

### Services
```bash
# List services
kubectl get services -n gateway
kubectl get services -n applications

# Service details
kubectl describe service kong-proxy -n gateway

# Get external IP
kubectl get service kong-proxy -n gateway -o jsonpath='{.status.loadBalancer.ingress[0].ip}'
```

### All Resources
```bash
# Get everything in namespace
kubectl get all -n gateway
kubectl get all -n applications

# Get resources by label
kubectl get all -l app=casino-engine -n applications
```

## Logs and Debugging

### View Logs
```bash
# View logs from pod
kubectl logs <pod-name> -n applications

# Follow logs in real-time
kubectl logs -f <pod-name> -n applications

# View logs from previous crashed container
kubectl logs <pod-name> -n applications --previous

# View logs from specific container in pod
kubectl logs <pod-name> -c <container-name> -n applications

# View last 100 lines
kubectl logs <pod-name> -n applications --tail=100

# View logs from last 1 hour
kubectl logs <pod-name> -n applications --since=1h
```

### Pod Logs Examples
```bash
# Kong Gateway logs
kubectl logs -f $(kubectl get pod -l app=kong-gateway -n gateway -o jsonpath='{.items[0].metadata.name}') -n gateway

# Casino Engine logs
kubectl logs -f $(kubectl get pod -l app=casino-engine -n applications -o jsonpath='{.items[0].metadata.name}') -n applications

# All pods with label
kubectl logs -l app=casino-engine -n applications --all-containers=true
```

### Describe Resources
```bash
# Describe pod (shows events and status)
kubectl describe pod <pod-name> -n applications

# Describe deployment
kubectl describe deployment casino-engine -n applications

# Describe service
kubectl describe service kong-proxy -n gateway

# Describe node
kubectl describe node <node-name>
```

### Events
```bash
# View cluster events
kubectl get events --all-namespaces --sort-by='.lastTimestamp'

# View events for specific namespace
kubectl get events -n applications --sort-by='.lastTimestamp'

# Watch events in real-time
kubectl get events -n applications --watch
```

## Executing Commands

### Execute Command in Pod
```bash
# Run single command
kubectl exec <pod-name> -n applications -- ls -la

# Interactive shell
kubectl exec -it <pod-name> -n applications -- /bin/sh
kubectl exec -it <pod-name> -n applications -- /bin/bash

# Run command in specific container
kubectl exec <pod-name> -c <container-name> -n applications -- env
```

### Common Debug Commands
```bash
# Check environment variables
kubectl exec <pod-name> -n applications -- env

# Check network connectivity
kubectl exec <pod-name> -n applications -- ping -c 3 google.com

# Check DNS resolution
kubectl exec <pod-name> -n applications -- nslookup kong-proxy.gateway

# Check disk usage
kubectl exec <pod-name> -n applications -- df -h

# View process list
kubectl exec <pod-name> -n applications -- ps aux
```

## Port Forwarding

### Forward Ports to Local Machine
```bash
# Forward Kong admin API
kubectl port-forward -n gateway service/kong-admin 8001:8001

# Forward Kong proxy
kubectl port-forward -n gateway service/kong-proxy 8000:80

# Forward specific service
kubectl port-forward -n applications service/casino-engine 8002:8002

# Forward to pod directly
kubectl port-forward -n applications <pod-name> 8002:8002

# Forward multiple ports
kubectl port-forward -n gateway service/kong-proxy 8000:80 8443:443
```

### Access Forwarded Services
```bash
# Test Kong admin (after port-forward on 8001)
curl http://localhost:8001/status
curl http://localhost:8001/routes

# Test service (after port-forward)
curl http://localhost:8002/health
```

## Scaling

### Scale Deployments
```bash
# Scale to specific replicas
kubectl scale deployment casino-engine --replicas=2 -n applications

# Scale multiple deployments
kubectl scale deployment --replicas=2 --all -n applications

# Scale down to 0 (stop all pods)
kubectl scale deployment casino-engine --replicas=0 -n applications

# Scale up
kubectl scale deployment casino-engine --replicas=1 -n applications
```

### Autoscaling
```bash
# Create HPA (Horizontal Pod Autoscaler)
kubectl autoscale deployment casino-engine \
  --min=1 --max=3 --cpu-percent=80 \
  -n applications

# View HPA
kubectl get hpa -n applications

# Describe HPA
kubectl describe hpa casino-engine -n applications

# Delete HPA
kubectl delete hpa casino-engine -n applications
```

## Updates and Rollbacks

### Update Deployment
```bash
# Update image
kubectl set image deployment/casino-engine \
  casino-engine=nexusgamesstaging.azurecr.io/casino-engine:staging-1234 \
  -n applications

# Watch rollout
kubectl rollout status deployment/casino-engine -n applications

# Pause rollout
kubectl rollout pause deployment/casino-engine -n applications

# Resume rollout
kubectl rollout resume deployment/casino-engine -n applications
```

### Rollback Deployment
```bash
# View rollout history
kubectl rollout history deployment/casino-engine -n applications

# Rollback to previous version
kubectl rollout undo deployment/casino-engine -n applications

# Rollback to specific revision
kubectl rollout undo deployment/casino-engine --to-revision=2 -n applications

# Check rollback status
kubectl rollout status deployment/casino-engine -n applications
```

### Restart Deployment
```bash
# Restart deployment (rolling restart)
kubectl rollout restart deployment/casino-engine -n applications

# Restart all deployments
kubectl rollout restart deployment --all -n applications
```

## Secrets Management

### View Secrets
```bash
# List secrets
kubectl get secrets -n gateway
kubectl get secrets -n applications

# Describe secret (doesn't show values)
kubectl describe secret kong-postgres-secret -n gateway

# Get secret value (base64 encoded)
kubectl get secret kong-postgres-secret -n gateway -o jsonpath='{.data.password}'

# Decode secret value
kubectl get secret kong-postgres-secret -n gateway -o jsonpath='{.data.password}' | base64 --decode
```

### Create/Update Secrets
```bash
# Create secret from literal
kubectl create secret generic my-secret \
  --from-literal=username=admin \
  --from-literal=password=secret123 \
  -n applications

# Create secret from file
kubectl create secret generic my-secret \
  --from-file=./config.json \
  -n applications

# Update secret (delete and recreate)
kubectl delete secret my-secret -n applications
kubectl create secret generic my-secret \
  --from-literal=password=newsecret123 \
  -n applications
```

## Troubleshooting

### Pod Not Starting
```bash
# 1. Check pod status
kubectl get pod <pod-name> -n applications

# 2. Describe pod (check events)
kubectl describe pod <pod-name> -n applications

# 3. Check logs
kubectl logs <pod-name> -n applications

# 4. Check previous container logs (if restarted)
kubectl logs <pod-name> -n applications --previous

# 5. Check resource usage
kubectl top pod <pod-name> -n applications
```

### Common Pod States
```bash
# Pending: Check events for scheduling issues
kubectl describe pod <pod-name> -n applications | grep -A 10 Events

# CrashLoopBackOff: Check logs
kubectl logs <pod-name> -n applications --previous

# ImagePullBackOff: Check image name and ACR credentials
kubectl describe pod <pod-name> -n applications | grep -A 5 "Failed to pull image"

# OOMKilled: Check resource limits
kubectl describe pod <pod-name> -n applications | grep -A 5 "OOMKilled"
```

### Network Issues
```bash
# Test pod-to-pod communication
kubectl exec <pod-name> -n applications -- \
  curl -v http://casino-engine.applications:8002/health

# Test external connectivity
kubectl exec <pod-name> -n applications -- curl -v https://google.com

# Check service endpoints
kubectl get endpoints -n applications
kubectl describe service casino-engine -n applications

# Test DNS resolution
kubectl exec <pod-name> -n applications -- \
  nslookup casino-engine.applications.svc.cluster.local
```

### Resource Issues
```bash
# Check node resources
kubectl top nodes

# Check pod resources
kubectl top pods -n applications

# Check resource limits
kubectl describe pod <pod-name> -n applications | grep -A 5 "Limits"

# Check available resources on nodes
kubectl describe nodes | grep -A 5 "Allocated resources"
```

### Database Connectivity Issues
```bash
# Test PostgreSQL connection from pod
kubectl exec -it <pod-name> -n applications -- sh

# Inside pod:
apk add postgresql-client  # Alpine
apt-get update && apt-get install -y postgresql-client  # Debian/Ubuntu

psql "postgresql://username:password@host:5432/database?sslmode=require"
```

### Kong Gateway Issues
```bash
# Check Kong admin API
kubectl port-forward -n gateway service/kong-admin 8001:8001
curl http://localhost:8001/status

# List Kong routes
curl http://localhost:8001/routes | jq

# List Kong services
curl http://localhost:8001/services | jq

# Check Kong logs
kubectl logs -f $(kubectl get pod -l app=kong-gateway -n gateway -o jsonpath='{.items[0].metadata.name}') -n gateway

# Restart Kong
kubectl rollout restart deployment/kong-gateway -n gateway
```

### Delete and Recreate Resources
```bash
# Delete pod (will be recreated by deployment)
kubectl delete pod <pod-name> -n applications

# Delete deployment
kubectl delete deployment casino-engine -n applications

# Reapply from manifest
kubectl apply -f infrastructure/k8s/base/agents/casino-deployment.yaml

# Reapply from Kustomize
kubectl apply -k infrastructure/k8s/overlays/staging
```

## Useful Aliases

Add to `~/.bashrc` or `~/.zshrc`:

```bash
# Kubectl aliases
alias k='kubectl'
alias kg='kubectl get'
alias kd='kubectl describe'
alias kdel='kubectl delete'
alias kl='kubectl logs'
alias klf='kubectl logs -f'
alias kex='kubectl exec -it'
alias kgp='kubectl get pods'
alias kgpa='kubectl get pods --all-namespaces'
alias kgs='kubectl get services'
alias kgd='kubectl get deployments'

# Namespace aliases
alias kns='kubectl config set-context --current --namespace'
alias kng='kns gateway'
alias kna='kns applications'

# Port forward aliases
alias kpfkong='kubectl port-forward -n gateway service/kong-admin 8001:8001'
alias kpfproxy='kubectl port-forward -n gateway service/kong-proxy 8000:80'
```

## Quick Reference

| Task | Command |
|------|---------|
| Get pods | `kubectl get pods -n applications` |
| View logs | `kubectl logs -f <pod> -n applications` |
| Describe pod | `kubectl describe pod <pod> -n applications` |
| Exec into pod | `kubectl exec -it <pod> -n applications -- sh` |
| Port forward | `kubectl port-forward -n gateway svc/kong-admin 8001:8001` |
| Scale | `kubectl scale deployment <name> --replicas=2 -n applications` |
| Restart | `kubectl rollout restart deployment/<name> -n applications` |
| Rollback | `kubectl rollout undo deployment/<name> -n applications` |
| View events | `kubectl get events -n applications --sort-by='.lastTimestamp'` |
| Top pods | `kubectl top pods -n applications` |

## Resources

- Official kubectl docs: https://kubernetes.io/docs/reference/kubectl/
- kubectl cheat sheet: https://kubernetes.io/docs/reference/kubectl/cheatsheet/
- AKS troubleshooting: https://docs.microsoft.com/azure/aks/troubleshooting

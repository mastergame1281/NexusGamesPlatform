# GitOps Pipeline Design

## Overview

Separate pipeline for ArgoCD GitOps bootstrap, decoupled from infrastructure provisioning.

## Rationale

Infrastructure (Terraform) and Kubernetes (ArgoCD) have different lifecycles:
- Infrastructure changes are infrequent and high-risk
- GitOps/ArgoCD may need re-runs without touching infrastructure
- Manual trigger provides control over when GitOps is bootstrapped

## Design

| Aspect | Decision |
|--------|----------|
| Pipeline | `gitops-bootstrap.yml` |
| Trigger | Manual only |
| Pool | `Default` (self-hosted Windows) |
| Stages | 3 sequential stages |
| Scripts | PowerShell (Windows compatible) |

## Pipeline Stages

```
Stage 1: Install ArgoCD
├── Get AKS credentials
├── Create argocd namespace
├── Apply ArgoCD manifests
└── Wait for argocd-server ready

Stage 2: Configure Image Updater
├── Install Image Updater
├── Create ACR credentials secret
├── Create Git credentials secret
└── Apply Image Updater config

Stage 3: Deploy Applications
├── Apply custom ArgoCD config
├── Deploy App-of-Apps
└── Verify applications synced
```

## Variables

Uses `nexusgames-staging-secrets` variable group:
- `ACR_USERNAME` - ACR admin username
- `ACR_PASSWORD` - ACR admin password
- `GITHUB_USERNAME` - GitHub username for write-back
- `GITHUB_TOKEN` - GitHub PAT for write-back

## Files Changed

| Action | File |
|--------|------|
| CREATE | `infrastructure/pipelines/gitops-bootstrap.yml` |
| REMOVE | Layer 4 from `infrastructure/pipelines/infra-provisioning.yml` |

## Idempotency

All commands use `--dry-run=client -o yaml | kubectl apply -f -` pattern for safe re-runs.

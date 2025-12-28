# 🏗️ Infrastructure & Capacity Planning

**Owner:** DevOps Team
**Status:** 🔴 Not Started
**Priority:** P0 (Blocker)
**Target Date:** ________
**Last Updated:** 2025-12-28

---

## 📋 Overview

This document captures all decisions related to production infrastructure provisioning, capacity planning, and cost estimation for NexusGamesPlatform.

---

## 🎯 Objectives

- Provision production-grade AKS cluster with HA
- Define node pools and scaling policies
- Estimate infrastructure costs
- Plan for future growth (6-12 months)

---

## 🏛️ Architecture Decisions

### Current Staging Setup

**AKS Cluster:**
- Region: _____________
- Kubernetes Version: _____________
- Node Count: _____________
- Node SKU: _____________

**Services Deployed:**
- gammatrix-core
- money-matrix
- partner-matrix
- bonus-engine
- white-label-engine
- auth-service
- content-service
- lobby-service
- session-service
- free-rounds
- provider-integration
- aggregator-integration
- analytics-platform
- game-catalog

**Current Resource Usage (Staging):**
_Document from kubectl top nodes/pods_

```bash
# Commands to gather data:
kubectl top nodes -n applications
kubectl top pods -n applications --containers
kubectl get hpa -n applications
```

---

## 🖥️ Production Node Pool Strategy

### Decision Matrix

| Node Pool | Purpose | Node SKU | Min Nodes | Max Nodes | Justification |
|-----------|---------|----------|-----------|-----------|---------------|
| **system** | AKS system pods | Standard_D2s_v3 | 2 | 3 | Small, stable, isolated |
| **application** | Main services | Standard_D4s_v3 | 3 | 10 | General workloads |
| **database** | DB-heavy services | Standard_E4s_v3 | 2 | 5 | Memory-optimized |
| **messaging** | Kafka, Redis | Standard_D4s_v3 | 2 | 4 | I/O optimized |
| **spot** | Non-critical | Standard_D4s_v3 | 0 | 5 | Cost savings for dev/test |

**Total Estimated Nodes:** 9 min, 27 max

---

## 📊 Service Resource Allocation

### Critical Services (HA Required)

| Service | Replicas | CPU Request | CPU Limit | Memory Request | Memory Limit | Notes |
|---------|----------|-------------|-----------|----------------|--------------|-------|
| **auth-service** | 3-6 | 500m | 1000m | 512Mi | 1Gi | Critical path |
| **money-matrix** | 3-8 | 1000m | 2000m | 1Gi | 2Gi | Payment processing |
| **gammatrix-core** | 3-10 | 1000m | 2000m | 1Gi | 2Gi | Core business logic |
| **session-service** | 2-8 | 500m | 1000m | 512Mi | 1Gi | Real-time sessions |
| **white-label-engine** | 2-6 | 500m | 1000m | 512Mi | 1Gi | Tenant config |
| **partner-matrix** | 2-4 | 500m | 1000m | 512Mi | 1Gi | Affiliate tracking |
| **bonus-engine** | 2-6 | 500m | 1000m | 512Mi | 1Gi | Bonus logic |

### Supporting Services

| Service | Replicas | CPU Request | CPU Limit | Memory Request | Memory Limit | Notes |
|---------|----------|-------------|-----------|----------------|--------------|-------|
| **content-service** | 2-4 | 250m | 500m | 256Mi | 512Mi | CMS |
| **lobby-service** | 2-4 | 250m | 500m | 256Mi | 512Mi | Game lobby |
| **free-rounds** | 2-4 | 250m | 500m | 256Mi | 512Mi | Promotions |
| **provider-integration** | 2-4 | 500m | 1000m | 512Mi | 1Gi | Game provider API |
| **aggregator-integration** | 2-4 | 500m | 1000m | 512Mi | 1Gi | Payment aggregation |
| **analytics-platform** | 1-2 | 500m | 1000m | 1Gi | 2Gi | Reporting |
| **game-catalog** | 2-4 | 250m | 500m | 256Mi | 512Mi | Game metadata |

---

## 🔧 Horizontal Pod Autoscaling (HPA)

### HPA Configuration

| Service | Metric | Target | Min | Max | Scale Up Behavior | Scale Down Behavior |
|---------|--------|--------|-----|-----|-------------------|---------------------|
| auth-service | CPU | 70% | 3 | 6 | +2 pods/30s | -1 pod/5min |
| money-matrix | CPU | 70% | 3 | 8 | +2 pods/30s | -1 pod/5min |
| gammatrix-core | CPU | 70% | 3 | 10 | +3 pods/30s | -1 pod/5min |
| session-service | Custom (active sessions) | 1000/pod | 2 | 8 | +2 pods/30s | -1 pod/10min |

**Custom Metrics to Implement:**
- Active player sessions per pod (session-service)
- Payment queue depth (money-matrix)
- Game launch requests/second (gammatrix-core)

---

## 💾 Database Planning

### Azure Database for PostgreSQL

**Tier:** _____________
- [ ] Basic (Dev/Test only)
- [ ] General Purpose (Production recommended)
- [ ] Memory Optimized (High performance)

**Specifications:**
- vCores: _____________
- Storage: _______ GB (current: _____ GB)
- IOPS: _____________
- Backup Retention: _______ days (recommend: 30)
- Geo-Redundancy: [ ] Yes [ ] No

**Connection Pooling:**
- Tool: PgBouncer
- Max Connections: _____________
- Pool Mode: Transaction
- Deployment: Sidecar or standalone?

**Read Replicas:**
- Required: [ ] Yes [ ] No
- Use case: Analytics, reporting queries
- Count: _____________

---

## 🗄️ Storage Requirements

| Type | Purpose | Size | Tier | Redundancy | Monthly Cost |
|------|---------|------|------|------------|--------------|
| PostgreSQL Data | Primary database | ___ GB | Premium | ZRS | $____ |
| PostgreSQL Backup | Automated backups | ___ GB | Standard | GRS | $____ |
| Azure Blob (Hot) | Game assets, images | ___ GB | Hot | LRS | $____ |
| Azure Blob (Cool) | Archived logs | ___ GB | Cool | LRS | $____ |
| PVC (Premium SSD) | Kafka, Redis data | ___ GB | Premium | ZRS | $____ |

**Total Storage Cost:** $_______/month

---

## 🌐 Network & Traffic Planning

### Expected Load

**Player Traffic:**
- Concurrent players (peak): _____________
- Concurrent players (average): _____________
- API requests/second (peak): _____________
- API requests/second (average): _____________

**WebSocket Connections:**
- Session-service: _______ concurrent connections
- Live game updates: _______ concurrent connections

**Bandwidth:**
- Inbound: _______ GB/month
- Outbound: _______ GB/month (Azure egress charges apply!)

### Kong API Gateway

**Deployment:**
- Replicas: 2-4
- Resources: 500m CPU, 512Mi memory per pod
- Rate Limiting: Configured per tenant
- Caching: Enabled for static endpoints

---

## 💰 Cost Estimation

### Monthly Recurring Costs (Production)

| Category | Component | Details | Monthly Cost |
|----------|-----------|---------|--------------|
| **Compute** | AKS Node Pool - System | 2x Standard_D2s_v3 | $_______ |
|  | AKS Node Pool - Application | 3x Standard_D4s_v3 | $_______ |
|  | AKS Node Pool - Database | 2x Standard_E4s_v3 | $_______ |
|  | AKS Node Pool - Messaging | 2x Standard_D4s_v3 | $_______ |
|  | Reserved Instances (1yr savings) | -20% discount | -$_______ |
| **Database** | Azure PostgreSQL (General Purpose) | 4 vCores, 500GB | $_______ |
|  | Read Replica (if needed) | 4 vCores, 500GB | $_______ |
| **Storage** | Premium SSD PVCs | 200GB total | $_______ |
|  | Azure Blob Storage | 500GB | $_______ |
|  | Database Backups | 1TB | $_______ |
| **Networking** | Load Balancer | Standard tier | $_______ |
|  | Bandwidth (Egress) | 2TB/month | $_______ |
|  | Application Gateway (optional) | Standard v2 | $_______ |
| **Monitoring** | Azure Monitor | Log ingestion 50GB/day | $_______ |
|  | Prometheus/Grafana (self-hosted) | Included in compute | $0 |
| **Security** | Azure Key Vault | Secrets, certificates | $_______ |
|  | WAF (if using App Gateway) | Per policy + rules | $_______ |
| **Other** | Container Registry | Premium tier | $_______ |
|  | External Secrets Operator | OSS - no cost | $0 |
|  | Cert-Manager | OSS - no cost | $0 |

**TOTAL ESTIMATED MONTHLY COST:** $_______

**Annual Cost:** $_______ x 12 = $_______

**With Reserved Instances (1-year):** $_______ (save $______)
**With Reserved Instances (3-year):** $_______ (save $______)

---

## 📈 Growth Planning

### 6-Month Projection

| Metric | Current (Month 1) | Month 3 | Month 6 |
|--------|-------------------|---------|---------|
| Active Tenants | _____ | _____ | _____ |
| Concurrent Players | _____ | _____ | _____ |
| Database Size | ___ GB | ___ GB | ___ GB |
| API Requests/Day | _____ | _____ | _____ |
| Infrastructure Cost | $_____ | $_____ | $_____ |

### Scaling Triggers

When to scale infrastructure:
- [ ] Database CPU consistently > 70%
- [ ] Node count hitting max for 7+ consecutive days
- [ ] Storage > 80% capacity
- [ ] API latency p95 > 500ms during normal load

---

## ✅ Action Items

- [ ] Finalize node pool SKU decisions
- [ ] Calculate precise resource requests/limits based on staging metrics
- [ ] Get budget approval for estimated costs
- [ ] Provision production AKS cluster
- [ ] Configure cluster autoscaler
- [ ] Set up Azure Database for PostgreSQL
- [ ] Create storage accounts and blob containers
- [ ] Document network topology
- [ ] Set up cost alerting in Azure

---

## 📎 Attachments

- [ ] Architecture diagram (link to draw.io or Lucidchart)
- [ ] Azure cost calculator spreadsheet
- [ ] Staging resource usage reports (last 30 days)
- [ ] Capacity planning spreadsheet

---

**Approvals:**

- [ ] DevOps Lead: _________________ Date: _______
- [ ] SRE Lead: _________________ Date: _______
- [ ] Finance: _________________ Date: _______
- [ ] CTO: _________________ Date: _______

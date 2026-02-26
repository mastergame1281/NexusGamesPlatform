# NexusGames ECS Deployment to jamesbond-prod

**Date:** 2026-02-25
**Status:** Approved
**Target:** AWS account `085122411184` (jamesbond-prod), ECS Fargate in `ap-south-1`

## Context

The NexusGames platform currently runs on Linode LKE (Kubernetes) with ArgoCD-based GitOps deployments. A new ECS Fargate cluster (`jamesbond-prod-cluster`) has been provisioned in AWS account `085122411184` with 189 resources including VPC, subnets, NAT, RDS, Cloud Map, ECR repos, security groups, and 17 microservice definitions. The ECR repos are empty and services need to be deployed.

### Live Infrastructure

| Resource        | Value                                                              |
|-----------------|--------------------------------------------------------------------|
| VPC             | vpc-0ac1b82f7ea0ca2f3 (10.2.0.0/16)                               |
| ECS Cluster     | jamesbond-prod-cluster                                             |
| RDS Endpoint    | jamesbond-prod-db.cb4aumygw2e9.ap-south-1.rds.amazonaws.com:5432   |
| Cloud Map       | ns-ic22whtsx4jyfjcl (jamesbond.local)                              |
| ECR Registry    | 085122411184.dkr.ecr.ap-south-1.amazonaws.com                      |
| CI/CD User      | jamesbond-prod-cicd                                                |
| ECR Repos       | 23 repos under jamesbond-prod/app/jamesbond/*                      |

### Services (17 microservices)

| Service                  | Port | Language   | Key Dependencies         |
|--------------------------|------|------------|--------------------------|
| auth-service             | 3000 | NestJS     | PG, Redis                |
| gammatrix-core           | 3000 | NestJS     | PG, Redis, Kafka         |
| money-matrix             | 3005 | NestJS     | PG, Redis, Kafka         |
| partner-matrix           | 3008 | NestJS     | PG, Redis, Kafka         |
| bonus-engine             | 8004 | NestJS     | PG, Redis, Kafka         |
| white-label-engine       | 3000 | NestJS     | PG, Redis, Kafka         |
| compliance-engine        | 3007 | NestJS     | PG, Redis, Kafka         |
| notification-gateway     | 3010 | NestJS     | PG, Kafka                |
| analytics-platform       | 8000 | FastAPI    | PG, Redis, Kafka         |
| data-hub-go              | 8000 | Go         | Kafka, MinIO, Schema Reg |
| game-catalog             | 3001 | NestJS     | PG, Redis, MinIO         |
| provider-integration     | 3002 | NestJS     | PG, Redis                |
| lobby-service            | 3003 | NestJS     | PG, Redis                |
| session-service          | 3004 | NestJS     | PG, Redis                |
| free-rounds              | 3005 | NestJS     | PG, Redis                |
| content-service          | 3006 | NestJS     | PG, MinIO                |
| aggregator-integration   | 3007 | NestJS     | PG                       |

Infra services: Redis, Kafka (KRaft), MinIO, Schema Registry, Kong, Keycloak

## Design

### 1. Fix services.tf Environment Variables

Add missing environment variables to the Terraform service definitions in `04-jamesbond-prod/services.tf`:

**Missing KAFKA_BROKERS** (add `kafka.jamesbond.local:9092`):
- money-matrix
- bonus-engine
- partner-matrix
- analytics-platform
- compliance-engine
- white-label-engine

**Missing REDIS_URL** (add `redis://redis.jamesbond.local:6379`):
- analytics-platform
- compliance-engine
- white-label-engine

**Add inter-service discovery URLs** (using Cloud Map DNS):
- `AUTH_SERVICE_URL` = `http://auth-service.jamesbond.local:3000`
- `BONUS_ENGINE_URL` = `http://bonus-engine.jamesbond.local:8004`
- `KAFKA_ENABLED` = `true` for Kafka-consuming services

### 2. CI/CD Pipeline: `jamesbond-ecs-release.yml`

**Location:** `pipelines/jamesbond-ecs-release.yml`
**Tag trigger:** `ecs-*-v*.*.*` (e.g., `ecs-auth-service-v1.0.0`)

#### Stage 1: Parse Tag
- Extract service name and version from tag
- Resolve Dockerfile path (regular agent vs casino-engine sub-service)
- Validate version matches `package.json`

#### Stage 2: Build & Push to ECR
- Login to `085122411184.dkr.ecr.ap-south-1.amazonaws.com`
- Build Docker image from service Dockerfile
- Push with `:version` and `:latest` tags to `jamesbond-prod/app/jamesbond/{service}`

#### Stage 3: Deploy to ECS
- Describe current task definition
- Create new task definition revision with updated image tag
- Update ECS service to use new task definition
- `aws ecs update-service --cluster jamesbond-prod-cluster --service jamesbond-prod-{service} --force-new-deployment`

#### Variable Group: `jamesbond-prod-ecr`
- `JAMESBOND_AWS_ACCESS_KEY_ID` - IAM access key for `jamesbond-prod-cicd`
- `JAMESBOND_AWS_SECRET_ACCESS_KEY` - IAM secret key
- `JAMESBOND_AWS_REGION` = `ap-south-1`
- `JAMESBOND_ECS_CLUSTER` = `jamesbond-prod-cluster`
- `JAMESBOND_ECR_REGISTRY` = `085122411184.dkr.ecr.ap-south-1.amazonaws.com`

### 3. Initial Deploy Script

**Location:** `scripts/ecs-initial-deploy.sh`

One-time bootstrap script:
1. Login to jamesbond-prod ECR
2. Build all 17 service Docker images
3. Push all images to ECR with `:latest` tag
4. Create databases in RDS (`auth_db`, `gammatrix_db`, `money_db`, etc.)
5. Force new deployment on all ECS services

Supports single-service mode: `./ecs-initial-deploy.sh auth-service`

### 4. Secrets Management

Keep secrets inline in Terraform variables for initial deployment (already marked `sensitive`). Migration to AWS SSM Parameter Store deferred to a follow-up.

## Decisions

- **odds-matrix:** Excluded from jamesbond deployment (can add later)
- **CI/CD:** Separate Azure DevOps pipeline (not extending existing Linode pipeline)
- **Tag pattern:** `ecs-{service}-v{x}.{y}.{z}` prefix to distinguish from Linode tags
- **Secrets:** Inline in Terraform for now, SSM later
- **No ArgoCD:** ECS deployments are direct via `aws ecs update-service`

## Terraform Files Modified

- `04-jamesbond-prod/services.tf` - Add missing env vars

## New Files

- `pipelines/jamesbond-ecs-release.yml` - ECS deployment pipeline
- `scripts/ecs-initial-deploy.sh` - One-time bootstrap script

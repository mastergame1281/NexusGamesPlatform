# Jamesbond ECS Deployment Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Deploy all 17 NexusGames microservices to the jamesbond-prod ECS Fargate cluster (AWS account 085122411184) with a CI/CD pipeline and initial bootstrap script.

**Architecture:** Separate Azure DevOps pipeline triggered by `ecs-*-v*.*.*` tags. Builds Docker images, pushes to jamesbond-prod ECR, then directly updates ECS task definitions and forces new deployments. Cloud Map (`jamesbond.local`) provides service discovery. No ArgoCD — direct ECS updates.

**Tech Stack:** Terraform (HCL), Azure DevOps YAML pipelines, AWS ECS Fargate, ECR, Cloud Map, bash scripts, Docker

**Design doc:** `docs/plans/2026-02-25-jamesbond-ecs-deployment-design.md`

---

### Task 1: Fix services.tf — Add Missing Kafka Environment Variables

**Files:**
- Modify: `G:/nativeHub/nativeInfra/04-jamesbond-prod/services.tf`

**Step 1: Add KAFKA_BROKERS to money-matrix**

In `services.tf`, find the `money-matrix` block and add after the PORT entry:

```hcl
        { name = "KAFKA_BROKERS", value = "kafka.jamesbond.local:9092" },
        { name = "KAFKA_ENABLED", value = "true" },
```

**Step 2: Add KAFKA_BROKERS to bonus-engine**

Find `bonus-engine` block, add after PORT:

```hcl
        { name = "KAFKA_BROKERS", value = "kafka.jamesbond.local:9092" },
        { name = "KAFKA_ENABLED", value = "true" },
```

**Step 3: Add KAFKA_BROKERS to partner-matrix**

Find `partner-matrix` block, add after PORT:

```hcl
        { name = "KAFKA_BROKERS", value = "kafka.jamesbond.local:9092" },
        { name = "KAFKA_ENABLED", value = "true" },
```

**Step 4: Add KAFKA_BROKERS and REDIS_URL to analytics-platform**

Find `analytics-platform` block, add after PORT:

```hcl
        { name = "KAFKA_BROKERS", value = "kafka.jamesbond.local:9092" },
        { name = "REDIS_URL", value = "redis://redis.jamesbond.local:6379" },
```

**Step 5: Add KAFKA_BROKERS and REDIS_URL to compliance-engine**

Find `compliance-engine` block, add after PORT:

```hcl
        { name = "KAFKA_BROKERS", value = "kafka.jamesbond.local:9092" },
        { name = "KAFKA_ENABLED", value = "true" },
        { name = "REDIS_URL", value = "redis://redis.jamesbond.local:6379" },
```

**Step 6: Add KAFKA_BROKERS and REDIS_URL to white-label-engine**

Find `white-label-engine` block, add after PORT:

```hcl
        { name = "KAFKA_BROKERS", value = "kafka.jamesbond.local:9092" },
        { name = "KAFKA_ENABLED", value = "true" },
        { name = "REDIS_URL", value = "redis://redis.jamesbond.local:6379" },
```

**Step 7: Validate Terraform**

Run: `cd G:/nativeHub/nativeInfra/04-jamesbond-prod && terraform validate`
Expected: `Success! The configuration is valid.`

**Step 8: Commit**

```bash
cd G:/nativeHub/nativeInfra/04-jamesbond-prod
git add services.tf
git commit -m "fix(jamesbond-prod): add missing KAFKA_BROKERS and REDIS_URL env vars to services"
```

---

### Task 2: Fix services.tf — Add Inter-Service Discovery URLs

**Files:**
- Modify: `G:/nativeHub/nativeInfra/04-jamesbond-prod/services.tf`

Cloud Map DNS format: `{service-name}.jamesbond.local:{port}`

**Step 1: Add AUTH_SERVICE_URL to services that need it**

Add to these service blocks (gammatrix-core, money-matrix, partner-matrix, bonus-engine, notification-gateway, white-label-engine):

```hcl
        { name = "AUTH_SERVICE_URL", value = "http://auth-service.jamesbond.local:3000" },
```

**Step 2: Add BONUS_ENGINE_URL to gammatrix-core and money-matrix**

```hcl
        { name = "BONUS_ENGINE_URL", value = "http://bonus-engine.jamesbond.local:8004" },
```

**Step 3: Add GAMMATRIX_URL to services that call gammatrix-core**

Add to money-matrix, bonus-engine, partner-matrix, analytics-platform:

```hcl
        { name = "GAMMATRIX_URL", value = "http://gammatrix-core.jamesbond.local:3000" },
```

**Step 4: Add NOTIFICATION_GATEWAY_URL to auth-service and gammatrix-core**

```hcl
        { name = "NOTIFICATION_GATEWAY_URL", value = "http://notification-gateway.jamesbond.local:3010" },
```

**Step 5: Validate Terraform**

Run: `cd G:/nativeHub/nativeInfra/04-jamesbond-prod && terraform validate`
Expected: `Success! The configuration is valid.`

**Step 6: Commit**

```bash
cd G:/nativeHub/nativeInfra/04-jamesbond-prod
git add services.tf
git commit -m "feat(jamesbond-prod): add inter-service discovery URLs via Cloud Map DNS"
```

---

### Task 3: Create Azure DevOps Pipeline — jamesbond-ecs-release.yml

**Files:**
- Create: `G:/nativeHub/NexusGamesPlatform/pipelines/jamesbond-ecs-release.yml`

**Step 1: Create the pipeline file**

```yaml
# pipelines/jamesbond-ecs-release.yml
# ECS Fargate deployment pipeline for jamesbond-prod
# Triggers on tags: ecs-{service}-v{major}.{minor}.{patch}
# Example: ecs-auth-service-v1.0.0

trigger:
  tags:
    include:
      - 'ecs-*-v*.*.*'

variables:
  - group: jamesbond-prod-ecr

pool:
  vmImage: 'ubuntu-latest'

stages:
  # Stage 1: Parse Tag and Validate
  - stage: ParseTag
    displayName: 'Stage 1: Parse Tag'
    jobs:
      - job: ParseAndValidate
        displayName: 'Parse Tag and Validate Version'
        steps:
          - checkout: self
            fetchDepth: 1
            displayName: 'Checkout source'

          - task: Bash@3
            name: parseTag
            displayName: 'Parse Tag and Validate'
            inputs:
              targetType: 'inline'
              script: |
                set -e

                echo "=========================================="
                echo "STAGE 1: Parsing ECS release tag..."
                echo "=========================================="

                # Get the tag name from the build source branch
                fullRef="$(Build.SourceBranch)"
                echo "Full ref: $fullRef"

                # Extract tag name (remove refs/tags/ prefix)
                tagName="${fullRef#refs/tags/}"
                echo "Tag name: $tagName"

                # Validate tag format: ecs-{service}-v{major}.{minor}.{patch}
                if [[ ! "$tagName" =~ ^ecs-(.+)-v([0-9]+\.[0-9]+\.[0-9]+)$ ]]; then
                  echo "##vso[task.logissue type=error]Invalid tag format: $tagName"
                  echo "Expected format: ecs-{service-name}-v{major}.{minor}.{patch}"
                  echo "Example: ecs-auth-service-v1.0.0"
                  exit 1
                fi

                # Extract service name and version
                serviceName="${BASH_REMATCH[1]}"
                version="${BASH_REMATCH[2]}"

                echo ""
                echo "Parsed values:"
                echo "  Service: $serviceName"
                echo "  Version: $version"
                echo ""

                # Casino-engine sub-services list
                casinoEngineServices="aggregator-integration content-service free-rounds game-catalog lobby-service provider-integration session-service"

                # Determine service path based on service type
                if echo "$casinoEngineServices" | grep -qw "$serviceName"; then
                  servicePath="agents/casino-engine/services/$serviceName"
                  dockerfilePath="agents/casino-engine/services/$serviceName/Dockerfile"
                  buildContext="agents/casino-engine"
                  isCasinoEngine="true"
                  echo "Service type: Casino-engine sub-service"
                else
                  servicePath="agents/$serviceName"
                  dockerfilePath="agents/$serviceName/Dockerfile"
                  buildContext="."
                  isCasinoEngine="false"
                  echo "Service type: Regular agent"
                fi

                echo "Service path: $servicePath"
                echo "Dockerfile path: $dockerfilePath"
                echo "Build context: $buildContext"
                echo ""

                # Validate service directory exists
                if [ ! -d "$servicePath" ]; then
                  echo "##vso[task.logissue type=error]Service directory not found: $servicePath"
                  exit 1
                fi

                # Validate Dockerfile exists
                if [ ! -f "$dockerfilePath" ]; then
                  echo "##vso[task.logissue type=error]Dockerfile not found: $dockerfilePath"
                  exit 1
                fi

                # Validate version matches package.json
                packageJsonPath="$servicePath/package.json"
                if [ -f "$packageJsonPath" ]; then
                  packageVersion=$(grep -o '"version":\s*"[^"]*"' "$packageJsonPath" | head -1 | sed 's/.*"\([^"]*\)"$/\1/')
                  echo "package.json version: $packageVersion"

                  if [ "$packageVersion" != "$version" ]; then
                    echo "##vso[task.logissue type=error]Version mismatch!"
                    echo "Tag version: $version"
                    echo "package.json version: $packageVersion"
                    echo ""
                    echo "Please update package.json to match the tag version before releasing."
                    exit 1
                  fi
                  echo "Version validation: PASSED"
                else
                  echo "##vso[task.logissue type=warning]package.json not found at $packageJsonPath - skipping version validation"
                fi

                echo ""
                echo "=========================================="
                echo "OUTPUT VARIABLES:"
                echo "=========================================="
                echo "serviceName: $serviceName"
                echo "version: $version"
                echo "servicePath: $servicePath"
                echo "dockerfilePath: $dockerfilePath"
                echo "buildContext: $buildContext"
                echo "isCasinoEngine: $isCasinoEngine"
                echo "=========================================="

                # Set output variables for next stages
                echo "##vso[task.setvariable variable=serviceName;isOutput=true]$serviceName"
                echo "##vso[task.setvariable variable=version;isOutput=true]$version"
                echo "##vso[task.setvariable variable=servicePath;isOutput=true]$servicePath"
                echo "##vso[task.setvariable variable=dockerfilePath;isOutput=true]$dockerfilePath"
                echo "##vso[task.setvariable variable=buildContext;isOutput=true]$buildContext"
                echo "##vso[task.setvariable variable=isCasinoEngine;isOutput=true]$isCasinoEngine"

                echo ""
                echo "Tag parsing completed successfully!"

  # Stage 2: Build and Push Docker Image to jamesbond-prod ECR
  - stage: BuildAndPush
    displayName: 'Stage 2: Build & Push to ECR'
    dependsOn: ParseTag
    condition: succeeded()
    variables:
      serviceName: $[ stageDependencies.ParseTag.ParseAndValidate.outputs['parseTag.serviceName'] ]
      version: $[ stageDependencies.ParseTag.ParseAndValidate.outputs['parseTag.version'] ]
      servicePath: $[ stageDependencies.ParseTag.ParseAndValidate.outputs['parseTag.servicePath'] ]
      dockerfilePath: $[ stageDependencies.ParseTag.ParseAndValidate.outputs['parseTag.dockerfilePath'] ]
      buildContext: $[ stageDependencies.ParseTag.ParseAndValidate.outputs['parseTag.buildContext'] ]
    jobs:
      - job: BuildAndPushImage
        displayName: 'Build & Push Docker Image'
        steps:
          - checkout: self
            displayName: 'Checkout source'

          - task: Bash@3
            displayName: 'Build & Push $(serviceName):$(version)'
            env:
              SERVICENAME: $(serviceName)
              VERSION: $(version)
              DOCKERFILEPATH: $(dockerfilePath)
              BUILDCONTEXT: $(buildContext)
              ECR_REGISTRY: $(JAMESBOND_ECR_REGISTRY)
              AWS_REGION: $(JAMESBOND_AWS_REGION)
              AWS_ACCESS_KEY_ID: $(JAMESBOND_AWS_ACCESS_KEY_ID)
              AWS_SECRET_ACCESS_KEY: $(JAMESBOND_AWS_SECRET_ACCESS_KEY)
            inputs:
              targetType: 'inline'
              workingDirectory: '$(Build.SourcesDirectory)'
              script: |
                set -e

                echo "=========================================="
                echo "STAGE 2: Building Docker image for ECS..."
                echo "=========================================="
                echo "Service: $SERVICENAME"
                echo "Version: $VERSION"
                echo "ECR Registry: $ECR_REGISTRY"
                echo "Dockerfile: $DOCKERFILEPATH"
                echo "Build Context: $BUILDCONTEXT"
                echo "=========================================="

                # Check Docker is running
                echo "Checking Docker..."
                docker version || {
                  echo "##vso[task.logissue type=error]Docker is not running or not accessible"
                  exit 1
                }

                # ECR login
                echo ""
                echo "Logging into ECR: $ECR_REGISTRY..."
                aws ecr get-login-password --region "$AWS_REGION" | docker login --username AWS --password-stdin "$ECR_REGISTRY" || {
                  echo "##vso[task.logissue type=error]Failed to login to ECR"
                  exit 1
                }

                # Define image tags (ECR repos are under jamesbond-prod/app/jamesbond/)
                imageTagVersion="${ECR_REGISTRY}/jamesbond-prod/app/jamesbond/${SERVICENAME}:${VERSION}"
                imageTagLatest="${ECR_REGISTRY}/jamesbond-prod/app/jamesbond/${SERVICENAME}:latest"

                echo ""
                echo "Building image..."
                echo "Tags:"
                echo "  - $imageTagVersion"
                echo "  - $imageTagLatest"
                echo ""

                # Build Docker image with version tag and latest tag
                docker build \
                  -t "$imageTagVersion" \
                  -t "$imageTagLatest" \
                  -f "$DOCKERFILEPATH" \
                  "$BUILDCONTEXT" || {
                  echo "##vso[task.logissue type=error]Docker build failed for $SERVICENAME"
                  exit 1
                }

                # Push version tag
                echo ""
                echo "Pushing $imageTagVersion..."
                docker push "$imageTagVersion" || {
                  echo "##vso[task.logissue type=error]Failed to push $imageTagVersion"
                  exit 1
                }

                # Push latest tag
                echo "Pushing $imageTagLatest..."
                docker push "$imageTagLatest" || {
                  echo "##vso[task.logissue type=error]Failed to push $imageTagLatest"
                  exit 1
                }

                echo ""
                echo "=========================================="
                echo "Successfully built and pushed $SERVICENAME"
                echo "Images:"
                echo "  - $imageTagVersion"
                echo "  - $imageTagLatest"
                echo "=========================================="

  # Stage 3: Deploy to ECS (update task definition and force new deployment)
  - stage: DeployECS
    displayName: 'Stage 3: Deploy to ECS'
    dependsOn:
      - ParseTag
      - BuildAndPush
    condition: succeeded()
    variables:
      serviceName: $[ stageDependencies.ParseTag.ParseAndValidate.outputs['parseTag.serviceName'] ]
      version: $[ stageDependencies.ParseTag.ParseAndValidate.outputs['parseTag.version'] ]
    jobs:
      - job: DeployToECS
        displayName: 'Deploy to ECS Fargate'
        steps:
          - task: Bash@3
            displayName: 'Update ECS Service $(serviceName)'
            env:
              SERVICENAME: $(serviceName)
              VERSION: $(version)
              ECR_REGISTRY: $(JAMESBOND_ECR_REGISTRY)
              ECS_CLUSTER: $(JAMESBOND_ECS_CLUSTER)
              AWS_REGION: $(JAMESBOND_AWS_REGION)
              AWS_ACCESS_KEY_ID: $(JAMESBOND_AWS_ACCESS_KEY_ID)
              AWS_SECRET_ACCESS_KEY: $(JAMESBOND_AWS_SECRET_ACCESS_KEY)
            inputs:
              targetType: 'inline'
              script: |
                set -e

                echo "=========================================="
                echo "STAGE 3: Deploying to ECS Fargate..."
                echo "=========================================="
                echo "Service: $SERVICENAME"
                echo "Version: $VERSION"
                echo "Cluster: $ECS_CLUSTER"
                echo "=========================================="

                ECS_SERVICE_NAME="jamesbond-prod-${SERVICENAME}"
                TASK_FAMILY="jamesbond-prod-${SERVICENAME}"
                NEW_IMAGE="${ECR_REGISTRY}/jamesbond-prod/app/jamesbond/${SERVICENAME}:${VERSION}"

                echo ""
                echo "ECS Service: $ECS_SERVICE_NAME"
                echo "Task Family: $TASK_FAMILY"
                echo "New Image: $NEW_IMAGE"
                echo ""

                # Get current task definition
                echo "Fetching current task definition..."
                TASK_DEF=$(aws ecs describe-task-definition \
                  --task-definition "$TASK_FAMILY" \
                  --region "$AWS_REGION" \
                  --query 'taskDefinition' \
                  --output json) || {
                  echo "##vso[task.logissue type=error]Failed to describe task definition: $TASK_FAMILY"
                  exit 1
                }

                # Update the image in the container definition
                echo "Updating container image to $NEW_IMAGE..."
                NEW_TASK_DEF=$(echo "$TASK_DEF" | jq \
                  --arg IMAGE "$NEW_IMAGE" \
                  '.containerDefinitions[0].image = $IMAGE |
                   del(.taskDefinitionArn, .revision, .status, .requiresAttributes, .compatibilities, .registeredAt, .registeredBy)')

                # Register new task definition revision
                echo "Registering new task definition revision..."
                NEW_REVISION=$(aws ecs register-task-definition \
                  --region "$AWS_REGION" \
                  --cli-input-json "$NEW_TASK_DEF" \
                  --query 'taskDefinition.taskDefinitionArn' \
                  --output text) || {
                  echo "##vso[task.logissue type=error]Failed to register new task definition"
                  exit 1
                }

                echo "New task definition: $NEW_REVISION"

                # Update ECS service with new task definition
                echo ""
                echo "Updating ECS service..."
                aws ecs update-service \
                  --region "$AWS_REGION" \
                  --cluster "$ECS_CLUSTER" \
                  --service "$ECS_SERVICE_NAME" \
                  --task-definition "$NEW_REVISION" \
                  --force-new-deployment \
                  --query 'service.serviceName' \
                  --output text || {
                  echo "##vso[task.logissue type=error]Failed to update ECS service: $ECS_SERVICE_NAME"
                  exit 1
                }

                # Wait for deployment to stabilize (timeout 5 min)
                echo ""
                echo "Waiting for deployment to stabilize (max 5 minutes)..."
                aws ecs wait services-stable \
                  --region "$AWS_REGION" \
                  --cluster "$ECS_CLUSTER" \
                  --services "$ECS_SERVICE_NAME" || {
                  echo "##vso[task.logissue type=warning]Service did not stabilize within timeout - check ECS console"
                }

                echo ""
                echo "=========================================="
                echo "ECS DEPLOYMENT COMPLETE"
                echo "=========================================="
                echo "Service: $SERVICENAME"
                echo "Version: $VERSION"
                echo "Image: $NEW_IMAGE"
                echo "Task Definition: $NEW_REVISION"
                echo "Cluster: $ECS_CLUSTER"
                echo "=========================================="
```

**Step 2: Validate YAML syntax**

Run: `python -c "import yaml; yaml.safe_load(open('G:/nativeHub/NexusGamesPlatform/pipelines/jamesbond-ecs-release.yml'))"`
Expected: No errors

**Step 3: Commit**

```bash
cd G:/nativeHub/NexusGamesPlatform
git add pipelines/jamesbond-ecs-release.yml
git commit -m "feat(pipeline): add jamesbond ECS Fargate deployment pipeline

Separate pipeline triggered by ecs-*-v*.*.* tags.
Builds Docker image, pushes to jamesbond-prod ECR (085122411184),
then updates ECS task definition and forces new deployment."
```

---

### Task 4: Create Initial Deploy Script — ecs-initial-deploy.sh

**Files:**
- Create: `G:/nativeHub/NexusGamesPlatform/scripts/ecs-initial-deploy.sh`

**Step 1: Create the bootstrap script**

```bash
#!/usr/bin/env bash
# scripts/ecs-initial-deploy.sh
# One-time bootstrap: build all service images, push to ECR, deploy to ECS
#
# Usage:
#   ./scripts/ecs-initial-deploy.sh                   # Deploy all services
#   ./scripts/ecs-initial-deploy.sh auth-service       # Deploy single service
#   ./scripts/ecs-initial-deploy.sh --create-databases # Create RDS databases only
#
# Prerequisites:
#   - AWS CLI configured with jamesbond-prod-cicd credentials
#   - Docker running
#   - Run from repo root (G:/nativeHub/NexusGamesPlatform)

set -euo pipefail

# ─── Configuration ───────────────────────────────────────────────────────────
AWS_REGION="ap-south-1"
ECR_REGISTRY="085122411184.dkr.ecr.ap-south-1.amazonaws.com"
ECR_PREFIX="jamesbond-prod/app/jamesbond"
ECS_CLUSTER="jamesbond-prod-cluster"
RDS_HOST="jamesbond-prod-db.cb4aumygw2e9.ap-south-1.rds.amazonaws.com"
RDS_PORT="5432"
RDS_USER="postgres"

# Service definitions: name|dockerfile|context|database
# Casino-engine sub-services use the casino-engine build context
declare -a SERVICES=(
  "auth-service|agents/auth-service/Dockerfile|.|auth_db"
  "gammatrix-core|agents/gammatrix-core/Dockerfile|.|gammatrix_db"
  "money-matrix|agents/money-matrix/Dockerfile|.|money_db"
  "partner-matrix|agents/partner-matrix/Dockerfile|.|partner_db"
  "bonus-engine|agents/bonus-engine/Dockerfile|.|bonus_db"
  "white-label-engine|agents/white-label-engine/Dockerfile|.|whitelabel_db"
  "compliance-engine|agents/compliance-engine/Dockerfile|.|compliance_db"
  "notification-gateway|agents/notification-gateway/Dockerfile|.|notification_db"
  "analytics-platform|agents/analytics-platform/Dockerfile|.|analytics_db"
  "data-hub-go|agents/data-hub-go/Dockerfile|.|datahub_db"
  "game-catalog|agents/casino-engine/services/game-catalog/Dockerfile|agents/casino-engine|casino_db"
  "provider-integration|agents/casino-engine/services/provider-integration/Dockerfile|agents/casino-engine|casino_db"
  "lobby-service|agents/casino-engine/services/lobby-service/Dockerfile|agents/casino-engine|casino_db"
  "session-service|agents/casino-engine/services/session-service/Dockerfile|agents/casino-engine|casino_db"
  "free-rounds|agents/casino-engine/services/free-rounds/Dockerfile|agents/casino-engine|casino_db"
  "content-service|agents/casino-engine/services/content-service/Dockerfile|agents/casino-engine|casino_db"
  "aggregator-integration|agents/casino-engine/services/aggregator-integration/Dockerfile|agents/casino-engine|casino_db"
)

# Unique databases to create
declare -a DATABASES=(
  "auth_db"
  "gammatrix_db"
  "money_db"
  "partner_db"
  "bonus_db"
  "whitelabel_db"
  "compliance_db"
  "notification_db"
  "analytics_db"
  "datahub_db"
  "casino_db"
)

# ─── Functions ───────────────────────────────────────────────────────────────

log() { echo "[$(date '+%H:%M:%S')] $*"; }
err() { echo "[$(date '+%H:%M:%S')] ERROR: $*" >&2; }

ecr_login() {
  log "Logging into ECR: $ECR_REGISTRY..."
  aws ecr get-login-password --region "$AWS_REGION" | \
    docker login --username AWS --password-stdin "$ECR_REGISTRY"
}

build_and_push() {
  local name="$1" dockerfile="$2" context="$3"
  local image="${ECR_REGISTRY}/${ECR_PREFIX}/${name}:latest"

  log "Building $name..."
  docker build -t "$image" -f "$dockerfile" "$context" || {
    err "Build failed for $name"
    return 1
  }

  log "Pushing $name..."
  docker push "$image" || {
    err "Push failed for $name"
    return 1
  }

  log "Successfully pushed $image"
}

deploy_ecs_service() {
  local name="$1"
  local ecs_service="jamesbond-prod-${name}"

  log "Forcing new deployment for $ecs_service..."
  aws ecs update-service \
    --region "$AWS_REGION" \
    --cluster "$ECS_CLUSTER" \
    --service "$ecs_service" \
    --force-new-deployment \
    --query 'service.serviceName' \
    --output text 2>/dev/null || {
    err "Failed to update ECS service: $ecs_service (may not exist yet)"
    return 1
  }
}

create_databases() {
  if [ -z "${RDS_PASSWORD:-}" ]; then
    echo -n "Enter RDS master password: "
    read -rs RDS_PASSWORD
    echo
  fi

  log "Creating databases on $RDS_HOST..."
  for db in "${DATABASES[@]}"; do
    log "  Creating database: $db"
    PGPASSWORD="$RDS_PASSWORD" psql \
      -h "$RDS_HOST" -p "$RDS_PORT" -U "$RDS_USER" -d "postgres" \
      -c "CREATE DATABASE $db;" 2>/dev/null || {
      log "  Database $db already exists (or error) — skipping"
    }
  done
  log "Database creation complete."
}

# ─── Main ────────────────────────────────────────────────────────────────────

TARGET="${1:-all}"

if [ "$TARGET" = "--create-databases" ]; then
  create_databases
  exit 0
fi

ecr_login

FAILED=()
SUCCEEDED=()

for entry in "${SERVICES[@]}"; do
  IFS='|' read -r name dockerfile context database <<< "$entry"

  # If targeting a specific service, skip others
  if [ "$TARGET" != "all" ] && [ "$TARGET" != "$name" ]; then
    continue
  fi

  log "━━━ Processing: $name ━━━"

  if build_and_push "$name" "$dockerfile" "$context"; then
    if deploy_ecs_service "$name"; then
      SUCCEEDED+=("$name")
    else
      FAILED+=("$name (push ok, deploy failed)")
    fi
  else
    FAILED+=("$name (build failed)")
  fi

  echo ""
done

# Summary
echo "=========================================="
echo "DEPLOYMENT SUMMARY"
echo "=========================================="
echo "Succeeded: ${#SUCCEEDED[@]}"
for s in "${SUCCEEDED[@]}"; do echo "  ✓ $s"; done
if [ ${#FAILED[@]} -gt 0 ]; then
  echo "Failed: ${#FAILED[@]}"
  for f in "${FAILED[@]}"; do echo "  ✗ $f"; done
  exit 1
fi
echo "=========================================="
echo "All services deployed successfully!"
```

**Step 2: Make executable**

Run: `chmod +x G:/nativeHub/NexusGamesPlatform/scripts/ecs-initial-deploy.sh`

**Step 3: Commit**

```bash
cd G:/nativeHub/NexusGamesPlatform
git add scripts/ecs-initial-deploy.sh
git commit -m "feat(scripts): add ECS initial deploy bootstrap script

One-time script to build all 17 service images, push to
jamesbond-prod ECR, and force ECS redeployments.
Supports single-service mode and database creation."
```

---

### Task 5: Update Existing Pipeline to Exclude ECS Tags

**Files:**
- Modify: `G:/nativeHub/NexusGamesPlatform/pipelines/production-release.yml`

The existing pipeline triggers on `*-v*.*.*` which would also match `ecs-*-v*.*.*`. Add an exclude pattern.

**Step 1: Add tag exclusion**

In `production-release.yml`, change the trigger section from:

```yaml
trigger:
  tags:
    include:
      - '*-v*.*.*'
```

To:

```yaml
trigger:
  tags:
    include:
      - '*-v*.*.*'
    exclude:
      - 'ecs-*-v*.*.*'
```

**Step 2: Commit**

```bash
cd G:/nativeHub/NexusGamesPlatform
git add pipelines/production-release.yml
git commit -m "fix(pipeline): exclude ecs- tags from Linode production pipeline

Prevents ecs-auth-service-v1.0.0 style tags from triggering
the Linode/ArgoCD pipeline. Those are handled by jamesbond-ecs-release.yml."
```

---

### Task 6: Verify and Apply Terraform Changes

**Files:**
- Modified in Task 1-2: `G:/nativeHub/nativeInfra/04-jamesbond-prod/services.tf`

**Step 1: Run terraform plan**

```bash
cd G:/nativeHub/nativeInfra/04-jamesbond-prod
terraform plan -var-file=terraform.tfvars
```

Expected: Changes to ECS task definitions (environment variable additions). No destructive changes.

**Step 2: Apply terraform changes**

```bash
cd G:/nativeHub/nativeInfra/04-jamesbond-prod
terraform apply -var-file=terraform.tfvars -auto-approve
```

Expected: Task definitions updated with new env vars.

---

### Task 7: Create Azure DevOps Variable Group

This is a manual step — cannot be automated via code.

**Step 1: Create variable group `jamesbond-prod-ecr` in Azure DevOps**

Go to Azure DevOps → Project Settings → Pipelines → Library → + Variable group

| Variable Name                     | Value                                              | Secret? |
|-----------------------------------|----------------------------------------------------|---------|
| JAMESBOND_AWS_ACCESS_KEY_ID       | (from jamesbond-prod-cicd IAM user)                | Yes     |
| JAMESBOND_AWS_SECRET_ACCESS_KEY   | (from jamesbond-prod-cicd IAM user)                | Yes     |
| JAMESBOND_AWS_REGION              | ap-south-1                                         | No      |
| JAMESBOND_ECS_CLUSTER             | jamesbond-prod-cluster                             | No      |
| JAMESBOND_ECR_REGISTRY            | 085122411184.dkr.ecr.ap-south-1.amazonaws.com      | No      |

**Step 2: Create the new pipeline in Azure DevOps**

Go to Pipelines → New Pipeline → Azure Repos Git → Select repo → Existing Azure Pipelines YAML file → Select `pipelines/jamesbond-ecs-release.yml`

---

### Task 8: Run Initial Deployment

**Step 1: Create RDS databases**

```bash
cd G:/nativeHub/NexusGamesPlatform
./scripts/ecs-initial-deploy.sh --create-databases
```

Enter the RDS master password when prompted.

**Step 2: Deploy all services**

```bash
cd G:/nativeHub/NexusGamesPlatform
./scripts/ecs-initial-deploy.sh
```

This will build all 17 images, push to ECR, and force ECS redeployments. Expected duration: 30-60 minutes depending on build times.

**Step 3: Verify services are running**

```bash
aws ecs list-services --cluster jamesbond-prod-cluster --region ap-south-1 --query 'serviceArns[*]' --output table
aws ecs describe-services --cluster jamesbond-prod-cluster --region ap-south-1 --services jamesbond-prod-auth-service --query 'services[0].{status:status,running:runningCount,desired:desiredCount}'
```

Expected: All services showing `runningCount: 1`, `desiredCount: 1`, `status: ACTIVE`.

---

## Task Dependencies

```
Task 1 (Kafka env vars) ─┐
                          ├─→ Task 6 (Terraform apply)
Task 2 (Inter-service URLs)┘
                                    ↓
Task 3 (Pipeline YAML) ──→ Task 5 (Exclude ECS tags) ──→ Task 7 (AzDO variable group)
                                                                      ↓
Task 4 (Deploy script) ────────────────────────────────→ Task 8 (Run initial deploy)
```

Tasks 1-5 can be done as code changes. Tasks 6-8 require AWS/AzDO access.

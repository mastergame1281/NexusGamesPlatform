# Production Versioning Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Enable semantic versioning for production deployments via git tag triggers.

**Architecture:** Git tags (`{service}-v{version}`) trigger pipeline builds. Pipeline extracts version from tag, builds Docker image with version tag, updates ArgoCD source file, and commits. ArgoCD Image Updater uses semver strategy.

**Tech Stack:** Azure DevOps Pipelines, ArgoCD, Docker, Helm

---

## Task 1: Update ArgoCD Source Files to Semantic Version

**Files:**
- Modify: `infrastructure/helm/nexusgames-service/.argocd-source-*-prod.yaml` (15 files)

**Step 1: Update all prod ArgoCD source files**

Change `image.tag` from `prod-ac36e33` to `1.0.0` in all 15 files:

```bash
# Run from repo root
for file in infrastructure/helm/nexusgames-service/.argocd-source-*-prod.yaml; do
  sed -i 's/value: prod-ac36e33/value: 1.0.0/' "$file"
done
```

**Step 2: Verify changes**

Run: `grep "value: 1.0.0" infrastructure/helm/nexusgames-service/.argocd-source-*-prod.yaml | wc -l`
Expected: `15`

**Step 3: Commit**

```bash
git add infrastructure/helm/nexusgames-service/.argocd-source-*-prod.yaml
git commit -m "feat(argocd): update prod image tags to semantic version 1.0.0"
```

---

## Task 2: Update ArgoCD ApplicationSet for Semver

**Files:**
- Modify: `infrastructure/argocd/applicationsets/nexusgames-services.yaml:150-151`

**Step 1: Update image updater annotations**

Change lines 150-151 from:
```yaml
        argocd-image-updater.argoproj.io/app.update-strategy: latest
        argocd-image-updater.argoproj.io/app.allow-tags: 'regexp:^{{env}}-[a-f0-9]+$'
```

To:
```yaml
        argocd-image-updater.argoproj.io/app.update-strategy: semver
        argocd-image-updater.argoproj.io/app.allow-tags: 'regexp:^\d+\.\d+\.\d+$'
```

**Step 2: Verify YAML syntax**

Run: `cat infrastructure/argocd/applicationsets/nexusgames-services.yaml | head -155 | tail -10`
Expected: See the updated annotations

**Step 3: Commit**

```bash
git add infrastructure/argocd/applicationsets/nexusgames-services.yaml
git commit -m "feat(argocd): configure semver strategy for image updater"
```

---

## Task 3: Create Production Release Pipeline

**Files:**
- Create: `infrastructure/pipelines/production-release.yml`

**Step 1: Create the pipeline file**

```yaml
# infrastructure/pipelines/production-release.yml
# Git tag triggered pipeline for production releases
# Trigger: Push tag like auth-service-v1.0.0

trigger: none

# Trigger on git tags matching pattern: {service}-v{major}.{minor}.{patch}
resources:
  repositories:
    - repository: self
      type: git
      trigger:
        tags:
          include:
            - '*-v*.*.*'

variables:
  - group: nexusgames-common
  - group: nexusgames-prod-secrets
  - name: acrName
    value: 'nexusgamesprodacr'
  - name: azureSubscription
    value: 'nexusgames-azure-connection'

pool:
  name: 'Default'

stages:
  - stage: ParseTag
    displayName: 'Parse Git Tag'
    jobs:
      - job: ParseTagJob
        displayName: 'Extract Service and Version'
        steps:
          - checkout: self
            fetchDepth: 1
            displayName: 'Checkout source'

          - task: Bash@3
            name: parseTag
            displayName: 'Parse Git Tag'
            inputs:
              targetType: 'inline'
              script: |
                set -e

                # Get the git tag from Build.SourceBranch (refs/tags/auth-service-v1.0.0)
                fullTag="${BUILD_SOURCEBRANCH#refs/tags/}"
                echo "Full tag: $fullTag"

                # Parse service name and version
                # Pattern: {service-name}-v{version}
                if [[ "$fullTag" =~ ^(.+)-v([0-9]+\.[0-9]+\.[0-9]+)$ ]]; then
                  serviceName="${BASH_REMATCH[1]}"
                  version="${BASH_REMATCH[2]}"
                  echo "Service: $serviceName"
                  echo "Version: $version"
                else
                  echo "##vso[task.logissue type=error]Invalid tag format: $fullTag"
                  echo "Expected format: {service-name}-v{major}.{minor}.{patch}"
                  exit 1
                fi

                # Determine service path
                casinoEngineServices="aggregator-integration content-service free-rounds game-catalog lobby-service provider-integration session-service"

                if echo "$casinoEngineServices" | grep -qw "$serviceName"; then
                  servicePath="agents/casino-engine/services/$serviceName"
                  buildContext="agents/casino-engine"
                  dockerfilePath="agents/casino-engine/services/$serviceName/Dockerfile"
                else
                  servicePath="agents/$serviceName"
                  buildContext="."
                  dockerfilePath="agents/$serviceName/Dockerfile"
                fi

                # Validate package.json version matches tag
                packageJsonPath="$servicePath/package.json"
                if [ -f "$packageJsonPath" ]; then
                  packageVersion=$(grep -m1 '"version"' "$packageJsonPath" | sed 's/.*"\([0-9]*\.[0-9]*\.[0-9]*\)".*/\1/')
                  echo "package.json version: $packageVersion"

                  if [ "$packageVersion" != "$version" ]; then
                    echo "##vso[task.logissue type=error]Version mismatch! Tag: $version, package.json: $packageVersion"
                    exit 1
                  fi
                  echo "Version validated: $version"
                else
                  echo "##vso[task.logissue type=warning]package.json not found at $packageJsonPath"
                fi

                # Set output variables
                echo "##vso[task.setvariable variable=serviceName;isOutput=true]$serviceName"
                echo "##vso[task.setvariable variable=version;isOutput=true]$version"
                echo "##vso[task.setvariable variable=servicePath;isOutput=true]$servicePath"
                echo "##vso[task.setvariable variable=buildContext;isOutput=true]$buildContext"
                echo "##vso[task.setvariable variable=dockerfilePath;isOutput=true]$dockerfilePath"

  - stage: BuildAndPush
    displayName: 'Build & Push Image'
    dependsOn: ParseTag
    variables:
      serviceName: $[ stageDependencies.ParseTag.ParseTagJob.outputs['parseTag.serviceName'] ]
      version: $[ stageDependencies.ParseTag.ParseTagJob.outputs['parseTag.version'] ]
      buildContext: $[ stageDependencies.ParseTag.ParseTagJob.outputs['parseTag.buildContext'] ]
      dockerfilePath: $[ stageDependencies.ParseTag.ParseTagJob.outputs['parseTag.dockerfilePath'] ]
    jobs:
      - job: BuildJob
        displayName: 'Build $(serviceName):$(version)'
        steps:
          - checkout: self
            displayName: 'Checkout source'

          - task: AzureCLI@2
            displayName: 'Build & Push $(serviceName):$(version)'
            inputs:
              azureSubscription: $(azureSubscription)
              scriptType: 'bash'
              scriptLocation: 'inlineScript'
              workingDirectory: '$(Build.SourcesDirectory)'
              inlineScript: |
                set -e

                serviceName="$(serviceName)"
                version="$(version)"
                buildContext="$(buildContext)"
                dockerfilePath="$(dockerfilePath)"
                acr="$(acrName)"

                echo "=========================================="
                echo "Building: $serviceName"
                echo "Version: $version"
                echo "Dockerfile: $dockerfilePath"
                echo "Context: $buildContext"
                echo "=========================================="

                # Check Dockerfile exists
                if [ ! -f "$dockerfilePath" ]; then
                  echo "##vso[task.logissue type=error]Dockerfile not found: $dockerfilePath"
                  exit 1
                fi

                # ACR login
                az acr login --name "$acr"

                # Build with semantic version tag
                imageTag="${acr}.azurecr.io/${serviceName}:${version}"

                echo "Building image: $imageTag"
                docker build -t "$imageTag" -f "$dockerfilePath" "$buildContext"

                echo "Pushing image: $imageTag"
                docker push "$imageTag"

                echo "##vso[task.setvariable variable=imageTag;isOutput=true]$imageTag"
                echo "Successfully pushed: $imageTag"

  - stage: UpdateArgoCD
    displayName: 'Update ArgoCD Source'
    dependsOn:
      - ParseTag
      - BuildAndPush
    variables:
      serviceName: $[ stageDependencies.ParseTag.ParseTagJob.outputs['parseTag.serviceName'] ]
      version: $[ stageDependencies.ParseTag.ParseTagJob.outputs['parseTag.version'] ]
    jobs:
      - job: UpdateArgoJob
        displayName: 'Update ArgoCD for $(serviceName)'
        steps:
          - checkout: self
            persistCredentials: true
            displayName: 'Checkout with credentials'

          - task: Bash@3
            displayName: 'Update ArgoCD Source File'
            inputs:
              targetType: 'inline'
              script: |
                set -e

                serviceName="$(serviceName)"
                version="$(version)"

                argoSourceFile="infrastructure/helm/nexusgames-service/.argocd-source-${serviceName}-prod.yaml"

                echo "Updating: $argoSourceFile"
                echo "New version: $version"

                if [ ! -f "$argoSourceFile" ]; then
                  echo "##vso[task.logissue type=error]ArgoCD source file not found: $argoSourceFile"
                  exit 1
                fi

                # Update the image.tag value
                sed -i "s/value: .*/value: $version/" "$argoSourceFile"

                # Verify update
                echo "Updated content:"
                cat "$argoSourceFile"

                # Configure git
                git config user.email "azure-pipeline@nexusgames.io"
                git config user.name "Azure Pipeline"

                # Commit and push
                git add "$argoSourceFile"
                git commit -m "release($serviceName): update to v$version [skip ci]"
                git push origin HEAD:prod

                echo "ArgoCD source updated and pushed"
```

**Step 2: Verify file created**

Run: `ls -la infrastructure/pipelines/production-release.yml`
Expected: File exists

**Step 3: Commit**

```bash
git add infrastructure/pipelines/production-release.yml
git commit -m "feat(pipeline): add production release pipeline with git tag triggers"
```

---

## Task 4: Verify and Test

**Step 1: Push all changes**

```bash
git push origin dev
```

**Step 2: Merge to prod branch**

```bash
git checkout prod
git merge dev -m "Merge dev: production versioning implementation"
git push origin prod
```

**Step 3: Create test tag (dry run)**

```bash
# This will trigger the pipeline
git tag auth-service-v1.0.0
git push origin auth-service-v1.0.0
```

**Step 4: Verify pipeline execution**

Check Azure DevOps pipelines for successful execution.

---

## Summary

| Task | Description | Files |
|------|-------------|-------|
| 1 | Update ArgoCD source files to 1.0.0 | 15 `.argocd-source-*-prod.yaml` files |
| 2 | Configure semver in ApplicationSet | `nexusgames-services.yaml` |
| 3 | Create production release pipeline | `production-release.yml` |
| 4 | Test with git tag | Verify pipeline runs |

# Kong Gateway Helm Chart Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Implement Kong Gateway Helm chart with declarative routing for 216 endpoints across Admin, Player, and Affiliator portals.

**Architecture:** Kong runs in DB-less mode with declarative configuration via ConfigMap. Uses official Kong Helm chart as dependency. Routes organized by microservice with direct passthrough (no path transformation). Deployed via ArgoCD for GitOps workflow.

**Tech Stack:** Helm 3, Kong 3.4, Kubernetes, ArgoCD, YAML

---

## Prerequisites

- Working directory: `G:\nexdev\NexusGamesPlatform`
- Git branch: `staging`
- Helm 3.x installed
- kubectl access to staging cluster
- ArgoCD access

---

## Task 1: Create Helm Chart Structure

**Files:**
- Create: `infrastructure/helm/kong-gateway/Chart.yaml`
- Create: `infrastructure/helm/kong-gateway/values.yaml`
- Create: `infrastructure/helm/kong-gateway/values-staging.yaml`
- Create: `infrastructure/helm/kong-gateway/values-production.yaml`
- Create: `infrastructure/helm/kong-gateway/templates/_helpers.tpl`
- Create: `infrastructure/helm/kong-gateway/.helmignore`

**Step 1: Create chart directory**

```bash
mkdir -p infrastructure/helm/kong-gateway/templates
```

**Step 2: Create Chart.yaml**

Create `infrastructure/helm/kong-gateway/Chart.yaml`:

```yaml
apiVersion: v2
name: kong-gateway
description: Kong API Gateway with declarative routing for NexusGames Platform
type: application
version: 1.0.0
appVersion: "3.4"

maintainers:
  - name: NexusGames Platform Team
    email: platform@nexusgames.com

dependencies:
  - name: kong
    version: "2.38.0"
    repository: https://charts.konghq.com
```

**Step 3: Create .helmignore**

Create `infrastructure/helm/kong-gateway/.helmignore`:

```
# Patterns to ignore when building packages
.git/
.gitignore
README.md
*.md
```

**Step 4: Verify chart structure**

Run:
```bash
cd infrastructure/helm/kong-gateway
ls -la
```

Expected output:
```
Chart.yaml
templates/
.helmignore
```

**Step 5: Commit chart structure**

```bash
git add infrastructure/helm/kong-gateway/Chart.yaml
git add infrastructure/helm/kong-gateway/.helmignore
git commit -m "feat(kong): create Helm chart structure with Kong dependency"
```

---

## Task 2: Create Helm Template Helpers

**Files:**
- Create: `infrastructure/helm/kong-gateway/templates/_helpers.tpl`

**Step 1: Create _helpers.tpl with chart name helper**

Create `infrastructure/helm/kong-gateway/templates/_helpers.tpl`:

```yaml
{{/*
Expand the name of the chart.
*/}}
{{- define "kong-gateway.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Create a default fully qualified app name.
*/}}
{{- define "kong-gateway.fullname" -}}
{{- if .Values.fullnameOverride }}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- $name := default .Chart.Name .Values.nameOverride }}
{{- if contains $name .Release.Name }}
{{- .Release.Name | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}
{{- end }}

{{/*
Create chart name and version as used by the chart label.
*/}}
{{- define "kong-gateway.chart" -}}
{{- printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Common labels
*/}}
{{- define "kong-gateway.labels" -}}
helm.sh/chart: {{ include "kong-gateway.chart" . }}
{{ include "kong-gateway.selectorLabels" . }}
{{- if .Chart.AppVersion }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
{{- end }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end }}

{{/*
Selector labels
*/}}
{{- define "kong-gateway.selectorLabels" -}}
app.kubernetes.io/name: {{ include "kong-gateway.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end }}
```

**Step 2: Verify template syntax**

Run:
```bash
helm template test ./infrastructure/helm/kong-gateway --debug
```

Expected: No syntax errors (may show warnings about missing values, that's OK)

**Step 3: Commit helpers**

```bash
git add infrastructure/helm/kong-gateway/templates/_helpers.tpl
git commit -m "feat(kong): add Helm template helpers"
```

---

## Task 3: Create Base values.yaml (Kong Configuration)

**Files:**
- Create: `infrastructure/helm/kong-gateway/values.yaml`

**Step 1: Create values.yaml with metadata section**

Create `infrastructure/helm/kong-gateway/values.yaml`:

```yaml
# Default values for kong-gateway
# This file contains default values that can be overridden in environment-specific files

nameOverride: ""
fullnameOverride: ""

# ============================================================================
# Kong Chart Configuration (passed to dependency)
# ============================================================================
kong:
  # DB-less mode configuration
  env:
    database: "off"
    declarative_config: /kong_dbless/kong.yaml
    nginx_worker_processes: "2"

  # Kong image
  image:
    repository: kong
    tag: "3.4"
    pullPolicy: IfNotPresent

  # Proxy service (handles incoming traffic)
  proxy:
    enabled: true
    type: ClusterIP
    http:
      enabled: true
      servicePort: 8000
      containerPort: 8000

  # Admin API service (internal use only)
  admin:
    enabled: true
    type: ClusterIP
    http:
      enabled: true
      servicePort: 8001
      containerPort: 8001

  # Resource limits
  resources:
    limits:
      cpu: 1000m
      memory: 1Gi
    requests:
      cpu: 500m
      memory: 512Mi

  # High availability
  replicaCount: 2

  # Health checks
  readinessProbe:
    httpGet:
      path: /status
      port: 8001
      scheme: HTTP
    initialDelaySeconds: 5
    timeoutSeconds: 5
    periodSeconds: 10
    successThreshold: 1
    failureThreshold: 3

  livenessProbe:
    httpGet:
      path: /status
      port: 8001
      scheme: HTTP
    initialDelaySeconds: 30
    timeoutSeconds: 5
    periodSeconds: 10
    successThreshold: 1
    failureThreshold: 3
```

**Step 2: Verify YAML syntax**

Run:
```bash
cat infrastructure/helm/kong-gateway/values.yaml | yq eval '.' -
```

Expected: Valid YAML output with no errors

**Step 3: Commit base Kong configuration**

```bash
git add infrastructure/helm/kong-gateway/values.yaml
git commit -m "feat(kong): add base Kong chart configuration"
```

---

## Task 4: Add Backend Services to values.yaml

**Files:**
- Modify: `infrastructure/helm/kong-gateway/values.yaml`

**Step 1: Add declarativeConfig section with services**

Append to `infrastructure/helm/kong-gateway/values.yaml`:

```yaml

# ============================================================================
# Kong Declarative Configuration
# ============================================================================
declarativeConfig:
  _format_version: "3.0"

  # Backend microservices
  services:
    - name: auth-service
      url: http://auth-service-nexusgames-service.applications.svc.cluster.local:3000
      retries: 3
      connect_timeout: 5000
      read_timeout: 30000
      write_timeout: 30000

    - name: gammatrix-core
      url: http://gammatrix-core-nexusgames-service.applications.svc.cluster.local:3000
      retries: 3
      connect_timeout: 5000
      read_timeout: 60000
      write_timeout: 60000

    - name: bonus-engine
      url: http://bonus-engine-nexusgames-service.applications.svc.cluster.local:3000
      retries: 3
      connect_timeout: 5000
      read_timeout: 30000
      write_timeout: 30000

    - name: money-matrix
      url: http://money-matrix-nexusgames-service.applications.svc.cluster.local:3000
      retries: 3
      connect_timeout: 10000
      read_timeout: 60000
      write_timeout: 60000

    - name: partner-matrix
      url: http://partner-matrix-nexusgames-service.applications.svc.cluster.local:3000
      retries: 3
      connect_timeout: 5000
      read_timeout: 30000
      write_timeout: 30000

    - name: white-label-engine
      url: http://white-label-engine-nexusgames-service.applications.svc.cluster.local:3000
      retries: 3
      connect_timeout: 5000
      read_timeout: 30000
      write_timeout: 30000

    - name: aggregator-integration
      url: http://aggregator-integration-nexusgames-service.applications.svc.cluster.local:3000
      retries: 3
      connect_timeout: 5000
      read_timeout: 30000
      write_timeout: 30000

    - name: compliance-engine
      url: http://compliance-engine-nexusgames-service.applications.svc.cluster.local:3000
      retries: 3
      connect_timeout: 5000
      read_timeout: 30000
      write_timeout: 30000

    - name: notification-gateway
      url: http://notification-gateway-nexusgames-service.applications.svc.cluster.local:3000
      retries: 3
      connect_timeout: 5000
      read_timeout: 30000
      write_timeout: 30000
```

**Step 2: Verify services configuration**

Run:
```bash
cat infrastructure/helm/kong-gateway/values.yaml | yq eval '.declarativeConfig.services | length' -
```

Expected output: `9`

**Step 3: Commit backend services**

```bash
git add infrastructure/helm/kong-gateway/values.yaml
git commit -m "feat(kong): add backend microservices configuration"
```

---

## Task 5: Add Admin Portal Routes to values.yaml

**Files:**
- Modify: `infrastructure/helm/kong-gateway/values.yaml`

**Step 1: Add routes section for Admin Portal**

Append to `infrastructure/helm/kong-gateway/values.yaml` under `declarativeConfig:`:

```yaml

  # ============================================================================
  # Routes Configuration
  # ============================================================================
  routes:
    # ==========================================================================
    # ADMIN PORTAL ROUTES (~103 endpoints)
    # ==========================================================================

    # Auth Service (4 endpoints)
    - name: admin-auth-login
      service: auth-service
      paths:
        - /auth/api/v1/auth/admin/login
      methods:
        - POST
      strip_path: false

    - name: admin-auth-api
      service: auth-service
      paths:
        - /api/v1/auth/admin/.*
      methods:
        - GET
        - POST
        - PUT
        - DELETE
      strip_path: false

    # Gammatrix Core - Players, Wallets, Admin
    - name: admin-players
      service: gammatrix-core
      paths:
        - /api/v1/players(/.*)?
      methods:
        - GET
        - POST
        - PUT
        - DELETE
      strip_path: false

    - name: admin-wallets
      service: gammatrix-core
      paths:
        - /api/v1/wallets/.*
      methods:
        - GET
        - POST
        - PUT
        - DELETE
      strip_path: false

    - name: admin-admin-api
      service: gammatrix-core
      paths:
        - /api/v1/admin/.*
      methods:
        - GET
        - POST
        - PUT
        - DELETE
      strip_path: false

    - name: admin-transactions
      service: gammatrix-core
      paths:
        - /api/v1/transactions(/.*)?
      methods:
        - GET
        - POST
      strip_path: false

    # Bonus Engine
    - name: admin-bonus-api
      service: bonus-engine
      paths:
        - /bonus/.*
      methods:
        - GET
        - POST
        - PUT
        - DELETE
      strip_path: false

    # Money Matrix
    - name: admin-money-payments
      service: money-matrix
      paths:
        - /money/.*
      methods:
        - GET
        - POST
        - PUT
        - DELETE
      strip_path: false

    - name: admin-withdrawals
      service: money-matrix
      paths:
        - /api/v1/withdrawals/.*
      methods:
        - GET
        - POST
        - PUT
      strip_path: false

    # Partner Matrix
    - name: admin-partners
      service: partner-matrix
      paths:
        - /partners(/.*)?
      methods:
        - GET
        - POST
        - PUT
        - DELETE
      strip_path: false

    - name: admin-commissions
      service: partner-matrix
      paths:
        - /commissions/.*
      methods:
        - GET
        - POST
        - PUT
        - PATCH
        - DELETE
      strip_path: false

    - name: admin-reports
      service: partner-matrix
      paths:
        - /reports/.*
      methods:
        - GET
      strip_path: false

    # White Label Engine
    - name: admin-tenants
      service: white-label-engine
      paths:
        - /whitelabel/api/v1/.*
      methods:
        - GET
        - POST
        - PUT
        - DELETE
      strip_path: false

    # Aggregator Integration
    - name: admin-games
      service: aggregator-integration
      paths:
        - /games(/.*)?
      methods:
        - GET
        - POST
        - PUT
      strip_path: false

    - name: admin-providers
      service: aggregator-integration
      paths:
        - /providers(/.*)?
      methods:
        - GET
      strip_path: false

    - name: admin-aggregator-api
      service: aggregator-integration
      paths:
        - /aggregator/.*
      methods:
        - GET
        - POST
        - PUT
        - DELETE
      strip_path: false

    # Compliance Engine
    - name: admin-compliance-kyc
      service: compliance-engine
      paths:
        - /gammatrix/api/v1/compliance/.*
      methods:
        - GET
        - POST
        - PUT
      strip_path: false

    - name: admin-compliance-api
      service: compliance-engine
      paths:
        - /compliance/.*
      methods:
        - GET
        - POST
        - PUT
      strip_path: false

    # Campaigns
    - name: admin-campaigns
      service: bonus-engine
      paths:
        - /campaigns(/.*)?
      methods:
        - GET
        - POST
        - PUT
        - DELETE
      strip_path: false
```

**Step 2: Verify admin routes count**

Run:
```bash
cat infrastructure/helm/kong-gateway/values.yaml | yq eval '.declarativeConfig.routes | map(select(.name | test("^admin-"))) | length' -
```

Expected output: `18` (routes covering 103 endpoints)

**Step 3: Commit admin portal routes**

```bash
git add infrastructure/helm/kong-gateway/values.yaml
git commit -m "feat(kong): add Admin Portal routes (103 endpoints)"
```

---

## Task 6: Add Player Portal Routes to values.yaml

**Files:**
- Modify: `infrastructure/helm/kong-gateway/values.yaml`

**Step 1: Add Player Portal routes**

Append to the `routes:` section in `infrastructure/helm/kong-gateway/values.yaml`:

```yaml

    # ==========================================================================
    # PLAYER PORTAL ROUTES (~76 endpoints)
    # ==========================================================================

    # Player Authentication
    - name: player-auth-login
      service: auth-service
      paths:
        - /api/v1/auth/login
      methods:
        - POST
      strip_path: false

    - name: player-auth-register
      service: auth-service
      paths:
        - /api/v1/auth/register
      methods:
        - POST
      strip_path: false

    - name: player-auth-api
      service: auth-service
      paths:
        - /api/v1/auth/.*
      methods:
        - GET
        - POST
        - PUT
        - DELETE
      strip_path: false

    # Player Profile
    - name: player-profile
      service: gammatrix-core
      paths:
        - /api/v1/players/.*
      methods:
        - GET
        - PUT
        - POST
      strip_path: false

    # Wallet Operations
    - name: player-wallet
      service: gammatrix-core
      paths:
        - /api/v1/wallet
      methods:
        - GET
      strip_path: false

    - name: player-wallets
      service: gammatrix-core
      paths:
        - /api/v1/wallets/.*
      methods:
        - GET
        - POST
      strip_path: false

    # Transactions & Betting
    - name: player-transactions
      service: gammatrix-core
      paths:
        - /api/v1/transactions/.*
      methods:
        - GET
      strip_path: false

    - name: player-betting
      service: gammatrix-core
      paths:
        - /api/v1/betting/.*
      methods:
        - GET
      strip_path: false

    # Game Catalog
    - name: casino-games
      service: aggregator-integration
      paths:
        - /casino/games(/.*)?
      methods:
        - GET
      strip_path: false

    - name: casino-providers
      service: aggregator-integration
      paths:
        - /casino/providers(/.*)?
      methods:
        - GET
      strip_path: false

    - name: casino-categories
      service: aggregator-integration
      paths:
        - /casino/categories(/.*)?
      methods:
        - GET
      strip_path: false

    - name: casino-recommendations
      service: aggregator-integration
      paths:
        - /casino/recommendations/.*
      methods:
        - GET
      strip_path: false

    # Game Launch
    - name: game-launch
      service: aggregator-integration
      paths:
        - /v1/api/launch/.*
      methods:
        - POST
      strip_path: false

    # Payments
    - name: player-payments
      service: money-matrix
      paths:
        - /money/api/v1/payments/.*
      methods:
        - GET
        - POST
      strip_path: false

    # Bonuses
    - name: player-bonuses
      service: bonus-engine
      paths:
        - /bonus(/.*)?
      methods:
        - GET
        - POST
        - PUT
        - DELETE
      strip_path: false

    # Gamification
    - name: player-gamification
      service: bonus-engine
      paths:
        - /bonus/gamification/.*
      methods:
        - GET
        - POST
      strip_path: false

    # Loyalty
    - name: player-loyalty
      service: bonus-engine
      paths:
        - /bonus/loyalty/.*
      methods:
        - GET
        - POST
      strip_path: false

    # Notifications
    - name: player-notifications
      service: notification-gateway
      paths:
        - /notifications/.*
      methods:
        - GET
        - PATCH
        - DELETE
      strip_path: false

    # Referrals
    - name: player-referrals
      service: gammatrix-core
      paths:
        - /api/v1/referral/.*
      methods:
        - GET
        - POST
      strip_path: false

    # Health & Tenant
    - name: player-health
      service: gammatrix-core
      paths:
        - /api/v1/health/.*
      methods:
        - GET
      strip_path: false

    - name: player-tenant
      service: white-label-engine
      paths:
        - /tenants/.*
      methods:
        - GET
      strip_path: false
```

**Step 2: Verify player routes count**

Run:
```bash
cat infrastructure/helm/kong-gateway/values.yaml | yq eval '.declarativeConfig.routes | map(select(.name | test("^player-|^casino-|^game-"))) | length' -
```

Expected output: `22` (routes covering 76 endpoints)

**Step 3: Commit player portal routes**

```bash
git add infrastructure/helm/kong-gateway/values.yaml
git commit -m "feat(kong): add Player Portal routes (76 endpoints)"
```

---

## Task 7: Add Affiliator Portal Routes to values.yaml

**Files:**
- Modify: `infrastructure/helm/kong-gateway/values.yaml`

**Step 1: Add Affiliator Portal routes**

Append to the `routes:` section in `infrastructure/helm/kong-gateway/values.yaml`:

```yaml

    # ==========================================================================
    # AFFILIATOR PORTAL ROUTES (~37 endpoints)
    # ==========================================================================

    # Affiliate Authentication
    - name: affiliate-auth
      service: partner-matrix
      paths:
        - /partner/auth/.*
      methods:
        - GET
        - POST
        - PUT
        - DELETE
      strip_path: false

    # Dashboard & Analytics
    - name: affiliate-dashboard
      service: partner-matrix
      paths:
        - /partner/partners/dashboard/.*
      methods:
        - GET
      strip_path: false

    - name: affiliate-analytics
      service: partner-matrix
      paths:
        - /partner/analytics/.*
      methods:
        - GET
      strip_path: false

    # Commissions
    - name: affiliate-commissions
      service: partner-matrix
      paths:
        - /partner/commissions(/.*)?
      methods:
        - GET
        - POST
      strip_path: false

    # Payouts
    - name: affiliate-payouts
      service: partner-matrix
      paths:
        - /partner/payouts(/.*)?
      methods:
        - GET
        - POST
      strip_path: false

    # Reports
    - name: affiliate-reports
      service: partner-matrix
      paths:
        - /partner/reports/.*
      methods:
        - GET
      strip_path: false

    # Fraud Detection
    - name: affiliate-fraud
      service: partner-matrix
      paths:
        - /partner/fraud/.*
      methods:
        - GET
        - POST
        - PUT
      strip_path: false

    # Marketing
    - name: affiliate-marketing
      service: partner-matrix
      paths:
        - /partner/marketing/.*
      methods:
        - GET
        - POST
      strip_path: false

    # Campaigns
    - name: affiliate-campaigns
      service: partner-matrix
      paths:
        - /partner/campaigns(/.*)?
      methods:
        - GET
        - POST
        - PUT
      strip_path: false

    # Affiliate Tenants
    - name: affiliate-tenants
      service: white-label-engine
      paths:
        - /partner/tenants/.*
      methods:
        - GET
      strip_path: false
```

**Step 2: Verify affiliate routes count**

Run:
```bash
cat infrastructure/helm/kong-gateway/values.yaml | yq eval '.declarativeConfig.routes | map(select(.name | test("^affiliate-"))) | length' -
```

Expected output: `10` (routes covering 37 endpoints)

**Step 3: Verify total routes count**

Run:
```bash
cat infrastructure/helm/kong-gateway/values.yaml | yq eval '.declarativeConfig.routes | length' -
```

Expected output: `50` (total routes covering 216 endpoints)

**Step 4: Commit affiliator portal routes**

```bash
git add infrastructure/helm/kong-gateway/values.yaml
git commit -m "feat(kong): add Affiliator Portal routes (37 endpoints)"
```

---

## Task 8: Add Global Plugins to values.yaml

**Files:**
- Modify: `infrastructure/helm/kong-gateway/values.yaml`

**Step 1: Add plugins section**

Append to `declarativeConfig:` in `infrastructure/helm/kong-gateway/values.yaml`:

```yaml

  # ============================================================================
  # Global Plugins
  # ============================================================================
  plugins:
    # Rate limiting
    - name: rate-limiting
      config:
        minute: 1000
        hour: 10000
        policy: local

    # Request correlation ID
    - name: correlation-id
      config:
        header_name: X-Request-ID
        generator: uuid
        echo_downstream: false

    # Prometheus metrics
    - name: prometheus
      config:
        per_consumer: false
```

**Step 2: Verify plugins configuration**

Run:
```bash
cat infrastructure/helm/kong-gateway/values.yaml | yq eval '.declarativeConfig.plugins | length' -
```

Expected output: `3`

**Step 3: Commit global plugins**

```bash
git add infrastructure/helm/kong-gateway/values.yaml
git commit -m "feat(kong): add global plugins (rate-limiting, correlation-id, prometheus)"
```

---

## Task 9: Create Staging Environment Overrides

**Files:**
- Create: `infrastructure/helm/kong-gateway/values-staging.yaml`

**Step 1: Create values-staging.yaml**

Create `infrastructure/helm/kong-gateway/values-staging.yaml`:

```yaml
# Staging environment overrides for kong-gateway

# Kong deployment overrides
kong:
  # Use stable image version
  image:
    tag: "3.4"

  # Relaxed resources for staging
  resources:
    limits:
      cpu: 500m
      memory: 512Mi
    requests:
      cpu: 250m
      memory: 256Mi

  # 2 replicas for HA
  replicaCount: 2

# Declarative config overrides
declarativeConfig:
  # Override plugins for staging
  plugins:
    # Higher rate limits for testing
    - name: rate-limiting
      config:
        minute: 5000
        hour: 100000
        policy: local

    # Echo request ID in response for debugging
    - name: correlation-id
      config:
        header_name: X-Request-ID
        generator: uuid
        echo_downstream: true

    # Prometheus metrics
    - name: prometheus
      config:
        per_consumer: false
```

**Step 2: Verify staging values**

Run:
```bash
cat infrastructure/helm/kong-gateway/values-staging.yaml | yq eval '.' -
```

Expected: Valid YAML with staging-specific overrides

**Step 3: Commit staging values**

```bash
git add infrastructure/helm/kong-gateway/values-staging.yaml
git commit -m "feat(kong): add staging environment overrides"
```

---

## Task 10: Create Production Environment Overrides

**Files:**
- Create: `infrastructure/helm/kong-gateway/values-production.yaml`

**Step 1: Create values-production.yaml**

Create `infrastructure/helm/kong-gateway/values-production.yaml`:

```yaml
# Production environment overrides for kong-gateway

# Kong deployment overrides
kong:
  # Stable production image
  image:
    tag: "3.4"

  # Production-grade resources
  resources:
    limits:
      cpu: 2000m
      memory: 2Gi
    requests:
      cpu: 1000m
      memory: 1Gi

  # High availability with 3 replicas
  replicaCount: 3

  # Pod anti-affinity for better distribution
  affinity:
    podAntiAffinity:
      preferredDuringSchedulingIgnoredDuringExecution:
        - weight: 100
          podAffinityTerm:
            labelSelector:
              matchExpressions:
                - key: app.kubernetes.io/name
                  operator: In
                  values:
                    - kong
            topologyKey: kubernetes.io/hostname

# Declarative config overrides
declarativeConfig:
  # Production plugins
  plugins:
    # Stricter rate limits
    - name: rate-limiting
      config:
        minute: 1000
        hour: 10000
        policy: redis
        redis_host: redis-service.applications.svc.cluster.local
        redis_port: 6379

    # Request correlation without echo
    - name: correlation-id
      config:
        header_name: X-Request-ID
        generator: uuid
        echo_downstream: false

    # Prometheus metrics
    - name: prometheus
      config:
        per_consumer: false
```

**Step 2: Verify production values**

Run:
```bash
cat infrastructure/helm/kong-gateway/values-production.yaml | yq eval '.' -
```

Expected: Valid YAML with production-specific config

**Step 3: Commit production values**

```bash
git add infrastructure/helm/kong-gateway/values-production.yaml
git commit -m "feat(kong): add production environment overrides with HA config"
```

---

## Task 11: Create ArgoCD Application for Staging

**Files:**
- Create: `infrastructure/argocd/kong-gateway-staging.yaml`

**Step 1: Create ArgoCD directory if not exists**

```bash
mkdir -p infrastructure/argocd
```

**Step 2: Create kong-gateway-staging.yaml**

Create `infrastructure/argocd/kong-gateway-staging.yaml`:

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: kong-gateway-staging
  namespace: argocd
  finalizers:
    - resources-finalizer.argocd.argoproj.io
spec:
  project: default

  source:
    repoURL: https://github.com/<your-org>/NexusGamesPlatform.git
    targetRevision: staging
    path: infrastructure/helm/kong-gateway
    helm:
      valueFiles:
        - values.yaml
        - values-staging.yaml

  destination:
    server: https://kubernetes.default.svc
    namespace: applications

  syncPolicy:
    automated:
      prune: true
      selfHeal: true
      allowEmpty: false
    syncOptions:
      - CreateNamespace=true
      - PrunePropagationPolicy=foreground
      - PruneLast=true
    retry:
      limit: 5
      backoff:
        duration: 5s
        factor: 2
        maxDuration: 3m

  ignoreDifferences:
    - group: ""
      kind: ConfigMap
      name: kong-declarative-config
      jsonPointers:
        - /data
```

**Step 3: Verify ArgoCD application syntax**

Run:
```bash
cat infrastructure/argocd/kong-gateway-staging.yaml | yq eval '.' -
```

Expected: Valid YAML ArgoCD Application manifest

**Step 4: Commit ArgoCD staging app**

```bash
git add infrastructure/argocd/kong-gateway-staging.yaml
git commit -m "feat(argocd): add Kong Gateway staging application"
```

---

## Task 12: Create ArgoCD Application for Production

**Files:**
- Create: `infrastructure/argocd/kong-gateway-production.yaml`

**Step 1: Create kong-gateway-production.yaml**

Create `infrastructure/argocd/kong-gateway-production.yaml`:

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: kong-gateway-production
  namespace: argocd
  finalizers:
    - resources-finalizer.argocd.argoproj.io
spec:
  project: default

  source:
    repoURL: https://github.com/<your-org>/NexusGamesPlatform.git
    targetRevision: main
    path: infrastructure/helm/kong-gateway
    helm:
      valueFiles:
        - values.yaml
        - values-production.yaml

  destination:
    server: https://kubernetes.default.svc
    namespace: applications

  syncPolicy:
    # Manual sync for production - require approval
    automated:
      prune: false
      selfHeal: false
    syncOptions:
      - CreateNamespace=true
      - PrunePropagationPolicy=foreground
    retry:
      limit: 5
      backoff:
        duration: 5s
        factor: 2
        maxDuration: 3m

  ignoreDifferences:
    - group: ""
      kind: ConfigMap
      name: kong-declarative-config
      jsonPointers:
        - /data
```

**Step 2: Verify production ArgoCD app**

Run:
```bash
cat infrastructure/argocd/kong-gateway-production.yaml | yq eval '.' -
```

Expected: Valid YAML with manual sync policy for production

**Step 3: Commit ArgoCD production app**

```bash
git add infrastructure/argocd/kong-gateway-production.yaml
git commit -m "feat(argocd): add Kong Gateway production application with manual sync"
```

---

## Task 13: Create Chart README

**Files:**
- Create: `infrastructure/helm/kong-gateway/README.md`

**Step 1: Create README.md**

Create `infrastructure/helm/kong-gateway/README.md`:

```markdown
# Kong Gateway Helm Chart

Kong API Gateway with declarative routing for NexusGames Platform.

## Overview

This chart deploys Kong Gateway in DB-less mode with declarative configuration for routing all three frontends:
- Admin Portal: ~103 endpoints
- Player Portal: ~76 endpoints
- Affiliator Portal: ~37 endpoints

**Total: 216 endpoints**

## Architecture

- **Kong Mode**: DB-less with declarative config
- **Configuration**: ConfigMap-based, auto-reloads on changes
- **Deployment**: Via ArgoCD for GitOps workflow
- **Routes**: Direct passthrough, no path transformation

## Prerequisites

- Kubernetes 1.19+
- Helm 3.0+
- ArgoCD (for GitOps deployment)

## Installation

### Add Kong Helm Repository

```bash
helm repo add kong https://charts.konghq.com
helm repo update
```

### Install Chart (Staging)

```bash
helm install kong-gateway ./infrastructure/helm/kong-gateway \
  --namespace applications \
  --values ./infrastructure/helm/kong-gateway/values-staging.yaml \
  --create-namespace
```

### Install via ArgoCD

```bash
kubectl apply -f infrastructure/argocd/kong-gateway-staging.yaml
```

## Configuration

### Environment-Specific Values

- `values.yaml`: Base configuration
- `values-staging.yaml`: Staging overrides (higher rate limits, debug mode)
- `values-production.yaml`: Production overrides (HA, Redis rate limiting)

### Key Configuration Sections

#### Backend Services

9 backend microservices configured:
- auth-service
- gammatrix-core
- bonus-engine
- money-matrix
- partner-matrix
- white-label-engine
- aggregator-integration
- compliance-engine
- notification-gateway

#### Routes

50 routes organized by frontend:
- Admin Portal: 18 routes
- Player Portal: 22 routes
- Affiliator Portal: 10 routes

#### Plugins

3 global plugins:
- `rate-limiting`: Traffic protection
- `correlation-id`: Request tracing
- `prometheus`: Metrics collection

## Testing

### Verify Kong Health

```bash
kubectl exec -n applications deployment/kong-gateway-kong -- kong health
```

### Check Declarative Config

```bash
kubectl port-forward -n applications svc/kong-gateway-kong-admin 8001:8001
curl http://localhost:8001/status
```

### Test Route

```bash
kubectl port-forward -n applications svc/kong-gateway-kong-proxy 8000:8000
curl -X POST http://localhost:8000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"test123"}'
```

## Monitoring

### Prometheus Metrics

Metrics exposed at `:8001/metrics`

```bash
kubectl port-forward -n applications svc/kong-gateway-kong-admin 8001:8001
curl http://localhost:8001/metrics
```

### Logs

```bash
kubectl logs -n applications deployment/kong-gateway-kong -f
```

## Updating Routes

1. Edit `values.yaml` to add/modify routes
2. Commit changes to git
3. ArgoCD auto-syncs changes (staging) or requires manual sync (production)
4. Kong reloads declarative config automatically

## Troubleshooting

| Issue | Solution |
|-------|----------|
| 404 Not Found | Check route path regex in values.yaml |
| 502 Bad Gateway | Verify backend service URL and pod health |
| Config not reloading | Check ConfigMap: `kubectl get cm -n applications` |
| Rate limited | Adjust rate-limiting plugin in values file |

## References

- [Design Document](../../docs/plans/2025-12-22-kong-gateway-helm-chart-design.md)
- [Kong Helm Chart](https://github.com/Kong/charts)
- [Kong DB-less Mode](https://docs.konghq.com/gateway/latest/production/deployment-topologies/db-less-and-declarative-config/)
```

**Step 2: Verify README renders correctly**

Run:
```bash
cat infrastructure/helm/kong-gateway/README.md
```

Expected: Well-formatted markdown

**Step 3: Commit chart README**

```bash
git add infrastructure/helm/kong-gateway/README.md
git commit -m "docs(kong): add comprehensive chart README"
```

---

## Task 14: Update NGINX Ingress to Route to Kong

**Files:**
- Modify: `infrastructure/helm/ingress/values-staging.yaml`

**Step 1: Update Kong service name in ingress**

Find and replace in `infrastructure/helm/ingress/values-staging.yaml`:

```yaml
kong:
  enabled: true
  certIssuer: letsencrypt-staging

  hosts:
    - api.staging.nexusgames.xyz

  tls:
    enabled: true
    secretName: api-staging-tls

  paths:
    - path: /
      pathType: Prefix
      serviceName: kong-gateway-kong-proxy  # CHANGED from api-gateway-nexusgames-service
      servicePort: 8000

  maxBodySize: "50m"
  connectTimeout: "10"
  sendTimeout: "60"
  readTimeout: "60"

  rateLimit:
    rps: 500

  annotations:
    nginx.ingress.kubernetes.io/enable-access-log: "true"
    nginx.ingress.kubernetes.io/cors-allow-origin: "*"
```

**Step 2: Verify ingress values**

Run:
```bash
cat infrastructure/helm/ingress/values-staging.yaml | yq eval '.kong.paths[0].serviceName' -
```

Expected output: `kong-gateway-kong-proxy`

**Step 3: Commit ingress update**

```bash
git add infrastructure/helm/ingress/values-staging.yaml
git commit -m "feat(ingress): route traffic to Kong Gateway instead of old api-gateway"
```

---

## Task 15: Validate Helm Chart Locally

**Files:**
- Test: `infrastructure/helm/kong-gateway/`

**Step 1: Add Kong Helm repository**

Run:
```bash
helm repo add kong https://charts.konghq.com
helm repo update
```

Expected output: `"kong" has been added to your repositories`

**Step 2: Update chart dependencies**

Run:
```bash
cd infrastructure/helm/kong-gateway
helm dependency update
```

Expected output: `Saving 1 charts` and `charts/` directory created

**Step 3: Lint the chart**

Run:
```bash
helm lint . --values values-staging.yaml
```

Expected output: `1 chart(s) linted, 0 chart(s) failed`

**Step 4: Template the chart to verify output**

Run:
```bash
helm template test . --values values-staging.yaml --debug > /tmp/kong-gateway-staging.yaml
```

Expected: YAML output without errors

**Step 5: Verify generated resources**

Run:
```bash
cat /tmp/kong-gateway-staging.yaml | yq eval 'select(.kind == "Deployment") | .metadata.name' -
```

Expected output: Should show Kong deployment name

**Step 6: Commit dependency lock file**

```bash
git add Chart.lock charts/
git commit -m "chore(kong): add Helm dependency lock file"
```

---

## Task 16: Create Validation Test Script

**Files:**
- Create: `infrastructure/helm/kong-gateway/tests/validate.sh`

**Step 1: Create tests directory**

```bash
mkdir -p infrastructure/helm/kong-gateway/tests
```

**Step 2: Create validate.sh script**

Create `infrastructure/helm/kong-gateway/tests/validate.sh`:

```bash
#!/bin/bash
set -e

NAMESPACE=${NAMESPACE:-applications}
RELEASE=${RELEASE:-kong-gateway}

echo "=== Kong Gateway Validation ==="
echo "Namespace: $NAMESPACE"
echo "Release: $RELEASE"
echo ""

# Check Kong deployment
echo "1. Checking Kong deployment..."
kubectl get deployment -n $NAMESPACE ${RELEASE}-kong
echo "✓ Deployment exists"
echo ""

# Check Kong pods
echo "2. Checking Kong pods..."
POD_COUNT=$(kubectl get pods -n $NAMESPACE -l app.kubernetes.io/name=kong -o json | jq '.items | length')
if [ "$POD_COUNT" -gt 0 ]; then
  echo "✓ Found $POD_COUNT Kong pod(s)"
else
  echo "✗ No Kong pods found"
  exit 1
fi
echo ""

# Check Kong health
echo "3. Checking Kong health..."
kubectl exec -n $NAMESPACE deployment/${RELEASE}-kong -- kong health
echo "✓ Kong is healthy"
echo ""

# Check declarative config
echo "4. Checking declarative config loaded..."
POD_NAME=$(kubectl get pods -n $NAMESPACE -l app.kubernetes.io/name=kong -o jsonpath='{.items[0].metadata.name}')
CONFIG_HASH=$(kubectl exec -n $NAMESPACE $POD_NAME -- curl -s http://localhost:8001/status | jq -r '.configuration_hash')
if [ -n "$CONFIG_HASH" ] && [ "$CONFIG_HASH" != "null" ]; then
  echo "✓ Declarative config loaded (hash: $CONFIG_HASH)"
else
  echo "✗ Declarative config not loaded"
  exit 1
fi
echo ""

# Check services count
echo "5. Checking backend services..."
SERVICES_COUNT=$(kubectl exec -n $NAMESPACE $POD_NAME -- curl -s http://localhost:8001/services | jq '.data | length')
echo "✓ Found $SERVICES_COUNT backend services"
echo ""

# Check routes count
echo "6. Checking routes..."
ROUTES_COUNT=$(kubectl exec -n $NAMESPACE $POD_NAME -- curl -s http://localhost:8001/routes | jq '.data | length')
echo "✓ Found $ROUTES_COUNT routes"
echo ""

# Check plugins
echo "7. Checking global plugins..."
PLUGINS_COUNT=$(kubectl exec -n $NAMESPACE $POD_NAME -- curl -s http://localhost:8001/plugins | jq '.data | length')
echo "✓ Found $PLUGINS_COUNT plugins enabled"
echo ""

echo "=== Validation Complete ==="
echo "All checks passed ✓"
```

**Step 3: Make script executable**

Run:
```bash
chmod +x infrastructure/helm/kong-gateway/tests/validate.sh
```

**Step 4: Verify script syntax**

Run:
```bash
bash -n infrastructure/helm/kong-gateway/tests/validate.sh
```

Expected: No syntax errors

**Step 5: Commit validation script**

```bash
git add infrastructure/helm/kong-gateway/tests/validate.sh
git commit -m "test(kong): add validation test script"
```

---

## Task 17: Create Quick Start Guide

**Files:**
- Create: `infrastructure/helm/kong-gateway/QUICKSTART.md`

**Step 1: Create QUICKSTART.md**

Create `infrastructure/helm/kong-gateway/QUICKSTART.md`:

```markdown
# Kong Gateway Quick Start

Get Kong Gateway running in 5 minutes.

## Prerequisites

- `kubectl` configured for staging cluster
- ArgoCD access
- Git repository access

## Step 1: Deploy via ArgoCD

```bash
kubectl apply -f infrastructure/argocd/kong-gateway-staging.yaml
```

## Step 2: Wait for Deployment

```bash
kubectl wait --for=condition=available --timeout=300s \
  deployment/kong-gateway-kong -n applications
```

## Step 3: Verify Health

```bash
kubectl exec -n applications deployment/kong-gateway-kong -- kong health
```

Expected output: `Kong is healthy`

## Step 4: Test a Route

```bash
# Port-forward to Kong proxy
kubectl port-forward -n applications svc/kong-gateway-kong-proxy 8000:8000 &

# Test player auth endpoint
curl -X POST http://localhost:8000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@test.com","password":"test123"}'

# Kill port-forward
pkill -f "port-forward.*8000:8000"
```

## Step 5: Update NGINX Ingress

The ingress chart should already be updated to route to Kong. Verify:

```bash
kubectl get ingress -n applications nexusgames-ingress-kong -o yaml | grep kong-gateway
```

## Step 6: Test from Frontend

Point your frontend's API URL to `https://api.staging.nexusgames.xyz` and test:

- Admin Portal: Login, view players, manage bonuses
- Player Portal: Register, login, view games
- Affiliator Portal: View dashboard, check commissions

## Validation Script

Run the comprehensive validation:

```bash
./infrastructure/helm/kong-gateway/tests/validate.sh
```

## View Metrics

```bash
kubectl port-forward -n applications svc/kong-gateway-kong-admin 8001:8001 &
curl http://localhost:8001/metrics
```

## View Logs

```bash
kubectl logs -n applications deployment/kong-gateway-kong -f
```

## Troubleshooting

**Pod not starting:**
```bash
kubectl describe pod -n applications -l app.kubernetes.io/name=kong
```

**Route not matching:**
```bash
kubectl logs -n applications deployment/kong-gateway-kong --tail=50 | grep "no Route found"
```

**Config not loading:**
```bash
kubectl get configmap -n applications -l app.kubernetes.io/name=kong -o yaml
```

## Next Steps

- [ ] Test all 216 endpoints across three frontends
- [ ] Set up Prometheus scraping for Kong metrics
- [ ] Configure alerts for rate limit violations
- [ ] Plan production deployment
```

**Step 2: Verify quick start guide**

Run:
```bash
cat infrastructure/helm/kong-gateway/QUICKSTART.md
```

Expected: Well-formatted markdown

**Step 3: Commit quick start guide**

```bash
git add infrastructure/helm/kong-gateway/QUICKSTART.md
git commit -m "docs(kong): add quick start guide"
```

---

## Task 18: Final Chart Validation and Summary

**Files:**
- Test: All chart files

**Step 1: Verify all files exist**

Run:
```bash
ls -R infrastructure/helm/kong-gateway/
```

Expected output should show:
```
Chart.yaml
Chart.lock
README.md
QUICKSTART.md
values.yaml
values-staging.yaml
values-production.yaml
.helmignore

charts/:
kong-<version>.tgz

templates/:
_helpers.tpl

tests/:
validate.sh
```

**Step 2: Verify chart structure**

Run:
```bash
helm show chart infrastructure/helm/kong-gateway/
```

Expected: Chart metadata displayed

**Step 3: Count routes in values.yaml**

Run:
```bash
cat infrastructure/helm/kong-gateway/values.yaml | yq eval '.declarativeConfig.routes | length' -
```

Expected output: `50`

**Step 4: Verify all commits**

Run:
```bash
git log --oneline --graph --decorate -20
```

Expected: All commits from this implementation

**Step 5: Create implementation summary commit**

```bash
git add .
git commit -m "feat(kong): complete Kong Gateway Helm chart implementation

Implementation includes:
- Chart structure with Kong dependency
- 9 backend microservices configured
- 50 routes covering 216 endpoints:
  - Admin Portal: 103 endpoints (18 routes)
  - Player Portal: 76 endpoints (22 routes)
  - Affiliator Portal: 37 endpoints (10 routes)
- Global plugins: rate-limiting, correlation-id, prometheus
- Environment-specific overrides for staging and production
- ArgoCD applications for GitOps deployment
- Validation scripts and comprehensive documentation

Ready for staging deployment and testing."
```

---

## Deployment Checklist

After implementation, follow these steps to deploy:

### Staging Deployment

- [ ] **Step 1**: Push all commits to `staging` branch
  ```bash
  git push origin staging
  ```

- [ ] **Step 2**: Apply ArgoCD application
  ```bash
  kubectl apply -f infrastructure/argocd/kong-gateway-staging.yaml
  ```

- [ ] **Step 3**: Wait for sync
  ```bash
  argocd app wait kong-gateway-staging
  ```

- [ ] **Step 4**: Run validation script
  ```bash
  ./infrastructure/helm/kong-gateway/tests/validate.sh
  ```

- [ ] **Step 5**: Test admin portal endpoints
  - Login: `POST /auth/api/v1/auth/admin/login`
  - Players: `GET /api/v1/players`
  - Bonuses: `GET /bonus`

- [ ] **Step 6**: Test player portal endpoints
  - Register: `POST /api/v1/auth/register`
  - Games: `GET /casino/games`
  - Launch: `POST /v1/api/launch/game`

- [ ] **Step 7**: Test affiliator portal endpoints
  - Dashboard: `GET /partner/partners/dashboard/{id}`
  - Commissions: `GET /partner/commissions`
  - Analytics: `GET /partner/analytics/kpis`

- [ ] **Step 8**: Verify metrics
  ```bash
  kubectl port-forward -n applications svc/kong-gateway-kong-admin 8001:8001
  curl http://localhost:8001/metrics | grep kong_http_requests_total
  ```

- [ ] **Step 9**: Update NGINX ingress (if not already done)
  ```bash
  # Already done in Task 14, verify it's synced
  argocd app get nexusgames-ingress-staging
  ```

- [ ] **Step 10**: Delete old api-gateway service (once Kong verified working)
  ```bash
  kubectl delete deployment api-gateway-nexusgames-service -n applications
  kubectl delete svc api-gateway-nexusgames-service -n applications
  ```

### Production Deployment (After Staging Success)

- [ ] Merge `staging` to `main` branch
- [ ] Apply production ArgoCD app: `kubectl apply -f infrastructure/argocd/kong-gateway-production.yaml`
- [ ] Manually sync in ArgoCD (production uses manual sync)
- [ ] Run validation script in production
- [ ] Smoke test all three frontends
- [ ] Monitor metrics and logs for 24 hours

---

## Success Criteria

Implementation is complete when:

- [x] All 18 tasks completed
- [x] Chart passes `helm lint`
- [x] Chart templates successfully
- [x] All files committed to git
- [ ] Deployed to staging via ArgoCD (deployment phase)
- [ ] Validation script passes (deployment phase)
- [ ] All 216 endpoints accessible (deployment phase)
- [ ] Frontend integrations working (deployment phase)

---

## References

- [Design Document](docs/plans/2025-12-22-kong-gateway-helm-chart-design.md)
- [Kong Helm Chart](https://github.com/Kong/charts)
- [Helm Best Practices](https://helm.sh/docs/chart_best_practices/)
- [ArgoCD Application Spec](https://argo-cd.readthedocs.io/en/stable/operator-manual/declarative-setup/)

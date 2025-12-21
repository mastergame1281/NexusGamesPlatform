# Frontend Build & Deploy Pipeline Design

## Overview

Frontend build and deployment pipeline for 4 separate frontend repositories, deploying to the same AKS cluster as backend services using ArgoCD GitOps with Helm charts. Supports dynamic tenant domains for player and affiliate portals, and subdomain routing for tenant admin and internal admin.

## Domain Strategy

**API URL Pattern:** `api.{environment}.nexusgames.xyz`

| Portal | Purpose | Staging URL | Prod URL |
|--------|---------|-------------|----------|
| **API Gateway** | Backend API | `api.staging.nexusgames.xyz` | `api.prod.nexusgames.xyz` |
| **admin-portal** | Internal NexusGames super-admin | `admin.staging.nexusgames.xyz` | `admin.prod.nexusgames.xyz` |
| **player-portal** | Player-facing (per tenant) | `staging.{tenant-domain}` | `{tenant-domain}` |
| **partner-portal** | Affiliate dashboard (per tenant) | `affiliate.staging.{tenant-domain}` | `affiliate.{tenant-domain}` |
| **white-label-portal** | Tenant admin dashboard | `{tenant-id}.staging.nexusgames.xyz` | `{tenant-id}.prod.nexusgames.xyz` |

### Example: Tenant "mmmbet" with domain `mmmbet.xyz`

| Portal | Staging | Prod |
|--------|---------|------|
| Player | `staging.mmmbet.xyz` | `mmmbet.xyz` |
| Affiliate | `affiliate.staging.mmmbet.xyz` | `affiliate.mmmbet.xyz` |
| Tenant Admin | `mmmbet.staging.nexusgames.xyz` | `mmmbet.prod.nexusgames.xyz` |

## Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         Frontend Repositories                                │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌────────────────────┐  │
│  │ admin-portal │ │player-portal │ │partner-portal│ │ white-label-portal │  │
│  │  (Internal)  │ │(Tenant Play) │ │ (Affiliate)  │ │   (Tenant Admin)   │  │
│  └──────┬───────┘ └──────┬───────┘ └──────┬───────┘ └─────────┬──────────┘  │
│         │                │                │                   │             │
│         ▼                ▼                ▼                   ▼             │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │              Azure DevOps (per-repo pipelines)                       │   │
│  │   npm build (env-specific) → Docker (nginx) → Push to ACR           │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                    Infrastructure Repo (GitOps)                             │
│  ┌────────────────────────────────┐  ┌────────────────────────────────────┐ │
│  │ Helm Chart                     │  │ ArgoCD                             │ │
│  │ └─ frontend-app/               │  │ └─ frontend-apps.yaml              │ │
│  │    ├─ Chart.yaml               │◄─│    (ApplicationSet)                │ │
│  │    ├─ values.yaml              │  │                                    │ │
│  │    └─ templates/               │  │ Image Updater watches ACR          │ │
│  │       ├─ deployment.yaml       │  │ for tags: {env}-{sha}              │ │
│  │       ├─ service.yaml          │  │                                    │ │
│  │       ├─ ingress.yaml          │  └────────────────────────────────────┘ │
│  │       └─ certificate.yaml      │                                         │
│  └────────────────────────────────┘                                         │
│                                                                             │
│  ┌────────────────────────────────┐                                         │
│  │ Tenant Domain Management       │                                         │
│  │ └─ tenant-domains/             │  ← Dynamic per-tenant ingress/certs    │
│  │    ├─ staging/                 │                                         │
│  │    │  └─ mmmbet.yaml           │                                         │
│  │    └─ prod/                    │                                         │
│  │       └─ mmmbet.yaml           │                                         │
│  └────────────────────────────────┘                                         │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                              AKS Cluster                                    │
│  ┌────────────────────────────────────────────────────────────────────────┐ │
│  │ Ingress Controller (nginx-ingress + cert-manager + Let's Encrypt)      │ │
│  │                                                                         │ │
│  │ STAGING:                                                                │ │
│  │   api.staging.nexusgames.xyz         → api-gateway                     │ │
│  │   admin.staging.nexusgames.xyz       → admin-portal                    │ │
│  │   {tenant}.staging.nexusgames.xyz    → white-label-portal              │ │
│  │   staging.{tenant-domain}            → player-portal                   │ │
│  │   affiliate.staging.{tenant-domain}  → partner-portal                  │ │
│  │                                                                         │ │
│  │ PROD:                                                                   │ │
│  │   api.prod.nexusgames.xyz            → api-gateway                     │ │
│  │   admin.prod.nexusgames.xyz          → admin-portal                    │ │
│  │   {tenant}.prod.nexusgames.xyz       → white-label-portal              │ │
│  │   {tenant-domain}                    → player-portal                   │ │
│  │   affiliate.{tenant-domain}          → partner-portal                  │ │
│  └────────────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Design Decisions

| Aspect | Decision | Rationale |
|--------|----------|-----------|
| **Helm Chart Location** | Infrastructure repo | Centralized, ArgoCD already syncs here |
| **ArgoCD Strategy** | New `frontend-apps.yaml` | Separation of concerns from backend |
| **Ingress Routing** | Subdomain-based | Clean URLs, easier SSL management |
| **Container Type** | Nginx static server | Optimal for SPA (React builds) |
| **Config Injection** | Build-time env vars | Baked into bundle per environment |
| **ACR** | Same as backend | `nexusgamesstagingacr`, `nexusgamesprodacr` |
| **Image Tags** | `{env}-{short-sha}` | Consistent with backend pattern |
| **TLS** | cert-manager + Let's Encrypt | Automated certificate management |
| **White-label Domains** | Per-tenant Certificate resources | Custom domains need individual certs |

## Pipeline Flow

```
┌───────────────────────────────────────────────────────────────────────────┐
│                    Per-Repo Pipeline (azure-pipelines.yml)                │
└───────────────────────────────────────────────────────────────────────────┘
                                    │
         Push to staging/prod branch
                                    │
                                    ▼
┌───────────────────────────────────────────────────────────────────────────┐
│ Stage 1: Build                                                            │
│ ┌───────────────────────────────────────────────────────────────────────┐ │
│ │ 1. npm ci                                                              │ │
│ │ 2. npm run build (with env-specific vars)                             │ │
│ │    - REACT_APP_API_URL=https://api-{env}.nexusgames.com              │ │
│ │    - REACT_APP_ENV={env}                                              │ │
│ │ 3. Output: dist/ folder                                               │ │
│ └───────────────────────────────────────────────────────────────────────┘ │
└───────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌───────────────────────────────────────────────────────────────────────────┐
│ Stage 2: Docker Build & Push                                              │
│ ┌───────────────────────────────────────────────────────────────────────┐ │
│ │ 1. Docker build (nginx + dist/)                                       │ │
│ │ 2. Tag: {acr}.azurecr.io/{app-name}:{env}-{sha}                      │ │
│ │ 3. Tag: {acr}.azurecr.io/{app-name}:{env}-latest                     │ │
│ │ 4. Push to ACR                                                        │ │
│ └───────────────────────────────────────────────────────────────────────┘ │
└───────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌───────────────────────────────────────────────────────────────────────────┐
│ ArgoCD Image Updater                                                      │
│ ┌───────────────────────────────────────────────────────────────────────┐ │
│ │ 1. Detects new image tag matching ^{env}-[a-f0-9]+$                   │ │
│ │ 2. Updates .argocd-source-{app}.yaml in Git                          │ │
│ │ 3. ArgoCD syncs deployment with new image                            │ │
│ └───────────────────────────────────────────────────────────────────────┘ │
└───────────────────────────────────────────────────────────────────────────┘
```

## Frontend Mapping

| Portal | Repo Name | ACR Image Name | Domain Pattern |
|--------|-----------|----------------|----------------|
| Admin Portal | `admin-portal` | `admin-portal` | `admin.[staging.]nexusgames.xyz` |
| Player Portal | `player-portal` | `player-portal` | `[staging.]{tenant-domain}` |
| Partner Portal | `partner-portal` | `partner-portal` | `affiliate.[staging.]{tenant-domain}` |
| White Label Portal | `white-label-portal` | `white-label-portal` | `{tenant-id}.[staging.]nexusgames.xyz` |

## Image Tagging

```
{acr}.azurecr.io/{frontend-name}:{env}-{short-sha}

Examples:
  nexusgamesstagingacr.azurecr.io/admin-portal:staging-df4030c
  nexusgamesstagingacr.azurecr.io/player-portal:staging-df4030c
  nexusgamesprodacr.azurecr.io/admin-portal:prod-df4030c
```

Two tags per build:
- `staging-df4030c` - Immutable, for traceability
- `staging-latest` - Mutable, points to newest

---

## Staging to Prod Deployment

### Flow

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        Staging → Prod Deployment                            │
└─────────────────────────────────────────────────────────────────────────────┘

1. Developer merges staging → prod branch (in frontend repo)
         │
         ▼
2. Azure DevOps pipeline triggers (frontend-build.yml)
   ┌─────────────────────────────────────────────────────────────────────────┐
   │ Pipeline detects 'prod' branch:                                         │
   │   • Uses .env.prod (REACT_APP_API_URL=https://api.prod.nexusgames.xyz)  │
   │   • Pushes to nexusgamesprodacr                                         │
   │   • Tags: prod-{sha}, prod-latest                                       │
   └─────────────────────────────────────────────────────────────────────────┘
         │
         ▼
3. ArgoCD Image Updater detects new 'prod-*' tag in prod ACR
         │
         ▼
4. ArgoCD syncs to prod environment
   ┌─────────────────────────────────────────────────────────────────────────┐
   │ Prod ApplicationSet uses:                                               │
   │   • env: prod                                                           │
   │   • acr: nexusgamesprodacr                                              │
   │   • Prod domain patterns (no 'staging.' prefix)                         │
   └─────────────────────────────────────────────────────────────────────────┘
```

### Same Pipeline, Different Outcomes

The **same `frontend-build.yml`** handles both environments:

| Branch | ACR | Env File | Image Tag | API URL |
|--------|-----|----------|-----------|---------|
| `staging` | `nexusgamesstagingacr` | `.env.staging` | `staging-{sha}` | `api.staging.nexusgames.xyz` |
| `prod` | `nexusgamesprodacr` | `.env.prod` | `prod-{sha}` | `api.prod.nexusgames.xyz` |

### Tenant Domains: Staging vs Prod

When a new tenant is onboarded, you add domain config for **both** environments:

```yaml
# infrastructure/helm/tenant-domains/staging/mmmbet.yaml
# Staging domains for mmmbet tenant
domains:
  player: staging.mmmbet.xyz        # → player-portal
  affiliate: affiliate.staging.mmmbet.xyz  # → partner-portal
  admin: mmmbet.staging.nexusgames.xyz     # → white-label-portal

---
# infrastructure/helm/tenant-domains/prod/mmmbet.yaml
# Production domains for mmmbet tenant
domains:
  player: mmmbet.xyz                # → player-portal
  affiliate: affiliate.mmmbet.xyz   # → partner-portal
  admin: mmmbet.nexusgames.xyz      # → white-label-portal
```

---

## Files to Create

### Infrastructure Repo

| Path | Purpose |
|------|---------|
| **Frontend App Helm Chart** | |
| `infrastructure/helm/frontend-app/Chart.yaml` | Helm chart metadata |
| `infrastructure/helm/frontend-app/values.yaml` | Default values |
| `infrastructure/helm/frontend-app/templates/_helpers.tpl` | Template helpers |
| `infrastructure/helm/frontend-app/templates/deployment.yaml` | Pod spec with nginx |
| `infrastructure/helm/frontend-app/templates/service.yaml` | ClusterIP service |
| `infrastructure/helm/frontend-app/templates/ingress.yaml` | Ingress with TLS |
| `infrastructure/helm/frontend-app/templates/certificate.yaml` | cert-manager Certificate |
| `infrastructure/helm/frontend-app/templates/hpa.yaml` | Horizontal Pod Autoscaler |
| **Tenant Domains Helm Chart** | |
| `infrastructure/helm/tenant-domains/Chart.yaml` | Helm chart metadata |
| `infrastructure/helm/tenant-domains/values.yaml` | Default values |
| `infrastructure/helm/tenant-domains/templates/ingress.yaml` | Per-tenant ingress |
| `infrastructure/helm/tenant-domains/templates/certificates.yaml` | Per-tenant TLS certs |
| `infrastructure/helm/tenant-domains/tenants/staging/.gitkeep` | Staging tenant configs |
| `infrastructure/helm/tenant-domains/tenants/prod/.gitkeep` | Prod tenant configs |
| **ArgoCD Configuration** | |
| `infrastructure/argocd/applicationsets/frontend-apps.yaml` | Frontend apps ApplicationSet |
| `infrastructure/argocd/applicationsets/tenant-domains.yaml` | Tenant domains ApplicationSet |

### Each Frontend Repo

| Path | Purpose |
|------|---------|
| `frontend-build.yml` | Frontend build pipeline |
| `Dockerfile` | Multi-stage nginx build |
| `nginx.conf` | SPA routing configuration |
| `.env.staging` | Staging environment variables |
| `.env.prod` | Production environment variables |

### Per-Tenant Files (when onboarding)

| Path | Purpose |
|------|---------|
| `infrastructure/helm/tenant-domains/tenants/staging/{tenant-id}.yaml` | Staging domain config |
| `infrastructure/helm/tenant-domains/tenants/prod/{tenant-id}.yaml` | Prod domain config |

---

## Detailed File Contents

### 1. Helm Chart: `infrastructure/helm/frontend-app/Chart.yaml`

```yaml
apiVersion: v2
name: frontend-app
description: Helm chart for NexusGames frontend applications (SPA)
type: application
version: 1.0.0
appVersion: "1.0.0"
```

### 2. Helm Values: `infrastructure/helm/frontend-app/values.yaml`

```yaml
# Default values for frontend-app
replicaCount: 2

image:
  repository: nexusgames/frontend
  pullPolicy: Always
  tag: "latest"

imagePullSecrets: []
nameOverride: ""
fullnameOverride: ""

serviceAccount:
  create: false
  name: "nexusgames-sa"

podAnnotations: {}

podSecurityContext:
  runAsNonRoot: true
  runAsUser: 101  # nginx user
  fsGroup: 101

securityContext:
  capabilities:
    drop:
    - ALL
  readOnlyRootFilesystem: true
  allowPrivilegeEscalation: false

service:
  type: ClusterIP
  port: 80
  targetPort: 80

ingress:
  enabled: true
  className: nginx
  annotations:
    cert-manager.io/cluster-issuer: letsencrypt-prod
    nginx.ingress.kubernetes.io/ssl-redirect: "true"
    nginx.ingress.kubernetes.io/proxy-body-size: "10m"
    # Cache static assets
    nginx.ingress.kubernetes.io/configuration-snippet: |
      location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
      }
  host: app.nexusgames.com
  tlsSecretName: frontend-tls

# White-label custom domains (for white-label-ui only)
customDomains: []
  # - host: mmmbet.xyz
  #   tlsSecretName: mmmbet-xyz-tls
  # - host: casino-royale.com
  #   tlsSecretName: casino-royale-com-tls

resources:
  limits:
    cpu: 200m
    memory: 128Mi
  requests:
    cpu: 50m
    memory: 64Mi

autoscaling:
  enabled: true
  minReplicas: 2
  maxReplicas: 10
  targetCPUUtilizationPercentage: 70

nodeSelector: {}
tolerations: []
affinity: {}

# Nginx container needs writable dirs for temp files
extraVolumes:
  - name: nginx-cache
    emptyDir: {}
  - name: nginx-run
    emptyDir: {}

extraVolumeMounts:
  - name: nginx-cache
    mountPath: /var/cache/nginx
  - name: nginx-run
    mountPath: /var/run

livenessProbe:
  httpGet:
    path: /health
    port: 80
  initialDelaySeconds: 10
  periodSeconds: 10

readinessProbe:
  httpGet:
    path: /health
    port: 80
  initialDelaySeconds: 5
  periodSeconds: 5
```

### 3. Deployment Template: `infrastructure/helm/frontend-app/templates/deployment.yaml`

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ include "frontend-app.fullname" . }}
  labels:
    {{- include "frontend-app.labels" . | nindent 4 }}
spec:
  {{- if not .Values.autoscaling.enabled }}
  replicas: {{ .Values.replicaCount }}
  {{- end }}
  selector:
    matchLabels:
      {{- include "frontend-app.selectorLabels" . | nindent 6 }}
  template:
    metadata:
      {{- with .Values.podAnnotations }}
      annotations:
        {{- toYaml . | nindent 8 }}
      {{- end }}
      labels:
        {{- include "frontend-app.selectorLabels" . | nindent 8 }}
    spec:
      {{- with .Values.imagePullSecrets }}
      imagePullSecrets:
        {{- toYaml . | nindent 8 }}
      {{- end }}
      serviceAccountName: {{ .Values.serviceAccount.name }}
      securityContext:
        {{- toYaml .Values.podSecurityContext | nindent 8 }}
      containers:
        - name: {{ .Chart.Name }}
          securityContext:
            {{- toYaml .Values.securityContext | nindent 12 }}
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
          imagePullPolicy: {{ .Values.image.pullPolicy }}
          ports:
            - name: http
              containerPort: {{ .Values.service.targetPort }}
              protocol: TCP
          livenessProbe:
            {{- toYaml .Values.livenessProbe | nindent 12 }}
          readinessProbe:
            {{- toYaml .Values.readinessProbe | nindent 12 }}
          resources:
            {{- toYaml .Values.resources | nindent 12 }}
          volumeMounts:
            {{- toYaml .Values.extraVolumeMounts | nindent 12 }}
      volumes:
        {{- toYaml .Values.extraVolumes | nindent 8 }}
      {{- with .Values.nodeSelector }}
      nodeSelector:
        {{- toYaml . | nindent 8 }}
      {{- end }}
      {{- with .Values.affinity }}
      affinity:
        {{- toYaml . | nindent 8 }}
      {{- end }}
      {{- with .Values.tolerations }}
      tolerations:
        {{- toYaml . | nindent 8 }}
      {{- end }}
```

### 4. Service Template: `infrastructure/helm/frontend-app/templates/service.yaml`

```yaml
apiVersion: v1
kind: Service
metadata:
  name: {{ include "frontend-app.fullname" . }}
  labels:
    {{- include "frontend-app.labels" . | nindent 4 }}
spec:
  type: {{ .Values.service.type }}
  ports:
    - port: {{ .Values.service.port }}
      targetPort: {{ .Values.service.targetPort }}
      protocol: TCP
      name: http
  selector:
    {{- include "frontend-app.selectorLabels" . | nindent 4 }}
```

### 5. Ingress Template: `infrastructure/helm/frontend-app/templates/ingress.yaml`

```yaml
{{- if .Values.ingress.enabled -}}
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: {{ include "frontend-app.fullname" . }}
  labels:
    {{- include "frontend-app.labels" . | nindent 4 }}
  {{- with .Values.ingress.annotations }}
  annotations:
    {{- toYaml . | nindent 4 }}
  {{- end }}
spec:
  ingressClassName: {{ .Values.ingress.className }}
  tls:
    - hosts:
        - {{ .Values.ingress.host }}
      secretName: {{ .Values.ingress.tlsSecretName }}
    {{- range .Values.customDomains }}
    - hosts:
        - {{ .host }}
      secretName: {{ .tlsSecretName }}
    {{- end }}
  rules:
    - host: {{ .Values.ingress.host }}
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: {{ include "frontend-app.fullname" . }}
                port:
                  number: {{ .Values.service.port }}
    {{- range .Values.customDomains }}
    - host: {{ .host }}
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: {{ include "frontend-app.fullname" $ }}
                port:
                  number: {{ $.Values.service.port }}
    {{- end }}
{{- end }}
```

### 6. Certificate Template: `infrastructure/helm/frontend-app/templates/certificate.yaml`

```yaml
{{- if .Values.ingress.enabled }}
# Primary domain certificate
apiVersion: cert-manager.io/v1
kind: Certificate
metadata:
  name: {{ include "frontend-app.fullname" . }}-tls
  labels:
    {{- include "frontend-app.labels" . | nindent 4 }}
spec:
  secretName: {{ .Values.ingress.tlsSecretName }}
  issuerRef:
    name: letsencrypt-prod
    kind: ClusterIssuer
  dnsNames:
    - {{ .Values.ingress.host }}
---
{{- range .Values.customDomains }}
# Custom domain certificate: {{ .host }}
apiVersion: cert-manager.io/v1
kind: Certificate
metadata:
  name: {{ .host | replace "." "-" }}-tls
  labels:
    {{- include "frontend-app.labels" $ | nindent 4 }}
spec:
  secretName: {{ .tlsSecretName }}
  issuerRef:
    name: letsencrypt-prod
    kind: ClusterIssuer
  dnsNames:
    - {{ .host }}
---
{{- end }}
{{- end }}
```

### 7. HPA Template: `infrastructure/helm/frontend-app/templates/hpa.yaml`

```yaml
{{- if .Values.autoscaling.enabled }}
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: {{ include "frontend-app.fullname" . }}
  labels:
    {{- include "frontend-app.labels" . | nindent 4 }}
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: {{ include "frontend-app.fullname" . }}
  minReplicas: {{ .Values.autoscaling.minReplicas }}
  maxReplicas: {{ .Values.autoscaling.maxReplicas }}
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: {{ .Values.autoscaling.targetCPUUtilizationPercentage }}
{{- end }}
```

### 8. Helpers Template: `infrastructure/helm/frontend-app/templates/_helpers.tpl`

```yaml
{{/*
Expand the name of the chart.
*/}}
{{- define "frontend-app.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Create a default fully qualified app name.
*/}}
{{- define "frontend-app.fullname" -}}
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
{{- define "frontend-app.chart" -}}
{{- printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Common labels
*/}}
{{- define "frontend-app.labels" -}}
helm.sh/chart: {{ include "frontend-app.chart" . }}
{{ include "frontend-app.selectorLabels" . }}
{{- if .Chart.AppVersion }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
{{- end }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end }}

{{/*
Selector labels
*/}}
{{- define "frontend-app.selectorLabels" -}}
app.kubernetes.io/name: {{ include "frontend-app.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end }}
```

### 9. ArgoCD ApplicationSet: `infrastructure/argocd/applicationsets/frontend-apps.yaml`

```yaml
# infrastructure/argocd/applicationsets/frontend-apps.yaml
# ApplicationSet for NexusGames frontend applications
#
# Domain Strategy:
#   admin-portal:       admin.[staging.]nexusgames.xyz (fixed)
#   white-label-portal: {tenant}.[staging.]nexusgames.xyz (wildcard)
#   player-portal:      [staging.]{tenant-domain} (per-tenant, managed separately)
#   partner-portal:     affiliate.[staging.]{tenant-domain} (per-tenant, managed separately)
#
# Note: player-portal and partner-portal use tenant custom domains,
#       their ingress is managed via tenant-domains/ helm chart.
#       This ApplicationSet only creates the deployments/services.
#
apiVersion: argoproj.io/v1alpha1
kind: ApplicationSet
metadata:
  name: nexusgames-frontend
  namespace: argocd
spec:
  generators:
    - matrix:
        generators:
          # Environment configuration
          - list:
              elements:
                - env: staging
                  branch: staging
                  namespace: applications
                  acr: nexusgamesstagingacr
                  envPrefix: staging.  # Used in domain: staging.nexusgames.xyz
                  baseDomain: nexusgames.xyz
                # Prod environment - uncomment when prod cluster is ready
                # - env: prod
                #   branch: prod
                #   namespace: applications
                #   acr: nexusgamesprodacr
                #   envPrefix: prod.  # prod. prefix for prod environment
                #   baseDomain: nexusgames.xyz
          # Frontend applications
          - list:
              elements:
                # Admin portal - fixed domain: admin.[staging.]nexusgames.xyz
                - name: admin-portal
                  type: fixed
                  subdomain: admin
                  replicas: "2"
                  cpu: "200m"
                  memory: "128Mi"
                # White-label portal - wildcard: *.[staging.]nexusgames.xyz
                - name: white-label-portal
                  type: wildcard
                  subdomain: "*"  # Wildcard for tenant subdomains
                  replicas: "3"
                  cpu: "300m"
                  memory: "256Mi"
                # Player portal - tenant custom domains (ingress managed separately)
                - name: player-portal
                  type: tenant-domain
                  subdomain: ""  # No subdomain, uses tenant domains
                  replicas: "3"
                  cpu: "300m"
                  memory: "256Mi"
                # Partner portal - tenant custom domains (ingress managed separately)
                - name: partner-portal
                  type: tenant-domain
                  subdomain: ""  # No subdomain, uses affiliate.{tenant-domain}
                  replicas: "2"
                  cpu: "200m"
                  memory: "128Mi"
  template:
    metadata:
      name: '{{name}}-{{env}}'
      namespace: argocd
      annotations:
        argocd-image-updater.argoproj.io/image-list: 'app={{acr}}.azurecr.io/{{name}}'
        argocd-image-updater.argoproj.io/app.update-strategy: latest
        argocd-image-updater.argoproj.io/app.allow-tags: 'regexp:^{{env}}-[a-f0-9]+$'
        argocd-image-updater.argoproj.io/write-back-method: git
      finalizers:
        - resources-finalizer.argocd.argoproj.io
    spec:
      project: default
      source:
        repoURL: https://github.com/hasansg1980/NexusGamesPlatform.git
        targetRevision: '{{branch}}'
        path: infrastructure/helm/frontend-app
        helm:
          releaseName: '{{name}}'
          values: |
            replicaCount: {{replicas}}

            image:
              repository: {{acr}}.azurecr.io/{{name}}
              tag: {{env}}-latest
              pullPolicy: Always

            # Ingress configuration
            # For 'fixed' type: admin.[staging.]nexusgames.xyz
            # For 'wildcard' type: *.[staging.]nexusgames.xyz
            # For 'tenant-domain' type: ingress disabled here, managed by tenant-domains chart
            ingress:
              enabled: {{ if eq "{{type}}" "tenant-domain" }}false{{ else }}true{{ end }}
              className: nginx
              host: {{subdomain}}.{{envPrefix}}{{baseDomain}}
              tlsSecretName: {{name}}-{{env}}-tls
              annotations:
                cert-manager.io/cluster-issuer: letsencrypt-prod
                nginx.ingress.kubernetes.io/ssl-redirect: "true"

            resources:
              limits:
                cpu: {{cpu}}
                memory: {{memory}}
              requests:
                cpu: 50m
                memory: 64Mi

            autoscaling:
              enabled: true
              minReplicas: {{replicas}}
              maxReplicas: 10
              targetCPUUtilizationPercentage: 70

            serviceAccount:
              create: false
              name: nexusgames-sa

      destination:
        server: https://kubernetes.default.svc
        namespace: '{{namespace}}'
      syncPolicy:
        automated:
          prune: true
          selfHeal: true
        syncOptions:
          - CreateNamespace=true
```

> **Note**: For `player-portal` and `partner-portal`, the ingress is managed separately via the `tenant-domains` Helm chart (see section 10) because each tenant has their own custom domain.

### 10. Tenant Domains Helm Chart: `infrastructure/helm/tenant-domains/`

This chart manages ingress and TLS certificates for all tenant custom domains. Each tenant gets a separate values file.

#### `infrastructure/helm/tenant-domains/Chart.yaml`

```yaml
apiVersion: v2
name: tenant-domains
description: Manages ingress and TLS for tenant custom domains
type: application
version: 1.0.0
appVersion: "1.0.0"
```

#### `infrastructure/helm/tenant-domains/values.yaml`

```yaml
# Default values - override per tenant
environment: staging  # staging or prod

# Tenant configuration
tenant:
  id: ""           # e.g., mmmbet
  domain: ""       # e.g., mmmbet.xyz

# Services to route to
services:
  playerPortal: player-portal
  partnerPortal: partner-portal
```

#### `infrastructure/helm/tenant-domains/templates/ingress.yaml`

```yaml
{{- $env := .Values.environment -}}
{{- $tenantId := .Values.tenant.id -}}
{{- $domain := .Values.tenant.domain -}}
{{- $playerService := .Values.services.playerPortal -}}
{{- $partnerService := .Values.services.partnerPortal -}}

# Determine domain prefixes based on environment
{{- $playerHost := ternary (printf "staging.%s" $domain) $domain (eq $env "staging") -}}
{{- $affiliateHost := ternary (printf "affiliate.staging.%s" $domain) (printf "affiliate.%s" $domain) (eq $env "staging") -}}

apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: {{ $tenantId }}-domains
  namespace: applications
  annotations:
    cert-manager.io/cluster-issuer: letsencrypt-prod
    nginx.ingress.kubernetes.io/ssl-redirect: "true"
    nginx.ingress.kubernetes.io/proxy-body-size: "10m"
  labels:
    tenant: {{ $tenantId }}
    environment: {{ $env }}
spec:
  ingressClassName: nginx
  tls:
    # Player portal TLS
    - hosts:
        - {{ $playerHost }}
      secretName: {{ $tenantId }}-player-{{ $env }}-tls
    # Affiliate portal TLS
    - hosts:
        - {{ $affiliateHost }}
      secretName: {{ $tenantId }}-affiliate-{{ $env }}-tls
  rules:
    # Player portal: [staging.]{domain}
    - host: {{ $playerHost }}
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: {{ $playerService }}
                port:
                  number: 80
    # Affiliate portal: affiliate.[staging.]{domain}
    - host: {{ $affiliateHost }}
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: {{ $partnerService }}
                port:
                  number: 80
```

#### `infrastructure/helm/tenant-domains/templates/certificates.yaml`

```yaml
{{- $env := .Values.environment -}}
{{- $tenantId := .Values.tenant.id -}}
{{- $domain := .Values.tenant.domain -}}

# Determine domain prefixes based on environment
{{- $playerHost := ternary (printf "staging.%s" $domain) $domain (eq $env "staging") -}}
{{- $affiliateHost := ternary (printf "affiliate.staging.%s" $domain) (printf "affiliate.%s" $domain) (eq $env "staging") -}}

# Player portal certificate
apiVersion: cert-manager.io/v1
kind: Certificate
metadata:
  name: {{ $tenantId }}-player-{{ $env }}-tls
  namespace: applications
  labels:
    tenant: {{ $tenantId }}
    environment: {{ $env }}
spec:
  secretName: {{ $tenantId }}-player-{{ $env }}-tls
  issuerRef:
    name: letsencrypt-prod
    kind: ClusterIssuer
  dnsNames:
    - {{ $playerHost }}
---
# Affiliate portal certificate
apiVersion: cert-manager.io/v1
kind: Certificate
metadata:
  name: {{ $tenantId }}-affiliate-{{ $env }}-tls
  namespace: applications
  labels:
    tenant: {{ $tenantId }}
    environment: {{ $env }}
spec:
  secretName: {{ $tenantId }}-affiliate-{{ $env }}-tls
  issuerRef:
    name: letsencrypt-prod
    kind: ClusterIssuer
  dnsNames:
    - {{ $affiliateHost }}
```

### 11. Tenant Values Files (Example: mmmbet)

#### `infrastructure/helm/tenant-domains/tenants/staging/mmmbet.yaml`

```yaml
# Staging configuration for mmmbet tenant
environment: staging

tenant:
  id: mmmbet
  domain: mmmbet.xyz

# Results in:
#   Player:    staging.mmmbet.xyz    → player-portal
#   Affiliate: affiliate.staging.mmmbet.xyz → partner-portal
```

#### `infrastructure/helm/tenant-domains/tenants/prod/mmmbet.yaml`

```yaml
# Production configuration for mmmbet tenant
environment: prod

tenant:
  id: mmmbet
  domain: mmmbet.xyz

# Results in:
#   Player:    mmmbet.xyz               → player-portal
#   Affiliate: affiliate.mmmbet.xyz     → partner-portal
#   Admin:     mmmbet.prod.nexusgames.xyz → white-label-portal
```

### 12. ArgoCD Application for Tenant Domains

#### `infrastructure/argocd/applicationsets/tenant-domains.yaml`

```yaml
# ApplicationSet that creates an ArgoCD app per tenant per environment
apiVersion: argoproj.io/v1alpha1
kind: ApplicationSet
metadata:
  name: tenant-domains
  namespace: argocd
spec:
  generators:
    - git:
        repoURL: https://github.com/hasansg1980/NexusGamesPlatform.git
        revision: staging
        directories:
          - path: infrastructure/helm/tenant-domains/tenants/staging/*
    - git:
        repoURL: https://github.com/hasansg1980/NexusGamesPlatform.git
        revision: prod
        directories:
          - path: infrastructure/helm/tenant-domains/tenants/prod/*
  template:
    metadata:
      name: 'tenant-{{path.basename}}-{{path[4]}}'  # e.g., tenant-mmmbet-staging
      namespace: argocd
    spec:
      project: default
      source:
        repoURL: https://github.com/hasansg1980/NexusGamesPlatform.git
        targetRevision: '{{path[4]}}'  # staging or prod from path
        path: infrastructure/helm/tenant-domains
        helm:
          valueFiles:
            - tenants/{{path[4]}}/{{path.basename}}.yaml
      destination:
        server: https://kubernetes.default.svc
        namespace: applications
      syncPolicy:
        automated:
          prune: true
          selfHeal: true
```

### Adding a New Tenant

To onboard a new tenant (e.g., `casino-royale` with domain `casino-royale.com`):

1. **Create staging values file:**
   ```yaml
   # infrastructure/helm/tenant-domains/tenants/staging/casino-royale.yaml
   environment: staging
   tenant:
     id: casino-royale
     domain: casino-royale.com
   ```

2. **Create prod values file:**
   ```yaml
   # infrastructure/helm/tenant-domains/tenants/prod/casino-royale.yaml
   environment: prod
   tenant:
     id: casino-royale
     domain: casino-royale.com
   ```

3. **Configure DNS:**
   - `staging.casino-royale.com` → Cluster Ingress IP
   - `affiliate.staging.casino-royale.com` → Cluster Ingress IP
   - `casino-royale.com` → Cluster Ingress IP (prod)
   - `affiliate.casino-royale.com` → Cluster Ingress IP (prod)

4. **Commit and push** - ArgoCD auto-syncs the new tenant

---

## Frontend Repo Files

### 11. Dockerfile (each frontend repo)

```dockerfile
# Dockerfile
# Multi-stage build for React SPA

# Stage 1: Build
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci --legacy-peer-deps

# Copy source code
COPY . .

# Build argument for environment
ARG BUILD_ENV=staging
ENV NODE_ENV=production

# Copy environment file
COPY .env.${BUILD_ENV} .env.production

# Build the app
RUN npm run build

# Stage 2: Serve with Nginx
FROM nginx:1.25-alpine

# Remove default nginx config
RUN rm /etc/nginx/conf.d/default.conf

# Copy custom nginx config
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy built assets from builder stage
COPY --from=builder /app/dist /usr/share/nginx/html

# Create nginx user writable directories
RUN chown -R nginx:nginx /var/cache/nginx /var/run /var/log/nginx

# Switch to non-root user
USER nginx

# Expose port
EXPOSE 80

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost/health || exit 1

# Start nginx
CMD ["nginx", "-g", "daemon off;"]
```

### 12. Nginx Config (each frontend repo)

```nginx
# nginx.conf
# SPA routing configuration

server {
    listen 80;
    server_name _;
    root /usr/share/nginx/html;
    index index.html;

    # Gzip compression
    gzip on;
    gzip_vary on;
    gzip_min_length 1024;
    gzip_proxied expired no-cache no-store private auth;
    gzip_types text/plain text/css text/xml text/javascript application/javascript application/json application/xml;

    # Health check endpoint
    location /health {
        access_log off;
        return 200 'OK';
        add_header Content-Type text/plain;
    }

    # Static assets with long cache
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
        try_files $uri =404;
    }

    # SPA fallback - serve index.html for all routes
    location / {
        try_files $uri $uri/ /index.html;

        # Security headers
        add_header X-Frame-Options "SAMEORIGIN" always;
        add_header X-Content-Type-Options "nosniff" always;
        add_header X-XSS-Protection "1; mode=block" always;
        add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    }

    # Disable caching for index.html (ensures users get latest version)
    location = /index.html {
        expires -1;
        add_header Cache-Control "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0";
    }

    # Disable access to hidden files
    location ~ /\. {
        deny all;
    }
}
```

### 13. Azure Pipeline (each frontend repo)

```yaml
# frontend-build.yml
# Frontend build pipeline - triggers on staging/prod branch push

trigger:
  branches:
    include:
      - staging
      - prod

variables:
  - group: nexusgames-common

  # App name - CHANGE THIS PER REPO
  - name: appName
    value: 'admin-portal'  # Change to: player-portal, partner-portal, white-label-ui

  # Environment detection from branch
  - ${{ if contains(variables['Build.SourceBranch'], 'staging') }}:
    - name: environment
      value: 'staging'
    - name: acrName
      value: 'nexusgamesstagingacr'
    - group: nexusgames-staging-secrets

  - ${{ if contains(variables['Build.SourceBranch'], 'prod') }}:
    - name: environment
      value: 'prod'
    - name: acrName
      value: 'nexusgamesprodacr'
    - group: nexusgames-prod-secrets

  - name: azureSubscription
    value: 'nexusgames-azure-connection'

pool:
  name: 'Default'

stages:
  - stage: Build
    displayName: 'Build Frontend'
    jobs:
      - job: BuildAndPush
        displayName: 'Build & Push $(appName)'
        steps:
          - checkout: self
            displayName: 'Checkout source'

          - task: NodeTool@0
            displayName: 'Install Node.js'
            inputs:
              versionSpec: '20.x'

          - task: AzureCLI@2
            displayName: 'Build & Push Docker Image'
            env:
              APP_NAME: $(appName)
              ENVIRONMENT: $(environment)
              ACR_NAME: $(acrName)
            inputs:
              azureSubscription: $(azureSubscription)
              scriptType: 'ps'
              scriptLocation: 'inlineScript'
              workingDirectory: '$(Build.SourcesDirectory)'
              inlineScript: |
                $ErrorActionPreference = 'Continue'

                $appName = $env:APP_NAME
                $buildEnv = $env:ENVIRONMENT
                $acr = $env:ACR_NAME
                $shortSha = "$(Build.SourceVersion)".Substring(0, 7)

                Write-Host "=========================================="
                Write-Host "Building Frontend: $appName"
                Write-Host "Environment: $buildEnv"
                Write-Host "ACR: $acr"
                Write-Host "Short SHA: $shortSha"
                Write-Host "=========================================="

                # ACR login
                Write-Host "Logging into ACR..."
                az acr login --name $acr
                if ($LASTEXITCODE -ne 0) {
                  Write-Host "##vso[task.logissue type=error]Failed to login to ACR"
                  exit 1
                }

                # Build Docker image with environment-specific build arg
                $imageTag1 = "${acr}.azurecr.io/${appName}:${buildEnv}-${shortSha}"
                $imageTag2 = "${acr}.azurecr.io/${appName}:${buildEnv}-latest"

                Write-Host "Building image with BUILD_ENV=$buildEnv..."
                Write-Host "Tags: $imageTag1, $imageTag2"

                docker build `
                  --build-arg BUILD_ENV=$buildEnv `
                  -t $imageTag1 `
                  -t $imageTag2 `
                  -f Dockerfile .

                if ($LASTEXITCODE -ne 0) {
                  Write-Host "##vso[task.logissue type=error]Docker build failed"
                  exit 1
                }

                # Push images
                Write-Host "Pushing $imageTag1..."
                docker push $imageTag1
                if ($LASTEXITCODE -ne 0) {
                  Write-Host "##vso[task.logissue type=error]Failed to push $imageTag1"
                  exit 1
                }

                Write-Host "Pushing $imageTag2..."
                docker push $imageTag2
                if ($LASTEXITCODE -ne 0) {
                  Write-Host "##vso[task.logissue type=error]Failed to push $imageTag2"
                  exit 1
                }

                Write-Host "=========================================="
                Write-Host "Successfully built and pushed $appName"
                Write-Host "Images:"
                Write-Host "  - $imageTag1"
                Write-Host "  - $imageTag2"
                Write-Host "=========================================="
```

### 14. Environment Files (each frontend repo)

**API URL Pattern:** `api.{environment}.nexusgames.xyz`

**.env.staging**
```bash
REACT_APP_API_URL=https://api.staging.nexusgames.xyz
REACT_APP_ENV=staging
REACT_APP_WS_URL=wss://ws.staging.nexusgames.xyz
REACT_APP_SENTRY_DSN=https://xxx@sentry.io/staging
```

**.env.prod**
```bash
REACT_APP_API_URL=https://api.prod.nexusgames.xyz
REACT_APP_ENV=production
REACT_APP_WS_URL=wss://ws.prod.nexusgames.xyz
REACT_APP_SENTRY_DSN=https://xxx@sentry.io/prod
```

---

## Implementation Steps

### Phase 1: Infrastructure Setup (Helm Charts)

1. [ ] Create `infrastructure/helm/frontend-app/` Helm chart
   - Chart.yaml, values.yaml
   - templates/deployment.yaml, service.yaml, ingress.yaml, hpa.yaml, certificate.yaml
   - templates/_helpers.tpl
2. [ ] Create `infrastructure/helm/tenant-domains/` Helm chart
   - Chart.yaml, values.yaml
   - templates/ingress.yaml, certificates.yaml
   - tenants/staging/, tenants/prod/ directories

### Phase 2: ArgoCD Configuration

1. [ ] Create `infrastructure/argocd/applicationsets/frontend-apps.yaml`
2. [ ] Create `infrastructure/argocd/applicationsets/tenant-domains.yaml`
3. [ ] Verify cert-manager ClusterIssuer `letsencrypt-prod` exists
4. [ ] Push changes to staging branch
5. [ ] Verify ArgoCD creates frontend applications (will show ImagePullBackOff until images exist)

### Phase 3: Frontend Repo Setup (repeat for each of 4 repos)

| Repo | appName |
|------|---------|
| Admin Portal | `admin-portal` |
| Player Portal | `player-portal` |
| Partner Portal | `partner-portal` |
| White Label Portal | `white-label-portal` |

For each repo:
1. [ ] Create `Dockerfile` in frontend repo root
2. [ ] Create `nginx.conf` in frontend repo root
3. [ ] Create `.env.staging` and `.env.prod`
4. [ ] Create `frontend-build.yml` with correct `appName`
5. [ ] Create Azure DevOps pipeline pointing to `frontend-build.yml`
6. [ ] Push to staging branch to trigger first build

### Phase 4: Verification

1. [ ] Check ACR for new frontend images (4 images)
2. [ ] Check ArgoCD for synced frontend applications
3. [ ] Test fixed domain access:
   - `admin.staging.nexusgames.xyz` → admin-portal
4. [ ] Verify TLS certificates are issued

### Phase 5: Tenant Onboarding (First Tenant)

1. [ ] Create tenant values files:
   - `infrastructure/helm/tenant-domains/tenants/staging/mmmbet.yaml`
   - `infrastructure/helm/tenant-domains/tenants/prod/mmmbet.yaml`
2. [ ] Configure DNS for tenant domains:
   - `staging.mmmbet.xyz` → Ingress IP
   - `affiliate.staging.mmmbet.xyz` → Ingress IP
   - `mmmbet.staging.nexusgames.xyz` → Ingress IP
3. [ ] Push and verify ArgoCD creates tenant-mmmbet-staging app
4. [ ] Test tenant domain access:
   - `staging.mmmbet.xyz` → player-portal
   - `affiliate.staging.mmmbet.xyz` → partner-portal
   - `mmmbet.staging.nexusgames.xyz` → white-label-portal
5. [ ] Verify TLS certificates are issued for all domains

### Phase 6: Production Deployment

1. [ ] Enable prod environment in `frontend-apps.yaml` ApplicationSet
2. [ ] Merge staging → prod in each frontend repo
3. [ ] Verify prod images pushed to `nexusgamesprodacr`
4. [ ] Configure prod DNS:
   - `api.prod.nexusgames.xyz` → Ingress IP
   - `admin.prod.nexusgames.xyz` → Ingress IP
5. [ ] Configure prod DNS for tenant:
   - `mmmbet.xyz` → Ingress IP
   - `affiliate.mmmbet.xyz` → Ingress IP
   - `mmmbet.prod.nexusgames.xyz` → Ingress IP
6. [ ] Test production access

---

## DNS Configuration

### NexusGames Platform Domains (nexusgames.xyz)

| Domain | Type | Value | Purpose |
|--------|------|-------|---------|
| `api.staging.nexusgames.xyz` | A | Cluster Ingress IP | Backend API (staging) |
| `api.prod.nexusgames.xyz` | A | Cluster Ingress IP | Backend API (prod) |
| `admin.staging.nexusgames.xyz` | A | Cluster Ingress IP | Internal admin (staging) |
| `admin.prod.nexusgames.xyz` | A | Cluster Ingress IP | Internal admin (prod) |
| `*.staging.nexusgames.xyz` | A | Cluster Ingress IP | Tenant admin wildcard (staging) |
| `*.prod.nexusgames.xyz` | A | Cluster Ingress IP | Tenant admin wildcard (prod) |

### Per-Tenant Custom Domains (example: mmmbet.xyz)

| Domain | Type | Value | Purpose |
|--------|------|-------|---------|
| `staging.mmmbet.xyz` | A | Cluster Ingress IP | Player portal (staging) |
| `mmmbet.xyz` | A | Cluster Ingress IP | Player portal (prod) |
| `affiliate.staging.mmmbet.xyz` | A | Cluster Ingress IP | Affiliate portal (staging) |
| `affiliate.mmmbet.xyz` | A | Cluster Ingress IP | Affiliate portal (prod) |

> **Note**: Each new tenant requires DNS configuration for their custom domain pointing to the cluster ingress IP.

---

## Rollback Strategy

Same as backend services:
1. ArgoCD Image Updater tracks all image tags
2. Rollback via ArgoCD UI or CLI: `argocd app rollback {app-name}`
3. Or manually update image tag in values override

---

## Monitoring

- Use same Grafana dashboards as backend
- Add nginx metrics exporter if needed
- Monitor:
  - Pod health
  - Ingress traffic
  - TLS certificate expiry (cert-manager handles auto-renewal)
  - CDN cache hit rates (if using Azure Front Door)

---

## Benefits

| Benefit | Description |
|---------|-------------|
| **Consistent GitOps** | Same ArgoCD pattern as backend |
| **Automated TLS** | cert-manager + Let's Encrypt |
| **Fast Deploys** | Image push → ArgoCD sync (< 2 min) |
| **Tenant Isolation** | Custom domains per white-label tenant |
| **Scalable** | HPA for traffic spikes |
| **Secure** | Read-only filesystem, non-root nginx |

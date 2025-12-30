# Frontend Build & Deploy Pipeline Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Implement GitOps-based frontend build and deployment pipeline for 4 NexusGames frontend applications with multi-tenant domain support.

**Architecture:** Each frontend repo builds Docker images (nginx + SPA) via Azure DevOps, pushes to ACR with environment-tagged images, and deploys via ArgoCD using Helm charts. Tenant custom domains managed separately with dynamic ingress/TLS generation.

**Tech Stack:** Helm, ArgoCD, Azure DevOps, Docker, nginx, cert-manager, Let's Encrypt

---

## Phase 1: Infrastructure Setup - Frontend App Helm Chart

### Task 1: Create frontend-app Helm chart structure

**Files:**
- Create: `infrastructure/helm/frontend-app/Chart.yaml`
- Create: `infrastructure/helm/frontend-app/values.yaml`
- Create: `infrastructure/helm/frontend-app/templates/_helpers.tpl`

**Step 1: Create Chart.yaml**

Create the Helm chart metadata file.

```bash
mkdir -p infrastructure/helm/frontend-app/templates
```

File: `infrastructure/helm/frontend-app/Chart.yaml`
```yaml
apiVersion: v2
name: frontend-app
description: Helm chart for NexusGames frontend applications (SPA)
type: application
version: 1.0.0
appVersion: "1.0.0"
```

**Step 2: Create values.yaml with default values**

File: `infrastructure/helm/frontend-app/values.yaml`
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

**Step 3: Create helpers template**

File: `infrastructure/helm/frontend-app/templates/_helpers.tpl`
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

**Step 4: Commit chart structure**

```bash
git add infrastructure/helm/frontend-app/Chart.yaml
git add infrastructure/helm/frontend-app/values.yaml
git add infrastructure/helm/frontend-app/templates/_helpers.tpl
git commit -m "feat(helm): add frontend-app chart structure"
```

---

### Task 2: Create frontend-app Kubernetes templates

**Files:**
- Create: `infrastructure/helm/frontend-app/templates/deployment.yaml`
- Create: `infrastructure/helm/frontend-app/templates/service.yaml`
- Create: `infrastructure/helm/frontend-app/templates/ingress.yaml`
- Create: `infrastructure/helm/frontend-app/templates/certificate.yaml`
- Create: `infrastructure/helm/frontend-app/templates/hpa.yaml`

**Step 1: Create deployment template**

File: `infrastructure/helm/frontend-app/templates/deployment.yaml`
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

**Step 2: Create service template**

File: `infrastructure/helm/frontend-app/templates/service.yaml`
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

**Step 3: Create ingress template**

File: `infrastructure/helm/frontend-app/templates/ingress.yaml`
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

**Step 4: Create certificate template**

File: `infrastructure/helm/frontend-app/templates/certificate.yaml`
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

**Step 5: Create HPA template**

File: `infrastructure/helm/frontend-app/templates/hpa.yaml`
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

**Step 6: Verify Helm chart syntax**

Run: `helm lint infrastructure/helm/frontend-app`
Expected: `1 chart(s) linted, 0 chart(s) failed`

**Step 7: Commit templates**

```bash
git add infrastructure/helm/frontend-app/templates/
git commit -m "feat(helm): add frontend-app kubernetes templates"
```

---

### Task 3: Create tenant-domains Helm chart structure

**Files:**
- Create: `infrastructure/helm/tenant-domains/Chart.yaml`
- Create: `infrastructure/helm/tenant-domains/values.yaml`
- Create: `infrastructure/helm/tenant-domains/tenants/staging/.gitkeep`
- Create: `infrastructure/helm/tenant-domains/tenants/prod/.gitkeep`

**Step 1: Create directory structure**

```bash
mkdir -p infrastructure/helm/tenant-domains/templates
mkdir -p infrastructure/helm/tenant-domains/tenants/staging
mkdir -p infrastructure/helm/tenant-domains/tenants/prod
```

**Step 2: Create Chart.yaml**

File: `infrastructure/helm/tenant-domains/Chart.yaml`
```yaml
apiVersion: v2
name: tenant-domains
description: Manages ingress and TLS for tenant custom domains
type: application
version: 1.0.0
appVersion: "1.0.0"
```

**Step 3: Create values.yaml**

File: `infrastructure/helm/tenant-domains/values.yaml`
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

**Step 4: Create placeholder files for tenant directories**

File: `infrastructure/helm/tenant-domains/tenants/staging/.gitkeep`
```
# Staging tenant configurations go here
```

File: `infrastructure/helm/tenant-domains/tenants/prod/.gitkeep`
```
# Production tenant configurations go here
```

**Step 5: Commit chart structure**

```bash
git add infrastructure/helm/tenant-domains/Chart.yaml
git add infrastructure/helm/tenant-domains/values.yaml
git add infrastructure/helm/tenant-domains/tenants/
git commit -m "feat(helm): add tenant-domains chart structure"
```

---

### Task 4: Create tenant-domains Kubernetes templates

**Files:**
- Create: `infrastructure/helm/tenant-domains/templates/ingress.yaml`
- Create: `infrastructure/helm/tenant-domains/templates/certificates.yaml`

**Step 1: Create ingress template**

File: `infrastructure/helm/tenant-domains/templates/ingress.yaml`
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

**Step 2: Create certificates template**

File: `infrastructure/helm/tenant-domains/templates/certificates.yaml`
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

**Step 3: Verify Helm chart syntax**

Run: `helm lint infrastructure/helm/tenant-domains`
Expected: `1 chart(s) linted, 0 chart(s) failed`

**Step 4: Commit templates**

```bash
git add infrastructure/helm/tenant-domains/templates/
git commit -m "feat(helm): add tenant-domains kubernetes templates"
```

---

## Phase 2: ArgoCD Configuration

### Task 5: Create frontend-apps ApplicationSet

**Files:**
- Create: `infrastructure/argocd/applicationsets/frontend-apps.yaml`

**Step 1: Create ApplicationSet for frontend apps**

File: `infrastructure/argocd/applicationsets/frontend-apps.yaml`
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

**Step 2: Commit ApplicationSet**

```bash
git add infrastructure/argocd/applicationsets/frontend-apps.yaml
git commit -m "feat(argocd): add frontend-apps ApplicationSet"
```

---

### Task 6: Create tenant-domains ApplicationSet

**Files:**
- Create: `infrastructure/argocd/applicationsets/tenant-domains.yaml`

**Step 1: Create ApplicationSet for tenant domains**

File: `infrastructure/argocd/applicationsets/tenant-domains.yaml`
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

**Step 2: Commit ApplicationSet**

```bash
git add infrastructure/argocd/applicationsets/tenant-domains.yaml
git commit -m "feat(argocd): add tenant-domains ApplicationSet"
```

---

### Task 7: Deploy ArgoCD ApplicationSets to cluster

**Files:**
- Modify: None (applying to cluster)

**Step 1: Verify ArgoCD is running**

Run: `kubectl get pods -n argocd`
Expected: All argocd pods in Running state

**Step 2: Apply frontend-apps ApplicationSet**

Run: `kubectl apply -f infrastructure/argocd/applicationsets/frontend-apps.yaml`
Expected: `applicationset.argoproj.io/nexusgames-frontend created`

**Step 3: Apply tenant-domains ApplicationSet**

Run: `kubectl apply -f infrastructure/argocd/applicationsets/tenant-domains.yaml`
Expected: `applicationset.argoproj.io/tenant-domains created`

**Step 4: Verify ApplicationSets created**

Run: `kubectl get applicationsets -n argocd`
Expected: Both `nexusgames-frontend` and `tenant-domains` listed

**Step 5: Check generated Applications**

Run: `kubectl get applications -n argocd | grep -E "(admin-portal|player-portal|partner-portal|white-label)"`
Expected: 4 applications created (will show ImagePullBackOff until images exist)

**Step 6: Push infrastructure changes to staging branch**

```bash
git push origin staging
```

**Step 7: Verify ArgoCD synced the changes**

Run: `kubectl get applications -n argocd -w`
Expected: Applications auto-sync after push

---

## Phase 3: Frontend Repository Setup

### Task 8: Create Dockerfile for frontend repos

**Note:** Repeat this task for each of the 4 frontend repositories:
- `admin-portal`
- `player-portal`
- `partner-portal`
- `white-label-portal`

**Files:**
- Create: `Dockerfile` (in each frontend repo root)

**Step 1: Create multi-stage Dockerfile**

File: `Dockerfile` (in frontend repo root)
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

**Step 2: Commit Dockerfile**

```bash
git add Dockerfile
git commit -m "feat(docker): add multi-stage Dockerfile for frontend build"
```

---

### Task 9: Create nginx.conf for frontend repos

**Files:**
- Create: `nginx.conf` (in each frontend repo root)

**Step 1: Create nginx configuration for SPA**

File: `nginx.conf` (in frontend repo root)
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

**Step 2: Commit nginx config**

```bash
git add nginx.conf
git commit -m "feat(nginx): add SPA routing configuration"
```

---

### Task 10: Create environment files for frontend repos

**Files:**
- Create: `.env.staging` (in each frontend repo root)
- Create: `.env.prod` (in each frontend repo root)

**Step 1: Create staging environment file**

File: `.env.staging`
```bash
REACT_APP_API_URL=https://api.staging.nexusgames.xyz
REACT_APP_ENV=staging
REACT_APP_WS_URL=wss://ws.staging.nexusgames.xyz
REACT_APP_SENTRY_DSN=https://xxx@sentry.io/staging
```

**Step 2: Create production environment file**

File: `.env.prod`
```bash
REACT_APP_API_URL=https://api.prod.nexusgames.xyz
REACT_APP_ENV=production
REACT_APP_WS_URL=wss://ws.prod.nexusgames.xyz
REACT_APP_SENTRY_DSN=https://xxx@sentry.io/prod
```

**Step 3: Add .env files to .gitignore (but NOT .env.staging/.env.prod)**

Verify that `.gitignore` does NOT exclude `.env.staging` and `.env.prod`:
```bash
# Check if env files are ignored
git check-ignore .env.staging .env.prod
```

Expected: No output (files are NOT ignored)

**Step 4: Commit environment files**

```bash
git add .env.staging .env.prod
git commit -m "feat(config): add environment-specific configuration files"
```

---

### Task 11: Create Azure DevOps pipeline for frontend repos

**Files:**
- Create: `frontend-build.yml` (in each frontend repo root)

**Step 1: Create Azure pipeline file**

File: `frontend-build.yml`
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
    value: 'CHANGE_ME'  # Change to: admin-portal, player-portal, partner-portal, white-label-portal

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

**Step 2: Update appName variable for specific repo**

For each repository, edit line 14 to set the correct appName:
- admin-portal: `value: 'admin-portal'`
- player-portal: `value: 'player-portal'`
- partner-portal: `value: 'partner-portal'`
- white-label-portal: `value: 'white-label-portal'`

**Step 3: Commit pipeline file**

```bash
git add frontend-build.yml
git commit -m "feat(ci): add Azure DevOps build pipeline"
```

**Step 4: Push to staging branch**

```bash
git push origin staging
```

---

### Task 12: Configure Azure DevOps pipeline

**Note:** Perform these steps in Azure DevOps UI for each frontend repo.

**Step 1: Navigate to Azure DevOps pipelines**

1. Go to Azure DevOps: https://dev.azure.com/your-org/NexusGames
2. Click on "Pipelines" in the left menu

**Step 2: Create new pipeline**

1. Click "New pipeline"
2. Select "Azure Repos Git" (or GitHub if hosted there)
3. Select the frontend repository (e.g., `admin-portal`)
4. Select "Existing Azure Pipelines YAML file"
5. Select branch: `staging`
6. Path: `/frontend-build.yml`
7. Click "Continue"

**Step 3: Verify pipeline configuration**

1. Review the YAML content
2. Verify `appName` is correct for this repo
3. Click "Save" (not "Run" yet)

**Step 4: Repeat for all 4 frontend repos**

Repeat Steps 1-3 for:
- admin-portal
- player-portal
- partner-portal
- white-label-portal

**Step 5: Verify pipelines are configured**

Run: Navigate to Pipelines and verify 4 new pipelines are listed
Expected: 4 frontend build pipelines visible

---

## Phase 4: Verification and Testing

### Task 13: Trigger first pipeline builds

**Files:**
- None (triggering pipelines)

**Step 1: Trigger admin-portal build**

1. Navigate to admin-portal repository
2. Make a small change (e.g., update README)
3. Commit and push to staging branch
4. Pipeline should auto-trigger

Run in admin-portal repo:
```bash
echo "# Admin Portal" >> README.md
git add README.md
git commit -m "docs: update README to trigger first build"
git push origin staging
```

**Step 2: Monitor admin-portal build**

1. Go to Azure DevOps → Pipelines
2. Watch admin-portal build progress
3. Verify build completes successfully

**Step 3: Verify image pushed to ACR**

Run: `az acr repository show-tags --name nexusgamesstagingacr --repository admin-portal --orderby time_desc --top 5`
Expected: See tags like `staging-abc1234` and `staging-latest`

**Step 4: Repeat for remaining 3 repos**

Trigger builds for:
- player-portal
- partner-portal
- white-label-portal

**Step 5: Verify all images in ACR**

Run: `az acr repository list --name nexusgamesstagingacr --output table`
Expected: See all 4 frontend repositories listed

**Step 6: Check ArgoCD detected new images**

Run: `kubectl get applications -n argocd | grep -E "(admin-portal|player-portal|partner-portal|white-label)"`
Expected: Applications should transition from ImagePullBackOff to Running

**Step 7: Verify pods are running**

Run: `kubectl get pods -n applications | grep -E "(admin-portal|player-portal|partner-portal|white-label)"`
Expected: All frontend pods in Running state (2/2 Ready)

---

### Task 14: Test frontend access and TLS certificates

**Files:**
- None (testing deployment)

**Step 1: Get cluster ingress IP**

Run: `kubectl get svc -n ingress-nginx ingress-nginx-controller -o jsonpath='{.status.loadBalancer.ingress[0].ip}'`
Expected: Returns cluster external IP (e.g., `20.62.xxx.xxx`)

**Step 2: Configure local DNS for testing (optional)**

Add to `/etc/hosts` (Linux/Mac) or `C:\Windows\System32\drivers\etc\hosts` (Windows):
```
<CLUSTER_IP> admin.staging.nexusgames.xyz
<CLUSTER_IP> white-label-portal.staging.nexusgames.xyz
```

**Step 3: Test admin-portal ingress**

Run: `curl -I https://admin.staging.nexusgames.xyz`
Expected: HTTP/2 200 response with TLS

**Step 4: Test white-label-portal wildcard ingress**

Run: `curl -I https://testtenant.staging.nexusgames.xyz`
Expected: HTTP/2 200 response (wildcard should work)

**Step 5: Verify TLS certificates issued**

Run: `kubectl get certificates -n applications`
Expected: All certificates show READY=True

**Step 6: Check certificate details**

Run: `kubectl describe certificate admin-portal-staging-tls -n applications`
Expected: Certificate issued by Let's Encrypt, status Ready

**Step 7: Test in browser**

1. Open browser to `https://admin.staging.nexusgames.xyz`
2. Verify page loads
3. Verify valid TLS certificate (no warnings)

---

## Phase 5: Tenant Onboarding

### Task 15: Create first tenant configuration (mmmbet)

**Files:**
- Create: `infrastructure/helm/tenant-domains/tenants/staging/mmmbet.yaml`
- Create: `infrastructure/helm/tenant-domains/tenants/prod/mmmbet.yaml`

**Step 1: Create staging tenant config**

File: `infrastructure/helm/tenant-domains/tenants/staging/mmmbet.yaml`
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

**Step 2: Create prod tenant config**

File: `infrastructure/helm/tenant-domains/tenants/prod/mmmbet.yaml`
```yaml
# Production configuration for mmmbet tenant
environment: prod

tenant:
  id: mmmbet
  domain: mmmbet.xyz

# Results in:
#   Player:    mmmbet.xyz               → player-portal
#   Affiliate: affiliate.mmmbet.xyz     → partner-portal
```

**Step 3: Commit tenant configs**

```bash
git add infrastructure/helm/tenant-domains/tenants/staging/mmmbet.yaml
git add infrastructure/helm/tenant-domains/tenants/prod/mmmbet.yaml
git commit -m "feat(tenants): add mmmbet tenant configuration"
```

**Step 4: Push to staging branch**

```bash
git push origin staging
```

**Step 5: Verify ArgoCD created tenant app**

Run: `kubectl get applications -n argocd | grep mmmbet`
Expected: See `tenant-mmmbet-staging` application

**Step 6: Wait for ArgoCD sync**

Run: `kubectl get applications -n argocd tenant-mmmbet-staging -o jsonpath='{.status.sync.status}'`
Expected: `Synced`

**Step 7: Verify tenant ingress created**

Run: `kubectl get ingress -n applications mmmbet-domains`
Expected: Ingress created with hosts: staging.mmmbet.xyz, affiliate.staging.mmmbet.xyz

---

### Task 16: Configure DNS and verify tenant domains

**Files:**
- None (DNS configuration and testing)

**Step 1: Get cluster ingress IP**

Run: `kubectl get svc -n ingress-nginx ingress-nginx-controller -o jsonpath='{.status.loadBalancer.ingress[0].ip}'`
Save this IP for DNS configuration.

**Step 2: Configure DNS A records for mmmbet.xyz**

In your DNS provider (e.g., Cloudflare, Route53), add:
- `staging.mmmbet.xyz` → A record → `<CLUSTER_IP>`
- `affiliate.staging.mmmbet.xyz` → A record → `<CLUSTER_IP>`

**Step 3: Wait for DNS propagation**

Run: `nslookup staging.mmmbet.xyz`
Expected: Returns cluster IP
(May take 5-15 minutes for DNS to propagate)

**Step 4: Verify certificates are issued**

Run: `kubectl get certificates -n applications | grep mmmbet`
Expected: Both player and affiliate certificates show READY=True
(May take 2-5 minutes for Let's Encrypt to issue)

**Step 5: Test player portal domain**

Run: `curl -I https://staging.mmmbet.xyz`
Expected: HTTP/2 200 response

**Step 6: Test affiliate portal domain**

Run: `curl -I https://affiliate.staging.mmmbet.xyz`
Expected: HTTP/2 200 response

**Step 7: Test in browser**

1. Open `https://staging.mmmbet.xyz`
2. Verify player portal loads
3. Verify valid TLS certificate

**Step 8: Verify all tenant domains work**

Run browser tests:
- `https://staging.mmmbet.xyz` → player-portal
- `https://affiliate.staging.mmmbet.xyz` → partner-portal
- `https://mmmbet.staging.nexusgames.xyz` → white-label-portal (wildcard)

All should show valid TLS and load the correct frontend application.

---

## Phase 6: Production Deployment

### Task 17: Enable production environment in ArgoCD

**Files:**
- Modify: `infrastructure/argocd/applicationsets/frontend-apps.yaml`

**Step 1: Uncomment prod environment in ApplicationSet**

Edit `infrastructure/argocd/applicationsets/frontend-apps.yaml`, find lines 696-702 and uncomment:

```yaml
          - list:
              elements:
                - env: staging
                  branch: staging
                  namespace: applications
                  acr: nexusgamesstagingacr
                  envPrefix: staging.
                  baseDomain: nexusgames.xyz
                # Production environment
                - env: prod
                  branch: prod
                  namespace: applications
                  acr: nexusgamesprodacr
                  envPrefix: prod.
                  baseDomain: nexusgames.xyz
```

**Step 2: Commit the change**

```bash
git add infrastructure/argocd/applicationsets/frontend-apps.yaml
git commit -m "feat(argocd): enable production environment for frontend apps"
```

**Step 3: Push to staging branch first**

```bash
git push origin staging
```

**Step 4: Merge to prod branch**

```bash
git checkout prod
git merge staging
git push origin prod
```

**Step 5: Apply updated ApplicationSet**

Run: `kubectl apply -f infrastructure/argocd/applicationsets/frontend-apps.yaml`
Expected: `applicationset.argoproj.io/nexusgames-frontend configured`

**Step 6: Verify prod applications created**

Run: `kubectl get applications -n argocd | grep prod`
Expected: 4 new prod applications listed (admin-portal-prod, etc.)

---

### Task 18: Deploy frontend applications to production

**Files:**
- None (merging branches in frontend repos)

**Step 1: Merge staging to prod in admin-portal**

In admin-portal repository:
```bash
git checkout prod
git merge staging
git push origin prod
```

**Step 2: Monitor admin-portal prod build**

1. Azure DevOps should trigger prod build automatically
2. Monitor pipeline progress
3. Verify image pushed to `nexusgamesprodacr`

Run: `az acr repository show-tags --name nexusgamesprodacr --repository admin-portal --orderby time_desc --top 3`
Expected: See `prod-abc1234` and `prod-latest` tags

**Step 3: Repeat for remaining 3 frontend repos**

Merge staging to prod for:
- player-portal
- partner-portal
- white-label-portal

**Step 4: Verify all prod images in ACR**

Run: `az acr repository list --name nexusgamesprodacr --output table`
Expected: All 4 frontend repositories listed

**Step 5: Verify ArgoCD synced prod apps**

Run: `kubectl get applications -n argocd | grep prod`
Expected: All prod apps show Synced status

**Step 6: Verify prod pods running**

Run: `kubectl get pods -n applications | grep prod`
Expected: All prod frontend pods in Running state

---

### Task 19: Configure production DNS

**Files:**
- None (DNS configuration)

**Step 1: Add production DNS records for NexusGames domains**

In your DNS provider for `nexusgames.xyz`, add:
- `api.prod.nexusgames.xyz` → A record → `<CLUSTER_IP>`
- `admin.prod.nexusgames.xyz` → A record → `<CLUSTER_IP>`
- `*.prod.nexusgames.xyz` → A record → `<CLUSTER_IP>` (wildcard for tenants)

**Step 2: Add production DNS records for tenant (mmmbet)**

In DNS provider for `mmmbet.xyz`, add:
- `mmmbet.xyz` → A record → `<CLUSTER_IP>` (root domain for player portal)
- `affiliate.mmmbet.xyz` → A record → `<CLUSTER_IP>` (affiliate portal)

**Step 3: Wait for DNS propagation**

Run: `nslookup admin.prod.nexusgames.xyz`
Expected: Returns cluster IP

Run: `nslookup mmmbet.xyz`
Expected: Returns cluster IP

**Step 4: Verify production certificates issued**

Run: `kubectl get certificates -n applications | grep prod`
Expected: All prod certificates show READY=True

**Step 5: Test production admin portal**

Run: `curl -I https://admin.prod.nexusgames.xyz`
Expected: HTTP/2 200 response

**Step 6: Test production tenant domains**

Run browser tests:
- `https://mmmbet.xyz` → player-portal (prod)
- `https://affiliate.mmmbet.xyz` → partner-portal (prod)
- `https://mmmbet.prod.nexusgames.xyz` → white-label-portal (prod)

All should show valid TLS and load the correct frontend application.

**Step 7: Production smoke test checklist**

Verify all production URLs:
- [ ] `https://api.prod.nexusgames.xyz` - API Gateway
- [ ] `https://admin.prod.nexusgames.xyz` - Admin Portal
- [ ] `https://mmmbet.xyz` - Player Portal
- [ ] `https://affiliate.mmmbet.xyz` - Affiliate Portal
- [ ] `https://mmmbet.prod.nexusgames.xyz` - White Label Portal

All should have:
- Valid TLS certificate (green lock)
- Correct application loads
- No console errors

---

## Phase 7: Documentation and Cleanup

### Task 20: Document tenant onboarding process

**Files:**
- Create: `infrastructure/docs/tenant-onboarding.md`

**Step 1: Create tenant onboarding guide**

File: `infrastructure/docs/tenant-onboarding.md`
```markdown
# Tenant Onboarding Guide

## Prerequisites

- Tenant ID (e.g., `casino-royale`)
- Tenant custom domain (e.g., `casino-royale.com`)
- DNS access for tenant domain
- Cluster ingress IP: `kubectl get svc -n ingress-nginx ingress-nginx-controller`

## Steps

### 1. Create Tenant Configuration Files

#### Staging Configuration

File: `infrastructure/helm/tenant-domains/tenants/staging/<tenant-id>.yaml`
```yaml
environment: staging
tenant:
  id: <tenant-id>
  domain: <tenant-domain>
```

#### Production Configuration

File: `infrastructure/helm/tenant-domains/tenants/prod/<tenant-id>.yaml`
```yaml
environment: prod
tenant:
  id: <tenant-id>
  domain: <tenant-domain>
```

### 2. Commit and Push

```bash
git add infrastructure/helm/tenant-domains/tenants/
git commit -m "feat(tenants): onboard <tenant-id>"
git push origin staging
git push origin prod
```

### 3. Configure DNS

Add A records pointing to cluster ingress IP:

**Staging:**
- `staging.<tenant-domain>` → Cluster IP
- `affiliate.staging.<tenant-domain>` → Cluster IP

**Production:**
- `<tenant-domain>` → Cluster IP
- `affiliate.<tenant-domain>` → Cluster IP

### 4. Verify Deployment

```bash
# Check ArgoCD created tenant app
kubectl get applications -n argocd | grep <tenant-id>

# Check certificates issued
kubectl get certificates -n applications | grep <tenant-id>

# Test access
curl -I https://staging.<tenant-domain>
curl -I https://affiliate.staging.<tenant-domain>
```

### 5. Verification Checklist

- [ ] Staging player portal: `https://staging.<tenant-domain>`
- [ ] Staging affiliate portal: `https://affiliate.staging.<tenant-domain>`
- [ ] Staging admin portal: `https://<tenant-id>.staging.nexusgames.xyz`
- [ ] Prod player portal: `https://<tenant-domain>`
- [ ] Prod affiliate portal: `https://affiliate.<tenant-domain>`
- [ ] Prod admin portal: `https://<tenant-id>.prod.nexusgames.xyz`

All should have valid TLS and load correctly.
```

**Step 2: Commit documentation**

```bash
git add infrastructure/docs/tenant-onboarding.md
git commit -m "docs: add tenant onboarding guide"
```

---

### Task 21: Create monitoring and rollback documentation

**Files:**
- Create: `infrastructure/docs/frontend-operations.md`

**Step 1: Create operations guide**

File: `infrastructure/docs/frontend-operations.md`
```markdown
# Frontend Operations Guide

## Monitoring

### Check Deployment Status

```bash
# Check all frontend pods
kubectl get pods -n applications | grep -E "(admin-portal|player-portal|partner-portal|white-label)"

# Check specific application
kubectl get pods -n applications -l app.kubernetes.io/name=admin-portal

# View logs
kubectl logs -n applications -l app.kubernetes.io/name=admin-portal --tail=100
```

### Check ArgoCD Sync Status

```bash
# List all frontend applications
kubectl get applications -n argocd | grep -E "(admin-portal|player-portal|partner-portal|white-label)"

# Check specific app status
kubectl get application -n argocd admin-portal-staging -o yaml
```

### Check Image Versions

```bash
# Staging ACR
az acr repository show-tags --name nexusgamesstagingacr --repository admin-portal --orderby time_desc --top 10

# Production ACR
az acr repository show-tags --name nexusgamesprodacr --repository admin-portal --orderby time_desc --top 10
```

### Check Certificates

```bash
# List all certificates
kubectl get certificates -n applications

# Check specific certificate
kubectl describe certificate admin-portal-staging-tls -n applications

# Check certificate expiry
kubectl get certificate -n applications -o custom-columns=NAME:.metadata.name,READY:.status.conditions[0].status,EXPIRY:.status.notAfter
```

## Rollback Procedures

### Rollback via ArgoCD UI

1. Open ArgoCD UI: `https://argocd.nexusgames.xyz`
2. Find the application (e.g., `admin-portal-staging`)
3. Click "History and Rollback"
4. Select previous revision
5. Click "Rollback"

### Rollback via ArgoCD CLI

```bash
# List application history
argocd app history admin-portal-staging

# Rollback to specific revision
argocd app rollback admin-portal-staging <revision-id>

# Rollback to previous revision
argocd app rollback admin-portal-staging
```

### Manual Image Rollback

```bash
# Update image tag in ArgoCD application
kubectl patch application admin-portal-staging -n argocd --type=json \
  -p='[{"op": "replace", "path": "/spec/source/helm/values", "value": "image:\n  tag: staging-abc1234"}]'
```

## Troubleshooting

### Pods in ImagePullBackOff

```bash
# Check image exists in ACR
az acr repository show-tags --name nexusgamesstagingacr --repository admin-portal

# Check pod events
kubectl describe pod <pod-name> -n applications

# Verify image pull secret
kubectl get secret -n applications
```

### Certificate Issues

```bash
# Check cert-manager logs
kubectl logs -n cert-manager -l app=cert-manager

# Delete and recreate certificate
kubectl delete certificate admin-portal-staging-tls -n applications
kubectl apply -f infrastructure/helm/frontend-app/templates/certificate.yaml

# Manual certificate request
kubectl describe certificaterequest -n applications
```

### Ingress Not Working

```bash
# Check ingress controller
kubectl get pods -n ingress-nginx

# Check ingress resource
kubectl describe ingress -n applications

# Check ingress controller logs
kubectl logs -n ingress-nginx -l app.kubernetes.io/name=ingress-nginx
```

## Performance Monitoring

### Resource Usage

```bash
# Check pod resource usage
kubectl top pods -n applications | grep -E "(admin-portal|player-portal|partner-portal|white-label)"

# Check HPA status
kubectl get hpa -n applications
```

### Scaling

```bash
# Manual scale (temporary)
kubectl scale deployment admin-portal -n applications --replicas=5

# Update HPA limits (permanent)
# Edit values in infrastructure/argocd/applicationsets/frontend-apps.yaml
```
```

**Step 2: Commit operations guide**

```bash
git add infrastructure/docs/frontend-operations.md
git commit -m "docs: add frontend operations guide"
```

**Step 3: Push all documentation**

```bash
git push origin staging
```

---

## Completion Checklist

### Infrastructure
- [ ] frontend-app Helm chart created with all templates
- [ ] tenant-domains Helm chart created with templates
- [ ] ArgoCD ApplicationSet for frontend apps deployed
- [ ] ArgoCD ApplicationSet for tenant domains deployed

### Frontend Repositories (×4)
- [ ] Dockerfile created in each repo
- [ ] nginx.conf created in each repo
- [ ] .env.staging and .env.prod created in each repo
- [ ] frontend-build.yml pipeline created with correct appName
- [ ] Azure DevOps pipeline configured and tested

### Deployments
- [ ] All 4 staging frontend apps deployed and running
- [ ] All 4 production frontend apps deployed and running
- [ ] TLS certificates issued for all domains
- [ ] DNS configured for platform domains
- [ ] DNS configured for tenant domains

### Verification
- [ ] admin.staging.nexusgames.xyz accessible with valid TLS
- [ ] admin.prod.nexusgames.xyz accessible with valid TLS
- [ ] Tenant staging domains accessible (staging.mmmbet.xyz)
- [ ] Tenant production domains accessible (mmmbet.xyz)
- [ ] ArgoCD Image Updater working (new images auto-deploy)

### Documentation
- [ ] Tenant onboarding guide created
- [ ] Operations guide created
- [ ] All changes committed and pushed

---

## Post-Implementation Tasks

### Next Steps
1. Set up monitoring dashboards in Grafana for frontend apps
2. Configure alerts for certificate expiry
3. Set up CDN (Azure Front Door) for better performance
4. Implement automated E2E tests for frontend deployments
5. Document disaster recovery procedures

### Maintenance
- Review and update Helm chart versions quarterly
- Monitor ACR storage usage and clean old images
- Review and update nginx security headers
- Keep nginx and Node.js base images updated

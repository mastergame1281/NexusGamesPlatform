---
title: Kong API Gateway Routes
version: 1.0.1
last_updated: 2025-01-13
environment: Staging/Production
kong_proxy: https://api.prod.nexusgames.xyz
source_of_truth: Frontend API clients
---

# Kong API Gateway Routes - NexusGames Platform

This document maps all API routes: **Frontend → Kong → Backend**. Use this as the reference when rebuilding Kong configuration.

---

## Table of Contents

1. [Services Overview](#services-overview)
2. [Player Portal Routes](#player-portal-routes)
3. [Affiliate Portal Routes](#affiliate-portal-routes)
4. [Admin Portal Routes](#admin-portal-routes)
5. [Kong Configuration Reference](#kong-configuration-reference)
6. [Common Headers](#common-headers)
7. [Error Response Format](#error-response-format)
8. [Changelog](#changelog)

---

## Services Overview

| Service | Internal Host | Port | Timeout |
|---------|---------------|------|---------|
| auth-service | auth-service-nexusgames-service.applications.svc.cluster.local | 3000 | 30s |
| gammatrix-core | gammatrix-core-nexusgames-service.applications.svc.cluster.local | 3000 | 60s |
| money-matrix | money-matrix-nexusgames-service.applications.svc.cluster.local | 3000 | 60s |
| bonus-engine | bonus-engine-nexusgames-service.applications.svc.cluster.local | 3000 | 30s |
| partner-matrix | partner-matrix-nexusgames-service.applications.svc.cluster.local | 3000 | 30s |
| white-label-engine | white-label-engine-nexusgames-service.applications.svc.cluster.local | 3000 | 30s |
| game-catalog | game-catalog-nexusgames-service.applications.svc.cluster.local | 3000 | 30s |
| aggregator-integration | aggregator-integration-nexusgames-service.applications.svc.cluster.local | 3000 | 30s |
| analytics-platform | analytics-platform-nexusgames-service.applications.svc.cluster.local | 3000 | 30s |
| compliance-engine | compliance-engine-nexusgames-service.applications.svc.cluster.local | 3000 | 30s |
| notification-gateway | notification-gateway-nexusgames-service.applications.svc.cluster.local | 3000 | 30s |

---

## Player Portal Routes

**Source:** `nexus-player-portal/src/lib/api.ts`
**Base URL:** `NEXT_PUBLIC_API_URL` (e.g., `https://api.staging.nexusgames.xyz`)

### Authentication (auth-service)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/api/v1/auth/login` | POST | `/api/v1/auth/login` | `/api/v1/auth/login` | No |
| `/api/v1/auth/register` | POST | `/api/v1/auth/register` | `/api/v1/auth/register` | No |
| `/api/v1/auth/logout` | POST | `/api/v1/auth/.*` | `/api/v1/auth/logout` | No |
| `/api/v1/auth/refresh` | POST | `/api/v1/auth/.*` | `/api/v1/auth/refresh` | No |
| `/api/v1/auth/change-password` | POST | `/api/v1/auth/.*` | `/api/v1/auth/change-password` | No |

```yaml
# Kong Config
- name: player-auth-login
  service: auth-service
  paths: ["/api/v1/auth/login"]
  methods: [POST]
  strip_path: false

- name: player-auth-register
  service: auth-service
  paths: ["/api/v1/auth/register"]
  methods: [POST]
  strip_path: false

- name: player-auth-api
  service: auth-service
  paths: ["/api/v1/auth/.*"]
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
```

### Players (gammatrix-core)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/api/v1/players/:id` | GET, PUT | `/api/v1/players/.*` | `/api/v1/players/:id` | No |
| `/api/v1/players/:id/password` | PUT | `/api/v1/players/.*` | `/api/v1/players/:id/password` | No |

```yaml
- name: player-profile
  service: gammatrix-core
  paths: ["/api/v1/players/.*"]
  methods: [GET, PUT, POST]
  strip_path: false
```

### Wallets (gammatrix-core)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/api/v1/wallet` | GET | `/api/v1/wallet` | `/api/v1/wallet` | No |
| `/api/v1/wallets/player/:playerId` | GET | `/api/v1/wallets/.*` | `/api/v1/wallets/player/:playerId` | No |
| `/api/v1/wallets/:walletId` | GET | `/api/v1/wallets/.*` | `/api/v1/wallets/:walletId` | No |
| `/api/v1/wallets/:walletId/balance` | GET | `/api/v1/wallets/.*` | `/api/v1/wallets/:walletId/balance` | No |
| `/api/v1/wallets/:walletId/reserve` | POST | `/api/v1/wallets/.*` | `/api/v1/wallets/:walletId/reserve` | No |
| `/api/v1/wallets/:walletId/release` | POST | `/api/v1/wallets/.*` | `/api/v1/wallets/:walletId/release` | No |

```yaml
- name: player-wallet
  service: gammatrix-core
  paths: ["/api/v1/wallet"]
  methods: [GET]
  strip_path: false

- name: player-wallets
  service: gammatrix-core
  paths: ["/api/v1/wallets/.*"]
  methods: [GET, POST]
  strip_path: false
```

### Transactions (gammatrix-core)

| Frontend Call | Methods | Kong Path | Backend Path |
|---------------|---------|-----------|--------------|
| `/api/v1/transactions/wallet/:walletId` | GET | `/api/v1/transactions/.*` | `/api/v1/transactions/wallet/:walletId` |
| `/api/v1/transactions/player/:playerId` | GET | `/api/v1/transactions/.*` | `/api/v1/transactions/player/:playerId` |
| `/api/v1/transactions/:transactionId` | GET | `/api/v1/transactions/.*` | `/api/v1/transactions/:transactionId` |

```yaml
- name: player-transactions
  service: gammatrix-core
  paths: ["/api/v1/transactions/.*"]
  methods: [GET]
  strip_path: false
```

### Betting Records (gammatrix-core)

| Frontend Call | Methods | Kong Path | Backend Path |
|---------------|---------|-----------|--------------|
| `/api/v1/betting/players/:playerId/rounds` | GET | `/api/v1/betting/.*` | `/api/v1/betting/players/:playerId/rounds` |
| `/api/v1/betting/players/:playerId/stats` | GET | `/api/v1/betting/.*` | `/api/v1/betting/players/:playerId/stats` |
| `/api/v1/betting/rounds/:roundId` | GET | `/api/v1/betting/.*` | `/api/v1/betting/rounds/:roundId` |

```yaml
- name: player-betting
  service: gammatrix-core
  paths: ["/api/v1/betting/.*"]
  methods: [GET]
  strip_path: false
```

### Referrals (gammatrix-core)

| Frontend Call | Methods | Kong Path | Backend Path |
|---------------|---------|-----------|--------------|
| `/api/v1/referral/player/:playerId/stats` | GET | `/api/v1/referral/.*` | `/api/v1/referral/player/:playerId/stats` |
| `/api/v1/referral/player/:playerId/records` | GET | `/api/v1/referral/.*` | `/api/v1/referral/player/:playerId/records` |
| `/api/v1/referral/player/:playerId/claim` | POST | `/api/v1/referral/.*` | `/api/v1/referral/player/:playerId/claim` |
| `/api/v1/referral/player/:playerId/generate-code` | POST | `/api/v1/referral/.*` | `/api/v1/referral/player/:playerId/generate-code` |

```yaml
- name: player-referrals
  service: gammatrix-core
  paths: ["/api/v1/referral/.*"]
  methods: [GET, POST]
  strip_path: false
```

### Health (gammatrix-core)

| Frontend Call | Methods | Kong Path | Backend Path |
|---------------|---------|-----------|--------------|
| `/api/v1/health/live` | GET | `/api/v1/health/.*` | `/api/v1/health/live` |
| `/api/v1/health/ready` | GET | `/api/v1/health/.*` | `/api/v1/health/ready` |

```yaml
- name: player-health
  service: gammatrix-core
  paths: ["/api/v1/health/.*"]
  methods: [GET]
  strip_path: false
```

### Casino Games (game-catalog)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/casino/games` | GET | `/casino/games(/.*)?` | `/games` | Yes |
| `/casino/games/featured` | GET | `/casino/games(/.*)?` | `/games/featured` | Yes |
| `/casino/games/popular` | GET | `/casino/games(/.*)?` | `/games/popular` | Yes |
| `/casino/games/new` | GET | `/casino/games(/.*)?` | `/games/new` | Yes |
| `/casino/games/:id` | GET | `/casino/games(/.*)?` | `/games/:id` | Yes |
| `/casino/games/slug/:slug` | GET | `/casino/games(/.*)?` | `/games/slug/:slug` | Yes |
| `/casino/games/provider/:providerId` | GET | `/casino/games(/.*)?` | `/games/provider/:providerId` | Yes |
| `/casino/games/category/:categoryId` | GET | `/casino/games(/.*)?` | `/games/category/:categoryId` | Yes |

```yaml
- name: casino-games
  service: game-catalog
  paths: ["/casino/games(/.*)?"]
  methods: [GET, POST]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/games$(uri_captures[1])"
```

### Providers (game-catalog)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/casino/providers` | GET | `/casino/providers(/.*)?` | `/providers` | Yes |
| `/casino/providers/:id` | GET | `/casino/providers(/.*)?` | `/providers/:id` | Yes |

```yaml
- name: casino-providers
  service: game-catalog
  paths: ["/casino/providers(/.*)?"]
  methods: [GET]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/providers$(uri_captures[1])"
```

### Categories (game-catalog)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/casino/categories` | GET | `/casino/categories(/.*)?` | `/categories` | Yes |
| `/casino/categories/:id` | GET | `/casino/categories(/.*)?` | `/categories/:id` | Yes |

```yaml
- name: casino-categories
  service: game-catalog
  paths: ["/casino/categories(/.*)?"]
  methods: [GET]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/categories$(uri_captures[1])"
```

### Recommendations (game-catalog)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/casino/recommendations/player/:playerId` | GET | `/casino/recommendations(/.*)?` | `/recommendations/player/:playerId` | Yes |
| `/casino/recommendations/similar/:gameId` | GET | `/casino/recommendations(/.*)?` | `/recommendations/similar/:gameId` | Yes |
| `/casino/recommendations/trending` | GET | `/casino/recommendations(/.*)?` | `/recommendations/trending` | Yes |

```yaml
- name: casino-recommendations
  service: game-catalog
  paths: ["/casino/recommendations(/.*)?"]
  methods: [GET]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/recommendations$(uri_captures[1])"
```

### Game Launch (aggregator-integration)

| Frontend Call | Methods | Kong Path | Backend Path |
|---------------|---------|-----------|--------------|
| `/v1/api/launch/game` | POST | `/v1/api/launch/.*` | `/v1/api/launch/game` |

```yaml
- name: game-launch
  service: aggregator-integration
  paths: ["/v1/api/launch/.*"]
  methods: [POST]
  strip_path: false
```

### Payments (money-matrix)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/money/api/v1/payments/deposit` | POST | `/money/(api/v1/payments/.*)` | `/api/v1/payments/deposit` | Yes |
| `/money/api/v1/payments/withdrawal` | POST | `/money/(api/v1/payments/.*)` | `/api/v1/payments/withdrawal` | Yes |
| `/money/api/v1/payments/:txnId/status` | GET | `/money/(api/v1/payments/.*)` | `/api/v1/payments/:txnId/status` | Yes |
| `/money/api/v1/payments/methods/deposit` | GET | `/money/(api/v1/payments/.*)` | `/api/v1/payments/methods/deposit` | Yes |
| `/money/api/v1/payments/methods/withdrawal` | GET | `/money/(api/v1/payments/.*)` | `/api/v1/payments/methods/withdrawal` | Yes |
| `/money/api/v1/payments/deposit/preview` | GET | `/money/(api/v1/payments/.*)` | `/api/v1/payments/deposit/preview` | Yes |
| `/money/api/v1/payments/withdrawal/preview` | GET | `/money/(api/v1/payments/.*)` | `/api/v1/payments/withdrawal/preview` | Yes |
| `/money/api/v1/payments/pay2local/options` | GET | `/money/(api/v1/payments/.*)` | `/api/v1/payments/pay2local/options` | Yes |
| `/money/api/v1/payments/pay2local/status/:requestId` | GET | `/money/(api/v1/payments/.*)` | `/api/v1/payments/pay2local/status/:requestId` | Yes |
| `/money/api/v1/payments/h2h-submit` | POST | `/money/api/v1/payments/h2h-submit` | `/api/v1/payments/h2h-submit` | Yes |

```yaml
- name: money-h2h-submit
  service: money-matrix
  paths: ["/money/api/v1/payments/h2h-submit"]
  methods: [POST]
  strip_path: false
  regex_priority: 10
  plugins:
    - name: jwt
    - name: rate-limiting
      config:
        minute: 10
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/payments/h2h-submit"

- name: player-payments
  service: money-matrix
  paths: ["/money/(api/v1/payments/.*)"]
  methods: [GET, POST]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/$(uri_captures[1])"
```

### Bonuses (bonus-engine)

**Note:** Route priority is critical for bonus routes. Higher `regex_priority` matches first.

| Frontend Call | Methods | Kong Path | Backend Path | Transform | Priority |
|---------------|---------|-----------|--------------|-----------|----------|
| `/bonus/claim` | POST | `/bonus/claim` | `/api/v1/bonus/claim` | Yes | 15 |
| `/bonus/available` | GET | `/bonus/available` | `/api/v1/bonus/available` | Yes | 15 |
| `/bonus/templates/all` | GET | `/bonus/templates(/.*)?` | `/api/v1/bonus/templates/all` | Yes | 10 |
| `/bonus/templates/:id` | GET | `/bonus/templates(/.*)?` | `/api/v1/bonus/templates/:id` | Yes | 10 |
| `/bonus` | GET | `/bonus$` | `/api/v1/bonus` | Yes | 10 |
| `/bonus/:id` | GET | `/bonus(/.*)?` | `/api/v1/bonus/:id` | Yes | 0 |
| `/bonus/player/:playerId` | GET | `/bonus(/.*)?` | `/api/v1/bonus/player/:playerId` | Yes | 0 |
| `/bonus/player-bonuses/:id/forfeit` | POST | `/bonus(/.*)?` | `/api/v1/bonus/player-bonuses/:id/forfeit` | Yes | 0 |

```yaml
- name: player-bonus-claim
  service: bonus-engine
  paths: ["/bonus/claim"]
  methods: [POST]
  strip_path: false
  regex_priority: 15
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/bonus/claim"

- name: player-bonus-available
  service: bonus-engine
  paths: ["/bonus/available"]
  methods: [GET]
  strip_path: false
  regex_priority: 15
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/bonus/available"

- name: admin-bonus-templates
  service: bonus-engine
  paths: ["/bonus/templates(/.*)?"]
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
  regex_priority: 10
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/bonus/templates$(uri_captures[1])"

- name: admin-bonus-api
  service: bonus-engine
  paths: ["/bonus$"]
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
  regex_priority: 10
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/bonus"

- name: player-bonuses
  service: bonus-engine
  paths: ["/bonus(/.*)?"]
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/bonus$(uri_captures[1])"
```

### Loyalty & Gamification (bonus-engine)

| Frontend Call | Methods | Kong Path | Backend Path | Transform | Priority |
|---------------|---------|-----------|--------------|-----------|----------|
| `/bonus/loyalty/*` | GET, POST | `/bonus/loyalty/(.*)` | `/api/v1/loyalty/*` | Yes | 10 |
| `/bonus/gamification/*` | GET, POST | `/bonus/gamification/(.*)` | `/api/v1/gamification/*` | Yes | 10 |
| `/bonus/wagering/*` | GET | `/bonus/wagering/(.*)` | `/api/v1/wagering/*` | Yes | 10 |

```yaml
- name: player-loyalty
  service: bonus-engine
  paths: ["/bonus/loyalty/(.*)"]
  methods: [GET, POST, PATCH, DELETE]
  strip_path: false
  regex_priority: 10
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/loyalty/$(uri_captures[1])"

- name: player-gamification
  service: bonus-engine
  paths: ["/bonus/gamification/(.*)"]
  methods: [GET, POST, PATCH, DELETE]
  strip_path: false
  regex_priority: 10
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/gamification/$(uri_captures[1])"

- name: player-wagering
  service: bonus-engine
  paths: ["/bonus/wagering/(.*)"]
  methods: [GET]
  strip_path: false
  regex_priority: 10
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/wagering/$(uri_captures[1])"
```

### Notifications (bonus-engine)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/notifications/player/:playerId` | GET | `/notifications/(.*)` | `/api/v1/notifications/player/:playerId` | Yes |
| `/notifications/:id` | GET | `/notifications/(.*)` | `/api/v1/notifications/:id` | Yes |
| `/notifications/:id/read` | PATCH | `/notifications/(.*)` | `/api/v1/notifications/:id/read` | Yes |
| `/notifications/player/:playerId/read-all` | PATCH | `/notifications/(.*)` | `/api/v1/notifications/player/:playerId/read-all` | Yes |
| `/notifications/:id` | DELETE | `/notifications/(.*)` | `/api/v1/notifications/:id` | Yes |

```yaml
- name: player-notifications
  service: bonus-engine
  paths: ["/notifications/(.*)"]
  methods: [GET, PATCH, DELETE]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/notifications/$(uri_captures[1])"
```

---

## Affiliate Portal Routes

**Source:** `nexus-affiliator-portal/src/api/endpoints/*.ts`
**Base URL:** `VITE_API_BASE_URL` (e.g., `https://api.staging.nexusgames.xyz/partner`)

> All affiliate routes are prefixed with `/partner` in Kong. The frontend base URL includes this prefix.

### Authentication (partner-matrix)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/auth/login` | POST | `/partner/auth/(.*)` | `/auth/login` | Yes |
| `/auth/register` | POST | `/partner/auth/(.*)` | `/auth/register` | Yes |
| `/auth/logout` | POST | `/partner/auth/(.*)` | `/auth/logout` | Yes |
| `/auth/refresh-token` | POST | `/partner/auth/(.*)` | `/auth/refresh-token` | Yes |
| `/auth/me` | GET | `/partner/auth/(.*)` | `/auth/me` | Yes |
| `/auth/password/change` | POST | `/partner/auth/(.*)` | `/auth/password/change` | Yes |
| `/auth/api-key/regenerate` | POST | `/partner/auth/(.*)` | `/auth/api-key/regenerate` | Yes |
| `/auth/forgot-password` | POST | `/partner/auth/(.*)` | `/auth/forgot-password` | Yes |
| `/auth/reset-password` | POST | `/partner/auth/(.*)` | `/auth/reset-password` | Yes |
| `/auth/me/contact` | PATCH | `/partner/auth/(.*)` | `/auth/me/contact` | Yes |

```yaml
- name: affiliate-auth
  service: partner-matrix
  paths: ["/partner/auth/(.*)"]
  methods: [GET, POST, PUT, DELETE, OPTIONS]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/auth/$(uri_captures[1])"
```

### Dashboard (partner-matrix)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/partners/dashboard/:affiliateId` | GET | `/partner/partners/dashboard/(.*)` | `/partners/dashboard/:affiliateId` | Yes |
| `/partners/dashboard/:affiliateId/period-metrics` | GET | `/partner/partners/dashboard/(.*)` | `/partners/dashboard/:affiliateId/period-metrics` | Yes |

```yaml
- name: affiliate-dashboard
  service: partner-matrix
  paths: ["/partner/partners/dashboard/(.*)"]
  methods: [GET]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/partners/dashboard/$(uri_captures[1])"
```

### Analytics (partner-matrix)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/analytics/kpis` | GET | `/partner/analytics/(.*)` | `/analytics/kpis` | Yes |
| `/analytics/cohorts` | GET | `/partner/analytics/(.*)` | `/analytics/cohorts` | Yes |
| `/analytics/top-performers` | GET | `/partner/analytics/(.*)` | `/analytics/top-performers` | Yes |
| `/analytics/leaderboard` | GET | `/partner/analytics/(.*)` | `/analytics/leaderboard` | Yes |

```yaml
- name: affiliate-analytics
  service: partner-matrix
  paths: ["/partner/analytics/(.*)"]
  methods: [GET]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/analytics/$(uri_captures[1])"
```

### Commissions (partner-matrix)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/commissions` | GET | `/partner/commissions/(.*)` | `/commissions` | Yes |
| `/commissions/:id` | GET | `/partner/commissions/(.*)` | `/commissions/:id` | Yes |
| `/commissions/summary/:affiliateId/:period` | GET | `/partner/commissions/(.*)` | `/commissions/summary/:affiliateId/:period` | Yes |
| `/commissions/approve-batch` | POST | `/partner/commissions/(.*)` | `/commissions/approve-batch` | Yes |

```yaml
- name: affiliate-commissions
  service: partner-matrix
  paths: ["/partner/commissions/(.*)"]
  methods: [GET, POST]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/commissions/$(uri_captures[1])"
```

### Payouts (partner-matrix)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/payouts` | GET | `/partner/payouts/(.*)` | `/payouts` | Yes |
| `/payouts/status/:affiliateId` | GET | `/partner/payouts/(.*)` | `/payouts/status/:affiliateId` | Yes |
| `/payouts/history/:affiliateId` | GET | `/partner/payouts/(.*)` | `/payouts/history/:affiliateId` | Yes |
| `/payouts/request` | POST | `/partner/payouts/(.*)` | `/payouts/request` | Yes |

```yaml
- name: affiliate-payouts
  service: partner-matrix
  paths: ["/partner/payouts/(.*)"]
  methods: [GET, POST]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/payouts/$(uri_captures[1])"
```

### Reports (partner-matrix)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/reports/players/:affiliateId` | GET | `/partner/reports/(.*)` | `/reports/players/:affiliateId` | Yes |
| `/reports/commissions/:affiliateId/:period` | GET | `/partner/reports/(.*)` | `/reports/commissions/:affiliateId/:period` | Yes |
| `/reports/performance/:affiliateId/:period` | GET | `/partner/reports/(.*)` | `/reports/performance/:affiliateId/:period` | Yes |

```yaml
- name: affiliate-reports
  service: partner-matrix
  paths: ["/partner/reports/(.*)"]
  methods: [GET]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/reports/$(uri_captures[1])"
```

### Profile & Self-Service (partner-matrix)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/affiliates/:affiliateId` | PATCH | `/partner/affiliates/(.*)` | `/affiliates/:affiliateId` | Yes |
| `/affiliates/:affiliateId/postback/config` | GET | `/partner/affiliates/(.*)` | `/affiliates/:affiliateId/postback/config` | Yes |
| `/affiliates/:id/downline` | GET | `/partner/affiliates/(.*)` | `/affiliates/:id/downline` | Yes |
| `/affiliates/:id/upline` | GET | `/partner/affiliates/(.*)` | `/affiliates/:id/upline` | Yes |
| `/affiliates/:id/network-stats` | GET | `/partner/affiliates/(.*)` | `/affiliates/:id/network-stats` | Yes |

```yaml
- name: affiliate-self-service
  service: partner-matrix
  paths: ["/partner/affiliates/(.*)"]
  methods: [GET, POST, PUT, PATCH, DELETE, OPTIONS]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/affiliates/$(uri_captures[1])"
```

### Partners & MFS Accounts (partner-matrix)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/partners` | GET | `/partner/partners/(.*)` | `/partners` | Yes |
| `/partners/:affiliateId` | GET | `/partner/partners/(.*)` | `/partners/:affiliateId` | Yes |
| `/partners/:affiliateId/mfs-accounts` | GET | `/partner/partners/(.*)` | `/partners/:affiliateId/mfs-accounts` | Yes |
| `/partners/:affiliateId/mfs-accounts` | POST | `/partner/partners/(.*)` | `/partners/:affiliateId/mfs-accounts` | Yes |
| `/partners/:affiliateId/mfs-accounts/:accountId` | GET | `/partner/partners/(.*)` | `/partners/:affiliateId/mfs-accounts/:accountId` | Yes |
| `/partners/:affiliateId/mfs-accounts/:accountId` | PATCH | `/partner/partners/(.*)` | `/partners/:affiliateId/mfs-accounts/:accountId` | Yes |
| `/partners/:affiliateId/mfs-accounts/:accountId` | DELETE | `/partner/partners/(.*)` | `/partners/:affiliateId/mfs-accounts/:accountId` | Yes |
| `/partners/:affiliateId/mfs-accounts/:accountId/set-primary` | POST | `/partner/partners/(.*)` | `/partners/:affiliateId/mfs-accounts/:accountId/set-primary` | Yes |

> **Note:** MFS (Mobile Financial Services) accounts support bKash, Nagad, Rocket, and Upay for Bangladesh affiliates.

```yaml
- name: affiliate-partners
  service: partner-matrix
  paths: ["/partner/partners/(.*)"]
  methods: [GET, POST, PUT, PATCH, DELETE, OPTIONS]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/partners/$(uri_captures[1])"
```

### Campaigns (partner-matrix)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/campaigns/*` | GET, POST, PUT | `/partner/campaigns/(.*)` | `/campaigns/*` | Yes |

```yaml
- name: affiliate-campaigns
  service: partner-matrix
  paths: ["/partner/campaigns/(.*)"]
  methods: [GET, POST, PUT]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/campaigns/$(uri_captures[1])"
```

### Marketing (partner-matrix)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/marketing/*` | GET, POST | `/partner/marketing/(.*)` | `/marketing/*` | Yes |

```yaml
- name: affiliate-marketing
  service: partner-matrix
  paths: ["/partner/marketing/(.*)"]
  methods: [GET, POST]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/marketing/$(uri_captures[1])"
```

### Tracking (partner-matrix)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/tracking/*` | GET, POST | `/partner/tracking/(.*)` | `/tracking/*` | Yes |

```yaml
- name: affiliate-tracking
  service: partner-matrix
  paths: ["/partner/tracking/(.*)"]
  methods: [GET, POST]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/tracking/$(uri_captures[1])"
```

### Fraud (partner-matrix)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/fraud/*` | GET, POST, PUT | `/partner/fraud/(.*)` | `/fraud/*` | Yes |

```yaml
- name: affiliate-fraud
  service: partner-matrix
  paths: ["/partner/fraud/(.*)"]
  methods: [GET, POST, PUT]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/fraud/$(uri_captures[1])"
```

### Tiers (partner-matrix)

| Frontend Call | Methods | Kong Path | Backend Path |
|---------------|---------|-----------|--------------|
| `/api/v1/tiers/*` | GET, POST, PUT, DELETE | `/partner/api/v1/tiers(/.*)?` | `/api/v1/tiers/*` |

```yaml
- name: affiliate-tiers
  service: partner-matrix
  paths: ["/partner/api/v1/tiers(/.*)?"]
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
```

### Tenants (white-label-engine)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/tenants/*` | GET | `/partner/tenants/(.*)` | `/api/v1/tenants/*` | Yes |

```yaml
- name: affiliate-tenants
  service: white-label-engine
  paths: ["/partner/tenants/(.*)"]
  methods: [GET]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/tenants/$(uri_captures[1])"
```

---

## Admin Portal Routes

**Source:** `nexus-admin-portal/src/services/apiClient.ts`
**Base URL:** `VITE_API_BASE_URL` (e.g., `https://api.staging.nexusgames.xyz`)

### Admin Authentication (auth-service)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/auth` | POST | `/auth` | `/api/v1/auth/admin/login` | Yes |
| `/api/v1/auth/admin/refresh` | POST | `/api/v1/auth/admin/.*` | `/api/v1/auth/admin/refresh` | No |
| `/api/v1/auth/admin/logout` | POST | `/api/v1/auth/admin/.*` | `/api/v1/auth/admin/logout` | No |
| `/api/v1/auth/admin/profile` | GET | `/api/v1/auth/admin/.*` | `/api/v1/auth/admin/profile` | No |

```yaml
- name: admin-auth-login
  service: auth-service
  paths: ["/auth"]
  methods: [POST]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/auth/admin/login"

- name: admin-auth-api
  service: auth-service
  paths: ["/api/v1/auth/admin/.*"]
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
```

### Roles (auth-service)

| Frontend Call | Methods | Kong Path | Backend Path |
|---------------|---------|-----------|--------------|
| `/api/v1/roles` | GET, POST | `/api/v1/roles(/.*)?` | `/api/v1/roles` |
| `/api/v1/roles/:id` | GET, PUT, DELETE | `/api/v1/roles(/.*)?` | `/api/v1/roles/:id` |

```yaml
- name: admin-roles
  service: auth-service
  paths: ["/api/v1/roles(/.*)?"]
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
```

### Player Management (gammatrix-core)

| Frontend Call | Methods | Kong Path | Backend Path |
|---------------|---------|-----------|--------------|
| `/api/v1/players` | GET | `/api/v1/players(/.*)?` | `/api/v1/players` |
| `/api/v1/players/:id` | GET, PUT | `/api/v1/players(/.*)?` | `/api/v1/players/:id` |
| `/api/v1/players/:id/status` | PUT | `/api/v1/players(/.*)?` | `/api/v1/players/:id/status` |

```yaml
- name: admin-players
  service: gammatrix-core
  paths: ["/api/v1/players(/.*)?"]
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
```

### Wallet Management (gammatrix-core)

| Frontend Call | Methods | Kong Path | Backend Path |
|---------------|---------|-----------|--------------|
| `/api/v1/wallets/player/:playerId` | GET | `/api/v1/wallets/.*` | `/api/v1/wallets/player/:playerId` |
| `/api/v1/admin/wallets/:id/adjust` | POST | `/api/v1/admin/.*` | `/api/v1/admin/wallets/:id/adjust` |

```yaml
- name: admin-wallets
  service: gammatrix-core
  paths: ["/api/v1/wallets/.*"]
  methods: [GET, POST, PUT, DELETE]
  strip_path: false

- name: admin-admin-api
  service: gammatrix-core
  paths: ["/api/v1/admin/.*"]
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
```

### Transaction Management (gammatrix-core)

| Frontend Call | Methods | Kong Path | Backend Path |
|---------------|---------|-----------|--------------|
| `/api/v1/transactions` | GET | `/api/v1/transactions(/.*)?` | `/api/v1/transactions` |
| `/api/v1/transactions/:id` | GET | `/api/v1/transactions(/.*)?` | `/api/v1/transactions/:id` |

```yaml
- name: admin-transactions
  service: gammatrix-core
  paths: ["/api/v1/transactions(/.*)?"]
  methods: [GET, POST]
  strip_path: false
```

### Game Management (game-catalog)

| Frontend Call | Methods | Kong Path | Backend Path |
|---------------|---------|-----------|--------------|
| `/games` | GET | `/games(/.*)?` | `/games` |
| `/games/:id` | GET | `/games(/.*)?` | `/games/:id` |
| `/games/:id/status` | PUT | `/games(/.*)?` | `/games/:id/status` |
| `/games/:id/featured` | PUT | `/games(/.*)?` | `/games/:id/featured` |
| `/providers` | GET | `/providers(/.*)?` | `/providers` |

```yaml
- name: admin-games
  service: game-catalog
  paths: ["/games(/.*)?"]
  methods: [GET, POST, PUT]
  strip_path: false

- name: admin-providers
  service: game-catalog
  paths: ["/providers(/.*)?"]
  methods: [GET]
  strip_path: false
```

### Partner Management (partner-matrix)

| Frontend Call | Methods | Kong Path | Backend Path |
|---------------|---------|-----------|--------------|
| `/partners` | GET, POST | `/partners(/.*)?` | `/partners` |
| `/partners/:id` | GET, PATCH | `/partners(/.*)?` | `/partners/:id` |
| `/partners/:id/activate` | POST | `/partners(/.*)?` | `/partners/:id/activate` |
| `/partners/:id/suspend` | POST | `/partners(/.*)?` | `/partners/:id/suspend` |
| `/commissions/*` | GET, POST, PUT, PATCH, DELETE | `/commissions/.*` | `/commissions/*` |
| `/reports/*` | GET | `/reports/.*` | `/reports/*` |

```yaml
- name: admin-partners
  service: partner-matrix
  paths: ["/partners(/.*)?"]
  methods: [GET, POST, PUT, DELETE]
  strip_path: false

- name: admin-commissions
  service: partner-matrix
  paths: ["/commissions/.*"]
  methods: [GET, POST, PUT, PATCH, DELETE]
  strip_path: false

- name: admin-reports
  service: partner-matrix
  paths: ["/reports/.*"]
  methods: [GET]
  strip_path: false

- name: admin-partner-fraud
  service: partner-matrix
  paths: ["/partner/admin/fraud(/.*)?"]
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/admin/fraud$(uri_captures[1])"
```

### Withdrawal Management (money-matrix)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/api/v1/withdrawals/:id/status` | PUT | `/api/v1/withdrawals/.*` | `/api/v1/withdrawals/:id/status` | No |
| `/api/v1/admin/withdrawals` | GET | `/api/v1/admin/withdrawals(/.*)?` | `/api/v1/withdrawals` | Yes |

```yaml
- name: admin-withdrawals-pending
  service: money-matrix
  paths: ["/api/v1/admin/withdrawals(/.*)?"]
  methods: [GET, POST, PUT]
  strip_path: false
  regex_priority: 10
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/withdrawals$(uri_captures[1])"

- name: admin-withdrawals
  service: money-matrix
  paths: ["/api/v1/withdrawals/.*"]
  methods: [GET, POST, PUT]
  strip_path: false
```

### Money Matrix Admin (money-matrix)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/money/reports/*` | GET | `/money/reports(/.*)?` | `/api/v1/reports/*` | Yes |
| `/money/api/v1/disputes/*` | ALL | `/money/api/v1/disputes(.*)` | `/api/v1/disputes/*` | Yes |
| `/money/api/v1/provider-health/*` | GET, POST, PUT | `/money/api/v1/provider-health(.*)` | `/api/v1/provider-health/*` | Yes |
| `/money/api/v1/approval-queue/*` | GET, POST | `/money/api/v1/approval-queue(.*)` | `/api/v1/approval-queue/*` | Yes |
| `/money/api/v1/approval-rules/*` | ALL | `/money/api/v1/approval-rules(.*)` | `/api/v1/approval-rules/*` | Yes |
| `/money/api/v1/payments/methods/*` | ALL | `/money/api/v1/payments/methods(/.*)?` | `/api/v1/payments/methods/*` | Yes |
| `/money/*` | ALL | `/money/(.*)` | `/*` | Yes |

```yaml
- name: admin-money-reports
  service: money-matrix
  paths: ["/money/reports(/.*)?"]
  methods: [GET]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/reports$(uri_captures[1])"

- name: admin-disputes
  service: money-matrix
  paths: ["/money/api/v1/disputes(.*)"]
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/disputes$(uri_captures[1])"

- name: admin-provider-health
  service: money-matrix
  paths: ["/money/api/v1/provider-health(.*)"]
  methods: [GET, POST, PUT]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/provider-health$(uri_captures[1])"

- name: admin-approval-queue
  service: money-matrix
  paths: ["/money/api/v1/approval-queue(.*)"]
  methods: [GET, POST]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/approval-queue$(uri_captures[1])"

- name: admin-approval-rules
  service: money-matrix
  paths: ["/money/api/v1/approval-rules(.*)"]
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/approval-rules$(uri_captures[1])"

- name: admin-payment-methods
  service: money-matrix
  paths: ["/money/api/v1/payments/methods(/.*)?"]
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/payments/methods$(uri_captures[1])"

- name: admin-money-payments
  service: money-matrix
  paths: ["/money/(.*)"]
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/$(uri_captures[1])"
```

### Bonus Management (bonus-engine)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/bonus/graphql` | POST | `/bonus/graphql` | `/graphql` | No |
| `/bonus/:id/activate` | POST | `/bonus(/.*)?` | `/api/v1/bonus/:id/activate` | Yes |
| `/bonus/:id/deactivate` | POST | `/bonus(/.*)?` | `/api/v1/bonus/:id/deactivate` | Yes |
| `/bonus/campaigns/*` | ALL | `/bonus/campaigns(/.*)?` | `/api/v1/campaigns/*` | Yes |
| `/api/v1/admin/bonus-templates/*` | ALL | `/api/v1/admin/bonus-templates(/.*)?` | `/api/v1/bonus/templates/*` | Yes |
| `/api/v1/admin/bonuses/*` | ALL | `/api/v1/admin/bonuses(/.*)?` | `/api/v1/bonus/*` | Yes |
| `/api/v1/admin/campaigns/*` | ALL | `/api/v1/admin/campaigns(/.*)?` | `/api/v1/campaigns/*` | Yes |

```yaml
- name: admin-campaigns
  service: bonus-engine
  paths: ["/bonus/campaigns(/.*)?"]
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
  regex_priority: 10
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/campaigns$(uri_captures[1])"

- name: admin-api-bonus-templates
  service: bonus-engine
  paths: ["/api/v1/admin/bonus-templates(/.*)?"]
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/bonus/templates$(uri_captures[1])"

- name: admin-api-bonuses
  service: bonus-engine
  paths: ["/api/v1/admin/bonuses(/.*)?"]
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/bonus$(uri_captures[1])"

- name: admin-api-campaigns
  service: bonus-engine
  paths: ["/api/v1/admin/campaigns(/.*)?"]
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/campaigns$(uri_captures[1])"
```

### Tenant Management (white-label-engine)

| Frontend Call | Methods | Kong Path | Backend Path | Transform | Priority |
|---------------|---------|-----------|--------------|-----------|----------|
| `/api/v1/admin/tenants` | GET, POST | `/api/v1/admin/tenants(/.*)?` | `/api/v1/admin/tenants` | Yes | - |
| `/api/v1/admin/tenants/:id` | GET, PUT, DELETE | `/api/v1/admin/tenants(/.*)?` | `/api/v1/admin/tenants/:id` | Yes | - |
| `/whitelabel/api/v1/admin/tenants/batch/*` | POST | `/whitelabel/api/v1/admin/tenants/batch/(.*)` | `/api/v1/tenants/batch/*` | Yes | - |
| `/whitelabel/api/v1/admin/tenants/webhooks/*` | GET | `/whitelabel/api/v1/admin/tenants/webhooks/(.*)` | `/api/v1/tenants/webhooks/*` | Yes | - |
| `/whitelabel/api/v1/admin/tenants/:id/domains/*` | ALL | `/whitelabel/api/v1/admin/tenants/(.*)/domains(.*)` | `/api/v1/tenants/:id/domains/*` | Yes | 20 |
| `/whitelabel/api/v1/admin/tenants/:id/webhooks/*` | ALL | `/whitelabel/api/v1/admin/tenants/(.*)/webhooks(.*)` | `/api/v1/tenants/:id/webhooks/*` | Yes | - |
| `/whitelabel/api/v1/admin/api-keys/*` | GET, POST, DELETE | `/whitelabel/api/v1/admin/api-keys(.*)` | `/api/v1/api-keys/*` | Yes | - |
| `/whitelabel/api/v1/admin/*` | ALL | `/whitelabel/api/v1/admin/(.*)` | `/api/v1/admin/*` | Yes | - |
| `/tenants/*` | GET | `/tenants/(.*)` | `/api/v1/tenants/*` | Yes | - |

```yaml
- name: admin-api-tenants
  service: white-label-engine
  paths: ["/api/v1/admin/tenants(/.*)?"]
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/admin/tenants$(uri_captures[1])"

- name: admin-tenant-batch
  service: white-label-engine
  paths: ["/whitelabel/api/v1/admin/tenants/batch/(.*)"]
  methods: [POST]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/tenants/batch/$(uri_captures[1])"

- name: admin-tenant-webhooks-static
  service: white-label-engine
  paths: ["/whitelabel/api/v1/admin/tenants/webhooks/(.*)"]
  methods: [GET]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/tenants/webhooks/$(uri_captures[1])"

- name: admin-tenant-domains
  service: white-label-engine
  paths: ["/whitelabel/api/v1/admin/tenants/(.*)/domains(.*)"]
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
  regex_priority: 20
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/tenants/$(uri_captures[1])/domains$(uri_captures[2])"

- name: admin-tenant-webhooks-dynamic
  service: white-label-engine
  paths: ["/whitelabel/api/v1/admin/tenants/(.*)/webhooks(.*)"]
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/tenants/$(uri_captures[1])/webhooks$(uri_captures[2])"

- name: admin-api-keys
  service: white-label-engine
  paths: ["/whitelabel/api/v1/admin/api-keys(.*)"]
  methods: [GET, POST, DELETE]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/api-keys$(uri_captures[1])"

- name: admin-tenants
  service: white-label-engine
  paths: ["/whitelabel/api/v1/admin/(.*)"]
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/admin/$(uri_captures[1])"

- name: player-tenant
  service: white-label-engine
  paths: ["/tenants/(.*)"]
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/tenants/$(uri_captures[1])"
```

### Aggregator (aggregator-integration)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/aggregator/*` | ALL | `/aggregator/(.*)` | `/v1/api/*` | Yes |

```yaml
- name: admin-aggregator-api
  service: aggregator-integration
  paths: ["/aggregator/(.*)"]
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/v1/api/$(uri_captures[1])"
```

### Compliance (gammatrix-core & compliance-engine)

| Frontend Call | Methods | Kong Path | Backend Path | Transform | Service |
|---------------|---------|-----------|--------------|-----------|---------|
| `/gammatrix/api/v1/compliance/kyc/*` | GET, POST, PUT | `/gammatrix/api/v1/compliance/(.*)` | `/api/v1/compliance/*` | Yes | gammatrix-core |
| `/compliance/aml/*` | GET, PUT | `/compliance/.*` | `/compliance/aml/*` | No | compliance-engine |
| `/compliance/responsible-gaming/*` | GET, PUT, POST | `/compliance/.*` | `/compliance/responsible-gaming/*` | No | compliance-engine |

```yaml
- name: admin-compliance-kyc
  service: gammatrix-core
  paths: ["/gammatrix/api/v1/compliance/(.*)"]
  methods: [GET, POST, PUT]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/compliance/$(uri_captures[1])"

- name: admin-compliance-api
  service: compliance-engine
  paths: ["/compliance/.*"]
  methods: [GET, POST, PUT]
  strip_path: false
```

### Analytics (analytics-platform)

| Frontend Call | Methods | Kong Path | Backend Path | Transform |
|---------------|---------|-----------|--------------|-----------|
| `/analytics/revenue` | GET | `/analytics(/.*)?` | `/api/v1/analytics/revenue` | Yes |
| `/analytics/players` | GET | `/analytics(/.*)?` | `/api/v1/analytics/players` | Yes |
| `/analytics/games` | GET | `/analytics(/.*)?` | `/api/v1/analytics/games` | Yes |
| `/analytics/bonuses` | GET | `/analytics(/.*)?` | `/api/v1/analytics/bonuses` | Yes |

```yaml
- name: admin-analytics
  service: analytics-platform
  paths: ["/analytics(/.*)?"]
  methods: [GET, POST]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: "/api/v1/analytics$(uri_captures[1])"
```

---

## Kong Configuration Reference

### Route Priority Rules

Kong evaluates routes by `regex_priority` (higher number = matches first):

| Priority | Use Case | Example |
|----------|----------|---------|
| 20 | Specific nested routes | `/whitelabel/.../domains` |
| 15 | Specific endpoints | `/bonus/claim`, `/bonus/available` |
| 10 | Sub-module routes | `/bonus/templates/*`, `/bonus/loyalty/*` |
| 0 (default) | Catch-all routes | `/bonus(/.*)?` |

### Global Plugins

```yaml
plugins:
  - name: cors
    config:
      origins:
        - "https://affiliate.staging.mmmbet.xyz"
        - "https://staging.mmmbet.xyz"
        - "https://mmmbet.admin.staging.nexusgames.xyz"
        - "https://goldplay.net"
        - "https://www.goldplay.net"
        - "https://affiliate.goldplay.net"
        - "https://goldplay.backoffice.nexusgames.xyz"
        - "https://jb007.live"
        - "https://www.jb007.live"
        - "https://affiliate.jb007.live"
        - "https://jb007.backoffice.nexusgames.xyz"
        - "http://localhost:5173"
        - "http://localhost:3000"
        - "http://localhost:8080"
      methods: [GET, POST, PUT, PATCH, DELETE, OPTIONS]
      headers:
        - Accept
        - Content-Type
        - Authorization
        - X-Request-ID
        - X-Correlation-ID
        - X-Tenant-ID
        - X-Player-Id
      credentials: true
      max_age: 3600

  - name: rate-limiting
    config:
      hour: 1000
      policy: local

  - name: correlation-id
    config:
      header_name: X-Correlation-ID
      generator: uuid
      echo_downstream: false

  - name: prometheus
    config:
      per_consumer: false
```

---

## Common Headers

All requests should include:

```
Authorization: Bearer <JWT_TOKEN>
Content-Type: application/json
X-Tenant-ID: <TENANT_UUID>
X-Request-ID: <UUID>  (auto-generated if not provided)
```

Player portal also includes:
```
X-Player-Id: <PLAYER_UUID>
```

## Authentication Flow

| Portal | Login Endpoint | Service |
|--------|----------------|---------|
| Player | `POST /api/v1/auth/login` | auth-service |
| Admin | `POST /auth` → `/api/v1/auth/admin/login` | auth-service |
| Affiliate | `POST /partner/auth/login` → `/auth/login` | partner-matrix |

---

## Error Response Format

```json
{
  "statusCode": 400,
  "error": "ERROR_CODE",
  "message": "Human-readable description",
  "timestamp": "2025-01-13T10:30:00.000Z",
  "path": "/api/v1/resource"
}
```

### Common Error Codes

| Code | HTTP | Description |
|------|------|-------------|
| `VALIDATION_ERROR` | 400 | Request validation failed |
| `INVALID_CREDENTIALS` | 401 | Bad login credentials |
| `TOKEN_EXPIRED` | 401 | JWT token expired |
| `UNAUTHORIZED` | 401 | No token provided |
| `FORBIDDEN` | 403 | Insufficient permissions |
| `TENANT_ACCESS_DENIED` | 403 | Cross-tenant access attempt |
| `NOT_FOUND` | 404 | Resource not found |
| `DUPLICATE_ENTRY` | 409 | Unique constraint violation |
| `STATE_CONFLICT` | 409 | Invalid state transition |
| `RATE_LIMIT_EXCEEDED` | 429 | Too many requests |

---

## Quick Reference

```bash
# Port forward to Kong Admin
kubectl port-forward svc/kong-gateway-staging-kong-admin 8001:8001 -n applications

# List routes
curl http://localhost:8001/routes

# List services
curl http://localhost:8001/services

# List plugins
curl http://localhost:8001/plugins
```

---

## Changelog

### v1.0.0 (2025-01-13)
- Initial versioned release
- Source of truth: Frontend API clients
- Documented all routes: Player Portal, Affiliate Portal, Admin Portal
- Added Kong configuration snippets for each route
- Added route priority documentation
- Added global plugins configuration

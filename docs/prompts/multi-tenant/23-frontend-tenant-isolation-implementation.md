# Prompt 23: Frontend Tenant Isolation Implementation

## Overview

This prompt provides detailed implementation instructions for adding multi-tenant isolation to all three frontend portals. The backend services (partner-matrix, bonus-engine, white-label-engine, etc.) already support multi-tenancy via `X-Tenant-ID` headers and JWT `tenantId` claims.

## Prerequisites

- Backend multi-tenant isolation completed (Phases 1-4)
- Understanding of React Context API
- Familiarity with Next.js/React architecture
- Access to all three portal codebases

---

## Part 1: Shared Tenant Utilities (Create in each portal)

### 1.1 Tenant Detection Utility

Create `src/utils/tenant.ts` in each portal:

```typescript
// src/utils/tenant.ts

export interface TenantInfo {
  tenantId: string;
  slug: string;
  name?: string;
  source: 'domain' | 'subdomain' | 'header' | 'jwt' | 'default';
}

const BASE_DOMAINS = [
  'nexusgames.xyz',
  'nexusgames.com',
  'localhost',
];

/**
 * Extract tenant from subdomain pattern: {tenant}.{portal}.nexusgames.xyz
 * Examples:
 *   - brand1.admin.nexusgames.xyz -> brand1
 *   - brand1.affiliate.nexusgames.xyz -> brand1
 *   - brand1.play.nexusgames.xyz -> brand1
 */
export function getTenantFromSubdomain(hostname: string): string | null {
  for (const baseDomain of BASE_DOMAINS) {
    if (hostname.endsWith(baseDomain)) {
      const parts = hostname.replace(`.${baseDomain}`, '').split('.');
      // Pattern: {tenant}.{portal} or just {tenant}
      if (parts.length >= 1 && parts[0] !== 'www') {
        return parts[0];
      }
    }
  }
  return null;
}

/**
 * Check if hostname is a custom domain (not subdomain of base domains)
 */
export function isCustomDomain(hostname: string): boolean {
  return !BASE_DOMAINS.some(base => hostname.endsWith(base));
}

/**
 * Get tenant ID from localStorage (for super admin tenant switching)
 */
export function getStoredTenantId(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('selectedTenantId');
}

/**
 * Store selected tenant ID (for super admin tenant switching)
 */
export function setStoredTenantId(tenantId: string | null): void {
  if (typeof window === 'undefined') return;
  if (tenantId) {
    localStorage.setItem('selectedTenantId', tenantId);
  } else {
    localStorage.removeItem('selectedTenantId');
  }
}

/**
 * Extract tenantId from JWT token payload
 */
export function getTenantFromToken(token: string | null): string | null {
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    return payload.tenantId || null;
  } catch {
    return null;
  }
}

/**
 * Detect tenant from multiple sources with priority
 * Priority: URL subdomain > Custom domain lookup > JWT > localStorage > default
 */
export async function detectTenant(
  hostname: string,
  token: string | null,
  lookupCustomDomain?: (domain: string) => Promise<TenantInfo | null>
): Promise<TenantInfo> {
  // 1. Try subdomain detection
  const subdomainTenant = getTenantFromSubdomain(hostname);
  if (subdomainTenant) {
    return {
      tenantId: subdomainTenant,
      slug: subdomainTenant,
      source: 'subdomain',
    };
  }

  // 2. Try custom domain lookup (for player portal)
  if (isCustomDomain(hostname) && lookupCustomDomain) {
    const domainTenant = await lookupCustomDomain(hostname);
    if (domainTenant) {
      return { ...domainTenant, source: 'domain' };
    }
  }

  // 3. Try JWT token
  const jwtTenant = getTenantFromToken(token);
  if (jwtTenant) {
    return {
      tenantId: jwtTenant,
      slug: jwtTenant,
      source: 'jwt',
    };
  }

  // 4. Try localStorage (super admin selected tenant)
  const storedTenant = getStoredTenantId();
  if (storedTenant) {
    return {
      tenantId: storedTenant,
      slug: storedTenant,
      source: 'header',
    };
  }

  // 5. Default tenant
  return {
    tenantId: 'default',
    slug: 'default',
    source: 'default',
  };
}
```

### 1.2 Tenant Context Provider

Create `src/contexts/TenantContext.tsx`:

```typescript
// src/contexts/TenantContext.tsx
'use client';

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from 'react';
import {
  TenantInfo,
  detectTenant,
  setStoredTenantId,
  getStoredTenantId,
} from '../utils/tenant';

export interface TenantTheme {
  colors: {
    primary: string;
    secondary: string;
    accent: string;
    background: string;
    surface: string;
    text: string;
    textSecondary: string;
    border: string;
    success: string;
    warning: string;
    error: string;
    info: string;
  };
  typography: {
    fontFamily: string;
    fontFamilyHeading: string;
    fontSize: {
      xs: string;
      sm: string;
      base: string;
      lg: string;
      xl: string;
      '2xl': string;
      '3xl': string;
    };
  };
  assets: {
    logoUrl: string | null;
    logoDarkUrl: string | null;
    faviconUrl: string | null;
    bannerUrl: string | null;
  };
  borderRadius: string;
}

export interface TenantConfig {
  id: string;
  name: string;
  slug: string;
  status: 'ACTIVE' | 'SUSPENDED' | 'PENDING' | 'TRIAL';
  tier: 'FREE' | 'STARTER' | 'PROFESSIONAL' | 'ENTERPRISE';
  subdomain: string;
  customDomain?: string;
  ownerEmail: string;
  theme: TenantTheme;
  features: string[];
}

interface TenantContextType {
  // Tenant info
  tenantId: string;
  tenantSlug: string;
  tenantConfig: TenantConfig | null;
  tenantSource: TenantInfo['source'];

  // Loading states
  isLoading: boolean;
  isInitialized: boolean;
  error: string | null;

  // Actions
  switchTenant: (tenantId: string) => void;
  clearTenant: () => void;
  refreshTenant: () => Promise<void>;

  // Helpers
  isSuperAdmin: boolean;
  canSwitchTenants: boolean;

  // API helpers
  getTenantHeader: () => Record<string, string>;
  withTenantFilter: <T extends object>(params: T) => T & { tenantId: string };
}

const TenantContext = createContext<TenantContextType | null>(null);

interface TenantProviderProps {
  children: ReactNode;
  userRoles?: string[];
  userTenantId?: string;
  fetchTenantConfig?: (tenantId: string) => Promise<TenantConfig>;
  lookupCustomDomain?: (domain: string) => Promise<TenantInfo | null>;
}

export function TenantProvider({
  children,
  userRoles = [],
  userTenantId,
  fetchTenantConfig,
  lookupCustomDomain,
}: TenantProviderProps) {
  const [tenantInfo, setTenantInfo] = useState<TenantInfo>({
    tenantId: 'default',
    slug: 'default',
    source: 'default',
  });
  const [tenantConfig, setTenantConfig] = useState<TenantConfig | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isInitialized, setIsInitialized] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSuperAdmin = userRoles.includes('SUPER_ADMIN') || userRoles.includes('super_admin');
  const canSwitchTenants = isSuperAdmin;

  // Initialize tenant detection
  useEffect(() => {
    async function initTenant() {
      setIsLoading(true);
      setError(null);

      try {
        const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
        const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;

        const detected = await detectTenant(hostname, token, lookupCustomDomain);

        // For non-super-admins, enforce their assigned tenant
        if (!isSuperAdmin && userTenantId && detected.tenantId !== userTenantId) {
          setTenantInfo({
            tenantId: userTenantId,
            slug: userTenantId,
            source: 'jwt',
          });
        } else {
          setTenantInfo(detected);
        }

        // Load tenant configuration
        if (fetchTenantConfig) {
          const config = await fetchTenantConfig(detected.tenantId);
          setTenantConfig(config);
          applyTheme(config.theme);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to detect tenant');
        console.error('Tenant detection error:', err);
      } finally {
        setIsLoading(false);
        setIsInitialized(true);
      }
    }

    initTenant();
  }, [userTenantId, isSuperAdmin, fetchTenantConfig, lookupCustomDomain]);

  // Apply theme to document
  const applyTheme = useCallback((theme: TenantTheme) => {
    if (typeof document === 'undefined') return;

    const root = document.documentElement;

    // Apply colors
    Object.entries(theme.colors).forEach(([key, value]) => {
      root.style.setProperty(`--color-${key}`, value);
    });

    // Apply typography
    root.style.setProperty('--font-family', theme.typography.fontFamily);
    root.style.setProperty('--font-family-heading', theme.typography.fontFamilyHeading);
    Object.entries(theme.typography.fontSize).forEach(([key, value]) => {
      root.style.setProperty(`--font-size-${key}`, value);
    });

    // Apply border radius
    root.style.setProperty('--border-radius', theme.borderRadius);

    // Update favicon
    if (theme.assets.faviconUrl) {
      const favicon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (favicon) {
        favicon.href = theme.assets.faviconUrl;
      }
    }
  }, []);

  // Switch tenant (super admin only)
  const switchTenant = useCallback(async (newTenantId: string) => {
    if (!canSwitchTenants) {
      console.warn('User cannot switch tenants');
      return;
    }

    setIsLoading(true);
    setStoredTenantId(newTenantId);

    setTenantInfo({
      tenantId: newTenantId,
      slug: newTenantId,
      source: 'header',
    });

    if (fetchTenantConfig) {
      try {
        const config = await fetchTenantConfig(newTenantId);
        setTenantConfig(config);
        applyTheme(config.theme);
      } catch (err) {
        setError('Failed to load tenant configuration');
      }
    }

    setIsLoading(false);
  }, [canSwitchTenants, fetchTenantConfig, applyTheme]);

  // Clear tenant selection (revert to detected)
  const clearTenant = useCallback(() => {
    setStoredTenantId(null);
    window.location.reload();
  }, []);

  // Refresh tenant config
  const refreshTenant = useCallback(async () => {
    if (!fetchTenantConfig) return;

    setIsLoading(true);
    try {
      const config = await fetchTenantConfig(tenantInfo.tenantId);
      setTenantConfig(config);
      applyTheme(config.theme);
    } catch (err) {
      setError('Failed to refresh tenant');
    }
    setIsLoading(false);
  }, [tenantInfo.tenantId, fetchTenantConfig, applyTheme]);

  // Get X-Tenant-ID header for API calls
  const getTenantHeader = useCallback((): Record<string, string> => {
    return {
      'X-Tenant-ID': tenantInfo.tenantId,
    };
  }, [tenantInfo.tenantId]);

  // Helper to add tenantId to query params
  const withTenantFilter = useCallback(<T extends object>(params: T): T & { tenantId: string } => {
    return {
      ...params,
      tenantId: tenantInfo.tenantId,
    };
  }, [tenantInfo.tenantId]);

  const value: TenantContextType = {
    tenantId: tenantInfo.tenantId,
    tenantSlug: tenantInfo.slug,
    tenantConfig,
    tenantSource: tenantInfo.source,
    isLoading,
    isInitialized,
    error,
    switchTenant,
    clearTenant,
    refreshTenant,
    isSuperAdmin,
    canSwitchTenants,
    getTenantHeader,
    withTenantFilter,
  };

  return (
    <TenantContext.Provider value={value}>
      {children}
    </TenantContext.Provider>
  );
}

export function useTenant(): TenantContextType {
  const context = useContext(TenantContext);
  if (!context) {
    throw new Error('useTenant must be used within a TenantProvider');
  }
  return context;
}

// HOC for tenant-aware components
export function withTenant<P extends object>(
  Component: React.ComponentType<P & { tenant: TenantContextType }>
) {
  return function TenantAwareComponent(props: P) {
    const tenant = useTenant();
    return <Component {...props} tenant={tenant} />;
  };
}
```

### 1.3 API Client with Tenant Headers

Create `src/lib/apiClient.ts`:

```typescript
// src/lib/apiClient.ts
import axios, { AxiosInstance, AxiosRequestConfig, AxiosError } from 'axios';

interface ApiClientConfig {
  baseURL: string;
  getToken: () => string | null;
  getTenantId: () => string;
  onUnauthorized?: () => void;
  onTenantMismatch?: (expected: string, actual: string) => void;
}

export class TenantAwareApiClient {
  private client: AxiosInstance;
  private config: ApiClientConfig;

  constructor(config: ApiClientConfig) {
    this.config = config;
    this.client = axios.create({
      baseURL: config.baseURL,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.setupInterceptors();
  }

  private setupInterceptors(): void {
    // Request interceptor - add auth and tenant headers
    this.client.interceptors.request.use(
      (config) => {
        // Add Authorization header
        const token = this.config.getToken();
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }

        // Add X-Tenant-ID header (CRITICAL for multi-tenancy)
        const tenantId = this.config.getTenantId();
        if (tenantId) {
          config.headers['X-Tenant-ID'] = tenantId;
        }

        return config;
      },
      (error) => Promise.reject(error)
    );

    // Response interceptor - handle errors
    this.client.interceptors.response.use(
      (response) => response,
      async (error: AxiosError) => {
        if (error.response?.status === 401) {
          this.config.onUnauthorized?.();
        }

        // Handle tenant mismatch errors
        if (error.response?.status === 403) {
          const data = error.response.data as any;
          if (data?.code === 'TENANT_MISMATCH') {
            this.config.onTenantMismatch?.(
              data.expectedTenant,
              data.actualTenant
            );
          }
        }

        return Promise.reject(error);
      }
    );
  }

  // Generic request methods
  async get<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
    const response = await this.client.get<T>(url, config);
    return response.data;
  }

  async post<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
    const response = await this.client.post<T>(url, data, config);
    return response.data;
  }

  async put<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
    const response = await this.client.put<T>(url, data, config);
    return response.data;
  }

  async patch<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
    const response = await this.client.patch<T>(url, data, config);
    return response.data;
  }

  async delete<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
    const response = await this.client.delete<T>(url, config);
    return response.data;
  }
}

// Factory function for creating tenant-aware API client
export function createApiClient(
  baseURL: string,
  getTenantId: () => string
): TenantAwareApiClient {
  return new TenantAwareApiClient({
    baseURL,
    getToken: () => {
      if (typeof window === 'undefined') return null;
      return localStorage.getItem('token');
    },
    getTenantId,
    onUnauthorized: () => {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('token');
        window.location.href = '/login';
      }
    },
    onTenantMismatch: (expected, actual) => {
      console.error(`Tenant mismatch: expected ${expected}, got ${actual}`);
      // Optionally redirect to correct tenant portal
    },
  });
}
```

---

## Part 2: Admin Portal Implementation

### 2.1 Super Admin Tenant Selector Component

Create `src/components/TenantSelector.tsx`:

```typescript
// src/components/TenantSelector.tsx
'use client';

import React, { useState, useEffect } from 'react';
import { useTenant } from '../contexts/TenantContext';

interface Tenant {
  id: string;
  name: string;
  slug: string;
  status: string;
}

interface TenantSelectorProps {
  onTenantChange?: (tenantId: string) => void;
}

export function TenantSelector({ onTenantChange }: TenantSelectorProps) {
  const { tenantId, switchTenant, canSwitchTenants, isSuperAdmin } = useTenant();
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  // Only render for super admins
  if (!canSwitchTenants) {
    return null;
  }

  useEffect(() => {
    async function loadTenants() {
      setIsLoading(true);
      try {
        // Fetch all tenants (super admin only)
        const response = await fetch('/api/tenants', {
          headers: {
            Authorization: `Bearer ${localStorage.getItem('token')}`,
          },
        });
        const data = await response.json();
        setTenants(data);
      } catch (error) {
        console.error('Failed to load tenants:', error);
      }
      setIsLoading(false);
    }

    if (isSuperAdmin) {
      loadTenants();
    }
  }, [isSuperAdmin]);

  const handleSelect = (selectedTenantId: string) => {
    switchTenant(selectedTenantId);
    onTenantChange?.(selectedTenantId);
    setIsOpen(false);
  };

  const currentTenant = tenants.find(t => t.id === tenantId);

  return (
    <div className="tenant-selector relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-3 py-2 bg-surface border border-border rounded-md hover:bg-gray-50"
        disabled={isLoading}
      >
        <span className="text-sm font-medium">
          {currentTenant?.name || 'All Tenants'}
        </span>
        <svg
          className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isOpen && (
        <div className="absolute top-full left-0 mt-1 w-64 bg-white border border-border rounded-md shadow-lg z-50 max-h-80 overflow-y-auto">
          {/* All Tenants option */}
          <button
            onClick={() => handleSelect('*')}
            className={`w-full px-4 py-2 text-left text-sm hover:bg-gray-50 ${
              tenantId === '*' ? 'bg-primary/10 text-primary' : ''
            }`}
          >
            <span className="font-medium">All Tenants</span>
            <span className="text-xs text-gray-500 block">View aggregated data</span>
          </button>

          <div className="border-t border-border" />

          {/* Tenant list */}
          {tenants.map((tenant) => (
            <button
              key={tenant.id}
              onClick={() => handleSelect(tenant.id)}
              className={`w-full px-4 py-2 text-left text-sm hover:bg-gray-50 ${
                tenantId === tenant.id ? 'bg-primary/10 text-primary' : ''
              }`}
            >
              <span className="font-medium">{tenant.name}</span>
              <span className="text-xs text-gray-500 block">{tenant.slug}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
```

### 2.2 Tenant Indicator Component

Create `src/components/TenantIndicator.tsx`:

```typescript
// src/components/TenantIndicator.tsx
'use client';

import React from 'react';
import { useTenant } from '../contexts/TenantContext';

export function TenantIndicator() {
  const { tenantConfig, tenantSource, isLoading } = useTenant();

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 px-3 py-1 bg-gray-100 rounded-full animate-pulse">
        <div className="w-3 h-3 rounded-full bg-gray-300" />
        <div className="w-20 h-4 bg-gray-300 rounded" />
      </div>
    );
  }

  if (!tenantConfig) {
    return null;
  }

  const sourceLabels: Record<string, string> = {
    domain: 'Custom Domain',
    subdomain: 'Subdomain',
    header: 'Selected',
    jwt: 'Account',
    default: 'Default',
  };

  return (
    <div className="flex items-center gap-2 px-3 py-1 bg-surface border border-border rounded-full">
      {tenantConfig.theme.assets.logoUrl ? (
        <img
          src={tenantConfig.theme.assets.logoUrl}
          alt={tenantConfig.name}
          className="w-5 h-5 rounded-full object-cover"
        />
      ) : (
        <div
          className="w-5 h-5 rounded-full"
          style={{ backgroundColor: tenantConfig.theme.colors.primary }}
        />
      )}
      <span className="text-sm font-medium">{tenantConfig.name}</span>
      <span className="text-xs text-gray-500">({sourceLabels[tenantSource]})</span>
    </div>
  );
}
```

### 2.3 Update App Providers

Update `src/app/providers.tsx`:

```typescript
// src/app/providers.tsx
'use client';

import React, { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TenantProvider } from '../contexts/TenantContext';
import { AuthProvider, useAuth } from '../contexts/AuthContext';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      refetchOnWindowFocus: false,
    },
  },
});

// Fetch tenant config from API
async function fetchTenantConfig(tenantId: string) {
  const response = await fetch(`/api/tenants/${tenantId}`, {
    headers: {
      Authorization: `Bearer ${localStorage.getItem('token')}`,
    },
  });
  if (!response.ok) throw new Error('Failed to fetch tenant');
  return response.json();
}

function TenantWrapper({ children }: { children: ReactNode }) {
  const { user } = useAuth();

  return (
    <TenantProvider
      userRoles={user?.roles || []}
      userTenantId={user?.tenantId}
      fetchTenantConfig={fetchTenantConfig}
    >
      {children}
    </TenantProvider>
  );
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TenantWrapper>
          {children}
        </TenantWrapper>
      </AuthProvider>
    </QueryClientProvider>
  );
}
```

### 2.4 Update Header/Navigation

Update header to include tenant selector and indicator:

```typescript
// src/components/Header.tsx
'use client';

import React from 'react';
import { TenantSelector } from './TenantSelector';
import { TenantIndicator } from './TenantIndicator';
import { useTenant } from '../contexts/TenantContext';

export function Header() {
  const { isSuperAdmin } = useTenant();

  return (
    <header className="flex items-center justify-between px-6 py-4 bg-white border-b border-border">
      <div className="flex items-center gap-4">
        <h1 className="text-xl font-bold">Admin Portal</h1>
        <TenantIndicator />
      </div>

      <div className="flex items-center gap-4">
        {isSuperAdmin && <TenantSelector />}
        {/* Other header items */}
      </div>
    </header>
  );
}
```

---

## Part 3: Affiliate Portal Implementation

### 3.1 Affiliate Auth Context with Tenant Validation

Create `src/contexts/AffiliateAuthContext.tsx`:

```typescript
// src/contexts/AffiliateAuthContext.tsx
'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { detectTenant, getTenantFromSubdomain } from '../utils/tenant';

interface AffiliateProfile {
  id: string;
  email: string;
  code: string;
  tenantId: string;
  status: string;
}

interface AffiliateAuthContextType {
  affiliate: AffiliateProfile | null;
  tenantId: string;
  isLoading: boolean;
  isAuthenticated: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AffiliateAuthContext = createContext<AffiliateAuthContextType | null>(null);

export function AffiliateAuthProvider({ children }: { children: ReactNode }) {
  const [affiliate, setAffiliate] = useState<AffiliateProfile | null>(null);
  const [tenantId, setTenantId] = useState<string>('default');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Detect tenant on mount
  useEffect(() => {
    const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
    const detected = getTenantFromSubdomain(hostname);
    if (detected) {
      setTenantId(detected);
    }

    // Check for existing session
    const token = localStorage.getItem('affiliate_token');
    if (token) {
      validateSession(token);
    } else {
      setIsLoading(false);
    }
  }, []);

  const validateSession = async (token: string) => {
    try {
      const response = await fetch('/api/affiliate/me', {
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Tenant-ID': tenantId,
        },
      });

      if (response.ok) {
        const profile = await response.json();

        // Validate tenant matches
        if (profile.tenantId !== tenantId && tenantId !== 'default') {
          throw new Error('You do not have access to this platform');
        }

        setAffiliate(profile);
      } else {
        localStorage.removeItem('affiliate_token');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Session validation failed');
      localStorage.removeItem('affiliate_token');
    }
    setIsLoading(false);
  };

  const login = async (email: string, password: string) => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/affiliate/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Tenant-ID': tenantId,  // Include tenant in login
        },
        body: JSON.stringify({ email, password, tenantId }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Login failed');
      }

      const data = await response.json();

      // Validate tenant after login
      if (data.affiliate.tenantId !== tenantId && tenantId !== 'default') {
        throw new Error('Your account is not registered on this platform');
      }

      localStorage.setItem('affiliate_token', data.accessToken);
      setAffiliate(data.affiliate);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem('affiliate_token');
    setAffiliate(null);
  };

  return (
    <AffiliateAuthContext.Provider
      value={{
        affiliate,
        tenantId,
        isLoading,
        isAuthenticated: !!affiliate,
        error,
        login,
        logout,
      }}
    >
      {children}
    </AffiliateAuthContext.Provider>
  );
}

export function useAffiliateAuth() {
  const context = useContext(AffiliateAuthContext);
  if (!context) {
    throw new Error('useAffiliateAuth must be used within AffiliateAuthProvider');
  }
  return context;
}
```

### 3.2 Affiliate API Client

Create `src/lib/affiliateApiClient.ts`:

```typescript
// src/lib/affiliateApiClient.ts
import { createApiClient, TenantAwareApiClient } from './apiClient';

let apiClientInstance: TenantAwareApiClient | null = null;

export function getAffiliateApiClient(tenantId: string): TenantAwareApiClient {
  if (!apiClientInstance) {
    apiClientInstance = createApiClient(
      process.env.NEXT_PUBLIC_PARTNER_API_URL || '/api/partner',
      () => tenantId
    );
  }
  return apiClientInstance;
}

// Hook for use in components
export function useAffiliateApi() {
  const { tenantId } = useAffiliateAuth();
  return getAffiliateApiClient(tenantId);
}
```

---

## Part 4: Player Portal Implementation

### 4.1 Custom Domain Lookup Service

Create `src/services/domainLookup.ts`:

```typescript
// src/services/domainLookup.ts
import { TenantInfo } from '../utils/tenant';

const DOMAIN_CACHE = new Map<string, TenantInfo>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

interface CachedDomain {
  info: TenantInfo;
  timestamp: number;
}

export async function lookupCustomDomain(domain: string): Promise<TenantInfo | null> {
  // Check cache first
  const cached = DOMAIN_CACHE.get(domain) as CachedDomain | undefined;
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.info;
  }

  try {
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL}/tenants/by-domain/${encodeURIComponent(domain)}`
    );

    if (!response.ok) {
      return null;
    }

    const data = await response.json();
    const tenantInfo: TenantInfo = {
      tenantId: data.tenantId,
      slug: data.slug,
      name: data.name,
      source: 'domain',
    };

    // Cache the result
    DOMAIN_CACHE.set(domain, { info: tenantInfo, timestamp: Date.now() } as any);

    return tenantInfo;
  } catch (error) {
    console.error('Domain lookup failed:', error);
    return null;
  }
}
```

### 4.2 Player Auth Context with Cross-Tenant Validation

Create `src/contexts/PlayerAuthContext.tsx`:

```typescript
// src/contexts/PlayerAuthContext.tsx
'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useTenant } from './TenantContext';

interface PlayerProfile {
  id: string;
  email: string;
  username: string;
  tenantId: string;
  currency: string;
  balance: number;
}

interface PlayerAuthContextType {
  player: PlayerProfile | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (data: RegisterData) => Promise<void>;
  logout: () => void;
}

interface RegisterData {
  email: string;
  password: string;
  username: string;
  currency?: string;
  affiliateCode?: string;
}

const PlayerAuthContext = createContext<PlayerAuthContextType | null>(null);

export function PlayerAuthProvider({ children }: { children: ReactNode }) {
  const { tenantId, tenantConfig } = useTenant();
  const [player, setPlayer] = useState<PlayerProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('player_token');
    if (token) {
      validateSession(token);
    } else {
      setIsLoading(false);
    }
  }, [tenantId]);

  const validateSession = async (token: string) => {
    try {
      const response = await fetch('/api/auth/me', {
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Tenant-ID': tenantId,
        },
      });

      if (response.ok) {
        const profile = await response.json();

        // CRITICAL: Validate tenant matches
        if (profile.tenantId !== tenantId) {
          // Player is on wrong portal - redirect them
          const correctDomain = await getPlayerPortalDomain(profile.tenantId);
          if (correctDomain && typeof window !== 'undefined') {
            window.location.href = `https://${correctDomain}`;
            return;
          }
          throw new Error('Please login on your registered platform');
        }

        setPlayer(profile);
      } else {
        localStorage.removeItem('player_token');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Session validation failed');
      localStorage.removeItem('player_token');
    }
    setIsLoading(false);
  };

  const login = async (email: string, password: string) => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Tenant-ID': tenantId,
        },
        body: JSON.stringify({ email, password, tenantId }),
      });

      if (!response.ok) {
        const data = await response.json();

        // Handle cross-tenant login attempt
        if (data.code === 'TENANT_MISMATCH') {
          throw new Error(
            'Your account is registered on a different platform. ' +
            'Please use the correct login page.'
          );
        }

        throw new Error(data.message || 'Login failed');
      }

      const data = await response.json();
      localStorage.setItem('player_token', data.accessToken);
      localStorage.setItem('player_refresh_token', data.refreshToken);
      setPlayer(data.player);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (data: RegisterData) => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Tenant-ID': tenantId,
        },
        body: JSON.stringify({
          ...data,
          tenantId,  // Bind to current tenant
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Registration failed');
      }

      const responseData = await response.json();
      localStorage.setItem('player_token', responseData.accessToken);
      setPlayer(responseData.player);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem('player_token');
    localStorage.removeItem('player_refresh_token');
    setPlayer(null);
  };

  return (
    <PlayerAuthContext.Provider
      value={{
        player,
        isLoading,
        isAuthenticated: !!player,
        error,
        login,
        register,
        logout,
      }}
    >
      {children}
    </PlayerAuthContext.Provider>
  );
}

export function usePlayerAuth() {
  const context = useContext(PlayerAuthContext);
  if (!context) {
    throw new Error('usePlayerAuth must be used within PlayerAuthProvider');
  }
  return context;
}

// Helper to get correct portal domain for a tenant
async function getPlayerPortalDomain(tenantId: string): Promise<string | null> {
  try {
    const response = await fetch(`/api/tenants/${tenantId}/domain`);
    if (response.ok) {
      const data = await response.json();
      return data.playerPortalDomain;
    }
  } catch {
    // Ignore errors
  }
  return null;
}
```

### 4.3 Player Portal App Wrapper

Create `src/app/providers.tsx`:

```typescript
// src/app/providers.tsx (Player Portal)
'use client';

import React, { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TenantProvider } from '../contexts/TenantContext';
import { PlayerAuthProvider } from '../contexts/PlayerAuthContext';
import { lookupCustomDomain } from '../services/domainLookup';

const queryClient = new QueryClient();

async function fetchTenantConfig(tenantId: string) {
  const response = await fetch(`/api/tenants/${tenantId}/public`);
  if (!response.ok) throw new Error('Failed to load platform');
  return response.json();
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <TenantProvider
        fetchTenantConfig={fetchTenantConfig}
        lookupCustomDomain={lookupCustomDomain}
      >
        <PlayerAuthProvider>
          {children}
        </PlayerAuthProvider>
      </TenantProvider>
    </QueryClientProvider>
  );
}
```

### 4.4 Tenant-Specific Payment Methods Component

Create `src/components/PaymentMethods.tsx`:

```typescript
// src/components/PaymentMethods.tsx
'use client';

import React, { useEffect, useState } from 'react';
import { useTenant } from '../contexts/TenantContext';
import { usePlayerAuth } from '../contexts/PlayerAuthContext';

interface PaymentMethod {
  id: string;
  name: string;
  code: string;
  type: 'DEPOSIT' | 'WITHDRAWAL';
  minAmount: number;
  maxAmount: number;
  processingTime: string;
  iconUrl?: string;
}

interface PaymentMethodsProps {
  type: 'DEPOSIT' | 'WITHDRAWAL';
  currency: string;
  onSelect: (method: PaymentMethod) => void;
}

export function PaymentMethods({ type, currency, onSelect }: PaymentMethodsProps) {
  const { tenantId, getTenantHeader } = useTenant();
  const { player } = usePlayerAuth();
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function loadMethods() {
      setIsLoading(true);
      try {
        const endpoint = type === 'DEPOSIT'
          ? '/api/payments/methods/deposit'
          : '/api/payments/methods/withdrawal';

        const response = await fetch(
          `${endpoint}?currency=${currency}`,
          {
            headers: {
              Authorization: `Bearer ${localStorage.getItem('player_token')}`,
              ...getTenantHeader(),  // Include X-Tenant-ID
            },
          }
        );

        if (response.ok) {
          const data = await response.json();
          setMethods(data);
        }
      } catch (error) {
        console.error('Failed to load payment methods:', error);
      }
      setIsLoading(false);
    }

    loadMethods();
  }, [tenantId, type, currency, getTenantHeader]);

  if (isLoading) {
    return <div className="animate-pulse">Loading payment methods...</div>;
  }

  if (methods.length === 0) {
    return (
      <div className="text-center py-8 text-gray-500">
        No {type.toLowerCase()} methods available for {currency}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
      {methods.map((method) => (
        <button
          key={method.id}
          onClick={() => onSelect(method)}
          className="p-4 border border-border rounded-lg hover:border-primary hover:bg-primary/5 transition-colors"
        >
          {method.iconUrl && (
            <img
              src={method.iconUrl}
              alt={method.name}
              className="w-12 h-12 mx-auto mb-2"
            />
          )}
          <div className="text-sm font-medium">{method.name}</div>
          <div className="text-xs text-gray-500">
            {method.minAmount} - {method.maxAmount} {currency}
          </div>
        </button>
      ))}
    </div>
  );
}
```

---

## Part 5: Testing Checklist

### Admin Portal
- [ ] Tenant admin sees only their tenant's data
- [ ] Super admin can switch between tenants using TenantSelector
- [ ] Super admin can view all tenants (null filter)
- [ ] Subdomain detection works correctly
- [ ] Tenant context persists across page refreshes
- [ ] X-Tenant-ID header sent with all API requests

### Affiliate Portal
- [ ] Login includes tenantId in request body
- [ ] X-Tenant-ID header sent with all API requests
- [ ] Cross-tenant login blocked with clear error message
- [ ] Tenant indicator shown in UI header
- [ ] Affiliate profile shows correct tenant binding

### Player Portal
- [ ] Custom domain detection works (maps domain to tenant)
- [ ] Subdomain detection works (tenant.play.domain.com)
- [ ] Theme/branding applied correctly from tenant config
- [ ] Registration creates player in correct tenant
- [ ] Cross-tenant login shows helpful error message
- [ ] Payment methods filtered by tenant
- [ ] Games filtered by tenant

### Security
- [ ] JWT tenantId validated against detected tenant
- [ ] Cross-tenant access attempts logged
- [ ] Tenant header cannot override JWT tenant (except super admin)
- [ ] Token refresh maintains tenant context

---

## Part 6: Testing Configuration

### 6.1 Backend Tenant Setup

Configure the following test tenants in the backend database:

```typescript
// Test Tenant Configurations

// Tenant 1: Sports Betting Brand
{
  id: "sports-bet-365",
  slug: "sports-bet-365",
  name: "Sports Bet 365",
  status: "ACTIVE",
  tier: "PROFESSIONAL",
  customDomain: "www.mmmbet.xyz",
  subdomain: "sports-bet-365",
  ownerEmail: "admin@mmmbet.xyz",
  theme: {
    colors: {
      primary: "#FF6B35",
      secondary: "#004E89",
      accent: "#F77F00",
      background: "#FFFFFF",
      surface: "#F8F9FA",
      text: "#1A1A1A",
      textSecondary: "#6C757D",
      border: "#DEE2E6",
      success: "#28A745",
      warning: "#FFC107",
      error: "#DC3545",
      info: "#17A2B8"
    },
    typography: {
      fontFamily: "'Inter', sans-serif",
      fontFamilyHeading: "'Poppins', sans-serif",
      fontSize: {
        xs: "0.75rem",
        sm: "0.875rem",
        base: "1rem",
        lg: "1.125rem",
        xl: "1.25rem",
        "2xl": "1.5rem",
        "3xl": "1.875rem"
      }
    },
    assets: {
      logoUrl: "https://cdn.mmmbet.xyz/logo.png",
      logoDarkUrl: "https://cdn.mmmbet.xyz/logo-dark.png",
      faviconUrl: "https://cdn.mmmbet.xyz/favicon.ico",
      bannerUrl: "https://cdn.mmmbet.xyz/banner.jpg"
    },
    borderRadius: "8px"
  },
  features: ["SPORTS_BETTING", "LIVE_CASINO", "VIRTUAL_SPORTS", "AFFILIATE_PROGRAM"]
}

// Tenant 2: Casino Brand
{
  id: "casinoroyale",
  slug: "casinoroyale",
  name: "GoldPlay Casino",
  status: "ACTIVE",
  tier: "ENTERPRISE",
  customDomain: "goldplay.net",
  subdomain: "casinoroyale",
  ownerEmail: "admin@goldplay.net",
  theme: {
    colors: {
      primary: "#FFD700",
      secondary: "#1A1A2E",
      accent: "#C5A572",
      background: "#0F0F0F",
      surface: "#1A1A1A",
      text: "#FFFFFF",
      textSecondary: "#B8B8B8",
      border: "#333333",
      success: "#4CAF50",
      warning: "#FF9800",
      error: "#F44336",
      info: "#2196F3"
    },
    typography: {
      fontFamily: "'Roboto', sans-serif",
      fontFamilyHeading: "'Playfair Display', serif",
      fontSize: {
        xs: "0.75rem",
        sm: "0.875rem",
        base: "1rem",
        lg: "1.125rem",
        xl: "1.25rem",
        "2xl": "1.5rem",
        "3xl": "1.875rem"
      }
    },
    assets: {
      logoUrl: "https://cdn.goldplay.net/logo.png",
      logoDarkUrl: "https://cdn.goldplay.net/logo-dark.png",
      faviconUrl: "https://cdn.goldplay.net/favicon.ico",
      bannerUrl: "https://cdn.goldplay.net/banner.jpg"
    },
    borderRadius: "12px"
  },
  features: ["SLOTS", "LIVE_CASINO", "TABLE_GAMES", "VIP_PROGRAM", "CRYPTO_PAYMENTS"]
}
```

#### Create Backend Tenant Records

**Option 1: Using SQL (PostgreSQL)**

```sql
-- Insert test tenants
INSERT INTO "Tenant" (
  id, slug, name, status, tier, "customDomain", subdomain, "ownerEmail",
  theme, features, "createdAt", "updatedAt"
) VALUES
(
  'sports-bet-365',
  'sports-bet-365',
  'Sports Bet 365',
  'ACTIVE',
  'PROFESSIONAL',
  'www.mmmbet.xyz',
  'sports-bet-365',
  'admin@mmmbet.xyz',
  '{"colors":{"primary":"#FF6B35","secondary":"#004E89",...}}',
  ARRAY['SPORTS_BETTING', 'LIVE_CASINO', 'VIRTUAL_SPORTS', 'AFFILIATE_PROGRAM'],
  NOW(),
  NOW()
),
(
  'casinoroyale',
  'casinoroyale',
  'GoldPlay Casino',
  'ACTIVE',
  'ENTERPRISE',
  'goldplay.net',
  'casinoroyale',
  'admin@goldplay.net',
  '{"colors":{"primary":"#FFD700","secondary":"#1A1A2E",...}}',
  ARRAY['SLOTS', 'LIVE_CASINO', 'TABLE_GAMES', 'VIP_PROGRAM', 'CRYPTO_PAYMENTS'],
  NOW(),
  NOW()
);
```

**Option 2: Using Admin API**

```bash
# Create Sports Bet 365 tenant
curl -X POST http://localhost:3000/api/tenants \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $SUPER_ADMIN_TOKEN" \
  -d '{
    "id": "sports-bet-365",
    "slug": "sports-bet-365",
    "name": "Sports Bet 365",
    "customDomain": "www.mmmbet.xyz",
    "ownerEmail": "admin@mmmbet.xyz",
    "tier": "PROFESSIONAL"
  }'

# Create GoldPlay Casino tenant
curl -X POST http://localhost:3000/api/tenants \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $SUPER_ADMIN_TOKEN" \
  -d '{
    "id": "casinoroyale",
    "slug": "casinoroyale",
    "name": "GoldPlay Casino",
    "customDomain": "goldplay.net",
    "ownerEmail": "admin@goldplay.net",
    "tier": "ENTERPRISE"
  }'
```

### 6.2 DNS & Domain Configuration

#### Domain Mapping Overview

| Tenant | Custom Domain | Subdomain Pattern | Portal Type |
|--------|---------------|-------------------|-------------|
| sports-bet-365 | www.mmmbet.xyz | sports-bet-365.* | Player, Affiliate |
| casinoroyale | goldplay.net | casinoroyale.* | Player, Affiliate |

#### Subdomain Structure

```
Player Portal:
  - www.mmmbet.xyz → sports-bet-365 tenant
  - goldplay.net → casinoroyale tenant
  - sports-bet-365.nexusgames.xyz → sports-bet-365 tenant (fallback)
  - casinoroyale.nexusgames.xyz → casinoroyale tenant (fallback)

Affiliate Portal:
  - affilator.mmmbet.xyz → sports-bet-365 tenant
  - affilator.goldplay.net → casinoroyale tenant
  - sports-bet-365.affiliate.nexusgames.xyz → sports-bet-365 tenant (fallback)
  - casinoroyale.affiliate.nexusgames.xyz → casinoroyale tenant (fallback)

Admin Portal:
  - admin.nexusgames.xyz → Tenant selector for super admins
  - sports-bet-365.admin.nexusgames.xyz → sports-bet-365 tenant admin
  - casinoroyale.admin.nexusgames.xyz → casinoroyale tenant admin
```

#### DNS Configuration Steps

**For Development (Local Testing)**

Add to your local `hosts` file:

**Windows:** `C:\Windows\System32\drivers\etc\hosts`
**Mac/Linux:** `/etc/hosts`

```
127.0.0.1 www.mmmbet.xyz
127.0.0.1 affilator.mmmbet.xyz
127.0.0.1 goldplay.net
127.0.0.1 affilator.goldplay.net
127.0.0.1 admin.nexusgames.xyz
127.0.0.1 sports-bet-365.admin.nexusgames.xyz
127.0.0.1 casinoroyale.admin.nexusgames.xyz
```

**For Production/Staging (Azure/Cloudflare)**

Configure DNS A/CNAME records pointing to your frontend hosting:

```
# Sports Bet 365 - mmmbet.xyz
www.mmmbet.xyz           → CNAME → nexus-player-portal.azurewebsites.net
affilator.mmmbet.xyz     → CNAME → nexus-affiliate-portal.azurewebsites.net

# GoldPlay Casino - goldplay.net
goldplay.net             → A     → [Load Balancer IP]
www.goldplay.net         → CNAME → goldplay.net
affilator.goldplay.net   → CNAME → nexus-affiliate-portal.azurewebsites.net

# Admin Portal
admin.nexusgames.xyz     → CNAME → nexus-admin-portal.azurewebsites.net
*.admin.nexusgames.xyz   → CNAME → nexus-admin-portal.azurewebsites.net
```

### 6.3 Frontend Configuration

#### Project Locations

```
Admin Portal:    G:\nexdev\NexusGamesFrontend\nexus-admin-portal
Affiliate Portal: G:\nexdev\NexusGamesFrontend\nexus-affilator-portal
Player Portal:   G:\nexdev\NexusGamesFrontend\nexus-player-portal
```

#### Environment Variables

**Admin Portal** (`nexus-admin-portal/.env.local`):

```bash
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXT_PUBLIC_AUTH_SERVICE_URL=http://localhost:3000/api/auth
NEXT_PUBLIC_PARTNER_API_URL=http://localhost:3002
NEXT_PUBLIC_BASE_DOMAIN=nexusgames.xyz

# Enable tenant detection
NEXT_PUBLIC_ENABLE_MULTI_TENANT=true
NEXT_PUBLIC_DEFAULT_TENANT=default
```

**Affiliate Portal** (`nexus-affilator-portal/.env.local`):

```bash
NEXT_PUBLIC_API_URL=http://localhost:3002
NEXT_PUBLIC_PARTNER_API_URL=http://localhost:3002/api
NEXT_PUBLIC_BASE_DOMAIN=nexusgames.xyz

# Tenant detection from subdomain
NEXT_PUBLIC_ENABLE_MULTI_TENANT=true
NEXT_PUBLIC_REQUIRE_TENANT=true
```

**Player Portal** (`nexus-player-portal/.env.local`):

```bash
NEXT_PUBLIC_API_URL=http://localhost:3000
NEXT_PUBLIC_AUTH_SERVICE_URL=http://localhost:3000/api/auth
NEXT_PUBLIC_GAME_API_URL=http://localhost:3003
NEXT_PUBLIC_MONEY_API_URL=http://localhost:3004
NEXT_PUBLIC_BASE_DOMAIN=nexusgames.xyz

# Custom domain support
NEXT_PUBLIC_ENABLE_MULTI_TENANT=true
NEXT_PUBLIC_ENABLE_CUSTOM_DOMAINS=true
NEXT_PUBLIC_DOMAIN_LOOKUP_URL=http://localhost:3000/api/tenants/by-domain
```

### 6.4 Backend API Requirements

Ensure the following endpoints are implemented and tested:

#### 1. Domain Lookup Endpoint

```typescript
// GET /api/tenants/by-domain/{domain}
// Returns tenant information for a custom domain

Request:
  GET /api/tenants/by-domain/www.mmmbet.xyz

Response: 200 OK
{
  "tenantId": "sports-bet-365",
  "slug": "sports-bet-365",
  "name": "Sports Bet 365",
  "customDomain": "www.mmmbet.xyz"
}

Response: 404 Not Found (if domain not registered)
{
  "statusCode": 404,
  "message": "Domain not found",
  "error": "Not Found"
}
```

#### 2. Public Tenant Configuration Endpoint

```typescript
// GET /api/tenants/{tenantId}/public
// Returns public-facing tenant configuration (no auth required)

Request:
  GET /api/tenants/sports-bet-365/public

Response: 200 OK
{
  "id": "sports-bet-365",
  "name": "Sports Bet 365",
  "slug": "sports-bet-365",
  "status": "ACTIVE",
  "subdomain": "sports-bet-365",
  "customDomain": "www.mmmbet.xyz",
  "theme": {
    "colors": { ... },
    "typography": { ... },
    "assets": { ... },
    "borderRadius": "8px"
  },
  "features": ["SPORTS_BETTING", "LIVE_CASINO", "VIRTUAL_SPORTS"]
}
```

#### 3. Tenant Header Validation

**ALL backend services must:**

- Accept `X-Tenant-ID` header in requests
- Validate JWT `tenantId` claim matches header (except for super admins)
- Filter database queries by tenantId
- Return `403 Forbidden` for tenant mismatches

```typescript
// Example middleware validation

function validateTenantAccess(req, res, next) {
  const headerTenantId = req.headers['x-tenant-id'];
  const jwtTenantId = req.user?.tenantId;
  const isSuperAdmin = req.user?.roles?.includes('SUPER_ADMIN');

  // Super admins can access any tenant
  if (isSuperAdmin) {
    req.tenantId = headerTenantId || jwtTenantId || 'default';
    return next();
  }

  // Regular users must match their JWT tenant
  if (headerTenantId && headerTenantId !== jwtTenantId) {
    return res.status(403).json({
      statusCode: 403,
      message: 'Tenant access denied',
      code: 'TENANT_MISMATCH',
      expectedTenant: jwtTenantId,
      actualTenant: headerTenantId
    });
  }

  req.tenantId = jwtTenantId || 'default';
  next();
}
```

### 6.5 Test User Accounts

Create test users for each tenant:

#### Sports Bet 365 (sports-bet-365)

```typescript
// Test Player
{
  email: "player1@mmmbet.xyz",
  password: "TestPlayer123!",
  tenantId: "sports-bet-365",
  roles: ["PLAYER"]
}

// Test Affiliate
{
  email: "affiliate1@mmmbet.xyz",
  password: "TestAffiliate123!",
  code: "SPORTAFF001",
  tenantId: "sports-bet-365",
  roles: ["AFFILIATE"]
}

// Tenant Admin
{
  email: "admin@mmmbet.xyz",
  password: "AdminPass123!",
  tenantId: "sports-bet-365",
  roles: ["TENANT_ADMIN"]
}
```

#### GoldPlay Casino (casinoroyale)

```typescript
// Test Player
{
  email: "player1@goldplay.net",
  password: "TestPlayer123!",
  tenantId: "casinoroyale",
  roles: ["PLAYER"]
}

// Test Affiliate
{
  email: "affiliate1@goldplay.net",
  password: "TestAffiliate123!",
  code: "GOLDAFF001",
  tenantId: "casinoroyale",
  roles: ["AFFILIATE"]
}

// Tenant Admin
{
  email: "admin@goldplay.net",
  password: "AdminPass123!",
  tenantId: "casinoroyale",
  roles: ["TENANT_ADMIN"]
}
```

#### Super Admin (cross-tenant)

```typescript
{
  email: "superadmin@nexusgames.xyz",
  password: "SuperAdmin123!",
  tenantId: null,
  roles: ["SUPER_ADMIN"]
}
```

### 6.6 Test Scenarios

#### Test 1: Custom Domain Resolution

1. Navigate to `http://www.mmmbet.xyz` (player portal)
2. Verify tenant detected as `sports-bet-365`
3. Verify Sports Bet 365 theme applied (orange/blue colors)
4. Register new player → should bind to `sports-bet-365` tenant

#### Test 2: Subdomain Detection

1. Navigate to `http://sports-bet-365.admin.nexusgames.xyz`
2. Login as `admin@mmmbet.xyz`
3. Verify tenant indicator shows "Sports Bet 365"
4. Verify only sports-bet-365 data visible

#### Test 3: Cross-Tenant Login Prevention

1. Navigate to `http://www.mmmbet.xyz` (sports-bet-365)
2. Attempt login with `player1@goldplay.net` (casinoroyale player)
3. Should see error: "Your account is registered on a different platform"

#### Test 4: Super Admin Tenant Switching

1. Navigate to `http://admin.nexusgames.xyz`
2. Login as `superadmin@nexusgames.xyz`
3. Use TenantSelector to switch to "Sports Bet 365"
4. Verify data filtered to sports-bet-365
5. Switch to "GoldPlay Casino"
6. Verify data changes to casinoroyale

#### Test 5: Affiliate Portal Isolation

1. Navigate to `http://affilator.mmmbet.xyz`
2. Login as `affiliate1@mmmbet.xyz`
3. Verify dashboard shows only sports-bet-365 conversions
4. Check API requests include `X-Tenant-ID: sports-bet-365` header

#### Test 6: API Header Validation

```bash
# Should succeed (matching tenant)
curl -X GET http://localhost:3000/api/auth/me \
  -H "Authorization: Bearer $SPORTS_PLAYER_TOKEN" \
  -H "X-Tenant-ID: sports-bet-365"

# Should fail 403 (tenant mismatch)
curl -X GET http://localhost:3000/api/auth/me \
  -H "Authorization: Bearer $SPORTS_PLAYER_TOKEN" \
  -H "X-Tenant-ID: casinoroyale"
```

### 6.7 Verification Checklist

#### Backend Verification

- [ ] Both test tenants created in database
- [ ] `GET /tenants/by-domain/{domain}` returns correct tenant for www.mmmbet.xyz
- [ ] `GET /tenants/by-domain/{domain}` returns correct tenant for goldplay.net
- [ ] `GET /tenants/{tenantId}/public` returns theme configuration
- [ ] All services validate X-Tenant-ID header
- [ ] JWT contains tenantId claim for all users
- [ ] Database queries filtered by tenantId

#### Frontend Verification

- [ ] All three portals have tenant utilities installed
- [ ] TenantContext provider added to app providers
- [ ] API clients include X-Tenant-ID header interceptor
- [ ] Environment variables configured correctly
- [ ] Custom domain lookup works (player portal)
- [ ] Subdomain detection works (all portals)

#### DNS Verification

- [ ] www.mmmbet.xyz resolves to player portal
- [ ] affilator.mmmbet.xyz resolves to affiliate portal
- [ ] goldplay.net resolves to player portal
- [ ] affilator.goldplay.net resolves to affiliate portal
- [ ] admin.nexusgames.xyz resolves to admin portal

#### User Testing Verification

- [ ] Created test player for sports-bet-365
- [ ] Created test player for casinoroyale
- [ ] Created test affiliate for sports-bet-365
- [ ] Created test affiliate for casinoroyale
- [ ] Created tenant admins for both tenants
- [ ] Created super admin account
- [ ] All test accounts have correct tenantId binding

---

## Acceptance Criteria

1. **All API calls include X-Tenant-ID header** - Every HTTP request to backend services must include the tenant identifier

2. **Tenant detection is consistent** - Same tenant is detected regardless of detection source (subdomain, domain, JWT)

3. **Cross-tenant access is blocked** - Users cannot access data from other tenants

4. **Super admin can switch tenants** - Admin portal provides UI for super admins to view any tenant

5. **Theme applied per tenant** - Player portal shows correct branding for each tenant

6. **Error messages are helpful** - Cross-tenant login attempts show actionable error messages

7. **Custom domains resolve correctly** - www.mmmbet.xyz and goldplay.net map to correct tenants

8. **Test users can authenticate** - All test accounts work on their respective domains

---

## Files to Create/Modify

### Shared (all portals)
- `src/utils/tenant.ts` - Tenant detection utilities
- `src/contexts/TenantContext.tsx` - Tenant context provider
- `src/lib/apiClient.ts` - Tenant-aware API client

### Admin Portal
- `src/components/TenantSelector.tsx` - Super admin tenant switcher
- `src/components/TenantIndicator.tsx` - Current tenant display
- `src/app/providers.tsx` - Add TenantProvider wrapper

### Affiliate Portal
- `src/contexts/AffiliateAuthContext.tsx` - Auth with tenant validation
- `src/lib/affiliateApiClient.ts` - Tenant-aware API client

### Player Portal
- `src/services/domainLookup.ts` - Custom domain resolution
- `src/contexts/PlayerAuthContext.tsx` - Auth with tenant validation
- `src/components/PaymentMethods.tsx` - Tenant-specific payments
- `src/app/providers.tsx` - Add TenantProvider with domain lookup

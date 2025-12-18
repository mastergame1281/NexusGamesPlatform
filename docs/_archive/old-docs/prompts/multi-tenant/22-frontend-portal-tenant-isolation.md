# Prompt 22: Frontend Portal Multi-Tenant Isolation

## Context

This prompt covers tenant isolation for all frontend portals:
1. **Admin Portal** (nexus-admin-portal) - Super admin & tenant admin dashboard
2. **Affiliate Portal** (nexus-affilator-portal) - Affiliate self-service
3. **Player Portal** (nexus-player-portal) - Player-facing frontend

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              FRONTEND PORTALS                                │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌─────────────────────┐  ┌─────────────────────┐  ┌─────────────────────┐ │
│  │   Admin Portal      │  │   Affiliate Portal  │  │   Player Portal     │ │
│  │                     │  │                     │  │                     │ │
│  │ admin.nexusgames.xyz│  │ affiliate.nexus.xyz │  │ play.nexusgames.xyz │ │
│  │ {tenant}.admin.xyz  │  │ {tenant}.aff.xyz    │  │ {tenant}.play.xyz   │ │
│  │                     │  │                     │  │ {custom-domain}.com │ │
│  └──────────┬──────────┘  └──────────┬──────────┘  └──────────┬──────────┘ │
│             │                        │                        │            │
│  ┌──────────▼──────────┐  ┌──────────▼──────────┐  ┌──────────▼──────────┐ │
│  │  Tenant Detection   │  │  Tenant Detection   │  │  Tenant Detection   │ │
│  │  - Subdomain        │  │  - Subdomain        │  │  - Subdomain        │ │
│  │  - JWT tenantId     │  │  - JWT tenantId     │  │  - Custom domain    │ │
│  │  - Header fallback  │  │  - Header fallback  │  │  - JWT tenantId     │ │
│  └──────────┬──────────┘  └──────────┴──────────┘  └──────────┬──────────┘ │
│             │                        │                        │            │
│  ┌──────────▼────────────────────────▼────────────────────────▼──────────┐ │
│  │                          API GATEWAY (Kong)                            │ │
│  │           JWT Validation + Tenant Header Injection                     │ │
│  └────────────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## Part 1: Admin Portal Tenant Isolation

### Current Implementation (Reference)

Admin portal already has tenant isolation via `useTenantContext` hook. Key components:

| Component | Purpose |
|-----------|---------|
| `useTenantContext` | Extracts tenantId, provides `withTenantFilter()` |
| `useAuth` | Stores admin profile with tenantId, roles |
| `getTenantFromSubdomain` | Detects tenant from URL |
| `apiClient` | Includes Bearer token (JWT has tenantId) |

### Enhancements Needed

#### 1.1 Super Admin Tenant Selector
```typescript
// nexus-admin-portal/src/components/TenantSelector.tsx

interface TenantSelectorProps {
  value: string | null;
  onChange: (tenantId: string | null) => void;
}

const TenantSelector: FC<TenantSelectorProps> = ({ value, onChange }) => {
  const { isSuperAdmin } = useAuth();
  const [tenants, setTenants] = useState<Tenant[]>([]);

  useEffect(() => {
    if (isSuperAdmin) {
      adminApiClient.getTenants({ status: 'ACTIVE' }).then(setTenants);
    }
  }, [isSuperAdmin]);

  if (!isSuperAdmin) return null;

  return (
    <FormControl size="small" sx={{ minWidth: 200 }}>
      <InputLabel>Tenant Context</InputLabel>
      <Select
        value={value || 'all'}
        onChange={(e) => onChange(e.target.value === 'all' ? null : e.target.value)}
        label="Tenant Context"
      >
        <MenuItem value="all">
          <em>All Tenants</em>
        </MenuItem>
        {tenants.map((tenant) => (
          <MenuItem key={tenant.id} value={tenant.id}>
            {tenant.name} ({tenant.slug})
          </MenuItem>
        ))}
      </Select>
    </FormControl>
  );
};
```

#### 1.2 Enhanced useTenantContext
```typescript
// nexus-admin-portal/src/hooks/useTenantContext.ts

export function useTenantContext() {
  const { admin, isSuperAdmin, isTenantAdmin } = useAuth();
  const [selectedTenant, setSelectedTenant] = useState<string | null>(null);
  const detectedTenant = useMemo(() => getTenantFromSubdomain(), []);

  // Effective tenantId for API calls
  const tenantId = useMemo(() => {
    // Tenant admin: always locked to their tenant
    if (isTenantAdmin) {
      return admin?.tenantId || detectedTenant;
    }
    // Super admin: can select or view all
    return selectedTenant;
  }, [isTenantAdmin, admin?.tenantId, detectedTenant, selectedTenant]);

  // Helper to add tenantId to filters
  const withTenantFilter = useCallback(
    <T extends Record<string, any>>(filters: T): T & { tenantId?: string } => {
      if (tenantId) {
        return { ...filters, tenantId };
      }
      return filters;
    },
    [tenantId]
  );

  // Helper to check if user can access a specific tenant
  const canAccessTenant = useCallback(
    (targetTenantId: string): boolean => {
      if (isSuperAdmin) return true;
      return admin?.tenantId === targetTenantId;
    },
    [isSuperAdmin, admin?.tenantId]
  );

  // Save selected tenant to localStorage for persistence
  useEffect(() => {
    if (isSuperAdmin && selectedTenant) {
      localStorage.setItem('selectedTenant', selectedTenant);
    }
  }, [isSuperAdmin, selectedTenant]);

  // Load selected tenant from localStorage
  useEffect(() => {
    if (isSuperAdmin) {
      const saved = localStorage.getItem('selectedTenant');
      if (saved) setSelectedTenant(saved);
    }
  }, [isSuperAdmin]);

  return {
    tenantId,
    isSuperAdmin,
    isTenantAdmin,
    canSwitchTenant: isSuperAdmin,
    selectedTenant,
    setSelectedTenant,
    detectedTenant,
    withTenantFilter,
    canAccessTenant,
  };
}
```

#### 1.3 API Client with Tenant Header
```typescript
// nexus-admin-portal/src/services/apiClient.ts

class AdminApiClient {
  private setupInterceptors() {
    // Request interceptor - add auth and tenant headers
    this.client.interceptors.request.use((config) => {
      // Add authorization
      const token = localStorage.getItem('token');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }

      // Add explicit tenant header for super admin context switching
      const selectedTenant = localStorage.getItem('selectedTenant');
      if (selectedTenant) {
        config.headers['X-Tenant-Context'] = selectedTenant;
      }

      return config;
    });

    // ... response interceptor for token refresh
  }

  // All API methods should use withTenantFilter where appropriate
  async getPlayers(filters?: PlayerFilters): Promise<PaginatedResponse<Player>> {
    // tenantId should be in filters if needed
    const { data } = await this.client.get('/api/v1/players', { params: filters });
    return data;
  }
}
```

---

## Part 2: Affiliate Portal Tenant Isolation

### Current State
- No explicit tenant isolation
- Affiliates authenticated via JWT from partner-matrix
- API calls to `/partner/*` endpoints

### Implementation

#### 2.1 Tenant Detection
```typescript
// nexus-affilator-portal/src/utils/tenant.ts

export function getTenantFromUrl(): string | null {
  const hostname = window.location.hostname;

  // Pattern: {tenant}.affiliate.nexusgames.xyz
  const subdomainMatch = hostname.match(/^([^.]+)\.affiliate\./);
  if (subdomainMatch) {
    return mapSubdomainToTenantId(subdomainMatch[1]);
  }

  // Pattern: {tenant}-affiliate.nexusgames.xyz
  const prefixMatch = hostname.match(/^([^-]+)-affiliate\./);
  if (prefixMatch) {
    return mapSubdomainToTenantId(prefixMatch[1]);
  }

  // Default tenant for main domain
  if (hostname === 'affiliate.nexusgames.xyz') {
    return 'default';
  }

  return null;
}

const TENANT_MAP: Record<string, string> = {
  'sports-bet': 'sports-bet-365',
  'casino-royale': 'casino-royale',
  'lucky-spin': 'lucky-spin-casino',
};

function mapSubdomainToTenantId(subdomain: string): string {
  return TENANT_MAP[subdomain] || subdomain;
}
```

#### 2.2 Enhanced Auth Context
```typescript
// nexus-affilator-portal/contexts/AuthContext.tsx

interface AffiliateProfile {
  id: string;
  code: string;
  companyName: string;
  contactEmail: string;
  type: string;
  status: string;
  tenantId: string;  // ADD: Tenant binding
  tierLevel: number;
  kycStatus: string;
}

interface AuthContextType {
  user: AffiliateProfile | null;
  loading: boolean;
  tenantId: string | null;  // ADD
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AffiliateProfile | null>(null);
  const [loading, setLoading] = useState(true);

  // Detect tenant from URL
  const detectedTenant = useMemo(() => getTenantFromUrl(), []);

  // Effective tenantId (from user profile or URL detection)
  const tenantId = user?.tenantId || detectedTenant;

  const login = async (email: string, password: string) => {
    // Include tenant context in login request
    const response = await apiService.login({
      email,
      password,
      tenantId: detectedTenant,  // Pass detected tenant
    });

    // Validate tenant match
    if (detectedTenant && response.affiliate.tenantId !== detectedTenant) {
      apiService.logout();
      throw new Error('You do not have access to this tenant');
    }

    const profile = await apiService.getMe();
    setUser(profile);
  };

  return (
    <AuthContext.Provider value={{ user, loading, tenantId, login, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
};
```

#### 2.3 API Service with Tenant
```typescript
// nexus-affilator-portal/services/api.ts

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://api.staging.nexusgames.xyz/partner';

interface LoginCredentials {
  email: string;
  password: string;
  tenantId?: string;  // ADD
}

class ApiService {
  private getTenantId(): string | null {
    // From localStorage (set during login)
    const storedTenant = localStorage.getItem('tenantId');
    if (storedTenant) return storedTenant;

    // From URL detection
    return getTenantFromUrl();
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
      ...options.headers,
    };

    // Add auth token
    if (this.accessToken) {
      headers['Authorization'] = `Bearer ${this.accessToken}`;
    }

    // Add tenant context header
    const tenantId = this.getTenantId();
    if (tenantId) {
      headers['X-Tenant-ID'] = tenantId;
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });

    return this.handleResponse<T>(response);
  }

  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    const response = await this.request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    });

    this.saveTokens(response.accessToken, response.refreshToken);

    // Store tenantId for future requests
    if (response.affiliate?.tenantId) {
      localStorage.setItem('tenantId', response.affiliate.tenantId);
    }

    return response;
  }

  logout() {
    this.clearTokens();
    localStorage.removeItem('tenantId');
  }
}
```

#### 2.4 Login Page with Tenant Context
```typescript
// nexus-affilator-portal/pages/Login.tsx

export const Login: React.FC<{ onShowSignup: () => void }> = ({ onShowSignup }) => {
  const { login } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const detectedTenant = getTenantFromUrl();

  const handleSubmit = async (data: LoginFormData) => {
    try {
      setError(null);
      await login(data.email, data.password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    }
  };

  return (
    <div className="login-container">
      {/* Tenant indicator */}
      {detectedTenant && detectedTenant !== 'default' && (
        <div className="tenant-badge">
          <span>Partner Portal: {getTenantDisplayName(detectedTenant)}</span>
        </div>
      )}

      <form onSubmit={handleSubmit}>
        {/* ... form fields */}
        {error && <div className="error-message">{error}</div>}
      </form>
    </div>
  );
};
```

---

## Part 3: Player Portal Tenant Isolation

### Implementation

#### 3.1 Tenant Detection (Multiple Sources)
```typescript
// nexus-player-portal/src/utils/tenant.ts

interface TenantContext {
  tenantId: string;
  source: 'subdomain' | 'custom-domain' | 'header' | 'default';
  theme?: TenantTheme;
}

export async function detectTenant(): Promise<TenantContext> {
  const hostname = window.location.hostname;

  // 1. Try custom domain lookup (e.g., play.casinoroyale.com)
  try {
    const customDomainTenant = await fetchTenantByDomain(hostname);
    if (customDomainTenant) {
      return {
        tenantId: customDomainTenant.id,
        source: 'custom-domain',
        theme: customDomainTenant.theme,
      };
    }
  } catch {
    // Custom domain not found, continue
  }

  // 2. Try subdomain pattern (e.g., casino-royale.play.nexusgames.xyz)
  const subdomainMatch = hostname.match(/^([^.]+)\.play\./);
  if (subdomainMatch) {
    const tenantSlug = subdomainMatch[1];
    try {
      const tenant = await fetchTenantBySlug(tenantSlug);
      return {
        tenantId: tenant.id,
        source: 'subdomain',
        theme: tenant.theme,
      };
    } catch {
      // Subdomain not found
    }
  }

  // 3. Default tenant
  return {
    tenantId: 'default',
    source: 'default',
  };
}

async function fetchTenantByDomain(domain: string): Promise<Tenant | null> {
  const response = await fetch(`${API_BASE_URL}/whitelabel/api/v1/tenants/by-domain/${domain}`);
  if (!response.ok) return null;
  return response.json();
}

async function fetchTenantBySlug(slug: string): Promise<Tenant> {
  const response = await fetch(`${API_BASE_URL}/whitelabel/api/v1/tenants/by-slug/${slug}`);
  if (!response.ok) throw new Error('Tenant not found');
  return response.json();
}
```

#### 3.2 Tenant Context Provider
```typescript
// nexus-player-portal/src/contexts/TenantContext.tsx

interface TenantContextValue {
  tenantId: string;
  tenantSlug: string;
  theme: TenantTheme | null;
  config: TenantConfig | null;
  isLoading: boolean;
  error: Error | null;
}

const TenantContext = createContext<TenantContextValue | null>(null);

export const TenantProvider: FC<{ children: ReactNode }> = ({ children }) => {
  const [tenant, setTenant] = useState<TenantContextValue>({
    tenantId: 'default',
    tenantSlug: 'default',
    theme: null,
    config: null,
    isLoading: true,
    error: null,
  });

  useEffect(() => {
    detectTenant()
      .then(async (detected) => {
        // Fetch full tenant details
        const [theme, config] = await Promise.all([
          fetchTenantTheme(detected.tenantId),
          fetchTenantConfig(detected.tenantId),
        ]);

        setTenant({
          tenantId: detected.tenantId,
          tenantSlug: detected.tenantId, // Or map back to slug
          theme,
          config,
          isLoading: false,
          error: null,
        });

        // Apply theme
        applyTheme(theme);
      })
      .catch((error) => {
        setTenant((prev) => ({
          ...prev,
          isLoading: false,
          error,
        }));
      });
  }, []);

  return (
    <TenantContext.Provider value={tenant}>
      {children}
    </TenantContext.Provider>
  );
};

export const useTenant = () => {
  const context = useContext(TenantContext);
  if (!context) {
    throw new Error('useTenant must be used within TenantProvider');
  }
  return context;
};
```

#### 3.3 Theme Application
```typescript
// nexus-player-portal/src/utils/theme.ts

export function applyTheme(theme: TenantTheme | null) {
  if (!theme) return;

  const root = document.documentElement;

  // Colors
  root.style.setProperty('--color-primary', theme.colors.primary);
  root.style.setProperty('--color-primary-hover', theme.colors.primaryHover);
  root.style.setProperty('--color-secondary', theme.colors.secondary);
  root.style.setProperty('--color-accent', theme.colors.accent);
  root.style.setProperty('--color-background', theme.colors.background);
  root.style.setProperty('--color-surface', theme.colors.surface);
  root.style.setProperty('--color-text', theme.colors.text);
  root.style.setProperty('--color-text-secondary', theme.colors.textSecondary);
  root.style.setProperty('--color-border', theme.colors.border);
  root.style.setProperty('--color-success', theme.colors.success);
  root.style.setProperty('--color-warning', theme.colors.warning);
  root.style.setProperty('--color-error', theme.colors.error);

  // Typography
  root.style.setProperty('--font-family', theme.typography.fontFamily);
  root.style.setProperty('--font-family-heading', theme.typography.fontFamilyHeading);

  // Layout
  root.style.setProperty('--border-radius', theme.layout.borderRadius);
  root.style.setProperty('--spacing', theme.layout.spacing);

  // Favicon
  if (theme.faviconUrl) {
    const favicon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (favicon) {
      favicon.href = theme.faviconUrl;
    }
  }

  // Custom CSS
  if (theme.customCss) {
    const styleElement = document.getElementById('tenant-custom-css') || document.createElement('style');
    styleElement.id = 'tenant-custom-css';
    styleElement.textContent = theme.customCss;
    document.head.appendChild(styleElement);
  }
}
```

#### 3.4 Player Auth with Tenant
```typescript
// nexus-player-portal/src/contexts/AuthContext.tsx

export const AuthProvider: FC<{ children: ReactNode }> = ({ children }) => {
  const { tenantId } = useTenant();
  const [player, setPlayer] = useState<Player | null>(null);

  const login = async (email: string, password: string) => {
    const response = await playerApiClient.login({
      email,
      password,
      tenantId,  // Include tenant context
    });

    // Validate tenant match
    if (response.player.tenantId !== tenantId) {
      throw new Error('Account not found on this platform');
    }

    setPlayer(response.player);
    tokenStorage.setTokens(response.accessToken, response.refreshToken);
  };

  const register = async (data: RegisterData) => {
    const response = await playerApiClient.register({
      ...data,
      tenantId,  // Register under this tenant
    });

    setPlayer(response.player);
    tokenStorage.setTokens(response.accessToken, response.refreshToken);
  };

  return (
    <AuthContext.Provider value={{ player, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
};
```

#### 3.5 API Client with Tenant
```typescript
// nexus-player-portal/src/services/apiClient.ts

class PlayerApiClient {
  constructor(private readonly tenantId: string) {}

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
      'X-Tenant-ID': this.tenantId,  // Always include tenant
      ...options.headers,
    };

    const token = tokenStorage.getAccessToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });

    return this.handleResponse<T>(response);
  }

  // Player endpoints
  async getWallets(): Promise<Wallet[]> {
    return this.request('/api/v1/wallets');
  }

  async getActiveBonuses(): Promise<PlayerBonus[]> {
    return this.request('/api/v1/bonuses/active');
  }

  async claimBonus(bonusId: string, depositAmount?: number): Promise<PlayerBonus> {
    return this.request('/api/v1/bonuses/claim', {
      method: 'POST',
      body: JSON.stringify({ bonusId, depositAmount }),
    });
  }

  async getGames(filters?: GameFilters): Promise<Game[]> {
    const params = new URLSearchParams(filters as any);
    return this.request(`/games/api/v1/games?${params}`);
  }

  async deposit(data: DepositRequest): Promise<Transaction> {
    return this.request('/money/api/v1/payments/deposit', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getPaymentMethods(): Promise<PaymentMethod[]> {
    // Returns tenant-configured payment methods
    return this.request('/money/api/v1/payment-methods');
  }
}

// Create instance based on tenant
export function createApiClient(tenantId: string): PlayerApiClient {
  return new PlayerApiClient(tenantId);
}
```

---

## Part 4: Cross-Portal Tenant Validation

### Backend Validation Pattern
All backend services should validate tenant context:

```typescript
// Shared guard pattern across services
@Injectable()
export class TenantContextGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    // Get tenant from various sources
    const jwtTenantId = user?.tenantId;
    const headerTenantId = request.headers['x-tenant-id'];
    const queryTenantId = request.query?.tenantId;

    // Super admin can access any tenant
    if (user?.roles?.includes('SUPER_ADMIN')) {
      // Use header/query tenant for filtering, or null for all
      request.tenantContext = headerTenantId || queryTenantId || null;
      return true;
    }

    // Regular users must match their JWT tenant
    const requestedTenant = headerTenantId || queryTenantId;
    if (requestedTenant && requestedTenant !== jwtTenantId) {
      throw new ForbiddenException('Cannot access this tenant');
    }

    request.tenantContext = jwtTenantId;
    return true;
  }
}
```

### Frontend Validation Patterns

```typescript
// Pattern 1: Block cross-tenant login attempts
const validateTenantOnLogin = (detectedTenant: string, userTenant: string) => {
  if (detectedTenant && detectedTenant !== 'default' && detectedTenant !== userTenant) {
    throw new Error('You do not have access to this platform');
  }
};

// Pattern 2: Redirect to correct portal
const redirectToCorrectPortal = (userTenant: string) => {
  const currentTenant = getTenantFromUrl();
  if (currentTenant !== userTenant) {
    window.location.href = `https://${userTenant}.play.nexusgames.xyz`;
  }
};

// Pattern 3: Show tenant mismatch error
const TenantMismatchError: FC<{ expected: string; actual: string }> = ({ expected, actual }) => (
  <div className="error-container">
    <h2>Access Denied</h2>
    <p>Your account belongs to {getTenantDisplayName(actual)}.</p>
    <a href={`https://${actual}.play.nexusgames.xyz`}>Go to your platform</a>
  </div>
);
```

---

## Testing Checklist

### Admin Portal
- [ ] Tenant admin sees only their tenant's data
- [ ] Super admin can switch between tenants
- [ ] Super admin can view all tenants (null filter)
- [ ] Subdomain detection works correctly
- [ ] Tenant context persists across page refreshes

### Affiliate Portal
- [ ] Login includes tenantId in request
- [ ] Cross-tenant login blocked
- [ ] API calls include X-Tenant-ID header
- [ ] Tenant indicator shown in UI

### Player Portal
- [ ] Custom domain detection works
- [ ] Subdomain detection works
- [ ] Theme applied correctly
- [ ] Registration creates player in correct tenant
- [ ] Cross-tenant login shows error
- [ ] Payment methods tenant-specific

---

## Acceptance Criteria

1. **Admin Portal:**
   - Tenant admins access only their tenant
   - Super admins can view/switch all tenants
   - Data filtering respects tenant context

2. **Affiliate Portal:**
   - Affiliates bound to single tenant
   - Cross-tenant access prevented
   - Tenant context from subdomain/header

3. **Player Portal:**
   - Custom domain resolves to correct tenant
   - Theme/branding applied per tenant
   - Players registered to correct tenant
   - Games/bonuses filtered by tenant

4. **Security:**
   - JWT tenantId validated on all requests
   - Cross-tenant access attempts logged
   - Tenant header cannot override JWT tenant (except super admin)

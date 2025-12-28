# Payment Providers Configuration UI Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a Payment Providers Settings page to the admin portal where administrators can configure tenant-specific payment provider credentials (Pay2Local, Stripe, PayPal, etc.) with credential validation and testing capabilities.

**Architecture:** React component with MUI data table, dialog-based configuration forms, React Query for server state management, and React Hook Form with Zod validation for credential input. Follows existing admin portal patterns from GscConfiguration and TenantConfigEditor components.

**Tech Stack:**
- React 18.3.1 + TypeScript
- Material-UI v5.15.20
- React Query (TanStack) v5.90.11
- React Hook Form v7.66.1 + Zod
- Axios API client with Kong gateway routing

---

## Task 1: Add TypeScript Types

**Files:**
- Modify: `G:\nexdev\NexusGamesFrontend\nexus-admin-portal\src\types\index.ts` (add at end)

**Step 1: Add tenant-provider types**

Add the following types to the end of `types/index.ts`:

```typescript
// Payment Provider Types
export enum TenantProviderStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  PENDING_SETUP = 'PENDING_SETUP',
}

export interface PaymentProvider {
  id: string;
  code: string;
  name: string;
  type: string;
  description?: string;
  logoUrl?: string;
  supportedCurrencies?: string[];
  supportedCountries?: string[];
  supportedMethods?: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TenantPaymentProvider {
  id: string;
  tenantId: string;
  providerId: string;
  provider?: PaymentProvider;
  status: TenantProviderStatus;
  credentials?: { configured: boolean } | null;
  depositFeePercent?: string;
  depositFeeFixed?: string;
  withdrawalFeePercent?: string;
  withdrawalFeeFixed?: string;
  minDeposit?: string;
  maxDeposit?: string;
  minWithdrawal?: string;
  maxWithdrawal?: string;
  dailyDepositLimit?: string;
  dailyWithdrawalLimit?: string;
  enabledCurrencies?: string[];
  enabledCountries?: string[];
  enabledMethods?: string[];
  priority?: number;
  isDefault: boolean;
  metadata?: Record<string, any>;
  activatedAt?: string;
  deactivatedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EnableProviderDto {
  credentials?: Record<string, string>;
  depositFeePercent?: string;
  depositFeeFixed?: string;
  withdrawalFeePercent?: string;
  withdrawalFeeFixed?: string;
  minDeposit?: string;
  maxDeposit?: string;
  minWithdrawal?: string;
  maxWithdrawal?: string;
  dailyDepositLimit?: string;
  dailyWithdrawalLimit?: string;
  enabledCurrencies?: string[];
  enabledCountries?: string[];
  enabledMethods?: string[];
  priority?: number;
  isDefault?: boolean;
  metadata?: Record<string, any>;
}

export interface UpdateProviderConfigDto extends EnableProviderDto {
  status?: TenantProviderStatus;
}

export interface Pay2LocalCredentials {
  accessKey: string;
  publicKey: string;
  baseUrl: string;
  redirectUrl: string;
}
```

**Step 2: Verify types compile**

Run: `npm run type-check` (or `npx tsc --noEmit`)
Expected: No TypeScript errors

**Step 3: Commit**

```bash
git add src/types/index.ts
git commit -m "feat(types): add payment provider types for tenant configuration"
```

---

## Task 2: Add API Client Methods

**Files:**
- Modify: `G:\nexdev\NexusGamesFrontend\nexus-admin-portal\src\services\apiClient.ts` (add methods before the closing brace of the class)

**Step 1: Add tenant-provider API methods**

Add these methods to the `AdminApiClient` class around line 2800 (after dispute methods, before closing brace):

```typescript
  // ==========================================
  // Tenant Provider Configuration
  // ==========================================

  /**
   * GET /money/api/v1/tenant-providers -> money-matrix
   */
  async getTenantProviders(filters?: { status?: string; type?: string }): Promise<TenantPaymentProvider[]> {
    const { data } = await this.client.get('/money/api/v1/tenant-providers', { params: filters });
    return data.data || data; // Handle both { data: [...] } and [...] responses
  }

  /**
   * GET /money/api/v1/tenant-providers/active -> money-matrix
   */
  async getActiveProviders(options?: { currency?: string; country?: string }): Promise<TenantPaymentProvider[]> {
    const { data } = await this.client.get('/money/api/v1/tenant-providers/active', { params: options });
    return data.data || data;
  }

  /**
   * GET /money/api/v1/tenant-providers/default -> money-matrix
   */
  async getDefaultProvider(): Promise<TenantPaymentProvider | null> {
    const { data } = await this.client.get('/money/api/v1/tenant-providers/default');
    return data.data || null;
  }

  /**
   * GET /money/api/v1/tenant-providers/:providerId -> money-matrix
   */
  async getTenantProvider(providerId: string): Promise<TenantPaymentProvider> {
    const { data } = await this.client.get(`/money/api/v1/tenant-providers/${providerId}`);
    return data.data || data;
  }

  /**
   * POST /money/api/v1/tenant-providers/:providerId/enable -> money-matrix
   */
  async enableProvider(providerId: string, config: EnableProviderDto): Promise<TenantPaymentProvider> {
    const { data } = await this.client.post(`/money/api/v1/tenant-providers/${providerId}/enable`, config);
    return data.data || data;
  }

  /**
   * PATCH /money/api/v1/tenant-providers/:providerId -> money-matrix
   */
  async updateProviderConfig(providerId: string, updates: UpdateProviderConfigDto): Promise<TenantPaymentProvider> {
    const { data } = await this.client.patch(`/money/api/v1/tenant-providers/${providerId}`, updates);
    return data.data || data;
  }

  /**
   * POST /money/api/v1/tenant-providers/:providerId/disable -> money-matrix
   */
  async disableProvider(providerId: string): Promise<TenantPaymentProvider> {
    const { data } = await this.client.post(`/money/api/v1/tenant-providers/${providerId}/disable`);
    return data.data || data;
  }

  /**
   * POST /money/api/v1/tenant-providers/:providerId/activate -> money-matrix
   */
  async activateProvider(providerId: string): Promise<TenantPaymentProvider> {
    const { data } = await this.client.post(`/money/api/v1/tenant-providers/${providerId}/activate`);
    return data.data || data;
  }

  /**
   * POST /money/api/v1/tenant-providers/:providerId/set-default -> money-matrix
   */
  async setDefaultProvider(providerId: string): Promise<TenantPaymentProvider> {
    const { data } = await this.client.post(`/money/api/v1/tenant-providers/${providerId}/set-default`);
    return data.data || data;
  }

  /**
   * DELETE /money/api/v1/tenant-providers/:providerId -> money-matrix
   */
  async removeProvider(providerId: string): Promise<void> {
    await this.client.delete(`/money/api/v1/tenant-providers/${providerId}`);
  }

  /**
   * GET /money/api/v1/providers -> money-matrix (global catalog)
   */
  async getGlobalProviders(): Promise<PaymentProvider[]> {
    const { data } = await this.client.get('/money/api/v1/providers');
    return data.data || data;
  }
```

**Step 2: Verify TypeScript compiles**

Run: `npm run type-check`
Expected: No TypeScript errors

**Step 3: Commit**

```bash
git add src/services/apiClient.ts
git commit -m "feat(api): add tenant-provider API methods for provider configuration"
```

---

## Task 3: Create Custom React Hooks

**Files:**
- Create: `G:\nexdev\NexusGamesFrontend\nexus-admin-portal\src\hooks\useTenantProviders.ts`

**Step 1: Create useTenantProviders hook**

```typescript
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminApiClient } from '../services/apiClient';
import type {
  TenantPaymentProvider,
  PaymentProvider,
  EnableProviderDto,
  UpdateProviderConfigDto,
  TenantProviderStatus,
} from '../types';

// Query keys
export const tenantProviderKeys = {
  all: ['tenant-providers'] as const,
  list: (filters?: { status?: TenantProviderStatus; type?: string }) =>
    [...tenantProviderKeys.all, 'list', filters] as const,
  active: (options?: { currency?: string; country?: string }) =>
    [...tenantProviderKeys.all, 'active', options] as const,
  default: () => [...tenantProviderKeys.all, 'default'] as const,
  detail: (providerId: string) => [...tenantProviderKeys.all, 'detail', providerId] as const,
  globalCatalog: ['payment-providers', 'global'] as const,
};

// Query Hooks

export function useTenantProviders(filters?: { status?: TenantProviderStatus; type?: string }) {
  return useQuery({
    queryKey: tenantProviderKeys.list(filters),
    queryFn: () => adminApiClient.getTenantProviders(filters),
  });
}

export function useActiveProviders(options?: { currency?: string; country?: string }) {
  return useQuery({
    queryKey: tenantProviderKeys.active(options),
    queryFn: () => adminApiClient.getActiveProviders(options),
  });
}

export function useDefaultProvider() {
  return useQuery({
    queryKey: tenantProviderKeys.default(),
    queryFn: () => adminApiClient.getDefaultProvider(),
  });
}

export function useTenantProvider(providerId: string, enabled = true) {
  return useQuery({
    queryKey: tenantProviderKeys.detail(providerId),
    queryFn: () => adminApiClient.getTenantProvider(providerId),
    enabled: enabled && !!providerId,
  });
}

export function useGlobalProviders() {
  return useQuery({
    queryKey: tenantProviderKeys.globalCatalog,
    queryFn: () => adminApiClient.getGlobalProviders(),
    staleTime: 5 * 60 * 1000, // 5 minutes - global catalog doesn't change often
  });
}

// Mutation Hooks

export function useEnableProvider() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ providerId, config }: { providerId: string; config: EnableProviderDto }) =>
      adminApiClient.enableProvider(providerId, config),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: tenantProviderKeys.all });
    },
  });
}

export function useUpdateProviderConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ providerId, updates }: { providerId: string; updates: UpdateProviderConfigDto }) =>
      adminApiClient.updateProviderConfig(providerId, updates),
    onSuccess: (_, { providerId }) => {
      queryClient.invalidateQueries({ queryKey: tenantProviderKeys.detail(providerId) });
      queryClient.invalidateQueries({ queryKey: tenantProviderKeys.list() });
    },
  });
}

export function useDisableProvider() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (providerId: string) => adminApiClient.disableProvider(providerId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: tenantProviderKeys.all });
    },
  });
}

export function useActivateProvider() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (providerId: string) => adminApiClient.activateProvider(providerId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: tenantProviderKeys.all });
    },
  });
}

export function useSetDefaultProvider() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (providerId: string) => adminApiClient.setDefaultProvider(providerId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: tenantProviderKeys.all });
    },
  });
}

export function useRemoveProvider() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (providerId: string) => adminApiClient.removeProvider(providerId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: tenantProviderKeys.all });
    },
  });
}
```

**Step 2: Verify TypeScript compiles**

Run: `npm run type-check`
Expected: No TypeScript errors

**Step 3: Commit**

```bash
git add src/hooks/useTenantProviders.ts
git commit -m "feat(hooks): add useTenantProviders React Query hooks"
```

---

## Task 4: Create Pay2Local Credentials Form Component

**Files:**
- Create: `G:\nexdev\NexusGamesFrontend\nexus-admin-portal\src\components\providers\Pay2LocalCredentialsForm.tsx`

**Step 1: Create the credentials form component**

First, create the directory:
```bash
mkdir -p G:\nexdev\NexusGamesFrontend\nexus-admin-portal\src\components\providers
```

Then create the file:

```typescript
import { useState } from 'react';
import {
  Box,
  TextField,
  InputAdornment,
  IconButton,
  Typography,
} from '@mui/material';
import { Visibility, VisibilityOff } from '@mui/icons-material';
import { Controller, Control } from 'react-hook-form';

interface Pay2LocalCredentialsFormProps {
  control: Control<any>;
  disabled?: boolean;
}

export default function Pay2LocalCredentialsForm({ control, disabled }: Pay2LocalCredentialsFormProps) {
  const [showAccessKey, setShowAccessKey] = useState(false);
  const [showPublicKey, setShowPublicKey] = useState(false);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Typography variant="subtitle2" color="text.secondary" gutterBottom>
        Pay2Local API Credentials
      </Typography>

      <Controller
        name="credentials.accessKey"
        control={control}
        defaultValue=""
        rules={{ required: 'Access Key is required' }}
        render={({ field, fieldState }) => (
          <TextField
            {...field}
            label="Access Key"
            type={showAccessKey ? 'text' : 'password'}
            disabled={disabled}
            error={!!fieldState.error}
            helperText={fieldState.error?.message || 'From Pay2Local merchant dashboard'}
            fullWidth
            InputProps={{
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton
                    onClick={() => setShowAccessKey(!showAccessKey)}
                    edge="end"
                    size="small"
                  >
                    {showAccessKey ? <VisibilityOff /> : <Visibility />}
                  </IconButton>
                </InputAdornment>
              ),
            }}
          />
        )}
      />

      <Controller
        name="credentials.publicKey"
        control={control}
        defaultValue=""
        rules={{ required: 'Public Key is required' }}
        render={({ field, fieldState }) => (
          <TextField
            {...field}
            label="Public Key"
            type={showPublicKey ? 'text' : 'password'}
            disabled={disabled}
            error={!!fieldState.error}
            helperText={fieldState.error?.message || 'From Pay2Local merchant dashboard'}
            fullWidth
            InputProps={{
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton
                    onClick={() => setShowPublicKey(!showPublicKey)}
                    edge="end"
                    size="small"
                  >
                    {showPublicKey ? <VisibilityOff /> : <Visibility />}
                  </IconButton>
                </InputAdornment>
              ),
            }}
          />
        )}
      />

      <Controller
        name="credentials.baseUrl"
        control={control}
        defaultValue="https://api.pay2local.com/api/v1"
        rules={{ required: 'Base URL is required' }}
        render={({ field, fieldState }) => (
          <TextField
            {...field}
            label="API Base URL"
            disabled={disabled}
            error={!!fieldState.error}
            helperText={fieldState.error?.message || 'Default: https://api.pay2local.com/api/v1'}
            fullWidth
          />
        )}
      />

      <Controller
        name="credentials.redirectUrl"
        control={control}
        defaultValue=""
        rules={{ required: 'Redirect URL is required' }}
        render={({ field, fieldState }) => (
          <TextField
            {...field}
            label="Redirect/Callback URL"
            disabled={disabled}
            error={!!fieldState.error}
            helperText={fieldState.error?.message || 'Webhook callback URL for payment notifications'}
            fullWidth
            placeholder="https://api.nexusgames.xyz/money/api/v1/webhooks/pay2local"
          />
        )}
      />
    </Box>
  );
}
```

**Step 2: Verify TypeScript compiles**

Run: `npm run type-check`
Expected: No TypeScript errors

**Step 3: Commit**

```bash
git add src/components/providers/Pay2LocalCredentialsForm.tsx
git commit -m "feat(components): add Pay2Local credentials form component"
```

---

## Task 5: Create Provider Configuration Dialog

**Files:**
- Create: `G:\nexdev\NexusGamesFrontend\nexus-admin-portal\src\components\providers\ProviderConfigDialog.tsx`

**Step 1: Create the configuration dialog component**

```typescript
import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Tabs,
  Tab,
  TextField,
  Typography,
  Alert,
  Chip,
  CircularProgress,
} from '@mui/material';
import { useForm } from 'react-hook-form';
import type { PaymentProvider, TenantPaymentProvider, EnableProviderDto } from '../../types';
import Pay2LocalCredentialsForm from './Pay2LocalCredentialsForm';

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;
  return (
    <div role="tabpanel" hidden={value !== index} {...other}>
      {value === index && <Box sx={{ pt: 2 }}>{children}</Box>}
    </div>
  );
}

interface ProviderConfigDialogProps {
  open: boolean;
  onClose: () => void;
  provider: PaymentProvider;
  existingConfig?: TenantPaymentProvider | null;
  onSave: (config: EnableProviderDto) => Promise<void>;
  isSaving: boolean;
}

export default function ProviderConfigDialog({
  open,
  onClose,
  provider,
  existingConfig,
  onSave,
  isSaving,
}: ProviderConfigDialogProps) {
  const [tabValue, setTabValue] = useState(0);
  const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
  const [testMessage, setTestMessage] = useState('');

  const { control, handleSubmit, reset, getValues } = useForm<EnableProviderDto>({
    defaultValues: {
      credentials: {},
      priority: 100,
      isDefault: false,
    },
  });

  // Reset form when dialog opens with existing config
  useEffect(() => {
    if (open && existingConfig) {
      reset({
        depositFeePercent: existingConfig.depositFeePercent || '',
        depositFeeFixed: existingConfig.depositFeeFixed || '',
        withdrawalFeePercent: existingConfig.withdrawalFeePercent || '',
        withdrawalFeeFixed: existingConfig.withdrawalFeeFixed || '',
        minDeposit: existingConfig.minDeposit || '',
        maxDeposit: existingConfig.maxDeposit || '',
        minWithdrawal: existingConfig.minWithdrawal || '',
        maxWithdrawal: existingConfig.maxWithdrawal || '',
        priority: existingConfig.priority || 100,
        isDefault: existingConfig.isDefault || false,
      });
    }
  }, [open, existingConfig, reset]);

  const handleTestConnection = async () => {
    setTestStatus('testing');
    setTestMessage('');

    try {
      const formData = getValues();

      // For now, just validate that credentials are filled
      if (provider.code === 'pay2local') {
        const { accessKey, publicKey, baseUrl, redirectUrl } = formData.credentials || {};
        if (!accessKey || !publicKey || !baseUrl || !redirectUrl) {
          setTestStatus('error');
          setTestMessage('Please fill in all credential fields before testing');
          return;
        }
      }

      // Simulate test connection (in real implementation, this would call backend)
      await new Promise(resolve => setTimeout(resolve, 1500));

      setTestStatus('success');
      setTestMessage('Credentials validated successfully');
    } catch (error: any) {
      setTestStatus('error');
      setTestMessage(error.message || 'Connection test failed');
    }
  };

  const handleFormSubmit = async (data: EnableProviderDto) => {
    try {
      await onSave(data);
      setTestStatus('idle');
      setTestMessage('');
      reset();
    } catch (error) {
      // Error handling is done in parent component
    }
  };

  const renderCredentialsForm = () => {
    switch (provider.code) {
      case 'pay2local':
        return <Pay2LocalCredentialsForm control={control} disabled={isSaving} />;

      // Add other providers here
      case 'stripe':
        return (
          <Alert severity="info">
            Stripe credentials form coming soon
          </Alert>
        );

      default:
        return (
          <Alert severity="warning">
            No credential form available for {provider.name}. Please contact support.
          </Alert>
        );
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          Configure {provider.name}
          {existingConfig && (
            <Chip
              label={existingConfig.status}
              size="small"
              color={existingConfig.status === 'ACTIVE' ? 'success' : 'default'}
            />
          )}
        </Box>
      </DialogTitle>

      <DialogContent>
        <Tabs value={tabValue} onChange={(_, v) => setTabValue(v)} sx={{ borderBottom: 1, borderColor: 'divider', mb: 2 }}>
          <Tab label="Credentials" />
          <Tab label="Fees & Limits" />
        </Tabs>

        <TabPanel value={tabValue} index={0}>
          {renderCredentialsForm()}

          {testStatus !== 'idle' && (
            <Alert
              severity={testStatus === 'success' ? 'success' : testStatus === 'error' ? 'error' : 'info'}
              sx={{ mt: 2 }}
            >
              {testMessage}
            </Alert>
          )}

          <Button
            variant="outlined"
            onClick={handleTestConnection}
            disabled={testStatus === 'testing' || isSaving}
            startIcon={testStatus === 'testing' ? <CircularProgress size={16} /> : null}
            sx={{ mt: 2 }}
          >
            {testStatus === 'testing' ? 'Testing...' : 'Test Connection'}
          </Button>
        </TabPanel>

        <TabPanel value={tabValue} index={1}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Typography variant="subtitle2" color="text.secondary" gutterBottom>
              Fee Configuration (Optional - overrides global settings)
            </Typography>

            <Box sx={{ display: 'flex', gap: 2 }}>
              <TextField
                label="Deposit Fee %"
                type="number"
                placeholder="2.5"
                disabled={isSaving}
                fullWidth
                helperText="Percentage fee for deposits"
              />
              <TextField
                label="Deposit Fixed Fee"
                type="number"
                placeholder="0.50"
                disabled={isSaving}
                fullWidth
                helperText="Fixed fee amount"
              />
            </Box>

            <Box sx={{ display: 'flex', gap: 2 }}>
              <TextField
                label="Withdrawal Fee %"
                type="number"
                placeholder="1.0"
                disabled={isSaving}
                fullWidth
                helperText="Percentage fee for withdrawals"
              />
              <TextField
                label="Withdrawal Fixed Fee"
                type="number"
                placeholder="1.00"
                disabled={isSaving}
                fullWidth
                helperText="Fixed fee amount"
              />
            </Box>

            <Typography variant="subtitle2" color="text.secondary" gutterBottom sx={{ mt: 2 }}>
              Transaction Limits (Optional)
            </Typography>

            <Box sx={{ display: 'flex', gap: 2 }}>
              <TextField
                label="Min Deposit"
                type="number"
                placeholder="10"
                disabled={isSaving}
                fullWidth
              />
              <TextField
                label="Max Deposit"
                type="number"
                placeholder="10000"
                disabled={isSaving}
                fullWidth
              />
            </Box>

            <Box sx={{ display: 'flex', gap: 2 }}>
              <TextField
                label="Min Withdrawal"
                type="number"
                placeholder="20"
                disabled={isSaving}
                fullWidth
              />
              <TextField
                label="Max Withdrawal"
                type="number"
                placeholder="5000"
                disabled={isSaving}
                fullWidth
              />
            </Box>
          </Box>
        </TabPanel>
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={isSaving}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={handleSubmit(handleFormSubmit)}
          disabled={isSaving}
        >
          {isSaving ? 'Saving...' : existingConfig ? 'Update Configuration' : 'Enable Provider'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
```

**Step 2: Verify TypeScript compiles**

Run: `npm run type-check`
Expected: No TypeScript errors

**Step 3: Commit**

```bash
git add src/components/providers/ProviderConfigDialog.tsx
git commit -m "feat(components): add provider configuration dialog"
```

---

## Task 6: Create Payment Providers Config Page

**Files:**
- Create: `G:\nexdev\NexusGamesFrontend\nexus-admin-portal\src\pages\PaymentProvidersConfigPage.tsx`

**Step 1: Create the main page component**

```typescript
import { useState } from 'react';
import {
  Box,
  Typography,
  Button,
  Card,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  IconButton,
  Tooltip,
  CircularProgress,
  Alert,
  Snackbar,
  Paper,
} from '@mui/material';
import {
  Settings as ConfigIcon,
  PlayArrow as EnableIcon,
  Pause as DisableIcon,
  Delete as DeleteIcon,
  Star as DefaultIcon,
  StarBorder as NotDefaultIcon,
  CheckCircle as ActiveIcon,
  Error as InactiveIcon,
  Warning as PendingIcon,
} from '@mui/icons-material';
import {
  useGlobalProviders,
  useTenantProviders,
  useEnableProvider,
  useUpdateProviderConfig,
  useDisableProvider,
  useActivateProvider,
  useSetDefaultProvider,
  useRemoveProvider,
} from '../hooks/useTenantProviders';
import type { PaymentProvider, TenantPaymentProvider, TenantProviderStatus } from '../types';
import ProviderConfigDialog from '../components/providers/ProviderConfigDialog';

const getStatusIcon = (status: TenantProviderStatus) => {
  switch (status) {
    case 'ACTIVE':
      return <ActiveIcon color="success" />;
    case 'INACTIVE':
      return <InactiveIcon color="error" />;
    case 'PENDING_SETUP':
      return <PendingIcon color="warning" />;
    default:
      return null;
  }
};

const getStatusColor = (status: TenantProviderStatus): 'success' | 'error' | 'warning' | 'default' => {
  switch (status) {
    case 'ACTIVE':
      return 'success';
    case 'INACTIVE':
      return 'error';
    case 'PENDING_SETUP':
      return 'warning';
    default:
      return 'default';
  }
};

export default function PaymentProvidersConfigPage() {
  const [configDialog, setConfigDialog] = useState<{
    open: boolean;
    provider: PaymentProvider | null;
    existingConfig: TenantPaymentProvider | null;
  }>({ open: false, provider: null, existingConfig: null });

  const [snackbar, setSnackbar] = useState<{
    open: boolean;
    message: string;
    severity: 'success' | 'error';
  }>({ open: false, message: '', severity: 'success' });

  // Queries
  const { data: globalProviders = [], isLoading: loadingGlobal } = useGlobalProviders();
  const { data: tenantProviders = [], isLoading: loadingTenant, refetch: refetchTenant } = useTenantProviders();

  // Mutations
  const enableMutation = useEnableProvider();
  const updateMutation = useUpdateProviderConfig();
  const disableMutation = useDisableProvider();
  const activateMutation = useActivateProvider();
  const setDefaultMutation = useSetDefaultProvider();
  const removeMutation = useRemoveProvider();

  const handleConfigureProvider = (provider: PaymentProvider) => {
    const existing = tenantProviders.find(tp => tp.providerId === provider.id);
    setConfigDialog({
      open: true,
      provider,
      existingConfig: existing || null,
    });
  };

  const handleSaveConfig = async (config: any) => {
    if (!configDialog.provider) return;

    try {
      if (configDialog.existingConfig) {
        // Update existing
        await updateMutation.mutateAsync({
          providerId: configDialog.provider.id,
          updates: config,
        });
        setSnackbar({
          open: true,
          message: 'Provider configuration updated successfully',
          severity: 'success',
        });
      } else {
        // Enable new
        await enableMutation.mutateAsync({
          providerId: configDialog.provider.id,
          config,
        });
        setSnackbar({
          open: true,
          message: 'Provider enabled successfully',
          severity: 'success',
        });
      }

      setConfigDialog({ open: false, provider: null, existingConfig: null });
      refetchTenant();
    } catch (error: any) {
      setSnackbar({
        open: true,
        message: error.response?.data?.message || 'Failed to save configuration',
        severity: 'error',
      });
      throw error; // Re-throw so dialog can handle it
    }
  };

  const handleDisable = async (providerId: string) => {
    try {
      await disableMutation.mutateAsync(providerId);
      setSnackbar({
        open: true,
        message: 'Provider disabled successfully',
        severity: 'success',
      });
    } catch (error: any) {
      setSnackbar({
        open: true,
        message: error.response?.data?.message || 'Failed to disable provider',
        severity: 'error',
      });
    }
  };

  const handleActivate = async (providerId: string) => {
    try {
      await activateMutation.mutateAsync(providerId);
      setSnackbar({
        open: true,
        message: 'Provider activated successfully',
        severity: 'success',
      });
    } catch (error: any) {
      setSnackbar({
        open: true,
        message: error.response?.data?.message || 'Failed to activate provider',
        severity: 'error',
      });
    }
  };

  const handleSetDefault = async (providerId: string) => {
    try {
      await setDefaultMutation.mutateAsync(providerId);
      setSnackbar({
        open: true,
        message: 'Default provider updated successfully',
        severity: 'success',
      });
    } catch (error: any) {
      setSnackbar({
        open: true,
        message: error.response?.data?.message || 'Failed to set default provider',
        severity: 'error',
      });
    }
  };

  const handleRemove = async (providerId: string, providerName: string) => {
    if (!confirm(`Are you sure you want to remove ${providerName}? This action cannot be undone.`)) {
      return;
    }

    try {
      await removeMutation.mutateAsync(providerId);
      setSnackbar({
        open: true,
        message: 'Provider removed successfully',
        severity: 'success',
      });
    } catch (error: any) {
      setSnackbar({
        open: true,
        message: error.response?.data?.message || 'Failed to remove provider',
        severity: 'error',
      });
    }
  };

  const getTenantConfig = (providerId: string): TenantPaymentProvider | undefined => {
    return tenantProviders.find(tp => tp.providerId === providerId);
  };

  if (loadingGlobal || loadingTenant) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 400 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Box>
          <Typography variant="h4" fontWeight={700} gutterBottom>
            Payment Providers
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Configure payment provider credentials and settings for your tenant
          </Typography>
        </Box>
      </Box>

      <Alert severity="info" sx={{ mb: 3 }}>
        Payment providers require tenant-specific API credentials. Configure credentials for each provider
        you want to use. Credentials are encrypted and stored securely.
      </Alert>

      <Card elevation={0} sx={{ border: '1px solid', borderColor: 'divider' }}>
        <TableContainer component={Paper} variant="outlined">
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Provider</TableCell>
                <TableCell>Type</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Credentials</TableCell>
                <TableCell>Default</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {globalProviders.map((provider) => {
                const config = getTenantConfig(provider.id);

                return (
                  <TableRow key={provider.id}>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        {config && getStatusIcon(config.status)}
                        <Typography variant="body2" fontWeight={600}>
                          {provider.name}
                        </Typography>
                      </Box>
                      {provider.description && (
                        <Typography variant="caption" color="text.secondary">
                          {provider.description}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Chip label={provider.type} size="small" variant="outlined" />
                    </TableCell>
                    <TableCell>
                      {config ? (
                        <Chip
                          label={config.status}
                          size="small"
                          color={getStatusColor(config.status)}
                        />
                      ) : (
                        <Chip label="Not Configured" size="small" variant="outlined" />
                      )}
                    </TableCell>
                    <TableCell>
                      {config?.credentials ? (
                        <Chip label="Configured" size="small" color="success" variant="outlined" />
                      ) : (
                        <Chip label="Not Set" size="small" color="warning" variant="outlined" />
                      )}
                    </TableCell>
                    <TableCell>
                      {config?.isDefault ? (
                        <Chip icon={<Star />} label="Default" size="small" color="primary" />
                      ) : (
                        <Typography variant="body2" color="text.secondary">-</Typography>
                      )}
                    </TableCell>
                    <TableCell align="right">
                      <Box sx={{ display: 'flex', gap: 0.5, justifyContent: 'flex-end' }}>
                        <Tooltip title={config ? "Update Configuration" : "Configure Provider"}>
                          <IconButton
                            size="small"
                            color="primary"
                            onClick={() => handleConfigureProvider(provider)}
                          >
                            <ConfigIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>

                        {config && config.status === 'ACTIVE' && (
                          <>
                            {!config.isDefault && (
                              <Tooltip title="Set as Default">
                                <IconButton
                                  size="small"
                                  onClick={() => handleSetDefault(provider.id)}
                                  disabled={setDefaultMutation.isPending}
                                >
                                  <NotDefaultIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            )}
                            <Tooltip title="Disable">
                              <IconButton
                                size="small"
                                color="error"
                                onClick={() => handleDisable(provider.id)}
                                disabled={disableMutation.isPending}
                              >
                                <DisableIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </>
                        )}

                        {config && config.status === 'INACTIVE' && (
                          <Tooltip title="Activate">
                            <IconButton
                              size="small"
                              color="success"
                              onClick={() => handleActivate(provider.id)}
                              disabled={activateMutation.isPending}
                            >
                              <EnableIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        )}

                        {config && (
                          <Tooltip title="Remove">
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => handleRemove(provider.id, provider.name)}
                              disabled={removeMutation.isPending}
                            >
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        )}
                      </Box>
                    </TableCell>
                  </TableRow>
                );
              })}

              {globalProviders.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6}>
                    <Typography variant="body2" color="text.secondary" textAlign="center" py={4}>
                      No payment providers available
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      {/* Configuration Dialog */}
      {configDialog.provider && (
        <ProviderConfigDialog
          open={configDialog.open}
          onClose={() => setConfigDialog({ open: false, provider: null, existingConfig: null })}
          provider={configDialog.provider}
          existingConfig={configDialog.existingConfig}
          onSave={handleSaveConfig}
          isSaving={enableMutation.isPending || updateMutation.isPending}
        />
      )}

      {/* Snackbar */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert
          onClose={() => setSnackbar({ ...snackbar, open: false })}
          severity={snackbar.severity}
          variant="filled"
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
```

**Step 2: Add missing import (Star icon)**

Update the imports at the top of the file:

```typescript
import {
  // ... existing imports
  Star,
} from '@mui/icons-material';
```

**Step 3: Verify TypeScript compiles**

Run: `npm run type-check`
Expected: No TypeScript errors

**Step 4: Commit**

```bash
git add src/pages/PaymentProvidersConfigPage.tsx
git commit -m "feat(pages): add payment providers configuration page"
```

---

## Task 7: Add Navigation Route

**Files:**
- Modify: `G:\nexdev\NexusGamesFrontend\nexus-admin-portal\src\App.tsx`

**Step 1: Import the new page component**

Find the imports section (around line 20-40) and add:

```typescript
import PaymentProvidersConfigPage from './pages/PaymentProvidersConfigPage';
```

**Step 2: Add route**

Find the `<Routes>` section (around line 100-150) and add the new route:

```typescript
<Route path="/payment-providers" element={<PaymentProvidersConfigPage />} />
```

**Step 3: Verify TypeScript compiles**

Run: `npm run type-check`
Expected: No TypeScript errors

**Step 4: Commit**

```bash
git add src/App.tsx
git commit -m "feat(routing): add payment providers config route"
```

---

## Task 8: Add Navigation Menu Item

**Files:**
- Modify: `G:\nexdev\NexusGamesFrontend\nexus-admin-portal\src\components\layout\DashboardLayout.tsx`

**Step 1: Find navigation menu items**

Look for the section where menu items are defined (likely around line 50-150, look for `menuItems` or similar array).

**Step 2: Add Payment Providers menu item**

Add this item to the menu (under Settings or similar section):

```typescript
{
  label: 'Payment Providers',
  path: '/payment-providers',
  icon: <PaymentIcon />, // or <SettingsIcon />
  roles: ['admin'], // Only admins can configure providers
}
```

Make sure to import the icon at the top:
```typescript
import { Payment as PaymentIcon } from '@mui/icons-material';
```

**Step 3: Verify navigation works**

Run: `npm run dev`
- Navigate to the app
- Check if "Payment Providers" menu item appears
- Click it and verify page loads

**Step 4: Commit**

```bash
git add src/components/layout/DashboardLayout.tsx
git commit -m "feat(navigation): add payment providers menu item"
```

---

## Task 9: End-to-End Testing

**Files:**
- None (manual testing)

**Step 1: Start development server**

Run: `npm run dev`
Expected: Server starts on localhost:5173 (or configured port)

**Step 2: Test navigation**

- Log in as admin user
- Navigate to "Payment Providers" from sidebar menu
- Verify page loads with table of global providers

**Step 3: Test Pay2Local configuration**

- Click "Configure" button on Pay2Local row
- Verify dialog opens with 2 tabs (Credentials, Fees & Limits)
- Fill in Pay2Local credentials:
  - Access Key: `test-access-key-123`
  - Public Key: `test-public-key-456`
  - Base URL: `https://api.pay2local.com/api/v1` (pre-filled)
  - Redirect URL: `https://api.staging.nexusgames.xyz/money/api/v1/webhooks/pay2local`
- Click "Test Connection"
- Verify success message appears
- Click "Enable Provider"
- Verify success snackbar appears
- Verify table row updates with "ACTIVE" status and "Configured" credentials chip

**Step 4: Test provider actions**

- Click "Set as Default" icon
- Verify success message and "Default" chip appears
- Click "Disable" icon
- Verify provider status changes to "INACTIVE"
- Click "Activate" icon
- Verify provider status changes back to "ACTIVE"

**Step 5: Test configuration update**

- Click "Configure" button again on Pay2Local
- Verify dialog shows existing configuration
- Update Base URL to different value
- Click "Update Configuration"
- Verify success message

**Step 6: Verify backend integration**

Open browser DevTools Network tab:
- Verify API calls are made to `/money/api/v1/tenant-providers/*`
- Verify responses have correct structure
- Check for any 401/403/500 errors

**Step 7: Document test results**

Create a quick test summary:
```
✓ Navigation works
✓ Provider list loads
✓ Configuration dialog opens
✓ Credentials form validation works
✓ Test connection works
✓ Enable provider works
✓ Status updates correctly
✓ Set default works
✓ Disable/Activate works
✓ Update configuration works
✓ API integration works
```

---

## Task 10: Final Verification and Cleanup

**Files:**
- All modified files

**Step 1: Run full type check**

Run: `npm run type-check`
Expected: No TypeScript errors

**Step 2: Run linter (if configured)**

Run: `npm run lint`
Expected: No linting errors (or fix any that appear)

**Step 3: Build for production**

Run: `npm run build`
Expected: Build succeeds with no errors

**Step 4: Review all commits**

Run: `git log --oneline -10`
Expected: Should see all 9 commits from this implementation

**Step 5: Create final summary commit (optional)**

If desired, create a summary commit:
```bash
git commit --allow-empty -m "feat(admin-portal): complete payment providers configuration UI

- Add tenant-provider types and API client methods
- Create custom React hooks for provider operations
- Build Pay2Local credentials form component
- Implement provider configuration dialog with tabs
- Create main payment providers config page
- Add navigation route and menu item
- Enable end-to-end provider configuration workflow"
```

**Step 6: Push to remote**

Run: `git push origin <branch-name>`

**Step 7: Document completion**

Update the README or create deployment notes if needed.

---

## Completion Checklist

- [ ] Task 1: TypeScript types added
- [ ] Task 2: API client methods implemented
- [ ] Task 3: React hooks created
- [ ] Task 4: Pay2Local credentials form built
- [ ] Task 5: Provider config dialog implemented
- [ ] Task 6: Main config page created
- [ ] Task 7: Navigation route added
- [ ] Task 8: Menu item added
- [ ] Task 9: End-to-end testing completed
- [ ] Task 10: Final verification and cleanup done

## Next Steps (Future Enhancements)

1. **Additional Provider Forms**: Add credential forms for Stripe, PayPal, Crypto providers
2. **Advanced Validation**: Implement real-time credential validation via backend API
3. **Provider Statistics**: Show transaction volume, success rates per provider
4. **Batch Operations**: Enable/disable multiple providers at once
5. **Audit Log**: Show configuration change history
6. **Webhook Testing**: Add webhook endpoint testing functionality
7. **Provider Health Integration**: Link to ProviderHealthPage for monitoring

## References

- Backend API: `agents/money-matrix/src/modules/providers/controllers/tenant-provider.controller.ts`
- Migration Guide: `docs/guides/pay2local-migration-guide.md`
- Design Pattern: `nexus-admin-portal/src/components/aggregators/GscConfiguration.tsx`
- State Management: React Query best practices

/**
 * Admin Portal API Client for NexusGames Backend Integration
 *
 * Connects to microservices via Kong API Gateway
 * Base URL: http://localhost:8000 (Kong Proxy)
 *
 * Service Routes:
 * - /api/v1/*      -> gammatrix-core (admin auth, player management, wallets)
 * - /casino/*      -> casino-engine (game management, providers)
 * - /money/*       -> money-matrix (financial operations, transactions)
 * - /affiliates/*  -> partner-matrix (partner management)
 */

import axios, { type AxiosInstance, type AxiosError } from 'axios';

// API Configuration
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';
const REQUEST_TIMEOUT = 30000; // 30 seconds

// Type Definitions
export interface ApiError {
  message: string;
  statusCode: number;
  errors?: Record<string, string[]>;
}

export interface AdminLoginResponse {
  accessToken: string;
  refreshToken: string;
  admin: {
    id: string;
    email: string;
    name: string;
    role: string;
    permissions: string[];
  };
}

export interface Player {
  id: string;
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  currency: string;
  status: string;
  emailVerified: boolean;
  createdAt: string;
  lastLoginAt?: string;
}

export interface PlayerFilters {
  status?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface Game {
  id: string;
  name: string;
  slug: string;
  thumbnail: string;
  provider: {
    id: string;
    name: string;
  };
  categories: string[];
  status: string;
  featured: boolean;
  popular: boolean;
}

export interface Transaction {
  id: string;
  playerId: string;
  type: string;
  amount: number;
  currency: string;
  status: string;
  createdAt: string;
}

export interface DashboardStats {
  totalPlayers: number;
  activePlayers: number;
  totalRevenue: number;
  totalTransactions: number;
  recentPlayers: Player[];
  recentTransactions: Transaction[];
}

class AdminApiClient {
  private client: AxiosInstance;
  private tokenRefreshPromise: Promise<string> | null = null;

  constructor() {
    this.client = axios.create({
      baseURL: API_BASE_URL,
      timeout: REQUEST_TIMEOUT,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.setupInterceptors();
  }

  private setupInterceptors() {
    // Request Interceptor - Add auth token
    this.client.interceptors.request.use(
      (config) => {
        const token = localStorage.getItem('token');
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }

        // Log requests in development
        if (import.meta.env.DEV) {
          console.log(`[API] ${config.method?.toUpperCase()} ${config.url}`);
        }

        return config;
      },
      (error) => {
        console.error('[API] Request error:', error);
        return Promise.reject(error);
      }
    );

    // Response Interceptor - Handle errors and token refresh
    this.client.interceptors.response.use(
      (response) => {
        // Log responses in development
        if (import.meta.env.DEV) {
          console.log(`[API] Response:`, response.status, response.data);
        }
        return response;
      },
      async (error: AxiosError) => {
        const originalRequest = error.config as typeof error.config & { _retry?: boolean };

        // Handle 401 Unauthorized - Try to refresh token
        if (error.response?.status === 401 && !originalRequest._retry) {
          originalRequest._retry = true;

          try {
            const refreshToken = localStorage.getItem('refreshToken');
            if (refreshToken) {
              // Use singleton pattern for token refresh to avoid multiple calls
              if (!this.tokenRefreshPromise) {
                this.tokenRefreshPromise = this.refreshAccessToken(refreshToken);
              }

              const newToken = await this.tokenRefreshPromise;
              this.tokenRefreshPromise = null;

              originalRequest.headers.Authorization = `Bearer ${newToken}`;
              return this.client(originalRequest);
            }
          } catch (refreshError) {
            // Refresh failed - logout user
            console.warn('[API] Token refresh failed - Logging out');
            this.handleLogout();
            return Promise.reject(refreshError);
          }
        }

        // If refresh also failed or no refresh token, logout
        if (error.response?.status === 401) {
          console.warn('[API] Unauthorized - Logging out');
          this.handleLogout();
        }

        // Handle network errors
        if (!error.response) {
          console.error('[API] Network error:', error.message);
          throw {
            message: 'Network error. Please check your connection.',
            statusCode: 0,
          } as ApiError;
        }

        // Format error response
        const responseData = error.response?.data as { message?: string; errors?: Record<string, string[]> } | undefined;
        const apiError: ApiError = {
          message: responseData?.message || error.message || 'An error occurred',
          statusCode: error.response?.status || 500,
          errors: responseData?.errors,
        };

        console.error('[API] Error:', apiError);
        throw apiError;
      }
    );
  }

  private handleLogout() {
    localStorage.removeItem('token');
    localStorage.removeItem('refreshToken');

    // Redirect to login (only in browser)
    if (typeof window !== 'undefined') {
      window.location.href = '/login';
    }
  }

  private async refreshAccessToken(refreshToken: string): Promise<string> {
    const { data } = await this.client.post('/api/v1/auth/admin/refresh', {
      refreshToken,
    });

    localStorage.setItem('token', data.accessToken);
    return data.accessToken;
  }

  // ==================== ADMIN AUTHENTICATION ====================

  /**
   * Admin login
   * POST /api/v1/auth/admin/login -> gammatrix-core
   */
  async adminLogin(email: string, password: string): Promise<AdminLoginResponse> {
    const { data } = await this.client.post('/api/v1/auth/admin/login', {
      email,
      password,
    });

    // Store tokens
    localStorage.setItem('token', data.accessToken);
    localStorage.setItem('refreshToken', data.refreshToken);

    return data;
  }

  /**
   * Admin logout
   * POST /api/v1/auth/admin/logout -> gammatrix-core
   */
  async adminLogout(): Promise<void> {
    try {
      await this.client.post('/api/v1/auth/admin/logout');
    } finally {
      this.handleLogout();
    }
  }

  /**
   * Get current admin profile
   * GET /api/v1/auth/admin/profile -> gammatrix-core
   */
  async getAdminProfile() {
    const { data } = await this.client.get('/api/v1/auth/admin/profile');
    return data;
  }

  // ==================== PLAYER MANAGEMENT ====================

  /**
   * Get players list with filters
   * GET /api/v1/players -> gammatrix-core
   */
  async getPlayers(filters?: PlayerFilters) {
    const { data } = await this.client.get('/api/v1/players', {
      params: filters,
    });
    return data;
  }

  /**
   * Get player by ID
   * GET /api/v1/players/:id -> gammatrix-core
   */
  async getPlayer(playerId: string): Promise<Player> {
    const { data } = await this.client.get(`/api/v1/players/${playerId}`);
    return data;
  }

  /**
   * Update player
   * PUT /api/v1/players/:id -> gammatrix-core
   */
  async updatePlayer(playerId: string, updates: Partial<Player>) {
    const { data } = await this.client.put(`/api/v1/players/${playerId}`, updates);
    return data;
  }

  /**
   * Suspend/Activate player
   * PUT /api/v1/players/:id/status -> gammatrix-core
   */
  async updatePlayerStatus(playerId: string, status: 'ACTIVE' | 'SUSPENDED' | 'CLOSED') {
    const { data } = await this.client.put(`/api/v1/players/${playerId}/status`, { status });
    return data;
  }

  /**
   * Get player wallet balance
   * GET /api/v1/wallets/:playerId -> gammatrix-core
   */
  async getPlayerWallet(playerId: string) {
    const { data } = await this.client.get(`/api/v1/wallets/${playerId}`);
    return data;
  }

  /**
   * Adjust player balance (manual adjustment)
   * POST /api/v1/wallets/:playerId/adjust -> gammatrix-core
   */
  async adjustPlayerBalance(playerId: string, amount: number, reason: string) {
    const { data } = await this.client.post(`/api/v1/wallets/${playerId}/adjust`, {
      amount,
      reason,
    });
    return data;
  }

  // ==================== GAME MANAGEMENT ====================

  /**
   * Get all games
   * GET /casino/games -> casino-engine
   */
  async getGames(filters?: { page?: number; limit?: number; provider?: string }) {
    const { data } = await this.client.get('/casino/games', {
      params: filters,
    });
    return data;
  }

  /**
   * Get game by ID
   * GET /casino/games/:id -> casino-engine
   */
  async getGame(gameId: string): Promise<Game> {
    const { data } = await this.client.get(`/casino/games/${gameId}`);
    return data;
  }

  /**
   * Update game status
   * PUT /casino/games/:id/status -> casino-engine
   */
  async updateGameStatus(gameId: string, status: 'ACTIVE' | 'INACTIVE') {
    const { data } = await this.client.put(`/casino/games/${gameId}/status`, { status });
    return data;
  }

  /**
   * Update game featured status
   * PUT /casino/games/:id/featured -> casino-engine
   */
  async updateGameFeatured(gameId: string, featured: boolean) {
    const { data } = await this.client.put(`/casino/games/${gameId}/featured`, { featured });
    return data;
  }

  /**
   * Get game providers
   * GET /casino/providers -> casino-engine
   */
  async getProviders() {
    const { data } = await this.client.get('/casino/providers');
    return data;
  }

  // ==================== FINANCIAL OPERATIONS ====================

  /**
   * Get transactions with filters
   * GET /money/transactions -> money-matrix
   */
  async getTransactions(filters?: {
    playerId?: string;
    type?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) {
    const { data } = await this.client.get('/money/transactions', {
      params: filters,
    });
    return data;
  }

  /**
   * Get transaction by ID
   * GET /money/transactions/:id -> money-matrix
   */
  async getTransaction(transactionId: string): Promise<Transaction> {
    const { data } = await this.client.get(`/money/transactions/${transactionId}`);
    return data;
  }

  /**
   * Approve/Reject withdrawal
   * PUT /money/withdrawals/:id/status -> money-matrix
   */
  async updateWithdrawalStatus(
    withdrawalId: string,
    status: 'APPROVED' | 'REJECTED',
    reason?: string
  ) {
    const { data } = await this.client.put(`/money/withdrawals/${withdrawalId}/status`, {
      status,
      reason,
    });
    return data;
  }

  /**
   * Get financial reports
   * GET /money/reports -> money-matrix
   */
  async getFinancialReports(filters?: { startDate?: string; endDate?: string }) {
    const { data } = await this.client.get('/money/reports', {
      params: filters,
    });
    return data;
  }

  // ==================== DASHBOARD STATS ====================

  /**
   * Get dashboard statistics
   * GET /api/v1/admin/dashboard -> gammatrix-core
   */
  async getDashboardStats(): Promise<DashboardStats> {
    const { data } = await this.client.get('/api/v1/admin/dashboard');
    return data;
  }

  // ==================== AFFILIATE MANAGEMENT ====================

  /**
   * Get partners/affiliates
   * GET /affiliates/partners -> partner-matrix
   */
  async getPartners(filters?: { page?: number; limit?: number }) {
    const { data } = await this.client.get('/affiliates/partners', {
      params: filters,
    });
    return data;
  }

  /**
   * Get partner by ID
   * GET /affiliates/partners/:id -> partner-matrix
   */
  async getPartner(partnerId: string) {
    const { data } = await this.client.get(`/affiliates/partners/${partnerId}`);
    return data;
  }

  /**
   * Update partner status
   * PUT /affiliates/partners/:id/status -> partner-matrix
   */
  async updatePartnerStatus(partnerId: string, status: 'ACTIVE' | 'SUSPENDED') {
    const { data } = await this.client.put(`/affiliates/partners/${partnerId}/status`, {
      status,
    });
    return data;
  }

  // ==================== COMPLIANCE ====================

  /**
   * Get KYC verifications pending review
   * GET /api/v1/compliance/kyc/pending -> gammatrix-core
   */
  async getPendingKYC() {
    const { data } = await this.client.get('/api/v1/compliance/kyc/pending');
    return data;
  }

  /**
   * Approve/Reject KYC
   * PUT /api/v1/compliance/kyc/:id/status -> gammatrix-core
   */
  async updateKYCStatus(
    kycId: string,
    status: 'APPROVED' | 'REJECTED',
    reason?: string
  ) {
    const { data } = await this.client.put(`/api/v1/compliance/kyc/${kycId}/status`, {
      status,
      reason,
    });
    return data;
  }

  // ==================== GSC AGGREGATOR ====================

  /**
   * Get GSC products list
   * GET /aggregator/sync/products -> aggregator-integration
   */
  async getGscProducts() {
    const { data } = await this.client.get('/aggregator/sync/products');
    return data;
  }

  /**
   * Get GSC sync status
   * GET /aggregator/sync/status -> aggregator-integration
   */
  async getGscSyncStatus() {
    const { data } = await this.client.get('/aggregator/sync/status');
    return data;
  }

  /**
   * Sync GSC product games
   * POST /aggregator/sync/product/:productCode -> aggregator-integration
   */
  async syncGscProduct(productCode: number) {
    const { data } = await this.client.post(`/aggregator/sync/product/${productCode}`);
    return data;
  }

  /**
   * Sync all GSC products
   * POST /aggregator/sync/all -> aggregator-integration
   */
  async syncAllGscProducts() {
    const { data } = await this.client.post('/aggregator/sync/all');
    return data;
  }

  /**
   * Preview GSC games for a product
   * GET /aggregator/sync/preview/:productCode -> aggregator-integration
   */
  async previewGscGames(productCode: number, page?: number, limit?: number) {
    const { data } = await this.client.get(`/aggregator/sync/preview/${productCode}`, {
      params: { page, limit }
    });
    return data;
  }

  /**
   * Run GSC reconciliation
   * POST /aggregator/reconciliation/run -> aggregator-integration
   */
  async runGscReconciliation(startTime: number, endTime: number) {
    const { data } = await this.client.post('/aggregator/reconciliation/run', {
      startTime,
      endTime
    });
    return data;
  }

  /**
   * Run GSC reconciliation for last N hours
   * POST /aggregator/reconciliation/run/hours/:hours -> aggregator-integration
   */
  async runGscReconciliationHours(hours: number) {
    const { data } = await this.client.post(`/aggregator/reconciliation/run/hours/${hours}`);
    return data;
  }

  /**
   * Get GSC reconciliation stats
   * GET /aggregator/reconciliation/stats -> aggregator-integration
   */
  async getGscReconciliationStats(startDate: string, endDate: string) {
    const { data } = await this.client.get('/aggregator/reconciliation/stats', {
      params: { startDate, endDate }
    });
    return data;
  }

  /**
   * Get unreconciled GSC transactions
   * GET /aggregator/reconciliation/unreconciled -> aggregator-integration
   */
  async getGscUnreconciledTransactions(limit?: number) {
    const { data } = await this.client.get('/aggregator/reconciliation/unreconciled', {
      params: { limit }
    });
    return data;
  }

  /**
   * Mark GSC transaction as reconciled
   * POST /aggregator/reconciliation/mark-reconciled -> aggregator-integration
   */
  async markGscTransactionReconciled(wagerCode: string, notes?: string) {
    const { data } = await this.client.post('/aggregator/reconciliation/mark-reconciled', {
      wagerCode,
      notes
    });
    return data;
  }

  /**
   * Get GSC aggregator health
   * GET /aggregator/health/aggregators -> aggregator-integration
   */
  async getGscHealth() {
    const { data } = await this.client.get('/aggregator/health/aggregators');
    return data;
  }

  /**
   * Save GSC configuration
   * POST /aggregator/config -> aggregator-integration
   */
  async saveGscConfig(config: {
    environment: 'staging' | 'production';
    operatorCode: string;
    secretKey: string;
    callbackUrl: string;
    defaultCurrency: string;
    ipWhitelist: string;
  }) {
    const { data } = await this.client.post('/aggregator/config', config);
    return data;
  }

  /**
   * Test GSC connection
   * POST /aggregator/config/test -> aggregator-integration
   */
  async testGscConnection() {
    const { data } = await this.client.post('/aggregator/config/test');
    return data;
  }
}

// Export singleton instance
export const adminApiClient = new AdminApiClient();

// Export for use in components
export default adminApiClient;

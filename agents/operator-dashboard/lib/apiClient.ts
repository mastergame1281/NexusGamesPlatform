/**
 * Operator Dashboard API Client for NexusGames Backend Integration
 *
 * Focuses on analytics, metrics, monitoring, and real-time data
 * Connects to microservices via Kong API Gateway
 * Base URL: http://localhost:8000 (Kong Proxy)
 *
 * Service Routes:
 * - /api/v1/*      -> gammatrix-core (metrics, analytics, reports)
 * - /casino/*      -> casino-engine (game analytics, provider stats)
 * - /money/*       -> money-matrix (financial metrics, revenue)
 * - /affiliates/*  -> partner-matrix (affiliate performance)
 */

import axios, { AxiosInstance, AxiosError } from 'axios';

// API Configuration
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
const REQUEST_TIMEOUT = 30000; // 30 seconds

// Type Definitions
export interface ApiError {
  message: string;
  statusCode: number;
  errors?: Record<string, string[]>;
}

export interface OperatorLoginResponse {
  accessToken: string;
  refreshToken: string;
  operator: {
    id: string;
    email: string;
    name: string;
    role: string;
    permissions: string[];
  };
}

export interface DashboardMetrics {
  totalPlayers: number;
  activePlayers: number;
  newPlayers24h: number;
  totalRevenue: number;
  revenue24h: number;
  totalBets: number;
  bets24h: number;
  totalWithdrawals: number;
  pendingWithdrawals: number;
}

export interface PlayerMetrics {
  timestamp: string;
  totalPlayers: number;
  activePlayers: number;
  newRegistrations: number;
}

export interface RevenueMetrics {
  timestamp: string;
  totalRevenue: number;
  deposits: number;
  withdrawals: number;
  ggr: number; // Gross Gaming Revenue
  ngr: number; // Net Gaming Revenue
}

export interface GamePerformance {
  gameId: string;
  gameName: string;
  provider: string;
  totalBets: number;
  totalWins: number;
  ggr: number;
  rtp: number; // Return to Player
  uniquePlayers: number;
}

export interface ProviderPerformance {
  providerId: string;
  providerName: string;
  totalGames: number;
  totalBets: number;
  totalRevenue: number;
  uniquePlayers: number;
}

export interface AffiliatePerformance {
  partnerId: string;
  partnerName: string;
  totalReferrals: number;
  activeReferrals: number;
  totalRevenue: number;
  commissionPaid: number;
}

export interface SystemAlert {
  id: string;
  severity: 'info' | 'warning' | 'error' | 'critical';
  message: string;
  source: string;
  timestamp: string;
  acknowledged: boolean;
}

class OperatorApiClient {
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
        const token = localStorage.getItem('operator_token');
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }

        // Log requests in development
        if (process.env.NODE_ENV === 'development') {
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
        if (process.env.NODE_ENV === 'development') {
          console.log(`[API] Response:`, response.status);
        }
        return response;
      },
      async (error: AxiosError) => {
        const originalRequest = error.config as any;

        // Handle 401 Unauthorized - Try to refresh token
        if (error.response?.status === 401 && !originalRequest._retry) {
          originalRequest._retry = true;

          try {
            const refreshToken = localStorage.getItem('operator_refreshToken');
            if (refreshToken) {
              if (!this.tokenRefreshPromise) {
                this.tokenRefreshPromise = this.refreshAccessToken(refreshToken);
              }

              const newToken = await this.tokenRefreshPromise;
              this.tokenRefreshPromise = null;

              originalRequest.headers.Authorization = `Bearer ${newToken}`;
              return this.client(originalRequest);
            }
          } catch (refreshError) {
            this.handleLogout();
            return Promise.reject(refreshError);
          }
        }

        if (error.response?.status === 401) {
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
        const apiError: ApiError = {
          message: (error.response?.data as any)?.message || error.message || 'An error occurred',
          statusCode: error.response?.status || 500,
          errors: (error.response?.data as any)?.errors,
        };

        console.error('[API] Error:', apiError);
        throw apiError;
      }
    );
  }

  private handleLogout() {
    localStorage.removeItem('operator_token');
    localStorage.removeItem('operator_refreshToken');

    if (typeof window !== 'undefined') {
      window.location.href = '/';
    }
  }

  private async refreshAccessToken(refreshToken: string): Promise<string> {
    const { data } = await this.client.post('/api/v1/auth/operator/refresh', {
      refreshToken,
    });

    localStorage.setItem('operator_token', data.accessToken);
    return data.accessToken;
  }

  // ==================== OPERATOR AUTHENTICATION ====================

  /**
   * Operator login
   * POST /api/v1/auth/operator/login -> gammatrix-core
   */
  async operatorLogin(email: string, password: string): Promise<OperatorLoginResponse> {
    const { data } = await this.client.post('/api/v1/auth/operator/login', {
      email,
      password,
    });

    localStorage.setItem('operator_token', data.accessToken);
    localStorage.setItem('operator_refreshToken', data.refreshToken);

    return data;
  }

  /**
   * Operator logout
   * POST /api/v1/auth/operator/logout -> gammatrix-core
   */
  async operatorLogout(): Promise<void> {
    try {
      await this.client.post('/api/v1/auth/operator/logout');
    } finally {
      this.handleLogout();
    }
  }

  /**
   * Get current operator profile
   * GET /api/v1/auth/operator/profile -> gammatrix-core
   */
  async getOperatorProfile() {
    const { data } = await this.client.get('/api/v1/auth/operator/profile');
    return data;
  }

  // ==================== DASHBOARD METRICS ====================

  /**
   * Get dashboard overview metrics
   * GET /api/v1/operator/metrics/dashboard -> gammatrix-core
   */
  async getDashboardMetrics(): Promise<DashboardMetrics> {
    const { data } = await this.client.get('/api/v1/operator/metrics/dashboard');
    return data;
  }

  /**
   * Get player metrics over time
   * GET /api/v1/operator/metrics/players -> gammatrix-core
   */
  async getPlayerMetrics(params?: { startDate?: string; endDate?: string; interval?: string }) {
    const { data } = await this.client.get<PlayerMetrics[]>('/api/v1/operator/metrics/players', {
      params,
    });
    return data;
  }

  /**
   * Get revenue metrics over time
   * GET /api/v1/operator/metrics/revenue -> gammatrix-core
   */
  async getRevenueMetrics(params?: { startDate?: string; endDate?: string; interval?: string }) {
    const { data } = await this.client.get<RevenueMetrics[]>('/api/v1/operator/metrics/revenue', {
      params,
    });
    return data;
  }

  // ==================== GAME ANALYTICS ====================

  /**
   * Get game performance analytics
   * GET /casino/analytics/games -> casino-engine
   */
  async getGamePerformance(params?: {
    startDate?: string;
    endDate?: string;
    limit?: number;
    sortBy?: string;
  }) {
    const { data } = await this.client.get<GamePerformance[]>('/casino/analytics/games', {
      params,
    });
    return data;
  }

  /**
   * Get provider performance analytics
   * GET /casino/analytics/providers -> casino-engine
   */
  async getProviderPerformance(params?: { startDate?: string; endDate?: string }) {
    const { data } = await this.client.get<ProviderPerformance[]>('/casino/analytics/providers', {
      params,
    });
    return data;
  }

  /**
   * Get game category analytics
   * GET /casino/analytics/categories -> casino-engine
   */
  async getCategoryAnalytics(params?: { startDate?: string; endDate?: string }) {
    const { data } = await this.client.get('/casino/analytics/categories', {
      params,
    });
    return data;
  }

  // ==================== FINANCIAL ANALYTICS ====================

  /**
   * Get financial overview
   * GET /money/analytics/overview -> money-matrix
   */
  async getFinancialOverview(params?: { startDate?: string; endDate?: string }) {
    const { data } = await this.client.get('/money/analytics/overview', {
      params,
    });
    return data;
  }

  /**
   * Get payment method analytics
   * GET /money/analytics/payment-methods -> money-matrix
   */
  async getPaymentMethodAnalytics(params?: { startDate?: string; endDate?: string }) {
    const { data } = await this.client.get('/money/analytics/payment-methods', {
      params,
    });
    return data;
  }

  /**
   * Get transaction volume trends
   * GET /money/analytics/transaction-volume -> money-matrix
   */
  async getTransactionVolume(params?: { startDate?: string; endDate?: string; interval?: string }) {
    const { data } = await this.client.get('/money/analytics/transaction-volume', {
      params,
    });
    return data;
  }

  // ==================== AFFILIATE ANALYTICS ====================

  /**
   * Get affiliate performance
   * GET /affiliates/analytics/performance -> partner-matrix
   */
  async getAffiliatePerformance(params?: { startDate?: string; endDate?: string }) {
    const { data } = await this.client.get<AffiliatePerformance[]>('/affiliates/analytics/performance', {
      params,
    });
    return data;
  }

  /**
   * Get referral trends
   * GET /affiliates/analytics/referrals -> partner-matrix
   */
  async getReferralTrends(params?: { startDate?: string; endDate?: string; interval?: string }) {
    const { data } = await this.client.get('/affiliates/analytics/referrals', {
      params,
    });
    return data;
  }

  // ==================== SYSTEM MONITORING ====================

  /**
   * Get system health status
   * GET /api/v1/operator/system/health -> gammatrix-core
   */
  async getSystemHealth() {
    const { data } = await this.client.get('/api/v1/operator/system/health');
    return data;
  }

  /**
   * Get system alerts
   * GET /api/v1/operator/system/alerts -> gammatrix-core
   */
  async getSystemAlerts(params?: { severity?: string; acknowledged?: boolean }) {
    const { data } = await this.client.get<SystemAlert[]>('/api/v1/operator/system/alerts', {
      params,
    });
    return data;
  }

  /**
   * Acknowledge system alert
   * PUT /api/v1/operator/system/alerts/:id/acknowledge -> gammatrix-core
   */
  async acknowledgeAlert(alertId: string) {
    const { data } = await this.client.put(`/api/v1/operator/system/alerts/${alertId}/acknowledge`);
    return data;
  }

  /**
   * Get service status
   * GET /api/v1/operator/system/services -> gammatrix-core
   */
  async getServiceStatus() {
    const { data } = await this.client.get('/api/v1/operator/system/services');
    return data;
  }

  // ==================== REPORTS ====================

  /**
   * Generate custom report
   * POST /api/v1/operator/reports/generate -> gammatrix-core
   */
  async generateReport(reportConfig: {
    type: string;
    startDate: string;
    endDate: string;
    format?: 'json' | 'csv' | 'pdf';
    filters?: Record<string, any>;
  }) {
    const { data } = await this.client.post('/api/v1/operator/reports/generate', reportConfig);
    return data;
  }

  /**
   * Get report history
   * GET /api/v1/operator/reports -> gammatrix-core
   */
  async getReports(params?: { page?: number; limit?: number }) {
    const { data } = await this.client.get('/api/v1/operator/reports', {
      params,
    });
    return data;
  }

  /**
   * Download report
   * GET /api/v1/operator/reports/:id/download -> gammatrix-core
   */
  async downloadReport(reportId: string) {
    const { data } = await this.client.get(`/api/v1/operator/reports/${reportId}/download`, {
      responseType: 'blob',
    });
    return data;
  }
}

// Export singleton instance
export const operatorApiClient = new OperatorApiClient();

// Export for use in components
export default operatorApiClient;

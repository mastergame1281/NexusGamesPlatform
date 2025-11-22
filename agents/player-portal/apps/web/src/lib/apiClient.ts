/**
 * API Client for NexusGames Backend Integration
 *
 * Connects to microservices via Kong API Gateway
 *
 * Azure Staging: http://135.171.244.223 (Kong Gateway)
 * Local Dev:     http://localhost:30800 (Kong NodePort)
 *
 * Service Routes (via Kong):
 * - /gammatrix/api/v1/*  -> gammatrix-core (player accounts, auth, wallets)
 * - /casino/*            -> casino-engine (games, providers, categories)
 * - /money/*             -> money-matrix (payments, transactions)
 * - /bonus/*             -> bonus-engine (promotions)
 */

import axios, { type AxiosInstance, type AxiosError } from 'axios';
import { useAuthStore } from '@/store/authStore';

// API Configuration
// Azure staging: 135.171.244.223, Local: localhost:30800
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://135.171.244.223';
const REQUEST_TIMEOUT = 30000; // 30 seconds

// Type Definitions
export interface ApiError {
  message: string;
  statusCode: number;
  errors?: Record<string, string[]>;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    email: string;
    username: string;
    firstName?: string;
    lastName?: string;
    currency: string;
    verified: boolean;
  };
}

export interface RegisterData {
  email: string;
  username: string;
  password: string;
  currency: string;
  firstName?: string;
  lastName?: string;
  country?: string;
  dateOfBirth?: string;
}

export interface WalletBalance {
  balance: number;
  currency: string;
  bonus: number;
  locked: number;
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
  featured: boolean;
  popular: boolean;
  new: boolean;
}

export interface GameFilters {
  category?: string;
  provider?: string;
  search?: string;
  page?: number;
  limit?: number;
}

class ApiClient {
  private client: AxiosInstance;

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
        const token = useAuthStore.getState().token;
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

    // Response Interceptor - Handle errors
    this.client.interceptors.response.use(
      (response) => {
        // Log responses in development
        if (process.env.NODE_ENV === 'development') {
          console.log(`[API] Response:`, response.status, response.data);
        }
        return response;
      },
      async (error: AxiosError) => {
        const originalRequest = error.config;

        // Handle 401 Unauthorized - Token expired
        if (error.response?.status === 401 && originalRequest) {
          console.warn('[API] Unauthorized - Logging out');
          useAuthStore.getState().logout();

          // Redirect to login (only in browser)
          if (typeof window !== 'undefined') {
            window.location.href = '/auth/login';
          }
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
          message: error.response?.data?.message || error.message || 'An error occurred',
          statusCode: error.response?.status || 500,
          errors: error.response?.data?.errors,
        };

        console.error('[API] Error:', apiError);
        throw apiError;
      }
    );
  }

  // ==================== AUTHENTICATION ====================

  /**
   * Login player
   * POST /gammatrix/api/v1/auth/login -> gammatrix-core
   */
  async login(email: string, password: string): Promise<LoginResponse> {
    const { data } = await this.client.post('/gammatrix/api/v1/auth/login', {
      email,
      password,
    });

    // Backend returns accessToken and player, but frontend expects token and user
    return {
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      token: data.accessToken, // For backward compatibility
      user: {
        id: data.player.id,
        email: data.player.email,
        username: data.player.username,
        firstName: data.player.firstName,
        lastName: data.player.lastName,
        currency: data.player.currency || 'USD',
        verified: data.player.emailVerified || false,
      },
    };
  }

  /**
   * Register new player
   * POST /gammatrix/api/v1/auth/register -> gammatrix-core
   * Note: Registration returns player data, not tokens. User must login after.
   */
  async register(userData: RegisterData): Promise<{ id: string; email: string; username: string; status: string }> {
    // Add required fields with defaults if not provided
    const registrationData = {
      ...userData,
      firstName: userData.firstName || 'Player',
      lastName: userData.lastName || 'User',
      dateOfBirth: userData.dateOfBirth || '1990-01-01',
      country: userData.country || 'US',
      phone: userData.phone || '+1234567890',
      locale: 'en', // Required field
      timezone: 'UTC', // Required field
    };

    const { data } = await this.client.post('/gammatrix/api/v1/auth/register', registrationData);
    return data;
  }

  /**
   * Logout player
   * POST /gammatrix/api/v1/auth/logout -> gammatrix-core
   */
  async logout(): Promise<void> {
    await this.client.post('/gammatrix/api/v1/auth/logout');
  }

  /**
   * Get current user profile
   * GET /gammatrix/api/v1/auth/profile -> gammatrix-core
   */
  async getProfile() {
    const { data } = await this.client.get('/gammatrix/api/v1/auth/profile');
    return data;
  }

  /**
   * Refresh access token
   * POST /gammatrix/api/v1/auth/refresh -> gammatrix-core
   */
  async refreshToken(refreshToken: string): Promise<{ accessToken: string }> {
    const { data } = await this.client.post('/gammatrix/api/v1/auth/refresh', { refreshToken });
    return data;
  }

  // ==================== WALLET ====================

  /**
   * Get wallet balance
   * GET /gammatrix/api/v1/wallets/player/:playerId -> gammatrix-core
   */
  async getBalance(playerId: string): Promise<WalletBalance> {
    const { data } = await this.client.get(`/gammatrix/api/v1/wallets/player/${playerId}`);
    return data;
  }

  /**
   * Deposit funds
   * POST /money/deposit -> money-matrix
   */
  async deposit(amount: number, paymentMethod: string) {
    const { data } = await this.client.post('/money/deposit', {
      amount,
      paymentMethod,
    });
    return data;
  }

  /**
   * Withdraw funds
   * POST /money/withdraw -> money-matrix
   */
  async withdraw(amount: number, paymentMethod: string) {
    const { data } = await this.client.post('/money/withdraw', {
      amount,
      paymentMethod,
    });
    return data;
  }

  /**
   * Get transaction history
   * GET /money/transactions -> money-matrix
   */
  async getTransactions(page = 1, limit = 20) {
    const { data } = await this.client.get('/money/transactions', {
      params: { page, limit },
    });
    return data;
  }

  // ==================== GAMES ====================

  /**
   * Get game catalog
   * GET /casino/games -> casino-engine
   */
  async getGames(filters?: GameFilters) {
    const { data } = await this.client.get('/casino/games', {
      params: filters,
    });
    return data;
  }

  /**
   * Get featured games
   * GET /casino/games/featured -> casino-engine
   */
  async getFeaturedGames() {
    const { data } = await this.client.get('/casino/games/featured');
    return data;
  }

  /**
   * Get popular games
   * GET /casino/games/popular -> casino-engine
   */
  async getPopularGames() {
    const { data } = await this.client.get('/casino/games/popular');
    return data;
  }

  /**
   * Get new games
   * GET /casino/games/new -> casino-engine
   */
  async getNewGames() {
    const { data } = await this.client.get('/casino/games/new');
    return data;
  }

  /**
   * Get game by ID
   * GET /casino/games/:id -> casino-engine
   */
  async getGame(id: string) {
    const { data } = await this.client.get(`/casino/games/${id}`);
    return data;
  }

  /**
   * Get game by slug
   * GET /casino/games/slug/:slug -> casino-engine
   */
  async getGameBySlug(slug: string) {
    const { data } = await this.client.get(`/casino/games/slug/${slug}`);
    return data;
  }

  /**
   * Launch game session
   * POST /casino/games/:id/launch -> casino-engine
   */
  async launchGame(id: string, mode: 'real' | 'demo' = 'real') {
    // Get player ID from auth store
    const user = useAuthStore.getState().user;
    if (!user) {
      throw new Error('User must be logged in to launch games');
    }

    const { data } = await this.client.post(`/casino/games/${id}/launch`, { mode }, {
      headers: {
        'X-Player-Id': user.id
      }
    });
    return data;
  }

  // ==================== BONUSES (Placeholder) ====================
  // Note: bonus-engine not yet implemented

  /**
   * Get active bonuses
   * GET /bonuses/active -> bonus-engine (future)
   */
  async getBonuses() {
    // TODO: Implement when bonus-engine is ready
    console.warn('[API] bonus-engine not yet implemented');
    return { bonuses: [] };
  }

  /**
   * Claim bonus
   * POST /bonuses/:bonusId/claim -> bonus-engine (future)
   */
  async claimBonus(bonusId: string) {
    // TODO: Implement when bonus-engine is ready
    console.warn('[API] bonus-engine not yet implemented');
    return { success: false, message: 'Bonus engine not available' };
  }

  // ==================== PLAYER ====================

  /**
   * Update player profile
   * PUT /gammatrix/api/v1/players/:id -> gammatrix-core
   */
  async updateProfile(playerId: string, updates: Partial<RegisterData>) {
    const { data } = await this.client.put(`/gammatrix/api/v1/players/${playerId}`, updates);
    return data;
  }

  /**
   * Get player details
   * GET /gammatrix/api/v1/players/:id -> gammatrix-core
   */
  async getPlayer(playerId: string) {
    const { data } = await this.client.get(`/gammatrix/api/v1/players/${playerId}`);
    return data;
  }

  // ==================== HEALTH CHECK ====================

  /**
   * Check API health (via Kong gateway)
   */
  async healthCheck() {
    const { data } = await this.client.get('/gammatrix/api/v1/health');
    return data;
  }
}

// Export singleton instance
export const apiClient = new ApiClient();

// Export for use in components
export default apiClient;

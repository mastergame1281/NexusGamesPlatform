/**
 * White Label Engine API Client for NexusGames Backend Integration
 *
 * Manages multi-brand configurations, themes, and white label operations
 * Connects to microservices via Kong API Gateway
 * Base URL: http://localhost:8000 (Kong Proxy)
 *
 * Service Routes:
 * - /api/v1/*      -> gammatrix-core (brand management)
 * - /casino/*      -> casino-engine (game catalog per brand)
 * - /white-label/* -> white-label-engine (brand configs, themes)
 */

import axios, { AxiosInstance, AxiosError } from 'axios';

// API Configuration
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
const REQUEST_TIMEOUT = 30000; // 30 seconds
const MAX_RETRIES = 3;
const INITIAL_BACKOFF_MS = 1000;

// Type Definitions
export interface ApiError {
  message: string;
  statusCode: number;
  errors?: Record<string, string[]>;
}

export interface WhiteLabelLoginResponse {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    email: string;
    name: string;
    role: string;
    permissions: string[];
  };
}

export interface Brand {
  id: string;
  name: string;
  domain: string;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  theme: BrandTheme;
  config: BrandConfig;
  createdAt: string;
  updatedAt: string;
}

export interface BrandTheme {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  textColor: string;
  logo: string;
  favicon: string;
  customCSS?: string;
}

export interface BrandConfig {
  siteName: string;
  siteDescription: string;
  supportEmail: string;
  supportPhone: string;
  currency: string;
  languages: string[];
  features: {
    casino: boolean;
    sports: boolean;
    live: boolean;
    affiliates: boolean;
  };
  limits: {
    minDeposit: number;
    maxDeposit: number;
    minWithdrawal: number;
    maxWithdrawal: number;
  };
}

export interface Template {
  id: string;
  name: string;
  description: string;
  category: string;
  thumbnail: string;
  config: any;
  isActive: boolean;
}

export interface Page {
  id: string;
  brandId: string;
  slug: string;
  title: string;
  content: string;
  seoTitle?: string;
  seoDescription?: string;
  isPublished: boolean;
  publishedAt?: string;
}

class WhiteLabelApiClient {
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
        const token = localStorage.getItem('wl_token');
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

        // Handle 401 Unauthorized - Try to refresh token with retry limit
        if (error.response?.status === 401 && !originalRequest._retryCount) {
          originalRequest._retryCount = 0;
        }

        if (error.response?.status === 401 && originalRequest._retryCount < MAX_RETRIES) {
          originalRequest._retryCount = (originalRequest._retryCount || 0) + 1;

          try {
            const refreshToken = localStorage.getItem('wl_refreshToken');
            if (refreshToken) {
              if (!this.tokenRefreshPromise) {
                this.tokenRefreshPromise = this.refreshAccessToken(refreshToken);
              }

              const newToken = await this.tokenRefreshPromise;
              this.tokenRefreshPromise = null;

              // Apply exponential backoff before retry
              const backoffMs = INITIAL_BACKOFF_MS * Math.pow(2, originalRequest._retryCount - 1);
              await new Promise(resolve => setTimeout(resolve, backoffMs));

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
    localStorage.removeItem('wl_token');
    localStorage.removeItem('wl_refreshToken');

    if (typeof window !== 'undefined') {
      window.location.href = '/';
    }
  }

  private async refreshAccessToken(refreshToken: string): Promise<string> {
    const { data } = await this.client.post('/white-label/auth/refresh', {
      refreshToken,
    });

    localStorage.setItem('wl_token', data.accessToken);
    return data.accessToken;
  }

  // ==================== AUTHENTICATION ====================

  /**
   * White label admin login
   * POST /white-label/auth/login
   */
  async login(email: string, password: string): Promise<WhiteLabelLoginResponse> {
    const { data } = await this.client.post('/white-label/auth/login', {
      email,
      password,
    });

    localStorage.setItem('wl_token', data.accessToken);
    localStorage.setItem('wl_refreshToken', data.refreshToken);

    return data;
  }

  /**
   * Logout
   * POST /white-label/auth/logout
   */
  async logout(): Promise<void> {
    try {
      await this.client.post('/white-label/auth/logout');
    } finally {
      this.handleLogout();
    }
  }

  /**
   * Get current user profile
   * GET /white-label/auth/profile
   */
  async getProfile() {
    const { data } = await this.client.get('/white-label/auth/profile');
    return data;
  }

  // ==================== BRAND MANAGEMENT ====================

  /**
   * Get all brands
   * GET /white-label/brands
   */
  async getBrands(params?: { page?: number; limit?: number; status?: string }) {
    const { data } = await this.client.get<Brand[]>('/white-label/brands', {
      params,
    });
    return data;
  }

  /**
   * Get brand by ID
   * GET /white-label/brands/:id
   */
  async getBrand(brandId: string): Promise<Brand> {
    const { data } = await this.client.get(`/white-label/brands/${brandId}`);
    return data;
  }

  /**
   * Create new brand
   * POST /white-label/brands
   */
  async createBrand(brandData: Partial<Brand>) {
    const { data } = await this.client.post('/white-label/brands', brandData);
    return data;
  }

  /**
   * Update brand
   * PUT /white-label/brands/:id
   */
  async updateBrand(brandId: string, updates: Partial<Brand>) {
    const { data } = await this.client.put(`/white-label/brands/${brandId}`, updates);
    return data;
  }

  /**
   * Delete brand
   * DELETE /white-label/brands/:id
   */
  async deleteBrand(brandId: string) {
    const { data } = await this.client.delete(`/white-label/brands/${brandId}`);
    return data;
  }

  /**
   * Update brand status
   * PUT /white-label/brands/:id/status
   */
  async updateBrandStatus(brandId: string, status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED') {
    const { data } = await this.client.put(`/white-label/brands/${brandId}/status`, { status });
    return data;
  }

  // ==================== THEME MANAGEMENT ====================

  /**
   * Update brand theme
   * PUT /white-label/brands/:id/theme
   */
  async updateBrandTheme(brandId: string, theme: Partial<BrandTheme>) {
    const { data } = await this.client.put(`/white-label/brands/${brandId}/theme`, theme);
    return data;
  }

  /**
   * Upload brand logo
   * POST /white-label/brands/:id/logo
   */
  async uploadLogo(brandId: string, file: File) {
    const formData = new FormData();
    formData.append('logo', file);

    const { data } = await this.client.post(`/white-label/brands/${brandId}/logo`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return data;
  }

  /**
   * Upload favicon
   * POST /white-label/brands/:id/favicon
   */
  async uploadFavicon(brandId: string, file: File) {
    const formData = new FormData();
    formData.append('favicon', file);

    const { data } = await this.client.post(`/white-label/brands/${brandId}/favicon`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return data;
  }

  // ==================== TEMPLATE MANAGEMENT ====================

  /**
   * Get all templates
   * GET /white-label/templates
   */
  async getTemplates(params?: { category?: string }) {
    const { data } = await this.client.get<Template[]>('/white-label/templates', {
      params,
    });
    return data;
  }

  /**
   * Get template by ID
   * GET /white-label/templates/:id
   */
  async getTemplate(templateId: string): Promise<Template> {
    const { data } = await this.client.get(`/white-label/templates/${templateId}`);
    return data;
  }

  /**
   * Apply template to brand
   * POST /white-label/brands/:brandId/apply-template
   */
  async applyTemplate(brandId: string, templateId: string) {
    const { data } = await this.client.post(`/white-label/brands/${brandId}/apply-template`, {
      templateId,
    });
    return data;
  }

  // ==================== PAGE MANAGEMENT ====================

  /**
   * Get brand pages
   * GET /white-label/brands/:brandId/pages
   */
  async getBrandPages(brandId: string) {
    const { data } = await this.client.get<Page[]>(`/white-label/brands/${brandId}/pages`);
    return data;
  }

  /**
   * Get page by ID
   * GET /white-label/pages/:id
   */
  async getPage(pageId: string): Promise<Page> {
    const { data } = await this.client.get(`/white-label/pages/${pageId}`);
    return data;
  }

  /**
   * Create page
   * POST /white-label/brands/:brandId/pages
   */
  async createPage(brandId: string, pageData: Partial<Page>) {
    const { data } = await this.client.post(`/white-label/brands/${brandId}/pages`, pageData);
    return data;
  }

  /**
   * Update page
   * PUT /white-label/pages/:id
   */
  async updatePage(pageId: string, updates: Partial<Page>) {
    const { data } = await this.client.put(`/white-label/pages/${pageId}`, updates);
    return data;
  }

  /**
   * Delete page
   * DELETE /white-label/pages/:id
   */
  async deletePage(pageId: string) {
    const { data} = await this.client.delete(`/white-label/pages/${pageId}`);
    return data;
  }

  /**
   * Publish/Unpublish page
   * PUT /white-label/pages/:id/publish
   */
  async togglePagePublish(pageId: string, isPublished: boolean) {
    const { data } = await this.client.put(`/white-label/pages/${pageId}/publish`, {
      isPublished,
    });
    return data;
  }

  // ==================== CONFIGURATION ====================

  /**
   * Update brand configuration
   * PUT /white-label/brands/:id/config
   */
  async updateBrandConfig(brandId: string, config: Partial<BrandConfig>) {
    const { data } = await this.client.put(`/white-label/brands/${brandId}/config`, config);
    return data;
  }

  /**
   * Get brand games (filtered by brand)
   * GET /casino/games?brandId=:brandId
   */
  async getBrandGames(brandId: string, params?: { page?: number; limit?: number }) {
    const { data } = await this.client.get('/casino/games', {
      params: {
        ...params,
        brandId,
      },
    });
    return data;
  }

  /**
   * Update brand game visibility
   * PUT /white-label/brands/:brandId/games/:gameId
   */
  async updateBrandGameVisibility(brandId: string, gameId: string, isVisible: boolean) {
    const { data } = await this.client.put(`/white-label/brands/${brandId}/games/${gameId}`, {
      isVisible,
    });
    return data;
  }
}

// Export singleton instance
export const whiteLabelApiClient = new WhiteLabelApiClient();

// Export for use in components
export default whiteLabelApiClient;

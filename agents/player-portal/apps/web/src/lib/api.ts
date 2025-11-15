import axios, { AxiosInstance } from 'axios';
import { useAuthStore } from '@/store/authStore';
import { mockApi } from './mockApi';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
const USE_MOCK_API = process.env.NEXT_PUBLIC_DEMO_MODE === 'true' || !process.env.NEXT_PUBLIC_API_URL;

class ApiClient {
  private client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      baseURL: API_URL,
      headers: {
        'Content-Type': 'application/json',
      },
      timeout: 30000,
    });

    // Request interceptor
    this.client.interceptors.request.use(
      (config) => {
        const token = useAuthStore.getState().token;
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
      },
      (error) => Promise.reject(error)
    );

    // Response interceptor
    this.client.interceptors.response.use(
      (response) => response,
      (error) => {
        if (error.response?.status === 401) {
          useAuthStore.getState().logout();
          window.location.href = '/auth/login';
        }
        return Promise.reject(error);
      }
    );
  }

  // Auth endpoints
  async login(email: string, password: string) {
    if (USE_MOCK_API) return mockApi.login(email, password);
    const { data } = await this.client.post('/api/auth/login', { email, password });
    return data;
  }

  async register(userData: {
    email: string;
    password: string;
    username: string;
    currency: string;
  }) {
    if (USE_MOCK_API) return mockApi.register(userData);
    const { data } = await this.client.post('/api/auth/register', userData);
    return data;
  }

  async logout() {
    if (USE_MOCK_API) return mockApi.logout();
    await this.client.post('/api/auth/logout');
  }

  async getProfile() {
    if (USE_MOCK_API) return mockApi.getProfile();
    const { data } = await this.client.get('/api/auth/profile');
    return data;
  }

  // Wallet endpoints
  async getBalance() {
    if (USE_MOCK_API) return mockApi.getBalance();
    const { data } = await this.client.get('/api/wallet/balance');
    return data;
  }

  async deposit(amount: number, paymentMethod: string) {
    if (USE_MOCK_API) return mockApi.deposit(amount, paymentMethod);
    const { data } = await this.client.post('/api/wallet/deposit', {
      amount,
      paymentMethod,
    });
    return data;
  }

  async withdraw(amount: number, paymentMethod: string) {
    if (USE_MOCK_API) return mockApi.withdraw(amount, paymentMethod);
    const { data } = await this.client.post('/api/wallet/withdraw', {
      amount,
      paymentMethod,
    });
    return data;
  }

  // Games endpoints
  async getGames(filters?: {
    category?: string;
    provider?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    if (USE_MOCK_API) return mockApi.getGames(filters);
    const { data } = await this.client.get('/api/games', { params: filters });
    return data;
  }

  async getGame(id: string) {
    if (USE_MOCK_API) return mockApi.getGame(id);
    const { data } = await this.client.get(`/api/games/${id}`);
    return data;
  }

  async launchGame(id: string, mode: 'real' | 'demo' = 'real') {
    if (USE_MOCK_API) return mockApi.launchGame(id, mode);
    const { data } = await this.client.post(`/api/games/${id}/launch`, { mode });
    return data;
  }

  // Bonuses endpoints
  async getBonuses() {
    if (USE_MOCK_API) return mockApi.getBonuses();
    const { data } = await this.client.get('/api/bonuses');
    return data;
  }

  async claimBonus(bonusId: string) {
    if (USE_MOCK_API) return mockApi.claimBonus(bonusId);
    const { data } = await this.client.post(`/api/bonuses/${bonusId}/claim`);
    return data;
  }
}

export const api = new ApiClient();

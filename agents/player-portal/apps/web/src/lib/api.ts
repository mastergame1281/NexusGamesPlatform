import axios, { AxiosInstance } from 'axios';
import { useAuthStore } from '@/store/authStore';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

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
    const { data } = await this.client.post('/api/auth/login', { email, password });
    return data;
  }

  async register(userData: {
    email: string;
    password: string;
    username: string;
    currency: string;
  }) {
    const { data } = await this.client.post('/api/auth/register', userData);
    return data;
  }

  async logout() {
    await this.client.post('/api/auth/logout');
  }

  async getProfile() {
    const { data } = await this.client.get('/api/auth/profile');
    return data;
  }

  // Wallet endpoints
  async getBalance() {
    const { data } = await this.client.get('/api/wallet/balance');
    return data;
  }

  async deposit(amount: number, paymentMethod: string) {
    const { data } = await this.client.post('/api/wallet/deposit', {
      amount,
      paymentMethod,
    });
    return data;
  }

  async withdraw(amount: number, paymentMethod: string) {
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
    const { data } = await this.client.get('/api/games', { params: filters });
    return data;
  }

  async getGame(id: string) {
    const { data } = await this.client.get(`/api/games/${id}`);
    return data;
  }

  async launchGame(id: string, mode: 'real' | 'demo' = 'real') {
    const { data } = await this.client.post(`/api/games/${id}/launch`, { mode });
    return data;
  }

  // Bonuses endpoints
  async getBonuses() {
    const { data } = await this.client.get('/api/bonuses');
    return data;
  }

  async claimBonus(bonusId: string) {
    const { data } = await this.client.post(`/api/bonuses/${bonusId}/claim`);
    return data;
  }
}

export const api = new ApiClient();

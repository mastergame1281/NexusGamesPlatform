/**
 * Backward-compatible API wrapper
 *
 * This file maintains backward compatibility with existing code
 * while delegating to the new apiClient for real backend integration
 */

import { mockApi } from './mockApi';
import { apiClient } from './apiClient';
import { useAuthStore } from '@/store/authStore';

const USE_MOCK_API = process.env.NEXT_PUBLIC_DEMO_MODE === 'true';

class ApiWrapper {
  // Auth endpoints
  async login(email: string, password: string) {
    if (USE_MOCK_API) return mockApi.login(email, password);
    return apiClient.login(email, password);
  }

  async register(userData: {
    email: string;
    password: string;
    username: string;
    currency: string;
    firstName?: string;
    lastName?: string;
  }) {
    if (USE_MOCK_API) return mockApi.register(userData);
    return apiClient.register(userData);
  }

  async logout() {
    if (USE_MOCK_API) return mockApi.logout();
    return apiClient.logout();
  }

  async getProfile() {
    if (USE_MOCK_API) return mockApi.getProfile();
    return apiClient.getProfile();
  }

  // Wallet endpoints
  async getBalance() {
    if (USE_MOCK_API) return mockApi.getBalance();

    const user = useAuthStore.getState().user;
    if (!user) throw new Error('User not authenticated');

    return apiClient.getBalance(user.id);
  }

  async deposit(amount: number, paymentMethod: string) {
    if (USE_MOCK_API) return mockApi.deposit(amount, paymentMethod);
    return apiClient.deposit(amount, paymentMethod);
  }

  async withdraw(amount: number, paymentMethod: string) {
    if (USE_MOCK_API) return mockApi.withdraw(amount, paymentMethod);
    return apiClient.withdraw(amount, paymentMethod);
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
    return apiClient.getGames(filters);
  }

  async getGame(id: string) {
    if (USE_MOCK_API) return mockApi.getGame(id);
    return apiClient.getGame(id);
  }

  async launchGame(id: string, mode: 'real' | 'demo' = 'real') {
    if (USE_MOCK_API) return mockApi.launchGame(id, mode);
    return apiClient.launchGame(id, mode);
  }

  // Bonuses endpoints
  async getBonuses() {
    if (USE_MOCK_API) return mockApi.getBonuses();
    return apiClient.getBonuses();
  }

  async claimBonus(bonusId: string) {
    if (USE_MOCK_API) return mockApi.claimBonus(bonusId);
    return apiClient.claimBonus(bonusId);
  }

  // Additional methods for new features
  async getFeaturedGames() {
    if (USE_MOCK_API) return mockApi.getGames({ category: 'featured' });
    return apiClient.getFeaturedGames();
  }

  async getPopularGames() {
    if (USE_MOCK_API) return mockApi.getGames({ category: 'popular' });
    return apiClient.getPopularGames();
  }

  async getNewGames() {
    if (USE_MOCK_API) return mockApi.getGames({ category: 'new' });
    return apiClient.getNewGames();
  }
}

export const api = new ApiWrapper();

/**
 * Authentication Service for Admin Portal
 *
 * Handles admin login, logout, and session management
 */

import adminApiClient from './apiClient';
import type { AdminLoginResponse } from './apiClient';

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: string;
  permissions: string[];
}

class AuthService {
  /**
   * Admin login
   */
  async login(credentials: LoginCredentials): Promise<{ user: AdminUser; token: string }> {
    try {
      const response: AdminLoginResponse = await adminApiClient.adminLogin(
        credentials.email,
        credentials.password
      );

      // Transform response to match Redux state expectations
      return {
        token: response.accessToken,
        user: {
          id: response.admin.id,
          email: response.admin.email,
          name: response.admin.name,
          role: response.admin.role,
          permissions: response.admin.permissions,
        },
      };
    } catch (error) {
      console.error('[AuthService] Login failed:', error);
      const errorMessage = error instanceof Error ? error.message : 'Login failed. Please check your credentials.';
      throw new Error(errorMessage);
    }
  }

  /**
   * Admin logout
   */
  async logout(): Promise<void> {
    try {
      await adminApiClient.adminLogout();
    } catch (error) {
      console.error('[AuthService] Logout error:', error);
      // Clear local storage even if API call fails
      localStorage.removeItem('token');
      localStorage.removeItem('refreshToken');
    }
  }

  /**
   * Get current admin profile
   */
  async getProfile(): Promise<AdminUser> {
    try {
      const data = await adminApiClient.getAdminProfile();
      return {
        id: data.id,
        email: data.email,
        name: data.name,
        role: data.role,
        permissions: data.permissions || [],
      };
    } catch (error) {
      console.error('[AuthService] Get profile failed:', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to load profile';
      throw new Error(errorMessage);
    }
  }

  /**
   * Check if user is authenticated
   */
  isAuthenticated(): boolean {
    return !!localStorage.getItem('token');
  }

  /**
   * Get stored token
   */
  getToken(): string | null {
    return localStorage.getItem('token');
  }
}

// Export singleton instance
export const authService = new AuthService();

// Export for use in components
export default authService;

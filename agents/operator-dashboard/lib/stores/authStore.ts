/**
 * Operator Authentication Store (Zustand)
 *
 * Manages operator authentication state across the dashboard
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface OperatorUser {
  id: string;
  email: string;
  name: string;
  role: string;
  permissions: string[];
}

interface AuthState {
  user: OperatorUser | null;
  token: string | null;
  isAuthenticated: boolean;
  login: (token: string, user: OperatorUser) => void;
  logout: () => void;
  updateUser: (user: Partial<OperatorUser>) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      isAuthenticated: false,

      login: (token: string, user: OperatorUser) => {
        set({
          user,
          token,
          isAuthenticated: true,
        });
        localStorage.setItem('operator_token', token);
      },

      logout: () => {
        set({
          user: null,
          token: null,
          isAuthenticated: false,
        });
        localStorage.removeItem('operator_token');
        localStorage.removeItem('operator_refreshToken');
      },

      updateUser: (userData: Partial<OperatorUser>) => {
        set((state) => ({
          user: state.user ? { ...state.user, ...userData } : null,
        }));
      },
    }),
    {
      name: 'operator-auth-storage',
    }
  )
);

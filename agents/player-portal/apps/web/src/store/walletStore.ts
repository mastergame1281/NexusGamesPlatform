import { create } from 'zustand';

interface WalletBalance {
  currency: string;
  balance: number;
  bonusBalance: number;
  lockedBalance: number;
}

interface WalletState {
  balance: WalletBalance | null;
  isLoading: boolean;
  setBalance: (balance: WalletBalance) => void;
  updateBalance: (amount: number) => void;
  clearBalance: () => void;
}

export const useWalletStore = create<WalletState>((set) => ({
  balance: null,
  isLoading: false,

  setBalance: (balance: WalletBalance) => {
    set({ balance, isLoading: false });
  },

  updateBalance: (amount: number) => {
    set((state) => ({
      balance: state.balance
        ? { ...state.balance, balance: state.balance.balance + amount }
        : null,
    }));
  },

  clearBalance: () => {
    set({ balance: null, isLoading: false });
  },
}));

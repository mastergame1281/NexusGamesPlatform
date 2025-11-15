import { z } from 'zod';

// User types
export const UserSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  username: z.string(),
  firstName: z.string().optional(),
  lastName: z.string().optional(),
  phoneNumber: z.string().optional(),
  currency: z.string(),
  verified: z.boolean(),
  createdAt: z.string(),
});

export type User = z.infer<typeof UserSchema>;

// Wallet types
export const WalletBalanceSchema = z.object({
  currency: z.string(),
  balance: z.number(),
  bonusBalance: z.number(),
  lockedBalance: z.number(),
});

export type WalletBalance = z.infer<typeof WalletBalanceSchema>;

// Game types
export const GameSchema = z.object({
  id: z.string(),
  name: z.string(),
  provider: z.string(),
  category: z.string(),
  thumbnail: z.string(),
  rtp: z.number().optional(),
  volatility: z.string().optional(),
  features: z.array(z.string()),
  popular: z.boolean(),
  new: z.boolean(),
});

export type Game = z.infer<typeof GameSchema>;

// Transaction types
export const TransactionSchema = z.object({
  id: z.string(),
  type: z.enum(['deposit', 'withdrawal', 'bet', 'win']),
  amount: z.number(),
  currency: z.string(),
  status: z.enum(['pending', 'completed', 'failed', 'cancelled']),
  createdAt: z.string(),
  completedAt: z.string().optional(),
});

export type Transaction = z.infer<typeof TransactionSchema>;

// Bonus types
export const BonusSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.enum(['welcome', 'deposit', 'free_spins', 'cashback']),
  amount: z.number(),
  wageringRequirement: z.number(),
  progress: z.number(),
  expiresAt: z.string(),
  active: z.boolean(),
});

export type Bonus = z.infer<typeof BonusSchema>;

// Responsible Gaming types
export const LimitSchema = z.object({
  type: z.enum(['deposit', 'loss', 'wager', 'session']),
  period: z.enum(['daily', 'weekly', 'monthly']),
  amount: z.number(),
  current: z.number(),
});

export type Limit = z.infer<typeof LimitSchema>;

// Auth types
export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  username: string;
  currency: string;
  acceptedTerms: boolean;
}

export interface AuthResponse {
  token: string;
  refreshToken: string;
  user: User;
}

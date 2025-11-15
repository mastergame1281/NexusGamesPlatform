// Provider Types
export interface Provider {
  id: string;
  name: string;
  code: string;
  status: ProviderStatus;
  integrationType: IntegrationType;
  apiEndpoint?: string;
  config: Record<string, any>;
  healthStatus: HealthStatus;
  lastHealthCheck?: Date;
}

export enum ProviderStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  MAINTENANCE = 'maintenance'
}

export enum IntegrationType {
  SEAMLESS = 'seamless',
  TRANSFER = 'transfer'
}

export enum HealthStatus {
  HEALTHY = 'healthy',
  DEGRADED = 'degraded',
  DOWN = 'down'
}

// Game Types
export interface Game {
  id: string;
  providerId: string;
  externalId: string;
  name: string;
  slug: string;
  description?: string;
  type: GameType;
  volatility?: Volatility;
  rtp?: number;
  maxWin?: number;
  minBet?: number;
  maxBet?: number;
  lines?: number;
  reels?: number;
  features: string[];
  theme: string[];
  status: GameStatus;
  isMobile: boolean;
  isDemo: boolean;
  isFeatured: boolean;
  isNew: boolean;
  launchDate?: Date;
  popularityScore: number;
  metadata: Record<string, any>;
}

export enum GameType {
  SLOT = 'slot',
  TABLE = 'table',
  LIVE = 'live',
  CRASH = 'crash',
  VIDEO_POKER = 'video_poker',
  INSTANT = 'instant'
}

export enum Volatility {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  VERY_HIGH = 'very_high'
}

export enum GameStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  COMING_SOON = 'coming_soon'
}

// Category Types
export interface Category {
  id: string;
  name: string;
  slug: string;
  parentId?: string;
  icon?: string;
  sortOrder: number;
}

// Session Types
export interface GameSession {
  id: string;
  playerId: string;
  operatorId: string;
  gameId: string;
  providerId: string;
  sessionToken: string;
  launchUrl?: string;
  currency: string;
  isDemo: boolean;
  ipAddress?: string;
  userAgent?: string;
  countryCode?: string;
  deviceType: DeviceType;
  startedAt: Date;
  endedAt?: Date;
  lastActivity: Date;
  status: SessionStatus;
}

export enum DeviceType {
  DESKTOP = 'desktop',
  MOBILE = 'mobile',
  TABLET = 'tablet'
}

export enum SessionStatus {
  ACTIVE = 'active',
  COMPLETED = 'completed',
  EXPIRED = 'expired'
}

// Lobby Types
export interface Lobby {
  id: string;
  operatorId: string;
  name: string;
  slug: string;
  config: LobbyConfig;
  isDefault: boolean;
  isActive: boolean;
}

export interface LobbyConfig {
  layout: 'grid' | 'list' | 'carousel';
  sections: LobbySection[];
  filters: LobbyFilter[];
  sorting: SortOption[];
}

export interface LobbySection {
  id: string;
  title: string;
  type: SectionType;
  config: SectionConfig;
  sortOrder: number;
  isActive: boolean;
}

export enum SectionType {
  FEATURED = 'featured',
  CATEGORY = 'category',
  PROVIDER = 'provider',
  JACKPOT = 'jackpot',
  NEW = 'new',
  POPULAR = 'popular',
  CUSTOM = 'custom'
}

export interface SectionConfig {
  filters?: Record<string, any>;
  sort?: string;
  limit?: number;
  categoryId?: string;
  providerId?: string;
}

export interface LobbyFilter {
  field: string;
  label: string;
  type: 'select' | 'multiselect' | 'range';
  options?: FilterOption[];
}

export interface FilterOption {
  value: string;
  label: string;
}

export interface SortOption {
  field: string;
  label: string;
  direction: 'asc' | 'desc';
}

// Free Rounds Types
export interface FreeRoundsCampaign {
  id: string;
  operatorId: string;
  name: string;
  gameId: string;
  roundsCount: number;
  betLevel: number;
  wageringRequirement: number;
  expiryDays: number;
  maxWin?: number;
  startDate: Date;
  endDate?: Date;
  status: CampaignStatus;
}

export interface FreeRoundsAllocation {
  id: string;
  campaignId: string;
  playerId: string;
  roundsTotal: number;
  roundsUsed: number;
  roundsRemaining: number;
  wageringRequired: number;
  wageringCompleted: number;
  totalWin: number;
  allocatedAt: Date;
  expiresAt: Date;
  completedAt?: Date;
  status: AllocationStatus;
}

export enum CampaignStatus {
  ACTIVE = 'active',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled'
}

export enum AllocationStatus {
  ACTIVE = 'active',
  COMPLETED = 'completed',
  EXPIRED = 'expired',
  CANCELLED = 'cancelled'
}

// Jackpot Types
export interface Jackpot {
  id: string;
  gameId?: string;
  providerId?: string;
  name: string;
  type: JackpotType;
  amount: number;
  currency: string;
  seedAmount?: number;
  contributionRate?: number;
  lastWonAt?: Date;
  lastWonAmount?: number;
}

export enum JackpotType {
  FIXED = 'fixed',
  PROGRESSIVE = 'progressive',
  POOLED = 'pooled'
}

// API Request/Response Types
export interface GameSearchRequest {
  query?: string;
  type?: GameType;
  providerId?: string;
  categoryId?: string;
  features?: string[];
  minRtp?: number;
  maxRtp?: number;
  volatility?: Volatility;
  isMobile?: boolean;
  isNew?: boolean;
  isFeatured?: boolean;
  page?: number;
  limit?: number;
  sort?: string;
  order?: 'asc' | 'desc';
}

export interface GameSearchResponse {
  games: Game[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

export interface LaunchGameRequest {
  gameId: string;
  playerId: string;
  operatorId: string;
  currency: string;
  isDemo?: boolean;
  returnUrl?: string;
  language?: string;
}

export interface LaunchGameResponse {
  sessionId: string;
  launchUrl: string;
  sessionToken: string;
  expiresAt: Date;
}

// Provider Adapter Interface
export interface ProviderAdapter {
  authenticate(): Promise<void>;
  getGames(): Promise<Game[]>;
  launchGame(request: LaunchGameRequest): Promise<LaunchGameResponse>;
  getBalance(playerId: string): Promise<number>;
  processTransaction(transaction: Transaction): Promise<TransactionResult>;
  healthCheck(): Promise<boolean>;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  playerId: string;
  amount: number;
  currency: string;
  gameId: string;
  roundId?: string;
  metadata?: Record<string, any>;
}

export enum TransactionType {
  BET = 'bet',
  WIN = 'win',
  REFUND = 'refund',
  FREE_BET = 'free_bet',
  FREE_WIN = 'free_win'
}

export interface TransactionResult {
  success: boolean;
  balance: number;
  transactionId: string;
  error?: string;
}

// Asset Types
export interface GameAsset {
  id: string;
  gameId: string;
  assetType: AssetType;
  url: string;
  cdnUrl?: string;
  width?: number;
  height?: number;
  sizeBytes?: number;
  mimeType?: string;
  language: string;
  isPrimary: boolean;
}

export enum AssetType {
  THUMBNAIL = 'thumbnail',
  LOGO = 'logo',
  BACKGROUND = 'background',
  VIDEO = 'video',
  PREVIEW = 'preview'
}

// Recommendation Types
export interface GameRecommendation {
  gameId: string;
  score: number;
  reason: RecommendationReason;
}

export enum RecommendationReason {
  POPULAR = 'popular',
  SIMILAR = 'similar',
  PERSONALIZED = 'personalized',
  TRENDING = 'trending',
  NEW = 'new'
}

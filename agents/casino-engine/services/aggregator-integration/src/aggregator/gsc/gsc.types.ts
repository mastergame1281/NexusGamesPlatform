// GSC API Request/Response Types based on GSC+ Seamless Wallet API v2.0.4

// Common types
export interface GscBaseRequest {
  operator_code: string;
  request_time: number;
  sign: string;
}

export interface GscBaseResponse {
  code: number;
  message: string;
}

// Launch Game (3.1)
export interface GscLaunchGameRequest extends GscBaseRequest {
  member_account: string;
  password: string;
  nickname: string;
  currency: string;
  game_code?: string | null;  // Optional for SPORT_BOOK
  product_code: number;
  game_type: string;
  language_code: string;
  ip: string;
  platform: string;
  operator_lobby_url?: string;
}

export interface GscLaunchGameResponse extends GscBaseResponse {
  url?: string;  // Launch URL returned directly in response
  content?: string;
  data?: {
    launch_url: string;
  };
}

// Get Wager List (3.2)
export interface GscWagerListRequest extends GscBaseRequest {
  start_time: number;
  end_time: number;
  page?: number;
  page_size?: number;
  product_code?: number;
  currency?: string;
  status?: string;
}

export interface GscWagerListResponse extends GscBaseResponse {
  data?: {
    total_count: number;
    page: number;
    page_size: number;
    wager_list: GscWager[];
  };
}

export interface GscWager {
  code: string;
  member_account: string;
  product_code: number;
  game_code: string;
  game_type: string;
  currency: string;
  bet_amount: number;
  valid_bet_amount: number;
  prize_amount: number;
  tip_amount: number;
  status: string;
  bet_at: number;
  settled_at?: number;
  round_id?: string;
}

// Get Wager (3.3)
export interface GscGetWagerRequest extends GscBaseRequest {
  wager_code: string;
}

export interface GscGetWagerResponse extends GscBaseResponse {
  data?: GscWager;
}

// Get Game List (3.4)
export interface GscGameListRequest extends GscBaseRequest {
  product_code: number;
  page?: number;
  page_size?: number;
}

export interface GscGameListResponse extends GscBaseResponse {
  data?: {
    total_count: number;
    page: number;
    page_size: number;
    game_list: GscGame[];
  };
}

export interface GscGame {
  game_code: string;
  game_name: string;
  product_code: number;
  game_type: string;
  status: string;
  support_currency: string[];
  allow_free_round: boolean;
  lang_name?: Record<string, string>;
  lang_icon?: Record<string, string>;
}

// Get Game History (3.5)
export interface GscGameHistoryRequest extends GscBaseRequest {
  wager_code: string;
}

export interface GscGameHistoryResponse extends GscBaseResponse {
  data?: {
    game_history_url: string;
  };
}

// Get Product List (3.6)
export interface GscProductListRequest extends GscBaseRequest {
  page?: number;
  page_size?: number;
}

export interface GscProductListResponse extends GscBaseResponse {
  data?: {
    total_count: number;
    page: number;
    page_size: number;
    product_list: GscProduct[];
  };
}

export interface GscProduct {
  product_code: number;
  product_name: string;
  game_count: number;
  status: string;
}

// Launch Super Lobby (3.7)
export interface GscSuperLobbyRequest extends GscBaseRequest {
  member_account: string;
  password: string;
  nickname: string;
  currency: string;
  language_code: string;
  ip: string;
  platform: string;
  operator_lobby_url?: string;
}

export interface GscSuperLobbyResponse extends GscBaseResponse {
  data?: {
    launch_url: string;
  };
}

// Create Free Round (3.8)
export interface GscCreateFreeRoundRequest extends GscBaseRequest {
  member_account: string;
  currency: string;
  product_code: number;
  game_type: string;
  start_at: number;
  end_at: number;
  rounds: number;
  game_list: GscFreeRoundGame[];
  channel_code?: string;
}

export interface GscFreeRoundGame {
  game_id: string;
  bet_values: GscBetValue[];
}

export interface GscBetValue {
  coin_value: number;
  bet_level: number;
}

export interface GscCreateFreeRoundResponse extends GscBaseResponse {
  data?: {
    bonus_code: string;
  };
}

// Cancel Free Round (3.9)
export interface GscCancelFreeRoundRequest extends GscBaseRequest {
  bonus_code: string;
}

export interface GscCancelFreeRoundResponse extends GscBaseResponse {}

// Get Player Free Rounds (3.10)
export interface GscPlayerFreeRoundsRequest extends GscBaseRequest {
  member_account: string;
}

export interface GscPlayerFreeRoundsResponse extends GscBaseResponse {
  data?: {
    bonus_list: GscFreeRoundBonus[];
  };
}

export interface GscFreeRoundBonus {
  bonus_code: string;
  member_account: string;
  status: string;
  total_rounds: number;
  used_rounds: number;
  remaining_rounds: number;
  total_winnings: number;
  expire_at: number;
}

// Get Games Bet Scales (3.11)
export interface GscBetScalesRequest extends GscBaseRequest {
  game_ids: string[];
}

export interface GscBetScalesResponse extends GscBaseResponse {
  data?: {
    bet_scales: GscBetScale[];
  };
}

export interface GscBetScale {
  game_id: string;
  bet_scales: {
    coin_value: number;
    bet_levels: number[];
  }[];
}

// Callback Request Types (Single Wallet APIs)

// Balance Callback (2.1)
export interface GscBalanceRequest extends GscBaseRequest {
  batch_request: GscBalanceBatchItem[];
}

export interface GscBalanceBatchItem {
  member_account: string;
  product_code: number;
  currency: string;
}

export interface GscBalanceResponse {
  code: number;
  message: string;
  data: GscBalanceBatchResponse[];
}

export interface GscBalanceBatchResponse {
  member_account: string;
  code: number;
  message: string;
  balance: number;
}

// Withdraw Callback (2.2)
export interface GscWithdrawRequest extends GscBaseRequest {
  batch_request: GscWithdrawBatchItem[];
}

export interface GscWithdrawBatchItem {
  member_account: string;
  product_code: number;
  currency: string;
  transactions: GscWithdrawTransaction[];
}

export interface GscWithdrawTransaction {
  id: string;
  amount: number;
  action: string;
  wager_code: string;
  wager_status: string;
  round_id?: string;
  game_code: string;
  wager_type: string;
  channel_code?: string;
}

export interface GscWithdrawResponse {
  code: number;
  message: string;
  data: GscWithdrawBatchResponse[];
}

export interface GscWithdrawBatchResponse {
  member_account: string;
  code: number;
  message: string;
  before_balance: number;
  balance: number;
  transaction_results: GscTransactionResult[];
}

export interface GscTransactionResult {
  id: string;
  code: number;
  message: string;
}

// Deposit Callback (2.3)
export interface GscDepositRequest extends GscBaseRequest {
  batch_request: GscDepositBatchItem[];
}

export interface GscDepositBatchItem {
  member_account: string;
  product_code: number;
  currency: string;
  transactions: GscDepositTransaction[];
}

export interface GscDepositTransaction {
  id: string;
  amount: number;
  action: string;
  wager_code: string;
  wager_status: string;
  round_id?: string;
  game_code: string;
  bet_amount?: number;
  valid_bet_amount?: number;
  prize_amount?: number;
  tip_amount?: number;
  wager_type: string;
  channel_code?: string;
}

export interface GscDepositResponse {
  code: number;
  message: string;
  data: GscDepositBatchResponse[];
}

export interface GscDepositBatchResponse {
  member_account: string;
  code: number;
  message: string;
  before_balance: number;
  balance: number;
  transaction_results: GscTransactionResult[];
}

// Push Bet Data Callback (2.4)
export interface GscPushBetDataRequest extends GscBaseRequest {
  batch_request: GscPushBetDataBatchItem[];
}

export interface GscPushBetDataBatchItem {
  wagers: GscWager[];
}

export interface GscPushBetDataResponse {
  code: number;
  message: string;
}

// Seamless Wallet Error codes (for callbacks: balance, withdraw, deposit, pushbetdata)
export enum GscErrorCode {
  SUCCESS = 0,  // GSC expects 0 for success in wallet callback responses
  INTERNAL_ERROR = 999,
  PLAYER_NOT_FOUND = 1000,  // API member does not exist
  INSUFFICIENT_BALANCE = 1001,  // API member balance is insufficient
  CURRENCY_NOT_SUPPORTED = 1002,  // Currency not supported (GSC test expects this for invalid currencies)
  DUPLICATE_TRANSACTION = 1003,  // Duplicate API transactions
  INVALID_SIGNATURE = 1004,  // API signature is invalid
  GAME_LIST_ERROR = 1005,  // API not getting game list
  WAGER_NOT_FOUND = 1006,  // API bet does not exist
  INVALID_ACTION = 1007,  // Invalid transaction action
  PRODUCT_MAINTENANCE = 2000  // API product is under maintenance
}

// Valid GSC transaction actions
export const VALID_GSC_ACTIONS = [
  'bet', 'BET',
  'settled', 'SETTLED',
  'rollback', 'ROLLBACK',
  'tip', 'TIP',
  'bonus', 'BONUS',
  'jackpot', 'JACKPOT',
  'wbet', 'WBET',
  'cancel', 'CANCEL',
  'void', 'VOID',
  'refund', 'REFUND'
];

// Carrier/Operator API codes (for: launch-game, super-lobby, wagers, games, etc.)
export enum GscCarrierCode {
  SUCCESS = 200,  // Operator APIs return 200 for success
  INTERNAL_ERROR = 999,
  INVALID_PARAMETER = 10002
}

// Wager status
export enum GscWagerStatus {
  BET = 'BET',
  SETTLED = 'SETTLED',
  VOID = 'VOID',
  REFUND = 'REFUND',
  CANCEL = 'CANCEL'
}

// Transaction actions
export enum GscTransactionAction {
  BET = 'bet',
  SETTLED = 'settled',
  ROLLBACK = 'rollback',
  TIP = 'tip',
  BONUS = 'bonus',
  JACKPOT = 'jackpot',
  WBET = 'wbet'
}

// Wager types
export enum GscWagerType {
  NORMAL = 'NORMAL',
  FREEROUND = 'FREEROUND'
}

// Game types (GSC+ API v2.0.4)
export enum GscGameType {
  SLOT = 'SLOT',
  LIVE_CASINO = 'LIVE_CASINO',
  SPORT_BOOK = 'SPORT_BOOK',
  VIRTUAL_SPORT = 'VIRTUAL_SPORT',
  LOTTERY = 'LOTTERY',
  QIPAI = 'QIPAI',
  P2P = 'P2P',
  FISHING = 'FISHING',
  COCK_FIGHTING = 'COCK_FIGHTING',
  BONUS = 'BONUS',
  ESPORT = 'ESPORT',
  POKER = 'POKER',
  OTHERS = 'OTHERS',
  LIVE_CASINO_PREMIUM = 'LIVE_CASINO_PREMIUM'
}

// Platform types
export enum GscPlatform {
  WEB = 'WEB',
  MOBILE = 'MOBILE',
  MOBILE_WEB = 'MOBILE_WEB',
  APP = 'APP'
}

// GSC Configuration and Constants

export interface GscConfig {
  operatorCode: string;
  secretKey: string;
  operatorUrl: string;
  callbackUrl: string;
  environment: 'staging' | 'production';
  defaultCurrency: string;
  supportedCurrencies: string[];
  ipWhitelist: string[];
  timeout?: number;
}

// API Endpoints
export const GSC_ENDPOINTS = {
  staging: 'https://staging.gsimw.com',
  production: 'https://api.gsimw.com'
};

// API Paths (Updated to match GSC+ API v2.0.5)
export const GSC_API_PATHS = {
  // POST endpoints (use seconds timestamp)
  LAUNCH_GAME: '/api/operators/launch-game',
  SUPER_LOBBY: '/superlobby/launch',
  CREATE_FREE_ROUND: '/api/operators/create-free-round',
  CANCEL_FREE_ROUND: '/api/operators/cancel-free-round',

  // GET endpoints (use milliseconds timestamp)
  WAGER_LIST: '/api/operators/wagers',
  GET_WAGER: '/api/operators/wagers', // + /{wager_code}
  GAME_LIST: '/api/operators/provider-games',
  GAME_HISTORY: '/api/operators', // + /{wager_code}/game-history
  PRODUCT_LIST: '/api/operators/available-products',
  PLAYER_FREE_ROUNDS: '/api/operators/get-player-frb',
  BET_SCALES: '/api/operators/get-bet-scales',
  WALLET_BALANCE: '/api/operators/wallet-balance'
};

// Action names for signature generation
export const GSC_ACTIONS = {
  BALANCE: 'getbalance',
  WITHDRAW: 'withdraw',
  DEPOSIT: 'deposit',
  PUSH_BET_DATA: 'pushbetdata',
  LAUNCH_GAME: 'launchgame',
  WAGER_LIST: 'getwagers',
  GET_WAGER: 'getwager',
  GAME_LIST: 'gamelist',
  GAME_HISTORY: 'gamehistory',
  PRODUCT_LIST: 'productlist',
  SUPER_LOBBY: 'launchsuperlobby',
  CREATE_FREE_ROUND: 'createfreeround',
  CANCEL_FREE_ROUND: 'cancelfreeround',
  PLAYER_FREE_ROUNDS: 'getplayersfrb',
  BET_SCALES: 'getbetscales',
  WALLET_BALANCE: 'getwalletcurrencies'
};

// Map GSC game types to internal game categories
export const GSC_GAME_TYPE_MAP: Record<string, string> = {
  'SLOT': 'slot',
  'LIVE_CASINO': 'live',
  'SPORT_BOOK': 'sports',
  'FISHING': 'fishing',
  'POKER': 'poker',
  'P2P': 'p2p',
  'LOTTERY': 'lottery',
  'VIRTUAL_SPORT': 'virtual',
  'TABLE': 'table',
  'OTHER': 'other'
};

// Reverse mapping for internal to GSC
export const INTERNAL_TO_GSC_GAME_TYPE: Record<string, string> = {
  'slot': 'SLOT',
  'live': 'LIVE_CASINO',
  'sports': 'SPORT_BOOK',
  'fishing': 'FISHING',
  'poker': 'POKER',
  'p2p': 'P2P',
  'lottery': 'LOTTERY',
  'virtual': 'VIRTUAL_SPORT',
  'table': 'TABLE',
  'other': 'OTHER'
};

// Currency ratios for GSC (1:1000 for certain currencies)
export const GSC_CURRENCY_RATIOS: Record<string, number> = {
  'IDR2': 1000,
  'VND2': 1000,
  'KRW2': 1000,
  'MMK2': 1000
};

// Map internal currency to GSC currency code
export const INTERNAL_TO_GSC_CURRENCY: Record<string, string> = {
  'IDR': 'IDR2',
  'VND': 'VND2',
  'KRW': 'KRW2',
  'MMK': 'MMK2'
};

// Map GSC currency to internal currency
export const GSC_TO_INTERNAL_CURRENCY: Record<string, string> = {
  'IDR2': 'IDR',
  'VND2': 'VND',
  'KRW2': 'KRW',
  'MMK2': 'MMK'
};

// Product code to provider mapping
export interface ProviderInfo {
  code: string;
  name: string;
}

export const GSC_PRODUCT_CODE_MAP: Record<number, ProviderInfo> = {
  // Evolution Group
  1002: { code: 'EVOLUTION', name: 'Evolution Gaming' },
  1166: { code: 'NOLIMITCITY', name: 'NoLimitCity' },
  1167: { code: 'BIGTIMEGAMING', name: 'BigTimeGaming' },
  1168: { code: 'NETENT', name: 'Netent' },
  1169: { code: 'REDTIGER', name: 'RedTiger' },

  // Pragmatic Play
  1006: { code: 'PRAGMATIC', name: 'Pragmatic Play' },

  // PG Soft
  1007: { code: 'PGSOFT', name: 'PG Soft' },
  1207: { code: 'PGSOFT_AMBSUPERAPI', name: 'PG SOFT' },

  // CQ9
  1009: { code: 'CQ9', name: 'CQ9 Gaming' },

  // JDB
  1085: { code: 'JDB', name: 'JDB' },

  // JILI
  1091: { code: 'JILI', name: 'JILI' },

  // Sports
  1012: { code: 'SBO', name: 'SBO Sports' },
  1040: { code: 'WBET', name: 'WBet' },
  1046: { code: 'SABA', name: 'Saba Sports' },
  1164: { code: 'DIGITAIN', name: 'Digitain' },
  1183: { code: 'FBSPORTS', name: 'FB Sports' },

  // Live Casino
  1004: { code: 'BIGGAMING', name: 'BigGaming' },
  1011: { code: 'PLAYTECH', name: 'PlayTech' },
  1016: { code: 'YEEBET', name: 'Yee Bet' },
  1020: { code: 'WMCASINO', name: 'WMCasino' },
  1022: { code: 'SEXYGAMING', name: 'Sexy Gaming' },
  1052: { code: 'DREAMGAMING', name: 'Dream Gaming' },
  1149: { code: 'AILIVECASINO', name: 'AI Live Casino' },
  1193: { code: 'FBGAMES', name: 'FBGames' },
  1203: { code: 'PLAYACE', name: 'PlayAce' },

  // Slots
  1003: { code: 'MICROGAMING', name: 'Microgaming' },
  1008: { code: 'HABANERO', name: 'Habanero' },
  1018: { code: 'LIVE22', name: 'Live22' },
  1050: { code: 'PLAYSTAR', name: 'PlayStar' },
  1055: { code: 'MRSLOTTY', name: 'MrSlotty' },
  1060: { code: 'VOLTENTERTAINMENT', name: 'Volt Entertainment' },
  1062: { code: 'FAZI', name: 'Fazi' },
  1079: { code: 'FACHAI', name: 'FaChai' },
  1102: { code: 'KAGAMING', name: 'KAGaming' },
  1139: { code: 'FASTSPIN', name: 'FASTSPIN' },
  1162: { code: 'OCTOPLAY', name: 'OCTOPlay' },
  1163: { code: 'NOVOMATIC', name: 'NOVOMatic' },
  1170: { code: 'SMARTSOFT', name: 'SmartSoft' },
  1184: { code: 'RICH88', name: 'RiCH88' },
  1221: { code: 'SPADEGAMING', name: 'SpadeGaming' },

  // Other
  1033: { code: 'SV388', name: 'SV388 Cockfighting' },
  1138: { code: 'SPRIBE', name: 'Spribe' },
  1148: { code: 'WOWGAMING', name: 'WOW Gaming' },
  1157: { code: 'IMOON', name: 'IMoon' },
  1165: { code: 'AVIATRIX', name: 'Aviatrix' }
};

// Get provider info by product code
export function getProviderByProductCode(productCode: number): ProviderInfo | undefined {
  return GSC_PRODUCT_CODE_MAP[productCode];
}

// Get product code by provider code
export function getProductCodeByProvider(providerCode: string): number | undefined {
  for (const [code, info] of Object.entries(GSC_PRODUCT_CODE_MAP)) {
    if (info.code === providerCode) {
      return parseInt(code);
    }
  }
  return undefined;
}

// Language code mapping
export const GSC_LANGUAGE_MAP: Record<string, string> = {
  'en': 'en-US',
  'zh': 'zh-CN',
  'zh-TW': 'zh-TW',
  'th': 'th-TH',
  'vi': 'vi-VN',
  'id': 'id-ID',
  'ms': 'ms-MY',
  'ko': 'ko-KR',
  'ja': 'ja-JP',
  'pt': 'pt-BR',
  'es': 'es-ES',
  'ru': 'ru-RU'
};

// Default wagering contribution rates by game type
export const GSC_DEFAULT_CONTRIBUTION_RATES: Record<string, number> = {
  'slot': 100,
  'live': 10,
  'table': 10,
  'poker': 50,
  'sports': 0,
  'fishing': 100,
  'lottery': 0,
  'virtual': 50,
  'p2p': 25,
  'other': 100
};

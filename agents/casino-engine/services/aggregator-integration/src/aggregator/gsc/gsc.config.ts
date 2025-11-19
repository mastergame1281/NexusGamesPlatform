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

// API Paths
export const GSC_API_PATHS = {
  LAUNCH_GAME: '/api/game/launch',
  WAGER_LIST: '/api/wager/list',
  GET_WAGER: '/api/wager/get',
  GAME_LIST: '/api/game/list',
  GAME_HISTORY: '/api/game/history',
  PRODUCT_LIST: '/api/product/list',
  SUPER_LOBBY: '/api/game/superlobby',
  CREATE_FREE_ROUND: '/api/freeround/create',
  CANCEL_FREE_ROUND: '/api/freeround/cancel',
  PLAYER_FREE_ROUNDS: '/api/freeround/player',
  BET_SCALES: '/api/game/betscales'
};

// Action names for signature generation
export const GSC_ACTIONS = {
  BALANCE: 'getbalance',
  WITHDRAW: 'withdraw',
  DEPOSIT: 'deposit',
  PUSH_BET_DATA: 'pushbetdata',
  LAUNCH_GAME: 'launchgame',
  WAGER_LIST: 'wagerlist',
  GET_WAGER: 'getwager',
  GAME_LIST: 'gamelist',
  GAME_HISTORY: 'gamehistory',
  PRODUCT_LIST: 'productlist',
  SUPER_LOBBY: 'superlobby',
  CREATE_FREE_ROUND: 'createfreeround',
  CANCEL_FREE_ROUND: 'cancelfreeround',
  PLAYER_FREE_ROUNDS: 'playerfreeround',
  BET_SCALES: 'betscales'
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
  1002: { code: 'EVOLUTION', name: 'Evolution Gaming' },
  1003: { code: 'MICROGAMING', name: 'Microgaming' },
  1004: { code: 'NETENT', name: 'NetEnt' },
  1005: { code: 'PLAYTECH', name: 'Playtech' },
  1006: { code: 'PRAGMATIC', name: 'Pragmatic Play' },
  1007: { code: 'PGSOFT', name: 'PG Soft' },
  1008: { code: 'HABANERO', name: 'Habanero' },
  1009: { code: 'CQ9', name: 'CQ9 Gaming' },
  1010: { code: 'BOOONGO', name: 'Booongo' },
  1011: { code: 'SPADEGAMING', name: 'Spade Gaming' },
  1012: { code: 'REDTIGER', name: 'Red Tiger' },
  1013: { code: 'QUICKSPIN', name: 'Quickspin' },
  1014: { code: 'YGGDRASIL', name: 'Yggdrasil' },
  1015: { code: 'PLAYNGO', name: "Play'n GO" },
  1016: { code: 'BETSOFT', name: 'Betsoft' },
  1017: { code: 'ELK', name: 'ELK Studios' },
  1018: { code: 'THUNDERKICK', name: 'Thunderkick' },
  1019: { code: 'ISOFTBET', name: 'iSoftBet' },
  1020: { code: 'WMCASINO', name: 'WM Casino' },
  1021: { code: 'ASIAGAMING', name: 'Asia Gaming' },
  1022: { code: 'ALLBET', name: 'Allbet' },
  1023: { code: 'DREAMGAMING', name: 'Dream Gaming' },
  1024: { code: 'SAGAMING', name: 'SA Gaming' },
  1025: { code: 'EZUGI', name: 'Ezugi' },
  1026: { code: 'GAMEPLAY', name: 'GamePlay' },
  1027: { code: 'BIGGAMING', name: 'Big Gaming' },
  1028: { code: 'SEXYBCRT', name: 'Sexy Baccarat' },
  1029: { code: 'VENUS', name: 'Venus Casino' },
  1030: { code: 'VIVOGAMING', name: 'Vivo Gaming' },
  1031: { code: 'EVOPLAY', name: 'Evoplay' },
  1032: { code: 'SKYWIND', name: 'Skywind' },
  1033: { code: 'GAMATRON', name: 'Gamatron' },
  1034: { code: 'SIMPLEPLAY', name: 'SimplePlay' },
  1035: { code: 'FACHAI', name: 'Fa Chai' },
  1036: { code: 'KINGMAKER', name: 'Kingmaker' },
  1037: { code: 'BPOKER', name: 'BPoker' },
  1038: { code: 'FUNKY', name: 'Funky Games' },
  1039: { code: 'ASKMEBET', name: 'AskMeBet' },
  1040: { code: 'KA', name: 'KA Gaming' },
  1041: { code: 'GAMEART', name: 'GameArt' },
  1042: { code: 'RELAX', name: 'Relax Gaming' },
  1043: { code: 'NOLIMIT', name: 'Nolimit City' },
  1044: { code: 'PUSH', name: 'Push Gaming' },
  1045: { code: 'HACKSAW', name: 'Hacksaw Gaming' },
  1046: { code: 'SABA', name: 'IBC-SABA Sports' },
  1047: { code: 'SBOBET', name: 'SBOBET' },
  1048: { code: 'CMDBET', name: 'CMD368' },
  1049: { code: 'PINNACLE', name: 'Pinnacle' },
  1050: { code: 'TFGAMING', name: 'TF Gaming' },
  1079: { code: 'FACHAI', name: 'Fachai' },
  1085: { code: 'JDB', name: 'JDB' },
  1091: { code: 'JILI', name: 'JILI' },
  1092: { code: 'SPRIBE', name: 'Spribe' },
  1093: { code: 'SMARTSOFT', name: 'SmartSoft' },
  1094: { code: 'BGAMING', name: 'BGaming' },
  1095: { code: 'WAZDAN', name: 'Wazdan' },
  1096: { code: 'ENDORPHINA', name: 'Endorphina' },
  1097: { code: 'AVIATRIX', name: 'Aviatrix' },
  1098: { code: 'TURBO', name: 'Turbo Games' }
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

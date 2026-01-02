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
  production: 'https://production.gsimw.com'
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

// Map GSC game types to internal game categories (GSC+ API v2.0.4)
export const GSC_GAME_TYPE_MAP: Record<string, string> = {
  'SLOT': 'slot',
  'LIVE_CASINO': 'live',
  'SPORT_BOOK': 'sport',
  'VIRTUAL_SPORT': 'virtual',
  'LOTTERY': 'lottery',
  'QIPAI': 'qipai',
  'P2P': 'p2p',
  'FISHING': 'fishing',
  'COCK_FIGHTING': 'cockfighting',
  'BONUS': 'bonus',
  'ESPORT': 'esport',
  'POKER': 'poker',
  'OTHERS': 'others',
  'LIVE_CASINO_PREMIUM': 'live_premium'
};

// Reverse mapping for internal to GSC (GSC+ API v2.0.4)
export const INTERNAL_TO_GSC_GAME_TYPE: Record<string, string> = {
  'slot': 'SLOT',
  'live': 'LIVE_CASINO',
  'sport': 'SPORT_BOOK',
  'virtual': 'VIRTUAL_SPORT',
  'lottery': 'LOTTERY',
  'qipai': 'QIPAI',
  'p2p': 'P2P',
  'fishing': 'FISHING',
  'cockfighting': 'COCK_FIGHTING',
  'bonus': 'BONUS',
  'esport': 'ESPORT',
  'poker': 'POKER',
  'others': 'OTHERS',
  'other': 'OTHERS',  // backwards compatibility for existing data
  'live_premium': 'LIVE_CASINO_PREMIUM'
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

// Supported currencies (both GSC and internal formats)
export const SUPPORTED_CURRENCIES: string[] = [
  'IDR', 'IDR2',
  'VND', 'VND2',
  'KRW', 'KRW2',
  'MMK', 'MMK2',
  'USD', 'EUR', 'GBP', 'THB', 'MYR', 'SGD', 'PHP', 'BDT', 'INR', 'JPY', 'CNY'
];

// Product code to provider mapping
export interface ProviderInfo {
  code: string;
  name: string;
}

export const GSC_PRODUCT_CODE_MAP: Record<number, ProviderInfo> = {
  // Evolution Group
  1002: { code: 'EVOLUTION', name: 'Evolution Gaming (ASIA)' },
  1166: { code: 'NOLIMITCITY', name: 'NO LIMIT CITY (ASIA)' },
  1167: { code: 'BIGTIMEGAMING', name: 'BIG TIME GAMING (ASIA)' },
  1168: { code: 'NETENT', name: 'Netent (ASIA)' },
  1169: { code: 'REDTIGER', name: 'Red Tiger (ASIA)' },
  1173: { code: 'EVOLUTION_LATAM', name: 'Evolution (LATAM)' },
  1174: { code: 'NETENT_LATAM', name: 'Netent (LATAM)' },
  1175: { code: 'REDTIGER_LATAM', name: 'Red Tiger (LATAM)' },
  1176: { code: 'NOLIMITCITY_LATAM', name: 'no limit city (LATAM)' },
  1177: { code: 'BIGTIMEGAMING_LATAM', name: 'big time gaming (LATAM)' },

  // Pragmatic Play
  1006: { code: 'PRAGMATIC', name: 'Pragmatic Play' },

  // PG Soft
  1007: { code: 'PGSOFT', name: 'PG Soft' },
  1207: { code: 'PGSOFT_AMBSUPERAPI', name: 'PG SOFT (AMB)' },

  // CQ9
  1009: { code: 'CQ9', name: 'CQ9 Gaming' },

  // JDB
  1085: { code: 'JDB', name: 'JDB' },

  // JILI
  1091: { code: 'JILI', name: 'JE:JILI' },

  // Sports
  1012: { code: 'SBO', name: 'SBO Sports' },
  1040: { code: 'WBET', name: 'WBET' },
  1046: { code: 'SABA', name: 'IBC-SABA' },
  1164: { code: 'DIGITAIN', name: 'DIGITAIN' },
  1183: { code: 'FBSPORTS', name: 'FB SPORT' },
  1152: { code: 'ONEXBET', name: '1XBET' },
  1229: { code: 'PANDASPORTS', name: 'PANDA SPORTS' },

  // Live Casino
  1004: { code: 'BIGGAMING', name: 'BigGaming' },
  1011: { code: 'PLAYTECH', name: 'Play Tech' },
  1016: { code: 'YEEBET', name: 'YeeBet' },
  1020: { code: 'WMCASINO', name: 'WM Casino' },
  1022: { code: 'SEXYGAMING', name: 'Sexy_gaming' },
  1052: { code: 'DREAMGAMING', name: 'Dream Gaming' },
  1149: { code: 'AILIVECASINO', name: 'AI Live Casino' },
  1185: { code: 'SAGAMING', name: 'SA Gaming' },
  1193: { code: 'FBGAMES', name: 'FBGames' },
  1203: { code: 'PLAYACE', name: 'PlayAce' },
  1194: { code: 'PRETTYGAMING', name: 'PRETTY GAMING' },

  // Slots
  1003: { code: 'MICROGAMING', name: 'Microgaming' },
  1008: { code: 'HABANERO', name: 'Habanero' },
  1018: { code: 'LIVE22', name: 'live_22' },
  1050: { code: 'PLAYSTAR', name: 'PlayStar' },
  1055: { code: 'MRSLOTTY', name: 'MrSlotty' },
  1056: { code: 'TRUELAB', name: 'TrueLab' },
  1058: { code: 'BGAMING', name: 'BGaming' },
  1060: { code: 'VOLTENTERTAINMENT', name: 'Volt Entertainment' },
  1062: { code: 'FAZI', name: 'Fazi' },
  1064: { code: 'NETGAME', name: 'Netgame' },
  1065: { code: 'KIRON', name: 'Kiron' },
  1067: { code: 'REDRAKE', name: 'RedRake' },
  1070: { code: 'BOOONGO', name: 'Booongo' },
  1079: { code: 'FACHAI', name: 'Fachai' },
  1080: { code: 'VENUS', name: 'Venus' },
  1097: { code: 'FUNTAGAMING', name: 'FuntaGaming' },
  1098: { code: 'FELIX', name: 'Felix' },
  1101: { code: 'ZEUSPLAY', name: 'ZeusPlay' },
  1102: { code: 'KAGAMING', name: 'KAGaming' },
  1115: { code: 'BOOMINGGAMES', name: 'BOOMING GAMES' },
  1139: { code: 'FASTSPIN', name: 'Fastspin' },
  1153: { code: 'HACKSAW', name: 'Hacksaw' },
  1154: { code: 'BIGPOT', name: 'Bigpot' },
  1156: { code: 'BETFAIR', name: 'Betfair' },
  1158: { code: 'PASCALGAMING', name: 'Pascal Gaming' },
  1160: { code: 'EPICWIN', name: 'EPICWIN' },
  1161: { code: 'TADA', name: 'TADA' },
  1162: { code: 'OCTOPLAY', name: 'Octoplay' },
  1163: { code: 'NOVOMATIC', name: 'NOVOMATIC' },
  1165: { code: 'AVIATRIX', name: 'aviatrix' },
  1170: { code: 'SMARTSOFT', name: 'smartsoft' },
  1171: { code: 'FIABLEGAMES', name: 'FIABLE GAMES' },
  1172: { code: 'WORLDENTERTAINMENT', name: 'WORLD ENTERTAINMENT' },
  1184: { code: 'RICH88', name: 'RICH88' },
  1186: { code: 'ENDORPHINA', name: 'ENDORPHINA' },
  1187: { code: 'WINFINITY', name: 'WINFINITY' },
  1197: { code: 'HABANERO', name: 'Habanero' },
  1204: { code: 'ADVANTPLAY', name: 'ADVANTPLAY' },
  1205: { code: 'AMBPOKER', name: 'AMBPOKER' },
  1206: { code: 'SLOTXO', name: 'SlotXO (AMB)' },
  1220: { code: 'ASTAR', name: 'ASTAR' },
  1221: { code: 'SPADEGAMING', name: 'SPADE GAMING' },
  1222: { code: 'TFGAMING', name: 'TF Gaming' },
  1223: { code: 'ALLBET', name: 'ALLBET' },
  1224: { code: 'GEMINI', name: 'GEMINI' },
  1225: { code: 'JOKER', name: 'JOKER' },
  1227: { code: 'UG', name: 'UG' },
  1228: { code: 'CMD', name: 'CMD' },
  1230: { code: 'BETSOLUTIONS', name: 'BETSOLUTIONS' },
  1231: { code: 'SIMPLEPLAY', name: 'SIMPLE PLAY' },
  1232: { code: 'QQKENO', name: 'QQKENO' },
  1233: { code: 'NEX4D', name: 'NEX4D' },
  1237: { code: 'KAIYUANGAMING', name: 'KAIYUANGAMING' },
  1238: { code: 'KAGAMING_DIRECT', name: 'KA Gaming (Direct Line)' },
  1239: { code: 'HOTDOG', name: 'Hotdog' },
  1240: { code: 'TCGSEALOTTO', name: 'TCG SEA LOTTO' },
  1241: { code: 'TCGLOTTO', name: 'TCG LOTTO' },

  // Other
  1033: { code: 'SV388', name: 'SV388cockfighting' },
  1038: { code: 'KING855', name: 'King855/CT855' },
  1049: { code: 'EVOPLAY', name: 'Evoplay' },
  1138: { code: 'SPRIBE', name: 'Spribe' },
  1148: { code: 'WOWGAMING', name: 'WOW Gaming' },
  1157: { code: 'IMOON', name: 'IMoon' },
  1191: { code: 'KING855_ALT', name: 'King855/CT855' },
  1192: { code: 'AMIGOAMING', name: 'AMIGO GAMING' },
  1242: { code: 'PLAYTECH_Q6', name: 'PLAYTECH (Q6)' },
  1244: { code: 'BETBY', name: 'BETBY' }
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
  'ru': 'ru-RU',
  'de': 'de-DE',
  'fr': 'fr-FR',
  'my': 'my-MM',
  'da': 'da-DK',
  'fi': 'fi-FI',
  'it': 'it-IT',
  'nl': 'nl-NL',
  'no': 'no-NO',
  'pl': 'pl-PL',
  'ro': 'ro-RO',
  'sv': 'sv-SE',
  'tr': 'tr-TR',
  'bg': 'bg-BG',
  'cs': 'cs-CZ',
  'el': 'el-GR',
  'hu': 'hu-HU',
  'pt-BR': 'pt-BR',
  'sk': 'sk-SK',
  'ka': 'ka-GE',
  'lv': 'lv-LV',
  'uk': 'uk-UA',
  'et': 'et-EE',
  'fil': 'fil-PH',
  'km': 'km-KH',
  'lo': 'lo-LA',
  'yue': 'yue-HK',
  'ta': 'ta-IN',
  'hi': 'hi-IN',
  'az': 'az-AZ',
  'bn': 'bn-BN',
  'hr': 'hr-HR'
};

// Language code to integer mapping for GSC API (protobuf int32)
// Based on GSC API documentation - Language Code mappings
export const GSC_LANGUAGE_CODE_MAP: Record<string, number> = {
  'en-US': 0,          // English
  'zh-TW': 1,          // Traditional Chinese
  'zh-CN': 2,          // Simplified Chinese
  'th-TH': 3,          // Thai
  'id-ID': 4,          // Indonesia
  'ja-JP': 5,          // Japanese
  'ko-KR': 6,          // Korea
  'vi-VN': 7,          // Vietnamese
  'de-DE': 8,          // Deutsch
  'es-ES': 9,          // Español
  'fr-FR': 10,         // Français
  'ru-RU': 11,         // Russia
  'pt-BR': 12,         // Portuguese (Brazil)
  'my-MM': 13,         // Burmese
  'da-DK': 14,         // Danish
  'fi-FI': 15,         // Finnish
  'it-IT': 16,         // Italian
  'nl-NL': 17,         // Dutch
  'no-NO': 18,         // Norwegian
  'pl-PL': 19,         // Polish
  'ro-RO': 20,         // Romanian
  'sv-SE': 21,         // Swedish
  'tr-TR': 22,         // Turkish
  'bg-BG': 23,         // Bulgarian
  'cs-CZ': 24,         // Czech
  'el-GR': 25,         // Greek
  'hu-HU': 26,         // Hungarian
  'pt-PT': 27,         // European Portuguese
  'sk-SK': 28,         // Slovak
  'ka-GE': 29,         // Georgian
  'lv-LV': 30,         // Latvian
  'uk-UA': 31,         // Ukrainian
  'et-EE': 32,         // Estonian
  'fil-PH': 33,        // Filipino
  'km-KH': 34,         // Cambodian
  'lo-LA': 35,         // Lao
  'ms-MY': 36,         // Malay
  'yue-HK': 37,        // Cantonese
  'ta-IN': 38,         // Tamil
  'hi-IN': 39,         // Hindi
  'es-AR': 40,         // European Spanish (Argentina/Castellano)
  'az-AZ': 41,         // Azerbaijani
  'bn-BN': 42,         // Brunei Darussalam
  'hr-HR': 43,         // Croatian
};

// Default wagering contribution rates by game type (GSC+ API v2.0.4)
export const GSC_DEFAULT_CONTRIBUTION_RATES: Record<string, number> = {
  'slot': 100,
  'live': 10,
  'sport': 0,
  'virtual': 50,
  'lottery': 0,
  'qipai': 50,
  'p2p': 25,
  'fishing': 100,
  'cockfighting': 50,
  'bonus': 100,
  'esport': 0,
  'poker': 50,
  'others': 100,
  'other': 100,  // backwards compatibility
  'live_premium': 10
};

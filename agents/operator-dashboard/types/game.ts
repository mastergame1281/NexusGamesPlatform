export interface Game {
  id: string;
  name: string;
  provider: string;
  category: string[];
  type: 'slot' | 'table' | 'live' | 'lottery' | 'other';
  thumbnail: string;
  rtp: number;
  volatility: 'low' | 'medium' | 'high';
  enabled: boolean;
  featured: boolean;
  minBet: number;
  maxBet: number;
  demoAvailable: boolean;
  popularity: number;
}

export interface GameProvider {
  id: string;
  name: string;
  logo: string;
  gamesCount: number;
  enabled: boolean;
}

export interface GameCategory {
  id: string;
  name: string;
  icon: string;
  gamesCount: number;
  order: number;
}

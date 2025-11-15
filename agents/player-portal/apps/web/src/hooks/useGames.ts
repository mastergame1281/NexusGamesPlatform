import { useState, useEffect } from 'react';
import { api } from '@/lib/api';

interface Game {
  id: string;
  name: string;
  provider: string;
  category: string;
  thumbnail: string;
  rtp?: number;
  volatility?: string;
  features: string[];
  popular: boolean;
  new: boolean;
}

interface UseGamesOptions {
  category?: string;
  provider?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export function useGames(options: UseGamesOptions = {}) {
  const [games, setGames] = useState<Game[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    fetchGames();
  }, [options.category, options.provider, options.search, options.page]);

  const fetchGames = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await api.getGames(options);
      setGames(response.games || []);
      setTotal(response.total || 0);
    } catch (err: any) {
      setError(err.message || 'Failed to fetch games');
      console.error('Error fetching games:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const launchGame = async (gameId: string, mode: 'real' | 'demo' = 'real') => {
    try {
      const response = await api.launchGame(gameId, mode);
      return response.gameUrl;
    } catch (err: any) {
      throw new Error(err.response?.data?.message || 'Failed to launch game');
    }
  };

  return {
    games,
    isLoading,
    error,
    total,
    launchGame,
    refetch: fetchGames,
  };
}

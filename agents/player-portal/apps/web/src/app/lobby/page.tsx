'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import MainLayout from '@/components/layout/MainLayout';
import GameCard from '@/components/games/GameCard';
import GameFilters from '@/components/games/GameFilters';
import GameLaunchModal from '@/components/games/GameLaunchModal';
import { api } from '@/lib/api';
import { useFavorites } from '@/hooks/useFavorites';

interface Game {
  id: string;
  name: string;
  slug: string;
  thumbnail: string;
  provider: {
    id: string;
    name: string;
    code: string;
  } | null;
  type: string;
  rtp?: number;
  volatility?: string;
  features: string[];
  isMobile: boolean;
  isDemo: boolean;
  isFeatured: boolean;
  isNew: boolean;
  popularityScore: number;
  categories: Array<{ id: string; name: string; slug: string }>;
}

export default function LobbyPage() {
  const router = useRouter();
  const [games, setGames] = useState<Game[]>([]);
  const [filteredGames, setFilteredGames] = useState<Game[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedProvider, setSelectedProvider] = useState('All Providers');
  const [isLoading, setIsLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);

  // Game launch state
  const [launchModalOpen, setLaunchModalOpen] = useState(false);
  const [launchingGame, setLaunchingGame] = useState<{
    id: string;
    name: string;
    url: string;
    mode: 'real' | 'demo';
  } | null>(null);

  const { addToRecentlyPlayed } = useFavorites();

  // Fetch games from API
  const fetchGames = async () => {
    setIsLoading(true);
    try {
      const filters: any = {
        page,
        limit: 24,
      };

      // Add search query
      if (searchQuery) {
        filters.search = searchQuery;
      }

      // Add category filter (map to game type)
      if (selectedCategory !== 'all') {
        filters.type = selectedCategory;
      }

      const response = await api.getGames(filters);
      const fetchedGames = response.games || [];
      setGames(fetchedGames);
      setFilteredGames(fetchedGames);
      setTotal(response.total || 0);
    } catch (error) {
      console.error('Error fetching games:', error);
      setGames([]);
      setFilteredGames([]);
    } finally {
      setIsLoading(false);
    }
  };

  // Fetch games on mount and when filters change
  useEffect(() => {
    fetchGames();
  }, [searchQuery, selectedCategory, page]);

  // Filter by provider client-side (since API doesn't support provider filter well)
  useEffect(() => {
    if (selectedProvider !== 'All Providers') {
      const filtered = games.filter((game) => game.provider?.name === selectedProvider);
      setFilteredGames(filtered);
    } else {
      setFilteredGames(games);
    }
  }, [selectedProvider, games]);

  const handlePlayGame = async (gameId: string, mode: 'real' | 'demo') => {
    const game = games.find((g) => g.id === gameId);
    if (!game) return;

    try {
      // Call the API to get game launch URL
      const response = await api.launchGame(gameId, mode);
      const gameUrl = response.gameUrl || `https://demo.example.com/game/${gameId}?mode=${mode}`;

      setLaunchingGame({
        id: gameId,
        name: game.name,
        url: gameUrl,
        mode,
      });
      setLaunchModalOpen(true);

      // Track recently played
      addToRecentlyPlayed(gameId);
    } catch (error: any) {
      console.error('Failed to launch game:', error);
      alert(error.message || 'Failed to launch game. Please try again.');
    }
  };

  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-white mb-2">Game Lobby</h1>
          <p className="text-gray-400">Choose from over 30,000+ games</p>
        </div>

        {/* Search Bar */}
        <div className="mb-6">
          <div className="relative">
            <input
              type="text"
              placeholder="Search games or providers..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full px-6 py-4 pl-12 bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-primary-500"
            />
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl">🔍</span>
          </div>
        </div>

        {/* Filters */}
        <div className="mb-8">
          <GameFilters
            selectedCategory={selectedCategory}
            selectedProvider={selectedProvider}
            onCategoryChange={setSelectedCategory}
            onProviderChange={setSelectedProvider}
          />
        </div>

        {/* Results Count */}
        <div className="mb-4">
          <p className="text-gray-400">
            Showing {filteredGames.length} of {total} {total === 1 ? 'game' : 'games'}
          </p>
        </div>

        {/* Games Grid */}
        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <div className="text-white text-xl">Loading games...</div>
          </div>
        ) : filteredGames.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="text-6xl mb-4">🎮</div>
            <h3 className="text-2xl font-bold text-white mb-2">No games found</h3>
            <p className="text-gray-400">Try adjusting your filters or search query</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
            {filteredGames.map((game) => (
              <GameCard key={game.id} game={game} onPlay={handlePlayGame} />
            ))}
          </div>
        )}

        {/* Load More */}
        {filteredGames.length > 0 && filteredGames.length < total && (
          <div className="mt-8 flex justify-center">
            <button
              onClick={() => setPage(page + 1)}
              disabled={isLoading}
              className="px-8 py-3 bg-white/5 hover:bg-white/10 text-white rounded-lg font-semibold transition-colors disabled:opacity-50"
            >
              {isLoading ? 'Loading...' : 'Load More'}
            </button>
          </div>
        )}
      </div>

      {/* Game Launch Modal */}
      {launchingGame && (
        <GameLaunchModal
          isOpen={launchModalOpen}
          onClose={() => {
            setLaunchModalOpen(false);
            setLaunchingGame(null);
          }}
          gameId={launchingGame.id}
          gameName={launchingGame.name}
          gameUrl={launchingGame.url}
          mode={launchingGame.mode}
        />
      )}
    </MainLayout>
  );
}

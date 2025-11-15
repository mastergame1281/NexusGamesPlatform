'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import MainLayout from '@/components/layout/MainLayout';
import GameCard from '@/components/games/GameCard';
import GameFilters from '@/components/games/GameFilters';
import GameLaunchModal from '@/components/games/GameLaunchModal';
import { api } from '@/lib/api';
import { useFavorites } from '@/hooks/useFavorites';

// Mock data for development
const mockGames = Array.from({ length: 24 }, (_, i) => ({
  id: `game-${i + 1}`,
  name: `Amazing Slots ${i + 1}`,
  provider: ['Evolution Gaming', 'Pragmatic Play', 'NetEnt', "Play'n GO"][i % 4],
  category: ['slots', 'live', 'table'][i % 3],
  thumbnail: `https://picsum.photos/seed/${i}/300/400`,
  rtp: 96 + Math.random() * 2,
  popular: i % 5 === 0,
  new: i % 7 === 0,
  features: ['Free Spins', 'Multipliers'],
}));

export default function LobbyPage() {
  const router = useRouter();
  const [games, setGames] = useState(mockGames);
  const [filteredGames, setFilteredGames] = useState(mockGames);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedProvider, setSelectedProvider] = useState('All Providers');
  const [isLoading, setIsLoading] = useState(false);

  // Game launch state
  const [launchModalOpen, setLaunchModalOpen] = useState(false);
  const [launchingGame, setLaunchingGame] = useState<{
    id: string;
    name: string;
    url: string;
    mode: 'real' | 'demo';
  } | null>(null);

  const { addToRecentlyPlayed } = useFavorites();

  useEffect(() => {
    filterGames();
  }, [searchQuery, selectedCategory, selectedProvider]);

  const filterGames = () => {
    let filtered = games;

    // Filter by search query
    if (searchQuery) {
      filtered = filtered.filter(
        (game) =>
          game.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          game.provider.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }

    // Filter by category
    if (selectedCategory !== 'all') {
      filtered = filtered.filter((game) => game.category === selectedCategory);
    }

    // Filter by provider
    if (selectedProvider !== 'All Providers') {
      filtered = filtered.filter((game) => game.provider === selectedProvider);
    }

    setFilteredGames(filtered);
  };

  const handlePlayGame = async (gameId: string, mode: 'real' | 'demo') => {
    const game = games.find((g) => g.id === gameId);
    if (!game) return;

    try {
      // In production, this would call the API
      // const response = await api.launchGame(gameId, mode);
      // For demo, use a placeholder URL
      const mockUrl = `https://demo.example.com/game/${gameId}?mode=${mode}`;

      setLaunchingGame({
        id: gameId,
        name: game.name,
        url: mockUrl,
        mode,
      });
      setLaunchModalOpen(true);

      // Track recently played
      addToRecentlyPlayed(gameId);
    } catch (error) {
      console.error('Failed to launch game:', error);
      alert('Failed to launch game. Please try again.');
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
            Showing {filteredGames.length} {filteredGames.length === 1 ? 'game' : 'games'}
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
        {filteredGames.length > 0 && (
          <div className="mt-8 flex justify-center">
            <button className="px-8 py-3 bg-white/5 hover:bg-white/10 text-white rounded-lg font-semibold transition-colors">
              Load More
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

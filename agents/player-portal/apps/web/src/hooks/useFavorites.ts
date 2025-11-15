import { useState, useEffect } from 'react';

const FAVORITES_KEY = 'player_favorites';
const RECENTLY_PLAYED_KEY = 'player_recently_played';

export function useFavorites() {
  const [favorites, setFavorites] = useState<string[]>([]);
  const [recentlyPlayed, setRecentlyPlayed] = useState<string[]>([]);

  useEffect(() => {
    // Load from localStorage
    const storedFavorites = localStorage.getItem(FAVORITES_KEY);
    const storedRecent = localStorage.getItem(RECENTLY_PLAYED_KEY);

    if (storedFavorites) {
      setFavorites(JSON.parse(storedFavorites));
    }
    if (storedRecent) {
      setRecentlyPlayed(JSON.parse(storedRecent));
    }
  }, []);

  const toggleFavorite = (gameId: string) => {
    setFavorites((prev) => {
      const updated = prev.includes(gameId)
        ? prev.filter((id) => id !== gameId)
        : [...prev, gameId];

      localStorage.setItem(FAVORITES_KEY, JSON.stringify(updated));
      return updated;
    });
  };

  const isFavorite = (gameId: string) => {
    return favorites.includes(gameId);
  };

  const addToRecentlyPlayed = (gameId: string) => {
    setRecentlyPlayed((prev) => {
      // Remove if already exists
      const filtered = prev.filter((id) => id !== gameId);
      // Add to start, limit to 20 items
      const updated = [gameId, ...filtered].slice(0, 20);

      localStorage.setItem(RECENTLY_PLAYED_KEY, JSON.stringify(updated));
      return updated;
    });
  };

  const clearRecentlyPlayed = () => {
    setRecentlyPlayed([]);
    localStorage.removeItem(RECENTLY_PLAYED_KEY);
  };

  return {
    favorites,
    recentlyPlayed,
    toggleFavorite,
    isFavorite,
    addToRecentlyPlayed,
    clearRecentlyPlayed,
  };
}

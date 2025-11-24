'use client';

import { useState, useEffect, useCallback } from 'react';

const FAVORITES_KEY = 'nexusgames-favorites';
const RECENT_KEY = 'nexusgames-recent';
const MAX_RECENT = 20;

export function useFavorites() {
  const [favorites, setFavorites] = useState<string[]>([]);
  const [recentlyPlayed, setRecentlyPlayed] = useState<string[]>([]);

  // Load from localStorage on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const storedFavorites = localStorage.getItem(FAVORITES_KEY);
      const storedRecent = localStorage.getItem(RECENT_KEY);
      if (storedFavorites) setFavorites(JSON.parse(storedFavorites));
      if (storedRecent) setRecentlyPlayed(JSON.parse(storedRecent));
    }
  }, []);

  // Save favorites to localStorage
  const saveFavorites = useCallback((newFavorites: string[]) => {
    setFavorites(newFavorites);
    if (typeof window !== 'undefined') {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(newFavorites));
    }
  }, []);

  // Save recent to localStorage
  const saveRecent = useCallback((newRecent: string[]) => {
    setRecentlyPlayed(newRecent);
    if (typeof window !== 'undefined') {
      localStorage.setItem(RECENT_KEY, JSON.stringify(newRecent));
    }
  }, []);

  const toggleFavorite = useCallback(
    (gameId: string) => {
      const newFavorites = favorites.includes(gameId)
        ? favorites.filter((id) => id !== gameId)
        : [...favorites, gameId];
      saveFavorites(newFavorites);
    },
    [favorites, saveFavorites]
  );

  const isFavorite = useCallback(
    (gameId: string) => favorites.includes(gameId),
    [favorites]
  );

  const addToRecentlyPlayed = useCallback(
    (gameId: string) => {
      const filtered = recentlyPlayed.filter((id) => id !== gameId);
      const newRecent = [gameId, ...filtered].slice(0, MAX_RECENT);
      saveRecent(newRecent);
    },
    [recentlyPlayed, saveRecent]
  );

  return {
    favorites,
    recentlyPlayed,
    toggleFavorite,
    isFavorite,
    addToRecentlyPlayed,
  };
}

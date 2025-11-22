'use client';

import Image from 'next/image';
import { useState } from 'react';
import { useFavorites } from '@/hooks/useFavorites';

interface GameCardProps {
  game: {
    id: string;
    name: string;
    provider: string | { id: string; name: string; code: string } | null;
    category?: string;
    type?: string;
    thumbnail: string;
    rtp?: number;
    popular?: boolean;
    popularityScore?: number;
    new?: boolean;
    isNew?: boolean;
    isFeatured?: boolean;
  };
  onPlay: (gameId: string, mode: 'real' | 'demo') => void;
}

export default function GameCard({ game, onPlay }: GameCardProps) {
  const [imageError, setImageError] = useState(false);
  const { toggleFavorite, isFavorite: checkFavorite } = useFavorites();
  const isFavorite = checkFavorite(game.id);

  return (
    <div className="group relative bg-white/5 rounded-lg overflow-hidden border border-white/10 hover:border-primary-500 transition-all duration-300 hover:scale-105">
      {/* Thumbnail */}
      <div className="relative aspect-[3/4] bg-gradient-to-br from-primary-800 to-secondary-800">
        {!imageError ? (
          <img
            src={game.thumbnail}
            alt={game.name}
            className="w-full h-full object-cover"
            onError={() => setImageError(true)}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-6xl">
            🎰
          </div>
        )}

        {/* Overlay */}
        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onPlay(game.id, 'real');
            }}
            className="px-6 py-2 bg-primary-500 hover:bg-primary-600 text-white rounded-lg font-semibold transition-colors"
          >
            Play
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onPlay(game.id, 'demo');
            }}
            className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors"
          >
            Demo
          </button>
        </div>

        {/* Badges */}
        <div className="absolute top-2 left-2 flex flex-col gap-1">
          {(game.new || game.isNew) && (
            <span className="px-2 py-1 bg-green-500 text-white text-xs font-bold rounded">
              NEW
            </span>
          )}
          {(game.popular || game.isFeatured || (game.popularityScore && game.popularityScore > 50)) && (
            <span className="px-2 py-1 bg-yellow-500 text-white text-xs font-bold rounded">
              HOT
            </span>
          )}
        </div>

        {/* Favorite Button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            toggleFavorite(game.id);
          }}
          className="absolute top-2 right-2 w-8 h-8 bg-black/50 hover:bg-black/70 rounded-full flex items-center justify-center transition-colors"
        >
          <span className="text-lg">{isFavorite ? '❤️' : '🤍'}</span>
        </button>
      </div>

      {/* Info */}
      <div className="p-3">
        <h3 className="text-white font-semibold truncate">{game.name}</h3>
        <p className="text-gray-400 text-sm truncate">
          {typeof game.provider === 'string'
            ? game.provider
            : game.provider?.name || 'Unknown Provider'}
        </p>
        {game.rtp && (
          <p className="text-xs text-gray-500 mt-1">RTP: {game.rtp}%</p>
        )}
      </div>
    </div>
  );
}

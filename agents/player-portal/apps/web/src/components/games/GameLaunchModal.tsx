'use client';

import { useEffect, useState } from 'react';

interface GameLaunchModalProps {
  isOpen: boolean;
  onClose: () => void;
  gameId: string;
  gameName: string;
  gameUrl: string;
  mode: 'real' | 'demo';
}

export default function GameLaunchModal({
  isOpen,
  onClose,
  gameId,
  gameName,
  gameUrl,
  mode,
}: GameLaunchModalProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Handle escape key
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      document.addEventListener('keydown', handleEsc);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.removeEventListener('keydown', handleEsc);
      document.body.style.overflow = 'unset';
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={onClose} />

      {/* Modal */}
      <div className="relative w-full h-full md:w-[95vw] md:h-[90vh] md:max-w-7xl bg-gray-900 md:rounded-lg overflow-hidden">
        {/* Header */}
        <div className="absolute top-0 left-0 right-0 z-10 flex items-center justify-between px-4 py-2 bg-black/50 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <span className="text-white font-semibold">{gameName}</span>
            {mode === 'demo' && (
              <span className="px-2 py-1 bg-yellow-500 text-black text-xs font-bold rounded">
                DEMO MODE
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={toggleFullscreen}
              className="p-2 text-gray-400 hover:text-white transition-colors"
              title="Toggle fullscreen"
            >
              {isFullscreen ? '⛶' : '⛶'}
            </button>
            <button
              onClick={onClose}
              className="p-2 text-gray-400 hover:text-white transition-colors"
              title="Close"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Loading State */}
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-gray-900">
            <div className="text-center">
              <div className="text-4xl mb-4 animate-pulse">🎮</div>
              <p className="text-white text-lg">Loading {gameName}...</p>
            </div>
          </div>
        )}

        {/* Game iFrame */}
        <iframe
          src={gameUrl}
          className="w-full h-full border-0"
          onLoad={() => setIsLoading(false)}
          allow="autoplay; fullscreen; encrypted-media"
          sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
        />
      </div>
    </div>
  );
}

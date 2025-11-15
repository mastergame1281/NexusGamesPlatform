'use client';

import { useState, useEffect } from 'react';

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
  const [sessionTime, setSessionTime] = useState(0);

  useEffect(() => {
    if (!isOpen) {
      setSessionTime(0);
      return;
    }

    // Session timer
    const timer = setInterval(() => {
      setSessionTime((prev) => prev + 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [isOpen]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const toggleFullscreen = () => {
    const elem = document.getElementById('game-iframe');
    if (!elem) return;

    if (!isFullscreen) {
      if (elem.requestFullscreen) {
        elem.requestFullscreen();
      }
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      }
    }
    setIsFullscreen(!isFullscreen);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black z-50 flex flex-col">
      {/* Header */}
      <div className="bg-primary-900 border-b border-white/10 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <h2 className="text-xl font-bold text-white">{gameName}</h2>
          <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
            mode === 'real'
              ? 'bg-green-500/20 text-green-400'
              : 'bg-blue-500/20 text-blue-400'
          }`}>
            {mode === 'real' ? 'Real Money' : 'Demo Mode'}
          </span>
        </div>

        <div className="flex items-center gap-4">
          {/* Session Timer */}
          <div className="flex items-center gap-2 text-gray-400">
            <span>⏱️</span>
            <span className="text-sm">{formatTime(sessionTime)}</span>
          </div>

          {/* Reality Check (every 30 min) */}
          {sessionTime > 0 && sessionTime % 1800 === 0 && (
            <div className="px-3 py-1 bg-yellow-500/20 text-yellow-400 rounded text-sm">
              Time for a break?
            </div>
          )}

          {/* Fullscreen Button */}
          <button
            onClick={toggleFullscreen}
            className="p-2 hover:bg-white/10 rounded-lg text-gray-400 hover:text-white transition-colors"
            title="Toggle Fullscreen"
          >
            {isFullscreen ? '⛶' : '⛶'}
          </button>

          {/* Close Button */}
          <button
            onClick={onClose}
            className="p-2 hover:bg-white/10 rounded-lg text-gray-400 hover:text-white transition-colors text-xl"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Game Iframe */}
      <div className="flex-1 relative bg-black">
        <iframe
          id="game-iframe"
          src={gameUrl}
          className="w-full h-full border-0"
          allow="autoplay; fullscreen; payment"
          sandbox="allow-same-origin allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox"
        />

        {/* Loading Overlay */}
        <div className="absolute inset-0 bg-black flex items-center justify-center pointer-events-none">
          <div className="text-white text-xl">Loading game...</div>
        </div>
      </div>

      {/* Footer Controls */}
      <div className="bg-primary-900 border-t border-white/10 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-4">
          {mode === 'real' && (
            <>
              <button className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm font-semibold transition-colors">
                Quick Deposit
              </button>
              <div className="text-gray-400 text-sm">
                Balance: <span className="text-white font-semibold">$250.50</span>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center gap-4">
          <button className="text-gray-400 hover:text-white text-sm transition-colors">
            Game Rules
          </button>
          <button className="text-gray-400 hover:text-white text-sm transition-colors">
            Report Issue
          </button>
        </div>
      </div>
    </div>
  );
}

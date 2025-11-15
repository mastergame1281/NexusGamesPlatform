'use client';

import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { useState } from 'react';
import { Game } from '@/types/game';

const mockGames: Game[] = [
  {
    id: '1',
    name: 'Starburst',
    provider: 'NetEnt',
    category: ['Slots', 'Popular'],
    type: 'slot',
    thumbnail: '',
    rtp: 96.1,
    volatility: 'low',
    enabled: true,
    featured: true,
    minBet: 0.1,
    maxBet: 100,
    demoAvailable: true,
    popularity: 98,
  },
  {
    id: '2',
    name: 'Book of Dead',
    provider: 'Play\'n GO',
    category: ['Slots', 'Adventure'],
    type: 'slot',
    thumbnail: '',
    rtp: 94.25,
    volatility: 'high',
    enabled: true,
    featured: true,
    minBet: 0.1,
    maxBet: 100,
    demoAvailable: true,
    popularity: 95,
  },
  {
    id: '3',
    name: 'Lightning Roulette',
    provider: 'Evolution',
    category: ['Live Casino', 'Roulette'],
    type: 'live',
    thumbnail: '',
    rtp: 97.3,
    volatility: 'medium',
    enabled: true,
    featured: false,
    minBet: 0.2,
    maxBet: 5000,
    demoAvailable: false,
    popularity: 89,
  },
];

export default function GamesPage() {
  const [games, setGames] = useState<Game[]>(mockGames);
  const [filter, setFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const filteredGames = games.filter((game) => {
    const matchesSearch = game.name.toLowerCase().includes(search.toLowerCase());
    const matchesFilter =
      filter === 'all' ||
      (filter === 'enabled' && game.enabled) ||
      (filter === 'disabled' && !game.enabled) ||
      (filter === 'featured' && game.featured) ||
      game.type === filter;
    return matchesSearch && matchesFilter;
  });

  const toggleGame = (id: string) => {
    setGames(
      games.map((g) => (g.id === id ? { ...g, enabled: !g.enabled } : g))
    );
  };

  const toggleFeatured = (id: string) => {
    setGames(
      games.map((g) => (g.id === id ? { ...g, featured: !g.featured } : g))
    );
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold">Game Management</h1>
            <p className="text-muted-foreground">
              Configure games and providers
            </p>
          </div>
          <button className="px-6 py-2 bg-primary text-primary-foreground rounded-lg hover:opacity-90">
            Add Game
          </button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <StatCard title="Total Games" value="1,247" />
          <StatCard title="Enabled" value="892" />
          <StatCard title="Providers" value="47" />
          <StatCard title="Categories" value="12" />
        </div>

        {/* Filters */}
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="flex flex-col md:flex-row gap-4">
            <input
              type="search"
              placeholder="Search games..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="flex-1 px-4 py-2 bg-background border border-border rounded-lg"
            />
            <div className="flex gap-2 flex-wrap">
              <FilterButton
                active={filter === 'all'}
                onClick={() => setFilter('all')}
              >
                All
              </FilterButton>
              <FilterButton
                active={filter === 'enabled'}
                onClick={() => setFilter('enabled')}
              >
                Enabled
              </FilterButton>
              <FilterButton
                active={filter === 'disabled'}
                onClick={() => setFilter('disabled')}
              >
                Disabled
              </FilterButton>
              <FilterButton
                active={filter === 'featured'}
                onClick={() => setFilter('featured')}
              >
                Featured
              </FilterButton>
              <FilterButton
                active={filter === 'slot'}
                onClick={() => setFilter('slot')}
              >
                Slots
              </FilterButton>
              <FilterButton
                active={filter === 'live'}
                onClick={() => setFilter('live')}
              >
                Live
              </FilterButton>
              <FilterButton
                active={filter === 'table'}
                onClick={() => setFilter('table')}
              >
                Table
              </FilterButton>
            </div>
          </div>
        </div>

        {/* Games Table */}
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-muted">
                <tr>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Game
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Provider
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Type
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    RTP
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Volatility
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Popularity
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredGames.map((game) => (
                  <tr key={game.id} className="hover:bg-accent">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 bg-muted rounded-lg flex items-center justify-center">
                          🎰
                        </div>
                        <div>
                          <div className="font-medium">{game.name}</div>
                          <div className="text-sm text-muted-foreground">
                            {game.category.join(', ')}
                          </div>
                        </div>
                        {game.featured && (
                          <span className="px-2 py-1 bg-warning/10 text-warning text-xs rounded">
                            ⭐ Featured
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4">{game.provider}</td>
                    <td className="px-6 py-4">
                      <span className="px-2 py-1 bg-muted rounded text-sm capitalize">
                        {game.type}
                      </span>
                    </td>
                    <td className="px-6 py-4 font-medium">{game.rtp}%</td>
                    <td className="px-6 py-4">
                      <VolatilityBadge volatility={game.volatility} />
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <div className="w-20 bg-muted rounded-full h-2">
                          <div
                            className="bg-primary h-2 rounded-full"
                            style={{ width: `${game.popularity}%` }}
                          />
                        </div>
                        <span className="text-sm text-muted-foreground">
                          {game.popularity}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <button
                        onClick={() => toggleGame(game.id)}
                        className={`px-3 py-1 rounded-full text-sm ${
                          game.enabled
                            ? 'bg-success/10 text-success'
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {game.enabled ? 'Enabled' : 'Disabled'}
                      </button>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex gap-2">
                        <button
                          onClick={() => toggleFeatured(game.id)}
                          className="text-primary hover:underline text-sm"
                        >
                          {game.featured ? 'Unfeature' : 'Feature'}
                        </button>
                        <button className="text-primary hover:underline text-sm">
                          Edit
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Provider Management */}
        <div className="bg-card border border-border rounded-lg p-6">
          <h2 className="text-xl font-semibold mb-4">Game Providers</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {['NetEnt', "Play'n GO", 'Evolution', 'Pragmatic Play', 'Microgaming', 'Yggdrasil'].map(
              (provider) => (
                <div
                  key={provider}
                  className="border border-border rounded-lg p-4 text-center hover:border-primary transition-colors cursor-pointer"
                >
                  <div className="w-12 h-12 bg-muted rounded-lg mx-auto mb-2 flex items-center justify-center text-2xl">
                    🎮
                  </div>
                  <div className="font-medium text-sm">{provider}</div>
                  <div className="text-xs text-muted-foreground mt-1">
                    45 games
                  </div>
                  <button className="mt-2 text-xs text-primary hover:underline">
                    Configure
                  </button>
                </div>
              )
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

function StatCard({ title, value }: { title: string; value: string }) {
  return (
    <div className="bg-card border border-border rounded-lg p-6">
      <p className="text-sm text-muted-foreground mb-1">{title}</p>
      <p className="text-3xl font-bold">{value}</p>
    </div>
  );
}

function FilterButton({
  children,
  active,
  onClick,
}: {
  children: React.ReactNode;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
        active
          ? 'bg-primary text-primary-foreground'
          : 'bg-muted hover:bg-accent'
      }`}
    >
      {children}
    </button>
  );
}

function VolatilityBadge({
  volatility,
}: {
  volatility: 'low' | 'medium' | 'high';
}) {
  const colors = {
    low: 'bg-success/10 text-success',
    medium: 'bg-warning/10 text-warning',
    high: 'bg-error/10 text-error',
  };

  return (
    <span className={`px-2 py-1 rounded text-sm capitalize ${colors[volatility]}`}>
      {volatility}
    </span>
  );
}

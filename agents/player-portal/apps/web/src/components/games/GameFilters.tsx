'use client';

interface GameFiltersProps {
  selectedCategory: string;
  selectedProvider: string;
  onCategoryChange: (category: string) => void;
  onProviderChange: (provider: string) => void;
}

const CATEGORIES = [
  { id: 'all', name: 'All Games', icon: '🎮' },
  { id: 'slots', name: 'Slots', icon: '🎰' },
  { id: 'table', name: 'Table Games', icon: '🃏' },
  { id: 'live', name: 'Live Casino', icon: '🎥' },
  { id: 'jackpot', name: 'Jackpots', icon: '💰' },
  { id: 'crash', name: 'Crash Games', icon: '📈' },
];

const PROVIDERS = [
  'All Providers',
  'Evolution Gaming',
  'Pragmatic Play',
  'NetEnt',
  "Play'n GO",
  'Push Gaming',
  'Hacksaw Gaming',
  'Nolimit City',
  'Big Time Gaming',
];

export default function GameFilters({
  selectedCategory,
  selectedProvider,
  onCategoryChange,
  onProviderChange,
}: GameFiltersProps) {
  return (
    <div className="space-y-4">
      {/* Category Tabs */}
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            onClick={() => onCategoryChange(cat.id)}
            className={`px-4 py-2 rounded-lg font-medium transition-all ${
              selectedCategory === cat.id
                ? 'bg-primary-500 text-white'
                : 'bg-white/5 text-gray-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <span className="mr-2">{cat.icon}</span>
            {cat.name}
          </button>
        ))}
      </div>

      {/* Provider Filter */}
      <div className="flex items-center gap-4">
        <label className="text-gray-400 text-sm">Provider:</label>
        <select
          value={selectedProvider}
          onChange={(e) => onProviderChange(e.target.value)}
          className="px-4 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:border-primary-500"
        >
          {PROVIDERS.map((provider) => (
            <option key={provider} value={provider} className="bg-gray-800">
              {provider}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

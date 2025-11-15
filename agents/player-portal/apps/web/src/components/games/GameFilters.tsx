'use client';

interface GameFiltersProps {
  selectedCategory: string;
  selectedProvider: string;
  onCategoryChange: (category: string) => void;
  onProviderChange: (provider: string) => void;
}

const categories = [
  { id: 'all', name: 'All Games', icon: '🎮' },
  { id: 'slots', name: 'Slots', icon: '🎰' },
  { id: 'live', name: 'Live Casino', icon: '🎲' },
  { id: 'table', name: 'Table Games', icon: '🃏' },
  { id: 'jackpot', name: 'Jackpots', icon: '💎' },
];

const providers = [
  'All Providers',
  'Evolution Gaming',
  'Pragmatic Play',
  'NetEnt',
  "Play'n GO",
  'Push Gaming',
  'Hacksaw Gaming',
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
      <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-2">
        {categories.map((category) => (
          <button
            key={category.id}
            onClick={() => onCategoryChange(category.id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium whitespace-nowrap transition-colors ${
              selectedCategory === category.id
                ? 'bg-primary-500 text-white'
                : 'bg-white/5 text-gray-300 hover:bg-white/10'
            }`}
          >
            <span>{category.icon}</span>
            <span>{category.name}</span>
          </button>
        ))}
      </div>

      {/* Provider Filter */}
      <div className="flex items-center gap-4">
        <label htmlFor="provider" className="text-gray-300 font-medium whitespace-nowrap">
          Provider:
        </label>
        <select
          id="provider"
          value={selectedProvider}
          onChange={(e) => onProviderChange(e.target.value)}
          className="flex-1 px-4 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:border-primary-500"
        >
          {providers.map((provider) => (
            <option key={provider} value={provider} className="bg-primary-900">
              {provider}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

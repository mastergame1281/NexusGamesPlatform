'use client';

import { useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';

const sports = [
  { id: 'football', name: 'Football', icon: '⚽', liveMatches: 45, upcoming: 120 },
  { id: 'basketball', name: 'Basketball', icon: '🏀', liveMatches: 12, upcoming: 35 },
  { id: 'tennis', name: 'Tennis', icon: '🎾', liveMatches: 8, upcoming: 22 },
  { id: 'baseball', name: 'Baseball', icon: '⚾', liveMatches: 6, upcoming: 18 },
  { id: 'hockey', name: 'Ice Hockey', icon: '🏒', liveMatches: 4, upcoming: 15 },
  { id: 'esports', name: 'E-Sports', icon: '🎮', liveMatches: 10, upcoming: 28 },
];

const liveMatches = [
  {
    id: '1',
    sport: 'football',
    league: 'Premier League',
    homeTeam: 'Manchester United',
    awayTeam: 'Liverpool',
    homeScore: 1,
    awayScore: 2,
    time: "67'",
    odds: { home: 3.5, draw: 3.2, away: 2.1 },
    live: true,
  },
  {
    id: '2',
    sport: 'basketball',
    league: 'NBA',
    homeTeam: 'Lakers',
    awayTeam: 'Warriors',
    homeScore: 89,
    awayScore: 92,
    time: 'Q3 8:45',
    odds: { home: 1.95, away: 1.85 },
    live: true,
  },
  {
    id: '3',
    sport: 'tennis',
    league: 'ATP Finals',
    homeTeam: 'Djokovic',
    awayTeam: 'Alcaraz',
    homeScore: 2,
    awayScore: 1,
    time: 'Set 3',
    odds: { home: 1.45, away: 2.75 },
    live: true,
  },
];

const upcomingMatches = [
  {
    id: '4',
    sport: 'football',
    league: 'La Liga',
    homeTeam: 'Real Madrid',
    awayTeam: 'Barcelona',
    time: '2 hours',
    odds: { home: 2.3, draw: 3.1, away: 2.9 },
    live: false,
  },
  {
    id: '5',
    sport: 'basketball',
    league: 'NBA',
    homeTeam: 'Celtics',
    awayTeam: 'Heat',
    time: '4 hours',
    odds: { home: 1.75, away: 2.05 },
    live: false,
  },
];

export default function SportsPage() {
  const [selectedSport, setSelectedSport] = useState<string>('all');
  const [betSlipOpen, setBetSlipOpen] = useState(false);
  const [betSlipItems, setBetSlipItems] = useState<any[]>([]);

  const addToBetSlip = (match: any, betType: string, odds: number) => {
    const bet = {
      matchId: match.id,
      homeTeam: match.homeTeam,
      awayTeam: match.awayTeam,
      betType,
      odds,
      stake: 0,
    };

    setBetSlipItems((prev) => [...prev, bet]);
    setBetSlipOpen(true);
  };

  const filteredLive = selectedSport === 'all'
    ? liveMatches
    : liveMatches.filter((m) => m.sport === selectedSport);

  const filteredUpcoming = selectedSport === 'all'
    ? upcomingMatches
    : upcomingMatches.filter((m) => m.sport === selectedSport);

  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-white mb-2">Sports Betting</h1>
          <p className="text-gray-400">Live betting with competitive odds</p>
        </div>

        {/* Sports Navigation */}
        <div className="mb-8 flex gap-3 overflow-x-auto scrollbar-hide pb-2">
          <button
            onClick={() => setSelectedSport('all')}
            className={`flex flex-col items-center gap-2 px-6 py-4 rounded-lg font-medium whitespace-nowrap transition-colors ${
              selectedSport === 'all'
                ? 'bg-primary-500 text-white'
                : 'bg-white/5 text-gray-300 hover:bg-white/10'
            }`}
          >
            <span className="text-2xl">🏆</span>
            <div>
              <div className="font-semibold">All Sports</div>
              <div className="text-xs opacity-75">85 live</div>
            </div>
          </button>

          {sports.map((sport) => (
            <button
              key={sport.id}
              onClick={() => setSelectedSport(sport.id)}
              className={`flex flex-col items-center gap-2 px-6 py-4 rounded-lg font-medium whitespace-nowrap transition-colors ${
                selectedSport === sport.id
                  ? 'bg-primary-500 text-white'
                  : 'bg-white/5 text-gray-300 hover:bg-white/10'
              }`}
            >
              <span className="text-2xl">{sport.icon}</span>
              <div>
                <div className="font-semibold">{sport.name}</div>
                <div className="text-xs opacity-75">{sport.liveMatches} live</div>
              </div>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Content */}
          <div className="lg:col-span-2 space-y-6">
            {/* Live Matches */}
            <div>
              <div className="flex items-center gap-2 mb-4">
                <span className="w-3 h-3 bg-red-500 rounded-full animate-pulse"></span>
                <h2 className="text-2xl font-bold text-white">Live Now</h2>
              </div>

              <div className="space-y-3">
                {filteredLive.map((match) => (
                  <div
                    key={match.id}
                    className="bg-white/5 rounded-lg border border-white/10 p-4 hover:border-primary-500 transition-colors"
                  >
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex-1">
                        <div className="text-xs text-gray-400 mb-1">{match.league}</div>
                        <div className="flex items-center gap-4">
                          <div className="flex-1">
                            <div className="text-white font-medium">{match.homeTeam}</div>
                            <div className="text-white font-medium mt-1">{match.awayTeam}</div>
                          </div>
                          <div className="text-center">
                            <div className="text-2xl font-bold text-white">{match.homeScore}</div>
                            <div className="text-2xl font-bold text-white mt-1">{match.awayScore}</div>
                          </div>
                        </div>
                      </div>

                      <div className="ml-6 px-3 py-1 bg-red-500/20 text-red-400 rounded text-sm font-semibold">
                        {match.time}
                      </div>
                    </div>

                    {/* Odds */}
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        onClick={() => addToBetSlip(match, 'Home', match.odds.home)}
                        className="py-2 bg-white/10 hover:bg-primary-500 rounded text-white font-semibold transition-colors"
                      >
                        {match.odds.home}
                      </button>
                      {match.odds.draw && (
                        <button
                          onClick={() => addToBetSlip(match, 'Draw', match.odds.draw)}
                          className="py-2 bg-white/10 hover:bg-primary-500 rounded text-white font-semibold transition-colors"
                        >
                          {match.odds.draw}
                        </button>
                      )}
                      <button
                        onClick={() => addToBetSlip(match, 'Away', match.odds.away)}
                        className="py-2 bg-white/10 hover:bg-primary-500 rounded text-white font-semibold transition-colors"
                      >
                        {match.odds.away}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Upcoming Matches */}
            <div>
              <h2 className="text-2xl font-bold text-white mb-4">Upcoming</h2>

              <div className="space-y-3">
                {filteredUpcoming.map((match) => (
                  <div
                    key={match.id}
                    className="bg-white/5 rounded-lg border border-white/10 p-4 hover:border-primary-500 transition-colors"
                  >
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex-1">
                        <div className="text-xs text-gray-400 mb-1">{match.league}</div>
                        <div className="text-white font-medium">{match.homeTeam} vs {match.awayTeam}</div>
                      </div>

                      <div className="ml-6 px-3 py-1 bg-blue-500/20 text-blue-400 rounded text-sm font-semibold">
                        {match.time}
                      </div>
                    </div>

                    {/* Odds */}
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        onClick={() => addToBetSlip(match, 'Home', match.odds.home)}
                        className="py-2 bg-white/10 hover:bg-primary-500 rounded text-white font-semibold transition-colors"
                      >
                        {match.odds.home}
                      </button>
                      {match.odds.draw && (
                        <button
                          onClick={() => addToBetSlip(match, 'Draw', match.odds.draw)}
                          className="py-2 bg-white/10 hover:bg-primary-500 rounded text-white font-semibold transition-colors"
                        >
                          {match.odds.draw}
                        </button>
                      )}
                      <button
                        onClick={() => addToBetSlip(match, 'Away', match.odds.away)}
                        className="py-2 bg-white/10 hover:bg-primary-500 rounded text-white font-semibold transition-colors"
                      >
                        {match.odds.away}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Bet Slip Sidebar */}
          <div className="lg:col-span-1">
            <div className="sticky top-4 bg-white/5 rounded-lg border border-white/10 p-4">
              <h3 className="text-xl font-bold text-white mb-4">
                Bet Slip {betSlipItems.length > 0 && `(${betSlipItems.length})`}
              </h3>

              {betSlipItems.length === 0 ? (
                <div className="text-center py-8 text-gray-400">
                  <div className="text-4xl mb-2">📋</div>
                  <p>Click on odds to add bets</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {betSlipItems.map((bet, index) => (
                    <div key={index} className="p-3 bg-white/5 rounded-lg">
                      <div className="flex justify-between items-start mb-2">
                        <div className="flex-1">
                          <div className="text-sm text-gray-400">{bet.homeTeam} vs {bet.awayTeam}</div>
                          <div className="text-white font-medium">{bet.betType}</div>
                        </div>
                        <div className="text-primary-400 font-bold">{bet.odds}</div>
                      </div>
                      <input
                        type="number"
                        placeholder="Stake"
                        className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded text-white"
                      />
                    </div>
                  ))}

                  <div className="pt-3 border-t border-white/10">
                    <div className="flex justify-between text-sm mb-2">
                      <span className="text-gray-400">Total Stake:</span>
                      <span className="text-white">$0.00</span>
                    </div>
                    <div className="flex justify-between text-sm mb-4">
                      <span className="text-gray-400">Potential Win:</span>
                      <span className="text-green-400 font-bold">$0.00</span>
                    </div>
                    <button className="w-full py-3 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-lg transition-colors">
                      Place Bet
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}

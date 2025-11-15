'use client';

import { useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';

const betHistory = [
  { id: '1', sport: 'Football', event: 'Man United vs Liverpool', betType: 'Away Win', odds: 2.1, stake: 25.00, status: 'won', payout: 52.50, date: '2025-11-15T14:30:00Z' },
  { id: '2', sport: 'Basketball', event: 'Lakers vs Warriors', betType: 'Home Win', odds: 1.95, stake: 50.00, status: 'lost', payout: 0, date: '2025-11-15T13:00:00Z' },
  { id: '3', sport: 'Tennis', event: 'Djokovic vs Alcaraz', betType: 'Djokovic to Win', odds: 1.45, stake: 100.00, status: 'won', payout: 145.00, date: '2025-11-15T10:30:00Z' },
  { id: '4', sport: 'Football', event: 'Real Madrid vs Barcelona', betType: 'Draw', odds: 3.1, stake: 30.00, status: 'pending', payout: 0, date: '2025-11-15T18:00:00Z' },
  { id: '5', sport: 'E-Sports', event: 'Team A vs Team B', betType: 'Team A Win', odds: 2.3, stake: 40.00, status: 'won', payout: 92.00, date: '2025-11-14T20:15:00Z' },
];

export default function BetHistoryPage() {
  const [filter, setFilter] = useState<string>('all');
  const [sportFilter, setSportFilter] = useState<string>('all');

  const filteredBets = betHistory.filter((bet) => {
    const statusMatch = filter === 'all' || bet.status === filter;
    const sportMatch = sportFilter === 'all' || bet.sport === sportFilter;
    return statusMatch && sportMatch;
  });

  const stats = {
    totalBets: betHistory.length,
    wonBets: betHistory.filter((b) => b.status === 'won').length,
    lostBets: betHistory.filter((b) => b.status === 'lost').length,
    pendingBets: betHistory.filter((b) => b.status === 'pending').length,
    totalStaked: betHistory.reduce((sum, b) => sum + b.stake, 0),
    totalPayout: betHistory.reduce((sum, b) => sum + b.payout, 0),
  };

  const exportCSV = () => {
    const headers = ['Date', 'Sport', 'Event', 'Bet Type', 'Odds', 'Stake', 'Status', 'Payout', 'Net P&L'];
    const rows = betHistory.map((bet) => [
      new Date(bet.date).toLocaleString(),
      bet.sport,
      bet.event,
      bet.betType,
      bet.odds,
      bet.stake.toFixed(2),
      bet.status,
      bet.payout.toFixed(2),
      (bet.payout - bet.stake).toFixed(2),
    ]);

    const csv = [headers, ...rows].map((row) => row.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bet-history-${Date.now()}.csv`;
    a.click();
  };

  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-4xl font-bold text-white mb-2">Bet History</h1>
            <p className="text-gray-400">View all your sports bets and results</p>
          </div>
          <button
            onClick={exportCSV}
            className="px-6 py-3 bg-green-600 hover:bg-green-700 text-white rounded-lg font-semibold transition-colors flex items-center gap-2"
          >
            <span>📥</span>
            Export CSV
          </button>
        </div>

        {/* Statistics */}
        <div className="grid grid-cols-2 md:grid-cols-6 gap-4 mb-8">
          <StatCard label="Total Bets" value={stats.totalBets.toString()} />
          <StatCard label="Won" value={stats.wonBets.toString()} color="green" />
          <StatCard label="Lost" value={stats.lostBets.toString()} color="red" />
          <StatCard label="Pending" value={stats.pendingBets.toString()} color="yellow" />
          <StatCard label="Total Staked" value={`$${stats.totalStaked.toFixed(2)}`} />
          <StatCard
            label="Net P&L"
            value={`$${(stats.totalPayout - stats.totalStaked).toFixed(2)}`}
            color={stats.totalPayout > stats.totalStaked ? 'green' : 'red'}
          />
        </div>

        {/* Filters */}
        <div className="mb-6 flex flex-wrap gap-4">
          <div className="flex gap-2">
            <button
              onClick={() => setFilter('all')}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                filter === 'all' ? 'bg-primary-500 text-white' : 'bg-white/5 text-gray-300 hover:bg-white/10'
              }`}
            >
              All
            </button>
            <button
              onClick={() => setFilter('won')}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                filter === 'won' ? 'bg-green-600 text-white' : 'bg-white/5 text-gray-300 hover:bg-white/10'
              }`}
            >
              Won
            </button>
            <button
              onClick={() => setFilter('lost')}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                filter === 'lost' ? 'bg-red-600 text-white' : 'bg-white/5 text-gray-300 hover:bg-white/10'
              }`}
            >
              Lost
            </button>
            <button
              onClick={() => setFilter('pending')}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                filter === 'pending' ? 'bg-yellow-600 text-white' : 'bg-white/5 text-gray-300 hover:bg-white/10'
              }`}
            >
              Pending
            </button>
          </div>

          <select
            value={sportFilter}
            onChange={(e) => setSportFilter(e.target.value)}
            className="px-4 py-2 bg-white/5 border border-white/10 rounded-lg text-white"
          >
            <option value="all" className="bg-primary-900">All Sports</option>
            <option value="Football" className="bg-primary-900">Football</option>
            <option value="Basketball" className="bg-primary-900">Basketball</option>
            <option value="Tennis" className="bg-primary-900">Tennis</option>
            <option value="E-Sports" className="bg-primary-900">E-Sports</option>
          </select>
        </div>

        {/* Bet Table */}
        <div className="bg-white/5 rounded-lg border border-white/10 overflow-hidden">
          <table className="w-full">
            <thead className="bg-white/5">
              <tr>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Date & Time</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Sport / Event</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Bet Type</th>
                <th className="px-6 py-3 text-right text-sm font-semibold text-gray-300">Odds</th>
                <th className="px-6 py-3 text-right text-sm font-semibold text-gray-300">Stake</th>
                <th className="px-6 py-3 text-center text-sm font-semibold text-gray-300">Status</th>
                <th className="px-6 py-3 text-right text-sm font-semibold text-gray-300">Payout</th>
                <th className="px-6 py-3 text-right text-sm font-semibold text-gray-300">Net P&L</th>
              </tr>
            </thead>
            <tbody>
              {filteredBets.map((bet) => {
                const net = bet.payout - bet.stake;
                return (
                  <tr key={bet.id} className="border-t border-white/10 hover:bg-white/5 transition-colors">
                    <td className="px-6 py-4 text-white">
                      <div className="text-sm">{new Date(bet.date).toLocaleDateString()}</div>
                      <div className="text-xs text-gray-400">{new Date(bet.date).toLocaleTimeString()}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-white font-medium">{bet.event}</div>
                      <div className="text-sm text-gray-400">{bet.sport}</div>
                    </td>
                    <td className="px-6 py-4 text-white">{bet.betType}</td>
                    <td className="px-6 py-4 text-right text-white font-semibold">{bet.odds}</td>
                    <td className="px-6 py-4 text-right text-white">${bet.stake.toFixed(2)}</td>
                    <td className="px-6 py-4 text-center">
                      <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                        bet.status === 'won' ? 'bg-green-500/20 text-green-400' :
                        bet.status === 'lost' ? 'bg-red-500/20 text-red-400' :
                        'bg-yellow-500/20 text-yellow-400'
                      }`}>
                        {bet.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right text-white">${bet.payout.toFixed(2)}</td>
                    <td className={`px-6 py-4 text-right font-bold ${
                      bet.status === 'pending' ? 'text-gray-400' :
                      net >= 0 ? 'text-green-400' : 'text-red-400'
                    }`}>
                      {bet.status === 'pending' ? '-' : `${net >= 0 ? '+' : ''}$${net.toFixed(2)}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="mt-6 flex justify-center">
          <div className="flex gap-2">
            <button className="px-4 py-2 bg-white/5 hover:bg-white/10 text-white rounded-lg transition-colors">
              Previous
            </button>
            <button className="px-4 py-2 bg-primary-500 text-white rounded-lg">1</button>
            <button className="px-4 py-2 bg-white/5 hover:bg-white/10 text-white rounded-lg transition-colors">
              Next
            </button>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}

function StatCard({ label, value, color }: { label: string; value: string; color?: 'green' | 'red' | 'yellow' }) {
  return (
    <div className="bg-white/5 rounded-lg border border-white/10 p-4">
      <div className="text-sm text-gray-400 mb-1">{label}</div>
      <div className={`text-2xl font-bold ${
        color === 'green' ? 'text-green-400' :
        color === 'red' ? 'text-red-400' :
        color === 'yellow' ? 'text-yellow-400' :
        'text-white'
      }`}>
        {value}
      </div>
    </div>
  );
}

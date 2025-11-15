'use client';

import { useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';

const gameHistory = [
  { id: '1', game: 'Mega Fortune', provider: 'NetEnt', date: '2025-11-15T14:30:00Z', duration: 45, bets: 120, totalWagered: 250.00, totalWon: 325.50, result: 'win' },
  { id: '2', game: 'Book of Dead', provider: "Play'n GO", date: '2025-11-15T13:15:00Z', duration: 30, bets: 85, totalWagered: 170.00, totalWon: 145.25, result: 'loss' },
  { id: '3', game: 'Starburst', provider: 'NetEnt', date: '2025-11-15T11:00:00Z', duration: 25, bets: 100, totalWagered: 200.00, totalWon: 210.00, result: 'win' },
  { id: '4', game: 'Gonzo\'s Quest', provider: 'NetEnt', date: '2025-11-14T18:45:00Z', duration: 60, bets: 150, totalWagered: 300.00, totalWon: 280.75, result: 'loss' },
  { id: '5', game: 'Dead or Alive 2', provider: 'NetEnt', date: '2025-11-14T15:20:00Z', duration: 40, bets: 95, totalWagered: 190.00, totalWon: 425.00, result: 'win' },
];

export default function GameHistoryPage() {
  const [filter, setFilter] = useState<string>('all');
  const [dateRange, setDateRange] = useState<string>('week');

  const filteredHistory = filter === 'all'
    ? gameHistory
    : gameHistory.filter((session) => session.result === filter);

  const stats = {
    totalSessions: gameHistory.length,
    totalBets: gameHistory.reduce((sum, s) => sum + s.bets, 0),
    totalWagered: gameHistory.reduce((sum, s) => sum + s.totalWagered, 0),
    totalWon: gameHistory.reduce((sum, s) => sum + s.totalWon, 0),
    biggestWin: Math.max(...gameHistory.map((s) => s.totalWon - s.totalWagered)),
    totalTime: gameHistory.reduce((sum, s) => sum + s.duration, 0),
  };

  const exportCSV = () => {
    const headers = ['Date', 'Game', 'Provider', 'Duration (min)', 'Bets', 'Wagered', 'Won', 'Net'];
    const rows = gameHistory.map((session) => [
      new Date(session.date).toLocaleString(),
      session.game,
      session.provider,
      session.duration,
      session.bets,
      session.totalWagered.toFixed(2),
      session.totalWon.toFixed(2),
      (session.totalWon - session.totalWagered).toFixed(2),
    ]);

    const csv = [headers, ...rows].map((row) => row.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `game-history-${Date.now()}.csv`;
    a.click();
  };

  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-4xl font-bold text-white mb-2">Game History</h1>
            <p className="text-gray-400">View your gaming sessions and statistics</p>
          </div>
          <button
            onClick={exportCSV}
            className="px-6 py-3 bg-green-600 hover:bg-green-700 text-white rounded-lg font-semibold transition-colors flex items-center gap-2"
          >
            <span>📥</span>
            Export CSV
          </button>
        </div>

        {/* Statistics Cards */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-8">
          <StatCard label="Sessions" value={stats.totalSessions.toString()} />
          <StatCard label="Total Bets" value={stats.totalBets.toString()} />
          <StatCard label="Wagered" value={`$${stats.totalWagered.toFixed(2)}`} />
          <StatCard label="Won" value={`$${stats.totalWon.toFixed(2)}`} color={stats.totalWon > stats.totalWagered ? 'green' : 'red'} />
          <StatCard label="Net P&L" value={`$${(stats.totalWon - stats.totalWagered).toFixed(2)}`} color={stats.totalWon > stats.totalWagered ? 'green' : 'red'} />
          <StatCard label="Play Time" value={`${Math.floor(stats.totalTime / 60)}h ${stats.totalTime % 60}m`} />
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
              onClick={() => setFilter('win')}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                filter === 'win' ? 'bg-green-600 text-white' : 'bg-white/5 text-gray-300 hover:bg-white/10'
              }`}
            >
              Wins
            </button>
            <button
              onClick={() => setFilter('loss')}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                filter === 'loss' ? 'bg-red-600 text-white' : 'bg-white/5 text-gray-300 hover:bg-white/10'
              }`}
            >
              Losses
            </button>
          </div>

          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
            className="px-4 py-2 bg-white/5 border border-white/10 rounded-lg text-white"
          >
            <option value="today" className="bg-primary-900">Today</option>
            <option value="week" className="bg-primary-900">This Week</option>
            <option value="month" className="bg-primary-900">This Month</option>
            <option value="all" className="bg-primary-900">All Time</option>
          </select>
        </div>

        {/* History Table */}
        <div className="bg-white/5 rounded-lg border border-white/10 overflow-hidden">
          <table className="w-full">
            <thead className="bg-white/5">
              <tr>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Date & Time</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Game</th>
                <th className="px-6 py-3 text-right text-sm font-semibold text-gray-300">Duration</th>
                <th className="px-6 py-3 text-right text-sm font-semibold text-gray-300">Bets</th>
                <th className="px-6 py-3 text-right text-sm font-semibold text-gray-300">Wagered</th>
                <th className="px-6 py-3 text-right text-sm font-semibold text-gray-300">Won</th>
                <th className="px-6 py-3 text-right text-sm font-semibold text-gray-300">Net P&L</th>
                <th className="px-6 py-3 text-center text-sm font-semibold text-gray-300">Result</th>
              </tr>
            </thead>
            <tbody>
              {filteredHistory.map((session) => {
                const net = session.totalWon - session.totalWagered;
                return (
                  <tr key={session.id} className="border-t border-white/10 hover:bg-white/5 transition-colors">
                    <td className="px-6 py-4 text-white">
                      <div className="text-sm">{new Date(session.date).toLocaleDateString()}</div>
                      <div className="text-xs text-gray-400">{new Date(session.date).toLocaleTimeString()}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-white font-medium">{session.game}</div>
                      <div className="text-sm text-gray-400">{session.provider}</div>
                    </td>
                    <td className="px-6 py-4 text-right text-white">{session.duration} min</td>
                    <td className="px-6 py-4 text-right text-white">{session.bets}</td>
                    <td className="px-6 py-4 text-right text-white">${session.totalWagered.toFixed(2)}</td>
                    <td className="px-6 py-4 text-right text-white">${session.totalWon.toFixed(2)}</td>
                    <td className={`px-6 py-4 text-right font-bold ${net >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                      {net >= 0 ? '+' : ''}${net.toFixed(2)}
                    </td>
                    <td className="px-6 py-4 text-center">
                      <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                        session.result === 'win' ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'
                      }`}>
                        {session.result}
                      </span>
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
            <button className="px-4 py-2 bg-white/5 hover:bg-white/10 text-white rounded-lg transition-colors">2</button>
            <button className="px-4 py-2 bg-white/5 hover:bg-white/10 text-white rounded-lg transition-colors">3</button>
            <button className="px-4 py-2 bg-white/5 hover:bg-white/10 text-white rounded-lg transition-colors">
              Next
            </button>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}

function StatCard({ label, value, color }: { label: string; value: string; color?: 'green' | 'red' }) {
  return (
    <div className="bg-white/5 rounded-lg border border-white/10 p-4">
      <div className="text-sm text-gray-400 mb-1">{label}</div>
      <div className={`text-2xl font-bold ${
        color === 'green' ? 'text-green-400' : color === 'red' ? 'text-red-400' : 'text-white'
      }`}>
        {value}
      </div>
    </div>
  );
}

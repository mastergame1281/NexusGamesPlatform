'use client';

import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Card, Title, BarChart, DonutChart, AreaChart } from '@tremor/react';

const playerGrowthData = [
  { month: 'Jan', newPlayers: 245, returning: 189 },
  { month: 'Feb', newPlayers: 312, returning: 234 },
  { month: 'Mar', newPlayers: 398, returning: 289 },
  { month: 'Apr', newPlayers: 445, returning: 356 },
  { month: 'May', newPlayers: 523, returning: 412 },
  { month: 'Jun', newPlayers: 589, returning: 478 },
];

const playerSegments = [
  { name: 'High Value', value: 234, color: 'indigo' },
  { name: 'Regular', value: 856, color: 'cyan' },
  { name: 'Casual', value: 1203, color: 'amber' },
  { name: 'At Risk', value: 145, color: 'rose' },
];

const retentionData = [
  { day: 'Day 1', retention: 100 },
  { day: 'Day 3', retention: 68 },
  { day: 'Day 7', retention: 45 },
  { day: 'Day 14', retention: 32 },
  { day: 'Day 30', retention: 23 },
  { day: 'Day 60', retention: 18 },
  { day: 'Day 90', retention: 15 },
];

export default function PlayerInsightsPage() {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Player Insights</h1>
          <p className="text-muted-foreground">
            Deep analytics on player behavior and engagement
          </p>
        </div>

        {/* Key Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <MetricCard
            title="Total Players"
            value="12,438"
            change="+18.2%"
            trend="up"
          />
          <MetricCard
            title="Active This Month"
            value="3,245"
            change="+12.5%"
            trend="up"
          />
          <MetricCard
            title="Avg LTV"
            value="$456"
            change="+8.3%"
            trend="up"
          />
          <MetricCard
            title="Churn Rate"
            value="3.2%"
            change="-0.8%"
            trend="down"
          />
        </div>

        {/* Charts Row 1 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Player Growth */}
          <Card>
            <Title>Player Growth</Title>
            <AreaChart
              className="h-72 mt-4"
              data={playerGrowthData}
              index="month"
              categories={['newPlayers', 'returning']}
              colors={['indigo', 'cyan']}
              valueFormatter={(value) => value.toString()}
              yAxisWidth={40}
            />
          </Card>

          {/* Player Segments */}
          <Card>
            <Title>Player Segments</Title>
            <DonutChart
              className="h-72 mt-4"
              data={playerSegments}
              category="value"
              index="name"
              valueFormatter={(value) => value.toString()}
              colors={['indigo', 'cyan', 'amber', 'rose']}
            />
          </Card>
        </div>

        {/* Charts Row 2 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Retention Curve */}
          <Card>
            <Title>Retention Curve</Title>
            <BarChart
              className="h-72 mt-4"
              data={retentionData}
              index="day"
              categories={['retention']}
              colors={['indigo']}
              valueFormatter={(value) => `${value}%`}
              yAxisWidth={40}
            />
          </Card>

          {/* Top Players */}
          <div className="bg-card border border-border rounded-lg p-6">
            <h2 className="text-xl font-semibold mb-4">Top Players</h2>
            <div className="space-y-3">
              {[
                { name: 'Player#1234', ltv: '$12,450', activity: 98 },
                { name: 'Player#5678', ltv: '$9,890', activity: 95 },
                { name: 'Player#9012', ltv: '$8,234', activity: 92 },
                { name: 'Player#3456', ltv: '$7,650', activity: 89 },
                { name: 'Player#7890', ltv: '$6,890', activity: 87 },
              ].map((player, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between p-3 bg-muted rounded-lg"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-primary rounded-full flex items-center justify-center text-primary-foreground font-semibold">
                      {i + 1}
                    </div>
                    <div>
                      <div className="font-medium">{player.name}</div>
                      <div className="text-sm text-muted-foreground">
                        LTV: {player.ltv}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm text-muted-foreground">
                      Activity
                    </div>
                    <div className="font-semibold text-success">
                      {player.activity}%
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Player Table */}
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <div className="p-6 border-b border-border">
            <h2 className="text-xl font-semibold">Recent Activity</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-muted">
                <tr>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Player ID
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Segment
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Total Deposits
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Total Bets
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    LTV
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Last Active
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Risk Score
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {[
                  {
                    id: 'PLR-1234',
                    segment: 'High Value',
                    deposits: '$5,430',
                    bets: '1,234',
                    ltv: '$12,450',
                    lastActive: '2 hours ago',
                    risk: 12,
                  },
                  {
                    id: 'PLR-5678',
                    segment: 'Regular',
                    deposits: '$2,340',
                    bets: '856',
                    ltv: '$4,890',
                    lastActive: '5 hours ago',
                    risk: 8,
                  },
                  {
                    id: 'PLR-9012',
                    segment: 'Casual',
                    deposits: '$890',
                    bets: '234',
                    ltv: '$1,234',
                    lastActive: '1 day ago',
                    risk: 5,
                  },
                ].map((player) => (
                  <tr key={player.id} className="hover:bg-accent">
                    <td className="px-6 py-4 font-medium">{player.id}</td>
                    <td className="px-6 py-4">
                      <span className="px-2 py-1 bg-muted rounded text-sm">
                        {player.segment}
                      </span>
                    </td>
                    <td className="px-6 py-4">{player.deposits}</td>
                    <td className="px-6 py-4">{player.bets}</td>
                    <td className="px-6 py-4 font-semibold">{player.ltv}</td>
                    <td className="px-6 py-4 text-muted-foreground">
                      {player.lastActive}
                    </td>
                    <td className="px-6 py-4">
                      <RiskBadge score={player.risk} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

function MetricCard({
  title,
  value,
  change,
  trend,
}: {
  title: string;
  value: string;
  change: string;
  trend: 'up' | 'down';
}) {
  return (
    <div className="bg-card border border-border rounded-lg p-6">
      <p className="text-sm text-muted-foreground mb-1">{title}</p>
      <p className="text-3xl font-bold mb-2">{value}</p>
      <p
        className={`text-sm ${
          trend === 'up' ? 'text-success' : 'text-error'
        }`}
      >
        {change}
      </p>
    </div>
  );
}

function RiskBadge({ score }: { score: number }) {
  const getColor = () => {
    if (score < 20) return 'bg-success/10 text-success';
    if (score < 50) return 'bg-warning/10 text-warning';
    return 'bg-error/10 text-error';
  };

  return (
    <span className={`px-2 py-1 rounded text-sm ${getColor()}`}>
      {score}/100
    </span>
  );
}

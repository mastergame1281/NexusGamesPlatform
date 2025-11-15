'use client';

import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Card, Title, BarChart, LineChart, DonutChart } from '@tremor/react';

const revenueData = [
  { date: 'Jan 1', revenue: 45000, deposits: 52000, withdrawals: 7000 },
  { date: 'Jan 2', revenue: 52000, deposits: 61000, withdrawals: 9000 },
  { date: 'Jan 3', revenue: 48000, deposits: 56000, withdrawals: 8000 },
  { date: 'Jan 4', revenue: 61000, deposits: 72000, withdrawals: 11000 },
  { date: 'Jan 5', revenue: 55000, deposits: 64000, withdrawals: 9000 },
  { date: 'Jan 6', revenue: 67000, deposits: 78000, withdrawals: 11000 },
  { date: 'Jan 7', revenue: 58000, deposits: 68000, withdrawals: 10000 },
];

const productRevenue = [
  { name: 'Slots', value: 145000, percentage: 45 },
  { name: 'Live Casino', value: 98000, percentage: 30 },
  { name: 'Table Games', value: 52000, percentage: 16 },
  { name: 'Sports Betting', value: 29000, percentage: 9 },
];

const paymentMethods = [
  { method: 'Credit Card', amount: '$234K', transactions: 1245 },
  { method: 'E-Wallets', amount: '$189K', transactions: 2340 },
  { method: 'Bank Transfer', amount: '$145K', transactions: 567 },
  { method: 'Crypto', amount: '$89K', transactions: 234 },
];

export default function RevenuePage() {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold">Revenue Tracking</h1>
            <p className="text-muted-foreground">
              Monitor financial performance and trends
            </p>
          </div>
          <div className="flex gap-2">
            <button className="px-4 py-2 border border-border rounded-lg hover:bg-accent">
              Export Report
            </button>
            <select className="px-4 py-2 border border-border rounded-lg bg-background">
              <option>Last 7 days</option>
              <option>Last 30 days</option>
              <option>Last 90 days</option>
              <option>This year</option>
            </select>
          </div>
        </div>

        {/* Revenue Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <MetricCard
            title="Total Revenue"
            value="$324,580"
            change="+23.1%"
            subtext="vs last period"
          />
          <MetricCard
            title="Net Gaming Revenue"
            value="$287,340"
            change="+18.5%"
            subtext="after bonuses"
          />
          <MetricCard
            title="Avg Transaction"
            value="$145"
            change="+5.2%"
            subtext="per player"
          />
          <MetricCard
            title="Profit Margin"
            value="34.2%"
            change="+2.1%"
            subtext="gross margin"
          />
        </div>

        {/* Revenue Trend */}
        <Card>
          <Title>Revenue Trend</Title>
          <LineChart
            className="h-80 mt-4"
            data={revenueData}
            index="date"
            categories={['revenue', 'deposits', 'withdrawals']}
            colors={['indigo', 'emerald', 'rose']}
            valueFormatter={(value) => `$${(value / 1000).toFixed(0)}K`}
            yAxisWidth={60}
          />
        </Card>

        {/* Product Revenue & Payment Methods */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Revenue by Product */}
          <Card>
            <Title>Revenue by Product</Title>
            <DonutChart
              className="h-72 mt-4"
              data={productRevenue}
              category="value"
              index="name"
              valueFormatter={(value) => `$${(value / 1000).toFixed(0)}K`}
              colors={['indigo', 'cyan', 'amber', 'rose']}
            />
            <div className="mt-4 space-y-2">
              {productRevenue.map((product) => (
                <div
                  key={product.name}
                  className="flex justify-between items-center p-2 bg-muted rounded"
                >
                  <span className="text-sm">{product.name}</span>
                  <div className="text-right">
                    <div className="font-semibold">
                      ${(product.value / 1000).toFixed(0)}K
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {product.percentage}%
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Payment Methods */}
          <div className="bg-card border border-border rounded-lg p-6">
            <h2 className="text-xl font-semibold mb-4">Payment Methods</h2>
            <div className="space-y-3">
              {paymentMethods.map((method) => (
                <div
                  key={method.method}
                  className="p-4 bg-muted rounded-lg"
                >
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <div className="font-semibold">{method.method}</div>
                      <div className="text-sm text-muted-foreground">
                        {method.transactions.toLocaleString()} transactions
                      </div>
                    </div>
                    <div className="text-xl font-bold">{method.amount}</div>
                  </div>
                  <div className="w-full bg-background rounded-full h-2">
                    <div
                      className="bg-primary h-2 rounded-full"
                      style={{
                        width: `${
                          (parseInt(method.amount.replace(/\D/g, '')) /
                            657) *
                          100
                        }%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Top Games by Revenue */}
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <div className="p-6 border-b border-border">
            <h2 className="text-xl font-semibold">Top Games by Revenue</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-muted">
                <tr>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Rank
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Game
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Provider
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Total Bets
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Total Wins
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Revenue
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    RTP
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Margin
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {[
                  {
                    rank: 1,
                    game: 'Starburst',
                    provider: 'NetEnt',
                    bets: '$145K',
                    wins: '$139K',
                    revenue: '$6.2K',
                    rtp: 95.8,
                    margin: 4.2,
                  },
                  {
                    rank: 2,
                    game: 'Book of Dead',
                    provider: "Play'n GO",
                    bets: '$128K',
                    wins: '$119K',
                    revenue: '$9.1K',
                    rtp: 93.1,
                    margin: 6.9,
                  },
                  {
                    rank: 3,
                    game: 'Lightning Roulette',
                    provider: 'Evolution',
                    bets: '$234K',
                    wins: '$228K',
                    revenue: '$6.8K',
                    rtp: 97.1,
                    margin: 2.9,
                  },
                  {
                    rank: 4,
                    game: 'Gonzo\'s Quest',
                    provider: 'NetEnt',
                    bets: '$98K',
                    wins: '$92K',
                    revenue: '$5.9K',
                    rtp: 94.2,
                    margin: 5.8,
                  },
                ].map((game) => (
                  <tr key={game.rank} className="hover:bg-accent">
                    <td className="px-6 py-4">
                      <div className="w-8 h-8 bg-primary rounded-full flex items-center justify-center text-primary-foreground font-semibold">
                        {game.rank}
                      </div>
                    </td>
                    <td className="px-6 py-4 font-medium">{game.game}</td>
                    <td className="px-6 py-4 text-muted-foreground">
                      {game.provider}
                    </td>
                    <td className="px-6 py-4">{game.bets}</td>
                    <td className="px-6 py-4">{game.wins}</td>
                    <td className="px-6 py-4 font-semibold text-success">
                      {game.revenue}
                    </td>
                    <td className="px-6 py-4">{game.rtp}%</td>
                    <td className="px-6 py-4">
                      <span className="px-2 py-1 bg-success/10 text-success rounded text-sm">
                        {game.margin}%
                      </span>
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
  subtext,
}: {
  title: string;
  value: string;
  change: string;
  subtext: string;
}) {
  return (
    <div className="bg-card border border-border rounded-lg p-6">
      <p className="text-sm text-muted-foreground mb-1">{title}</p>
      <p className="text-3xl font-bold mb-1">{value}</p>
      <div className="flex items-center gap-2">
        <span className="text-sm text-success font-medium">{change}</span>
        <span className="text-xs text-muted-foreground">{subtext}</span>
      </div>
    </div>
  );
}

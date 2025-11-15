'use client';

import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { useWebSocket } from '@/hooks/useWebSocket';

export default function DashboardPage() {
  const { isConnected } = useWebSocket();

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold">Dashboard</h1>
              <p className="text-muted-foreground">
                Welcome to the NexusGames Operator Dashboard
              </p>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <div
                className={`w-2 h-2 rounded-full ${
                  isConnected ? 'bg-success' : 'bg-error'
                }`}
              />
              <span className="text-muted-foreground">
                {isConnected ? 'Connected' : 'Disconnected'}
              </span>
            </div>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <StatCard
            title="Total Revenue"
            value="$125,430"
            change="+12.5%"
            trend="up"
          />
          <StatCard
            title="Active Players"
            value="2,543"
            change="+8.2%"
            trend="up"
          />
          <StatCard
            title="Active Sessions"
            value="342"
            change="-3.1%"
            trend="down"
          />
          <StatCard
            title="Conversion Rate"
            value="3.24%"
            change="+0.4%"
            trend="up"
          />
        </div>

        {/* Quick Actions */}
        <div className="bg-card border border-border rounded-lg p-6">
          <h2 className="text-xl font-semibold mb-4">Quick Actions</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <QuickActionCard
              title="Create Campaign"
              description="Launch a new marketing campaign"
              href="/campaigns/promotions"
            />
            <QuickActionCard
              title="Manage Games"
              description="Configure game settings and availability"
              href="/content/games"
            />
            <QuickActionCard
              title="View Analytics"
              description="Deep dive into player metrics"
              href="/analytics/players"
            />
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

function StatCard({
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

function QuickActionCard({
  title,
  description,
  href,
}: {
  title: string;
  description: string;
  href: string;
}) {
  return (
    <a
      href={href}
      className="block p-4 border border-border rounded-lg hover:bg-accent transition-colors"
    >
      <h3 className="font-semibold mb-1">{title}</h3>
      <p className="text-sm text-muted-foreground">{description}</p>
    </a>
  );
}

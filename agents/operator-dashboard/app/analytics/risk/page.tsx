'use client';

import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Card, Title, BarChart, DonutChart, LineChart } from '@tremor/react';

interface RiskAlert {
  id: string;
  type: 'fraud' | 'bonus_abuse' | 'multi_account' | 'suspicious_pattern' | 'high_risk';
  severity: 'low' | 'medium' | 'high' | 'critical';
  playerId: string;
  description: string;
  timestamp: Date;
  status: 'new' | 'investigating' | 'resolved' | 'false_positive';
}

const mockAlerts: RiskAlert[] = [
  {
    id: '1',
    type: 'fraud',
    severity: 'critical',
    playerId: 'PLR-5678',
    description: 'Multiple failed payment attempts from different cards',
    timestamp: new Date('2025-01-15T14:30:00'),
    status: 'new',
  },
  {
    id: '2',
    type: 'bonus_abuse',
    severity: 'high',
    playerId: 'PLR-9012',
    description: 'Unusual wagering pattern on bonus funds',
    timestamp: new Date('2025-01-15T13:15:00'),
    status: 'investigating',
  },
  {
    id: '3',
    type: 'multi_account',
    severity: 'medium',
    playerId: 'PLR-3456',
    description: 'Same device fingerprint as PLR-7890',
    timestamp: new Date('2025-01-15T11:45:00'),
    status: 'new',
  },
];

const riskScoreData = [
  { day: 'Mon', low: 234, medium: 45, high: 12 },
  { day: 'Tue', low: 189, medium: 56, high: 8 },
  { day: 'Wed', low: 267, medium: 38, high: 15 },
  { day: 'Thu', low: 245, medium: 42, high: 11 },
  { day: 'Fri', low: 298, medium: 67, high: 23 },
  { day: 'Sat', low: 312, medium: 78, high: 34 },
  { day: 'Sun', low: 278, medium: 54, high: 19 },
];

const fraudTypeData = [
  { name: 'Payment Fraud', value: 45 },
  { name: 'Bonus Abuse', value: 78 },
  { name: 'Multi-Accounting', value: 34 },
  { name: 'Bot Activity', value: 12 },
  { name: 'Collusion', value: 8 },
];

const riskTrendData = [
  { date: 'Jan 1', score: 23 },
  { date: 'Jan 2', score: 28 },
  { date: 'Jan 3', score: 25 },
  { date: 'Jan 4', score: 31 },
  { date: 'Jan 5', score: 27 },
  { date: 'Jan 6', score: 34 },
  { date: 'Jan 7', score: 29 },
];

export default function RiskManagementPage() {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold">Risk Management</h1>
            <p className="text-muted-foreground">
              Monitor fraud, abuse, and suspicious activities
            </p>
          </div>
          <button className="px-6 py-2 bg-primary text-primary-foreground rounded-lg hover:opacity-90">
            Export Report
          </button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <StatCard
            title="Active Alerts"
            value="34"
            severity="high"
            change="+12 today"
          />
          <StatCard
            title="Blocked Accounts"
            value="156"
            severity="critical"
            change="+8 this week"
          />
          <StatCard
            title="Under Review"
            value="89"
            severity="medium"
            change="+23 this week"
          />
          <StatCard
            title="Avg Risk Score"
            value="28/100"
            severity="low"
            change="-3 points"
          />
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <Title>Risk Score Distribution</Title>
            <BarChart
              className="h-72 mt-4"
              data={riskScoreData}
              index="day"
              categories={['low', 'medium', 'high']}
              colors={['emerald', 'amber', 'rose']}
              valueFormatter={(value) => value.toString()}
              yAxisWidth={40}
              stack={true}
            />
          </Card>

          <Card>
            <Title>Fraud Type Breakdown</Title>
            <DonutChart
              className="h-72 mt-4"
              data={fraudTypeData}
              category="value"
              index="name"
              valueFormatter={(value) => value.toString()}
              colors={['rose', 'orange', 'amber', 'yellow', 'lime']}
            />
          </Card>
        </div>

        {/* Risk Trend */}
        <Card>
          <Title>Average Risk Score Trend</Title>
          <LineChart
            className="h-64 mt-4"
            data={riskTrendData}
            index="date"
            categories={['score']}
            colors={['rose']}
            valueFormatter={(value) => `${value}/100`}
            yAxisWidth={50}
          />
        </Card>

        {/* Active Alerts */}
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <div className="p-6 border-b border-border">
            <h2 className="text-xl font-semibold">Active Risk Alerts</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-muted">
                <tr>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Alert
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Player
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Type
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Severity
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Time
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
                {mockAlerts.map((alert) => (
                  <tr key={alert.id} className="hover:bg-accent">
                    <td className="px-6 py-4">
                      <div className="font-medium">{alert.description}</div>
                    </td>
                    <td className="px-6 py-4">
                      <button className="text-primary hover:underline font-medium">
                        {alert.playerId}
                      </button>
                    </td>
                    <td className="px-6 py-4">
                      <TypeBadge type={alert.type} />
                    </td>
                    <td className="px-6 py-4">
                      <SeverityBadge severity={alert.severity} />
                    </td>
                    <td className="px-6 py-4 text-sm text-muted-foreground">
                      {alert.timestamp.toLocaleTimeString()}
                    </td>
                    <td className="px-6 py-4">
                      <StatusBadge status={alert.status} />
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex gap-2">
                        <button className="text-primary hover:underline text-sm">
                          Investigate
                        </button>
                        <button className="text-muted-foreground hover:underline text-sm">
                          Dismiss
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Risk Rules & High Risk Players */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Risk Rules */}
          <div className="bg-card border border-border rounded-lg p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-semibold">Risk Rules</h2>
              <button className="text-sm text-primary hover:underline">
                + Add Rule
              </button>
            </div>
            <div className="space-y-3">
              {[
                {
                  name: 'Multiple Failed Payments',
                  description: '> 3 failed payments in 24h',
                  severity: 'critical',
                  enabled: true,
                },
                {
                  name: 'Rapid Bonus Claiming',
                  description: '> 5 bonuses in 7 days',
                  severity: 'high',
                  enabled: true,
                },
                {
                  name: 'Device Fingerprint Match',
                  description: 'Same device as blocked user',
                  severity: 'high',
                  enabled: true,
                },
                {
                  name: 'Unusual Win Rate',
                  description: 'Win rate > 95% over 100 games',
                  severity: 'medium',
                  enabled: false,
                },
              ].map((rule, i) => (
                <div
                  key={i}
                  className="p-4 bg-muted rounded-lg flex justify-between items-start"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-medium">{rule.name}</span>
                      <SeverityBadge severity={rule.severity as any} />
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {rule.description}
                    </p>
                  </div>
                  <label className="flex items-center gap-2 ml-4">
                    <input
                      type="checkbox"
                      defaultChecked={rule.enabled}
                      className="rounded"
                    />
                    <span className="text-sm">Enabled</span>
                  </label>
                </div>
              ))}
            </div>
          </div>

          {/* High Risk Players */}
          <div className="bg-card border border-border rounded-lg p-6">
            <h2 className="text-xl font-semibold mb-4">High Risk Players</h2>
            <div className="space-y-3">
              {[
                {
                  id: 'PLR-5678',
                  riskScore: 92,
                  reasons: ['Multiple failed payments', 'Unusual location'],
                  lastActive: '2 hours ago',
                },
                {
                  id: 'PLR-9012',
                  riskScore: 87,
                  reasons: ['Bonus abuse pattern', 'High chargeback rate'],
                  lastActive: '5 hours ago',
                },
                {
                  id: 'PLR-3456',
                  riskScore: 78,
                  reasons: ['Device match', 'VPN usage'],
                  lastActive: '1 day ago',
                },
                {
                  id: 'PLR-7890',
                  riskScore: 71,
                  reasons: ['Unusual win rate', 'Large withdrawals'],
                  lastActive: '3 days ago',
                },
              ].map((player) => (
                <div
                  key={player.id}
                  className="p-4 bg-muted rounded-lg hover:bg-accent transition-colors cursor-pointer"
                >
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <button className="text-primary hover:underline font-medium">
                        {player.id}
                      </button>
                      <div className="text-xs text-muted-foreground">
                        Last active: {player.lastActive}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm text-muted-foreground mb-1">
                        Risk Score
                      </div>
                      <div className="text-xl font-bold text-error">
                        {player.riskScore}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {player.reasons.map((reason, i) => (
                      <span
                        key={i}
                        className="px-2 py-0.5 bg-error/10 text-error rounded text-xs"
                      >
                        {reason}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

function StatCard({
  title,
  value,
  severity,
  change,
}: {
  title: string;
  value: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  change: string;
}) {
  const colors = {
    low: 'text-success',
    medium: 'text-warning',
    high: 'text-error',
    critical: 'text-error',
  };

  return (
    <div className="bg-card border border-border rounded-lg p-6">
      <p className="text-sm text-muted-foreground mb-1">{title}</p>
      <p className={`text-3xl font-bold mb-2 ${colors[severity]}`}>{value}</p>
      <p className="text-sm text-muted-foreground">{change}</p>
    </div>
  );
}

function SeverityBadge({
  severity,
}: {
  severity: 'low' | 'medium' | 'high' | 'critical';
}) {
  const colors = {
    low: 'bg-success/10 text-success',
    medium: 'bg-warning/10 text-warning',
    high: 'bg-error/10 text-error',
    critical: 'bg-error/20 text-error font-bold',
  };

  return (
    <span
      className={`px-2 py-1 rounded text-xs uppercase font-medium ${colors[severity]}`}
    >
      {severity}
    </span>
  );
}

function TypeBadge({
  type,
}: {
  type: RiskAlert['type'];
}) {
  const colors = {
    fraud: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
    bonus_abuse:
      'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
    multi_account:
      'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400',
    suspicious_pattern:
      'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400',
    high_risk: 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400',
  };

  return (
    <span
      className={`px-2 py-1 rounded text-sm capitalize ${colors[type]}`}
    >
      {type.replace('_', ' ')}
    </span>
  );
}

function StatusBadge({ status }: { status: RiskAlert['status'] }) {
  const colors = {
    new: 'bg-info/10 text-info',
    investigating: 'bg-warning/10 text-warning',
    resolved: 'bg-success/10 text-success',
    false_positive: 'bg-muted text-muted-foreground',
  };

  return (
    <span className={`px-2 py-1 rounded text-sm capitalize ${colors[status]}`}>
      {status.replace('_', ' ')}
    </span>
  );
}

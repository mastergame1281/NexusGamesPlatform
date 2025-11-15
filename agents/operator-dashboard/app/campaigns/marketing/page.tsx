'use client';

import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { useState } from 'react';
import { MarketingCampaign, AutomationRule } from '@/types/marketing';
import { Card, Title, BarChart } from '@tremor/react';

const mockCampaigns: MarketingCampaign[] = [
  {
    id: '1',
    name: 'Welcome Email Series',
    type: 'email',
    status: 'active',
    trigger: 'signup',
    audience: 5000,
    sent: 4823,
    opened: 2894,
    clicked: 1205,
    converted: 345,
    createdAt: new Date('2025-01-01'),
  },
  {
    id: '2',
    name: 'Weekend SMS Promotion',
    type: 'sms',
    status: 'scheduled',
    trigger: 'manual',
    audience: 12000,
    sent: 0,
    opened: 0,
    clicked: 0,
    converted: 0,
    scheduledDate: new Date('2025-01-20'),
    createdAt: new Date('2025-01-10'),
  },
];

const mockRules: AutomationRule[] = [
  {
    id: '1',
    name: 'Re-engage Inactive Players',
    trigger: 'Player inactive for 7 days',
    conditions: ['No login in 7 days', 'Previous deposit > $50'],
    actions: ['Send email', 'Offer 20% bonus'],
    enabled: true,
    executionCount: 234,
  },
  {
    id: '2',
    name: 'High Roller VIP Upgrade',
    trigger: 'Total deposits > $5000',
    conditions: ['Lifetime deposits > $5000', 'Active in last 30 days'],
    actions: ['Upgrade to VIP', 'Assign account manager', 'Send welcome package'],
    enabled: true,
    executionCount: 12,
  },
];

const performanceData = [
  { day: 'Mon', sent: 1200, opened: 720, clicked: 240 },
  { day: 'Tue', sent: 1450, opened: 870, clicked: 305 },
  { day: 'Wed', sent: 1340, opened: 804, clicked: 268 },
  { day: 'Thu', sent: 1580, opened: 948, clicked: 332 },
  { day: 'Fri', sent: 1890, opened: 1134, clicked: 416 },
  { day: 'Sat', sent: 980, opened: 588, clicked: 196 },
  { day: 'Sun', sent: 850, opened: 510, clicked: 170 },
];

export default function MarketingAutomationPage() {
  const [campaigns] = useState<MarketingCampaign[]>(mockCampaigns);
  const [rules] = useState<AutomationRule[]>(mockRules);
  const [showCreateCampaign, setShowCreateCampaign] = useState(false);
  const [activeTab, setActiveTab] = useState<'campaigns' | 'automation' | 'templates'>('campaigns');

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold">Marketing Automation</h1>
            <p className="text-muted-foreground">
              Automate email, SMS, and push notifications
            </p>
          </div>
          <button
            onClick={() => setShowCreateCampaign(true)}
            className="px-6 py-2 bg-primary text-primary-foreground rounded-lg hover:opacity-90"
          >
            + Create Campaign
          </button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <StatCard title="Active Campaigns" value="23" change="+5" />
          <StatCard title="Total Sent" value="145K" change="+12%" />
          <StatCard title="Avg Open Rate" value="58.3%" change="+3.2%" />
          <StatCard title="Conversion Rate" value="7.2%" change="+1.1%" />
        </div>

        {/* Performance Chart */}
        <Card>
          <Title>Campaign Performance (Last 7 Days)</Title>
          <BarChart
            className="h-72 mt-4"
            data={performanceData}
            index="day"
            categories={['sent', 'opened', 'clicked']}
            colors={['slate', 'blue', 'emerald']}
            valueFormatter={(value) => value.toLocaleString()}
            yAxisWidth={50}
          />
        </Card>

        {/* Tabs */}
        <div className="border-b border-border">
          <div className="flex gap-6">
            <TabButton
              active={activeTab === 'campaigns'}
              onClick={() => setActiveTab('campaigns')}
            >
              Campaigns
            </TabButton>
            <TabButton
              active={activeTab === 'automation'}
              onClick={() => setActiveTab('automation')}
            >
              Automation Rules
            </TabButton>
            <TabButton
              active={activeTab === 'templates'}
              onClick={() => setActiveTab('templates')}
            >
              Templates
            </TabButton>
          </div>
        </div>

        {/* Tab Content */}
        {activeTab === 'campaigns' && (
          <div className="bg-card border border-border rounded-lg overflow-hidden">
            <table className="w-full">
              <thead className="bg-muted">
                <tr>
                  <th className="px-6 py-3 text-left text-sm font-semibold">Campaign</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">Type</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">Status</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">Audience</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">Sent</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">Open Rate</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">Click Rate</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">Conversions</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {campaigns.map((campaign) => (
                  <tr key={campaign.id} className="hover:bg-accent">
                    <td className="px-6 py-4">
                      <div className="font-medium">{campaign.name}</div>
                      <div className="text-sm text-muted-foreground capitalize">
                        Trigger: {campaign.trigger}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <TypeBadge type={campaign.type} />
                    </td>
                    <td className="px-6 py-4">
                      <StatusBadge status={campaign.status} />
                    </td>
                    <td className="px-6 py-4">{campaign.audience.toLocaleString()}</td>
                    <td className="px-6 py-4">{campaign.sent.toLocaleString()}</td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">
                          {campaign.sent > 0
                            ? ((campaign.opened / campaign.sent) * 100).toFixed(1)
                            : 0}
                          %
                        </span>
                        <div className="w-16 bg-muted rounded-full h-2">
                          <div
                            className="bg-info h-2 rounded-full"
                            style={{
                              width: `${
                                campaign.sent > 0
                                  ? (campaign.opened / campaign.sent) * 100
                                  : 0
                              }%`,
                            }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">
                          {campaign.opened > 0
                            ? ((campaign.clicked / campaign.opened) * 100).toFixed(1)
                            : 0}
                          %
                        </span>
                        <div className="w-16 bg-muted rounded-full h-2">
                          <div
                            className="bg-success h-2 rounded-full"
                            style={{
                              width: `${
                                campaign.opened > 0
                                  ? (campaign.clicked / campaign.opened) * 100
                                  : 0
                              }%`,
                            }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 font-semibold text-success">
                      {campaign.converted}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex gap-2">
                        <button className="text-primary hover:underline text-sm">View</button>
                        <button className="text-primary hover:underline text-sm">Edit</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'automation' && (
          <div className="space-y-4">
            {rules.map((rule) => (
              <div key={rule.id} className="bg-card border border-border rounded-lg p-6">
                <div className="flex justify-between items-start mb-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="text-lg font-semibold">{rule.name}</h3>
                      <span
                        className={`px-2 py-1 rounded text-xs ${
                          rule.enabled
                            ? 'bg-success/10 text-success'
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {rule.enabled ? 'Active' : 'Paused'}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground mb-3">
                      Executed {rule.executionCount} times
                    </p>
                  </div>
                  <button className="text-primary hover:underline text-sm">Edit Rule</button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <div className="text-xs font-semibold text-muted-foreground uppercase mb-2">
                      Trigger
                    </div>
                    <div className="p-3 bg-muted rounded-lg">
                      <div className="text-sm">{rule.trigger}</div>
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-muted-foreground uppercase mb-2">
                      Conditions
                    </div>
                    <div className="p-3 bg-muted rounded-lg">
                      <ul className="text-sm space-y-1">
                        {rule.conditions.map((condition, i) => (
                          <li key={i}>• {condition}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-muted-foreground uppercase mb-2">
                      Actions
                    </div>
                    <div className="p-3 bg-muted rounded-lg">
                      <ul className="text-sm space-y-1">
                        {rule.actions.map((action, i) => (
                          <li key={i}>• {action}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            ))}

            <button className="w-full p-6 border-2 border-dashed border-border rounded-lg hover:border-primary hover:bg-accent transition-colors">
              <span className="text-lg">+ Create Automation Rule</span>
            </button>
          </div>
        )}

        {activeTab === 'templates' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              { name: 'Welcome Email', category: 'Onboarding', lastModified: '2 days ago' },
              { name: 'Deposit Bonus', category: 'Promotions', lastModified: '5 days ago' },
              { name: 'Weekly Newsletter', category: 'Engagement', lastModified: '1 week ago' },
              { name: 'Win Back Campaign', category: 'Retention', lastModified: '3 weeks ago' },
              { name: 'VIP Invitation', category: 'Loyalty', lastModified: '1 month ago' },
              { name: 'Birthday Bonus', category: 'Engagement', lastModified: '2 months ago' },
            ].map((template, i) => (
              <div
                key={i}
                className="bg-card border border-border rounded-lg p-6 hover:border-primary transition-colors cursor-pointer"
              >
                <div className="aspect-video bg-muted rounded-lg mb-4 flex items-center justify-center">
                  <span className="text-4xl">📧</span>
                </div>
                <h3 className="font-semibold mb-1">{template.name}</h3>
                <p className="text-sm text-muted-foreground mb-3">{template.category}</p>
                <div className="flex justify-between items-center text-xs text-muted-foreground">
                  <span>Modified {template.lastModified}</span>
                  <button className="text-primary hover:underline">Edit</button>
                </div>
              </div>
            ))}

            <button className="bg-card border-2 border-dashed border-border rounded-lg p-6 hover:border-primary hover:bg-accent transition-colors flex items-center justify-center min-h-[280px]">
              <span className="text-lg">+ Create Template</span>
            </button>
          </div>
        )}
      </div>

      {/* Create Campaign Modal */}
      {showCreateCampaign && (
        <CreateCampaignModal onClose={() => setShowCreateCampaign(false)} />
      )}
    </DashboardLayout>
  );
}

function StatCard({ title, value, change }: { title: string; value: string; change: string }) {
  return (
    <div className="bg-card border border-border rounded-lg p-6">
      <p className="text-sm text-muted-foreground mb-1">{title}</p>
      <p className="text-3xl font-bold mb-2">{value}</p>
      <p className="text-sm text-success">{change}</p>
    </div>
  );
}

function TabButton({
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
      className={`pb-3 px-1 font-medium transition-colors ${
        active
          ? 'text-primary border-b-2 border-primary'
          : 'text-muted-foreground hover:text-foreground'
      }`}
    >
      {children}
    </button>
  );
}

function TypeBadge({ type }: { type: MarketingCampaign['type'] }) {
  const colors = {
    email: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
    sms: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
    push: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400',
    in_app: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
  };

  return (
    <span className={`px-2 py-1 rounded text-sm uppercase text-xs font-medium ${colors[type]}`}>
      {type}
    </span>
  );
}

function StatusBadge({ status }: { status: MarketingCampaign['status'] }) {
  const colors = {
    draft: 'bg-muted text-muted-foreground',
    scheduled: 'bg-info/10 text-info',
    active: 'bg-success/10 text-success',
    paused: 'bg-warning/10 text-warning',
    completed: 'bg-muted text-muted-foreground',
  };

  return (
    <span className={`px-2 py-1 rounded text-sm capitalize ${colors[status]}`}>{status}</span>
  );
}

function CreateCampaignModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-card rounded-lg w-full max-w-2xl">
        <div className="p-6 border-b border-border">
          <div className="flex justify-between items-center">
            <h2 className="text-2xl font-bold">Create Marketing Campaign</h2>
            <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
              ✕
            </button>
          </div>
        </div>

        <div className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium mb-2">Campaign Name</label>
            <input
              type="text"
              placeholder="e.g., Summer Welcome Series"
              className="w-full px-4 py-2 bg-background border border-border rounded-lg"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-2">Campaign Type</label>
              <select className="w-full px-4 py-2 bg-background border border-border rounded-lg">
                <option>Email</option>
                <option>SMS</option>
                <option>Push Notification</option>
                <option>In-App Message</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Trigger</label>
              <select className="w-full px-4 py-2 bg-background border border-border rounded-lg">
                <option>Manual</option>
                <option>On Signup</option>
                <option>On Deposit</option>
                <option>Player Inactive</option>
                <option>Birthday</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">Audience Segment</label>
            <select className="w-full px-4 py-2 bg-background border border-border rounded-lg">
              <option>All Players (12,438)</option>
              <option>New Players (2,345)</option>
              <option>Active Players (5,678)</option>
              <option>VIP Players (234)</option>
              <option>Inactive Players (1,456)</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">Email Template</label>
            <select className="w-full px-4 py-2 bg-background border border-border rounded-lg">
              <option>Welcome Email</option>
              <option>Deposit Bonus</option>
              <option>Weekly Newsletter</option>
              <option>Win Back Campaign</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">Schedule</label>
            <div className="flex gap-4">
              <input
                type="date"
                className="flex-1 px-4 py-2 bg-background border border-border rounded-lg"
              />
              <input
                type="time"
                className="px-4 py-2 bg-background border border-border rounded-lg"
              />
            </div>
          </div>
        </div>

        <div className="p-6 border-t border-border flex justify-end gap-2">
          <button onClick={onClose} className="px-6 py-2 border border-border rounded-lg">
            Cancel
          </button>
          <button
            onClick={onClose}
            className="px-6 py-2 bg-primary text-primary-foreground rounded-lg"
          >
            Create Campaign
          </button>
        </div>
      </div>
    </div>
  );
}

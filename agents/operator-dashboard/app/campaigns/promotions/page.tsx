'use client';

import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { useState } from 'react';
import { Campaign } from '@/types/campaign';

const mockCampaigns: Campaign[] = [
  {
    id: '1',
    name: 'Welcome Bonus 100%',
    type: 'bonus',
    status: 'active',
    startDate: new Date('2025-01-01'),
    endDate: new Date('2025-03-31'),
    targetAudience: ['new_players'],
    budget: 50000,
    spent: 23400,
    conversions: 234,
    revenue: 89000,
  },
  {
    id: '2',
    name: 'Friday Free Spins',
    type: 'free_spins',
    status: 'active',
    startDate: new Date('2025-01-01'),
    endDate: new Date('2025-12-31'),
    targetAudience: ['active_players'],
    budget: 20000,
    spent: 8900,
    conversions: 445,
    revenue: 34500,
  },
];

export default function PromotionsPage() {
  const [campaigns] = useState<Campaign[]>(mockCampaigns);
  const [showWizard, setShowWizard] = useState(false);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold">Campaign Management</h1>
            <p className="text-muted-foreground">
              Create and manage promotional campaigns
            </p>
          </div>
          <button
            onClick={() => setShowWizard(true)}
            className="px-6 py-2 bg-primary text-primary-foreground rounded-lg hover:opacity-90 transition-opacity"
          >
            + Create Campaign
          </button>
        </div>

        {/* Stats Overview */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <StatCard title="Active Campaigns" value="12" change="+3" />
          <StatCard title="Total Budget" value="$245K" change="+12%" />
          <StatCard title="Total Conversions" value="1,234" change="+23%" />
          <StatCard title="Avg ROI" value="287%" change="+15%" />
        </div>

        {/* Campaigns Table */}
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-muted">
                <tr>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Campaign
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Type
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Period
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Budget
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Conversions
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    ROI
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {campaigns.map((campaign) => (
                  <tr key={campaign.id} className="hover:bg-accent">
                    <td className="px-6 py-4">
                      <div className="font-medium">{campaign.name}</div>
                      <div className="text-sm text-muted-foreground">
                        {campaign.targetAudience.join(', ')}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="px-2 py-1 bg-muted rounded-md text-sm capitalize">
                        {campaign.type.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <StatusBadge status={campaign.status} />
                    </td>
                    <td className="px-6 py-4 text-sm">
                      {campaign.startDate.toLocaleDateString()} -{' '}
                      {campaign.endDate.toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm">
                        ${campaign.spent?.toLocaleString()} /{' '}
                        ${campaign.budget?.toLocaleString()}
                      </div>
                      <div className="w-full bg-muted rounded-full h-1.5 mt-1">
                        <div
                          className="bg-primary h-1.5 rounded-full"
                          style={{
                            width: `${
                              ((campaign.spent || 0) /
                                (campaign.budget || 1)) *
                              100
                            }%`,
                          }}
                        />
                      </div>
                    </td>
                    <td className="px-6 py-4 font-medium">
                      {campaign.conversions}
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-success font-medium">
                        {Math.round(
                          ((campaign.revenue || 0) /
                            (campaign.spent || 1)) *
                            100
                        )}
                        %
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex gap-2">
                        <button className="text-primary hover:underline text-sm">
                          Edit
                        </button>
                        <button className="text-muted-foreground hover:underline text-sm">
                          Pause
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Campaign Wizard Modal */}
      {showWizard && (
        <CampaignWizard onClose={() => setShowWizard(false)} />
      )}
    </DashboardLayout>
  );
}

function StatCard({
  title,
  value,
  change,
}: {
  title: string;
  value: string;
  change: string;
}) {
  return (
    <div className="bg-card border border-border rounded-lg p-6">
      <p className="text-sm text-muted-foreground mb-1">{title}</p>
      <p className="text-3xl font-bold mb-2">{value}</p>
      <p className="text-sm text-success">{change}</p>
    </div>
  );
}

function StatusBadge({ status }: { status: Campaign['status'] }) {
  const colors = {
    draft: 'bg-muted text-muted-foreground',
    scheduled: 'bg-info/10 text-info',
    active: 'bg-success/10 text-success',
    paused: 'bg-warning/10 text-warning',
    completed: 'bg-muted text-muted-foreground',
  };

  return (
    <span className={`px-2 py-1 rounded-md text-sm capitalize ${colors[status]}`}>
      {status}
    </span>
  );
}

function CampaignWizard({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(1);

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-card rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-border">
          <div className="flex justify-between items-center">
            <h2 className="text-2xl font-bold">Create Campaign</h2>
            <button
              onClick={onClose}
              className="text-muted-foreground hover:text-foreground"
            >
              ✕
            </button>
          </div>
          <div className="flex gap-2 mt-4">
            {[1, 2, 3, 4].map((s) => (
              <div
                key={s}
                className={`flex-1 h-2 rounded-full ${
                  s <= step ? 'bg-primary' : 'bg-muted'
                }`}
              />
            ))}
          </div>
        </div>

        <div className="p-6">
          {step === 1 && (
            <div className="space-y-4">
              <h3 className="text-lg font-semibold">Campaign Details</h3>
              <div>
                <label className="block text-sm font-medium mb-2">
                  Campaign Name
                </label>
                <input
                  type="text"
                  placeholder="e.g., Summer Promotion 2025"
                  className="w-full px-4 py-2 bg-background border border-border rounded-lg"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">Type</label>
                <select className="w-full px-4 py-2 bg-background border border-border rounded-lg">
                  <option>Deposit Bonus</option>
                  <option>Free Spins</option>
                  <option>Cashback</option>
                  <option>Tournament</option>
                  <option>Referral</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-2">
                    Start Date
                  </label>
                  <input
                    type="date"
                    className="w-full px-4 py-2 bg-background border border-border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">
                    End Date
                  </label>
                  <input
                    type="date"
                    className="w-full px-4 py-2 bg-background border border-border rounded-lg"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <h3 className="text-lg font-semibold">Bonus Configuration</h3>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-2">
                    Bonus Amount
                  </label>
                  <input
                    type="number"
                    placeholder="100"
                    className="w-full px-4 py-2 bg-background border border-border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">
                    Percentage
                  </label>
                  <input
                    type="number"
                    placeholder="100"
                    className="w-full px-4 py-2 bg-background border border-border rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">
                  Wager Requirement (x)
                </label>
                <input
                  type="number"
                  placeholder="30"
                  className="w-full px-4 py-2 bg-background border border-border rounded-lg"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">
                  Valid for (days)
                </label>
                <input
                  type="number"
                  placeholder="7"
                  className="w-full px-4 py-2 bg-background border border-border rounded-lg"
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <h3 className="text-lg font-semibold">Target Audience</h3>
              <div className="space-y-2">
                {['New Players', 'Active Players', 'VIP Players', 'Inactive Players'].map(
                  (audience) => (
                    <label key={audience} className="flex items-center gap-2">
                      <input type="checkbox" className="rounded" />
                      <span>{audience}</span>
                    </label>
                  )
                )}
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">
                  Budget
                </label>
                <input
                  type="number"
                  placeholder="10000"
                  className="w-full px-4 py-2 bg-background border border-border rounded-lg"
                />
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <h3 className="text-lg font-semibold">Review & Launch</h3>
              <div className="bg-muted rounded-lg p-4 space-y-2">
                <p><strong>Campaign:</strong> Summer Promotion 2025</p>
                <p><strong>Type:</strong> Deposit Bonus</p>
                <p><strong>Period:</strong> Jan 1 - Mar 31, 2025</p>
                <p><strong>Audience:</strong> New Players, Active Players</p>
                <p><strong>Budget:</strong> $10,000</p>
              </div>
            </div>
          )}
        </div>

        <div className="p-6 border-t border-border flex justify-between">
          <button
            onClick={() => setStep(Math.max(1, step - 1))}
            disabled={step === 1}
            className="px-6 py-2 border border-border rounded-lg disabled:opacity-50"
          >
            Back
          </button>
          <button
            onClick={() =>
              step === 4 ? onClose() : setStep(Math.min(4, step + 1))
            }
            className="px-6 py-2 bg-primary text-primary-foreground rounded-lg"
          >
            {step === 4 ? 'Launch Campaign' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}

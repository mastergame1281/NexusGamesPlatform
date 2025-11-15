'use client';

import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { useState } from 'react';
import { Card, Title, BarChart } from '@tremor/react';

interface APIKey {
  id: string;
  name: string;
  key: string;
  created: Date;
  lastUsed: Date;
  requests: number;
  status: 'active' | 'inactive';
}

const mockAPIKeys: APIKey[] = [
  {
    id: '1',
    name: 'Production API',
    key: 'pk_live_abc123...',
    created: new Date('2024-01-15'),
    lastUsed: new Date('2025-01-15'),
    requests: 245678,
    status: 'active',
  },
  {
    id: '2',
    name: 'Staging API',
    key: 'pk_test_xyz789...',
    created: new Date('2024-03-20'),
    lastUsed: new Date('2025-01-14'),
    requests: 12345,
    status: 'active',
  },
];

const usageData = [
  { date: 'Jan 1', requests: 12450, errors: 23 },
  { date: 'Jan 2', requests: 15230, errors: 18 },
  { date: 'Jan 3', requests: 13890, errors: 31 },
  { date: 'Jan 4', requests: 16780, errors: 12 },
  { date: 'Jan 5', requests: 14560, errors: 25 },
  { date: 'Jan 6', requests: 18230, errors: 19 },
  { date: 'Jan 7', requests: 15670, errors: 22 },
];

export default function APIManagementPage() {
  const [apiKeys] = useState<APIKey[]>(mockAPIKeys);
  const [showCreateKey, setShowCreateKey] = useState(false);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold">API Management</h1>
            <p className="text-muted-foreground">
              Manage API keys, webhooks, and monitor usage
            </p>
          </div>
          <button
            onClick={() => setShowCreateKey(true)}
            className="px-6 py-2 bg-primary text-primary-foreground rounded-lg hover:opacity-90"
          >
            + Create API Key
          </button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <StatCard title="Total Requests" value="2.4M" change="+12%" />
          <StatCard title="Success Rate" value="99.8%" change="+0.1%" />
          <StatCard title="Avg Response" value="45ms" change="-5ms" />
          <StatCard title="Active Keys" value="5" change="+1" />
        </div>

        {/* Usage Chart */}
        <Card>
          <Title>API Usage (Last 7 Days)</Title>
          <BarChart
            className="h-72 mt-4"
            data={usageData}
            index="date"
            categories={['requests', 'errors']}
            colors={['indigo', 'rose']}
            valueFormatter={(value) => value.toLocaleString()}
            yAxisWidth={60}
          />
        </Card>

        {/* API Keys */}
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <div className="p-6 border-b border-border">
            <h2 className="text-xl font-semibold">API Keys</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-muted">
                <tr>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Name
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    API Key
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Created
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Last Used
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Requests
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
                {apiKeys.map((key) => (
                  <tr key={key.id} className="hover:bg-accent">
                    <td className="px-6 py-4 font-medium">{key.name}</td>
                    <td className="px-6 py-4">
                      <code className="px-2 py-1 bg-muted rounded text-sm">
                        {key.key}
                      </code>
                    </td>
                    <td className="px-6 py-4 text-sm text-muted-foreground">
                      {key.created.toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 text-sm text-muted-foreground">
                      {key.lastUsed.toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 font-semibold">
                      {key.requests.toLocaleString()}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`px-2 py-1 rounded text-sm ${
                          key.status === 'active'
                            ? 'bg-success/10 text-success'
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {key.status}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex gap-2">
                        <button className="text-primary hover:underline text-sm">
                          Rotate
                        </button>
                        <button className="text-error hover:underline text-sm">
                          Revoke
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Webhooks & Endpoints */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Webhooks */}
          <div className="bg-card border border-border rounded-lg p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-semibold">Webhooks</h2>
              <button className="text-sm text-primary hover:underline">
                + Add Webhook
              </button>
            </div>
            <div className="space-y-3">
              {[
                {
                  url: 'https://api.example.com/webhooks/player',
                  events: ['player.created', 'player.updated'],
                  status: 'active',
                },
                {
                  url: 'https://api.example.com/webhooks/transaction',
                  events: ['transaction.completed'],
                  status: 'active',
                },
              ].map((webhook, i) => (
                <div key={i} className="p-4 bg-muted rounded-lg">
                  <div className="flex justify-between items-start mb-2">
                    <code className="text-sm">{webhook.url}</code>
                    <span className="px-2 py-1 bg-success/10 text-success rounded text-xs">
                      {webhook.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {webhook.events.map((event) => (
                      <span
                        key={event}
                        className="px-2 py-0.5 bg-background rounded text-xs"
                      >
                        {event}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* API Documentation */}
          <div className="bg-card border border-border rounded-lg p-6">
            <h2 className="text-xl font-semibold mb-4">Quick Links</h2>
            <div className="space-y-3">
              <a
                href="#"
                className="block p-4 bg-muted rounded-lg hover:bg-accent transition-colors"
              >
                <div className="font-semibold mb-1">API Documentation</div>
                <div className="text-sm text-muted-foreground">
                  Complete API reference and guides
                </div>
              </a>
              <a
                href="#"
                className="block p-4 bg-muted rounded-lg hover:bg-accent transition-colors"
              >
                <div className="font-semibold mb-1">Rate Limits</div>
                <div className="text-sm text-muted-foreground">
                  10,000 requests per hour
                </div>
              </a>
              <a
                href="#"
                className="block p-4 bg-muted rounded-lg hover:bg-accent transition-colors"
              >
                <div className="font-semibold mb-1">API Status</div>
                <div className="text-sm text-success">
                  ✓ All systems operational
                </div>
              </a>
              <a
                href="#"
                className="block p-4 bg-muted rounded-lg hover:bg-accent transition-colors"
              >
                <div className="font-semibold mb-1">Support</div>
                <div className="text-sm text-muted-foreground">
                  Get help with API integration
                </div>
              </a>
            </div>
          </div>
        </div>

        {/* Recent API Calls */}
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <div className="p-6 border-b border-border">
            <h2 className="text-xl font-semibold">Recent API Calls</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-muted">
                <tr>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Timestamp
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Method
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Endpoint
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    Response Time
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">
                    IP Address
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {[
                  {
                    time: '14:32:45',
                    method: 'POST',
                    endpoint: '/api/v1/players',
                    status: 200,
                    responseTime: '42ms',
                    ip: '192.168.1.1',
                  },
                  {
                    time: '14:32:43',
                    method: 'GET',
                    endpoint: '/api/v1/games',
                    status: 200,
                    responseTime: '28ms',
                    ip: '192.168.1.1',
                  },
                  {
                    time: '14:32:40',
                    method: 'PUT',
                    endpoint: '/api/v1/transactions/123',
                    status: 200,
                    responseTime: '156ms',
                    ip: '192.168.1.2',
                  },
                  {
                    time: '14:32:38',
                    method: 'GET',
                    endpoint: '/api/v1/players/456',
                    status: 404,
                    responseTime: '12ms',
                    ip: '192.168.1.1',
                  },
                ].map((call, i) => (
                  <tr key={i} className="hover:bg-accent font-mono text-sm">
                    <td className="px-6 py-3 text-muted-foreground">
                      {call.time}
                    </td>
                    <td className="px-6 py-3">
                      <span
                        className={`px-2 py-1 rounded text-xs ${
                          call.method === 'GET'
                            ? 'bg-info/10 text-info'
                            : call.method === 'POST'
                            ? 'bg-success/10 text-success'
                            : 'bg-warning/10 text-warning'
                        }`}
                      >
                        {call.method}
                      </span>
                    </td>
                    <td className="px-6 py-3">{call.endpoint}</td>
                    <td className="px-6 py-3">
                      <span
                        className={`px-2 py-1 rounded text-xs ${
                          call.status === 200
                            ? 'bg-success/10 text-success'
                            : 'bg-error/10 text-error'
                        }`}
                      >
                        {call.status}
                      </span>
                    </td>
                    <td className="px-6 py-3 text-muted-foreground">
                      {call.responseTime}
                    </td>
                    <td className="px-6 py-3 text-muted-foreground">
                      {call.ip}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Create API Key Modal */}
      {showCreateKey && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-card rounded-lg w-full max-w-md">
            <div className="p-6 border-b border-border">
              <div className="flex justify-between items-center">
                <h2 className="text-xl font-bold">Create API Key</h2>
                <button
                  onClick={() => setShowCreateKey(false)}
                  className="text-muted-foreground hover:text-foreground"
                >
                  ✕
                </button>
              </div>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">
                  Key Name
                </label>
                <input
                  type="text"
                  placeholder="e.g., Production API"
                  className="w-full px-4 py-2 bg-background border border-border rounded-lg"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">
                  Environment
                </label>
                <select className="w-full px-4 py-2 bg-background border border-border rounded-lg">
                  <option>Production</option>
                  <option>Staging</option>
                  <option>Development</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">
                  Permissions
                </label>
                <div className="space-y-2">
                  {['Read', 'Write', 'Delete'].map((perm) => (
                    <label key={perm} className="flex items-center gap-2">
                      <input type="checkbox" className="rounded" />
                      <span className="text-sm">{perm}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <div className="p-6 border-t border-border flex justify-end gap-2">
              <button
                onClick={() => setShowCreateKey(false)}
                className="px-6 py-2 border border-border rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={() => setShowCreateKey(false)}
                className="px-6 py-2 bg-primary text-primary-foreground rounded-lg"
              >
                Create Key
              </button>
            </div>
          </div>
        </div>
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

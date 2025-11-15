'use client';

import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { useState } from 'react';
import { Ticket, TicketMessage } from '@/types/support';

const mockTickets: Ticket[] = [
  {
    id: 'TKT-1001',
    subject: 'Withdrawal not processed',
    description: 'My withdrawal request from 3 days ago is still pending',
    playerId: 'PLR-5678',
    playerName: 'John Smith',
    category: 'payment',
    priority: 'high',
    status: 'open',
    assignedTo: undefined,
    createdAt: new Date('2025-01-15T10:30:00'),
    updatedAt: new Date('2025-01-15T10:30:00'),
    messages: [],
  },
  {
    id: 'TKT-1002',
    subject: 'Cannot access account',
    description: 'Getting error when trying to log in',
    playerId: 'PLR-9012',
    playerName: 'Jane Doe',
    category: 'technical',
    priority: 'urgent',
    status: 'in_progress',
    assignedTo: 'Agent Mike',
    createdAt: new Date('2025-01-15T09:15:00'),
    updatedAt: new Date('2025-01-15T12:00:00'),
    messages: [
      {
        id: '1',
        ticketId: 'TKT-1002',
        author: 'Jane Doe',
        authorType: 'customer',
        content: 'Getting error when trying to log in',
        timestamp: new Date('2025-01-15T09:15:00'),
      },
      {
        id: '2',
        ticketId: 'TKT-1002',
        author: 'Agent Mike',
        authorType: 'agent',
        content: 'Can you please try clearing your browser cache and cookies?',
        timestamp: new Date('2025-01-15T11:30:00'),
      },
    ],
  },
  {
    id: 'TKT-1003',
    subject: 'Bonus not credited',
    description: 'Deposit bonus was not added to my account',
    playerId: 'PLR-3456',
    playerName: 'Bob Johnson',
    category: 'bonus',
    priority: 'medium',
    status: 'waiting_customer',
    assignedTo: 'Agent Sarah',
    createdAt: new Date('2025-01-14T16:45:00'),
    updatedAt: new Date('2025-01-15T08:20:00'),
    messages: [],
  },
];

export default function TicketsPage() {
  const [tickets] = useState<Ticket[]>(mockTickets);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [filter, setFilter] = useState<string>('all');

  const filteredTickets = tickets.filter((ticket) => {
    if (filter === 'all') return true;
    if (filter === 'unassigned') return !ticket.assignedTo;
    if (filter === 'my_tickets') return ticket.assignedTo === 'Agent Mike';
    return ticket.status === filter || ticket.priority === filter;
  });

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold">Support Tickets</h1>
            <p className="text-muted-foreground">
              Manage customer support requests
            </p>
          </div>
          <button className="px-6 py-2 bg-primary text-primary-foreground rounded-lg hover:opacity-90">
            + Create Ticket
          </button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <StatCard title="Open" value="12" color="bg-info/10 text-info" />
          <StatCard title="In Progress" value="8" color="bg-warning/10 text-warning" />
          <StatCard title="Urgent" value="3" color="bg-error/10 text-error" />
          <StatCard title="Avg Response" value="2.5h" color="bg-success/10 text-success" />
          <StatCard title="Satisfaction" value="94%" color="bg-success/10 text-success" />
        </div>

        {/* Filters */}
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="flex gap-2 flex-wrap">
            <FilterButton active={filter === 'all'} onClick={() => setFilter('all')}>
              All Tickets
            </FilterButton>
            <FilterButton active={filter === 'unassigned'} onClick={() => setFilter('unassigned')}>
              Unassigned
            </FilterButton>
            <FilterButton active={filter === 'my_tickets'} onClick={() => setFilter('my_tickets')}>
              My Tickets
            </FilterButton>
            <FilterButton active={filter === 'open'} onClick={() => setFilter('open')}>
              Open
            </FilterButton>
            <FilterButton active={filter === 'urgent'} onClick={() => setFilter('urgent')}>
              Urgent
            </FilterButton>
            <FilterButton active={filter === 'high'} onClick={() => setFilter('high')}>
              High Priority
            </FilterButton>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Ticket List */}
          <div className="lg:col-span-1 space-y-3">
            <div className="text-sm font-medium text-muted-foreground mb-2">
              {filteredTickets.length} tickets
            </div>
            {filteredTickets.map((ticket) => (
              <button
                key={ticket.id}
                onClick={() => setSelectedTicket(ticket)}
                className={`w-full text-left p-4 rounded-lg border transition-colors ${
                  selectedTicket?.id === ticket.id
                    ? 'border-primary bg-primary/5'
                    : 'border-border hover:border-primary/50 bg-card'
                }`}
              >
                <div className="flex justify-between items-start mb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{ticket.id}</span>
                    <PriorityBadge priority={ticket.priority} />
                  </div>
                  <StatusBadge status={ticket.status} />
                </div>
                <h3 className="font-semibold mb-1 line-clamp-1">{ticket.subject}</h3>
                <p className="text-sm text-muted-foreground mb-2 line-clamp-2">
                  {ticket.description}
                </p>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-muted-foreground">{ticket.playerName}</span>
                  <span className="text-muted-foreground">
                    {formatTimeAgo(ticket.createdAt)}
                  </span>
                </div>
              </button>
            ))}
          </div>

          {/* Ticket Details */}
          <div className="lg:col-span-2">
            {selectedTicket ? (
              <div className="bg-card border border-border rounded-lg overflow-hidden">
                {/* Header */}
                <div className="p-6 border-b border-border">
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <h2 className="text-2xl font-bold">{selectedTicket.subject}</h2>
                        <PriorityBadge priority={selectedTicket.priority} />
                      </div>
                      <div className="flex items-center gap-4 text-sm text-muted-foreground">
                        <span>{selectedTicket.id}</span>
                        <span>•</span>
                        <span>{selectedTicket.playerName} ({selectedTicket.playerId})</span>
                        <span>•</span>
                        <span>{formatTimeAgo(selectedTicket.createdAt)}</span>
                      </div>
                    </div>
                    <StatusBadge status={selectedTicket.status} />
                  </div>

                  <div className="flex gap-2">
                    <select className="px-3 py-2 bg-background border border-border rounded-lg text-sm">
                      <option>Assign to...</option>
                      <option>Agent Mike</option>
                      <option>Agent Sarah</option>
                      <option>Agent John</option>
                    </select>
                    <select className="px-3 py-2 bg-background border border-border rounded-lg text-sm">
                      <option>Change Status</option>
                      <option>In Progress</option>
                      <option>Waiting Customer</option>
                      <option>Resolved</option>
                      <option>Closed</option>
                    </select>
                    <select className="px-3 py-2 bg-background border border-border rounded-lg text-sm">
                      <option>Set Priority</option>
                      <option>Low</option>
                      <option>Medium</option>
                      <option>High</option>
                      <option>Urgent</option>
                    </select>
                  </div>
                </div>

                {/* Messages */}
                <div className="p-6 space-y-4 max-h-[500px] overflow-y-auto">
                  {/* Initial Message */}
                  <div className="flex gap-3">
                    <div className="w-10 h-10 bg-muted rounded-full flex items-center justify-center flex-shrink-0">
                      {selectedTicket.playerName.charAt(0)}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-semibold">{selectedTicket.playerName}</span>
                        <span className="text-xs text-muted-foreground">
                          {selectedTicket.createdAt.toLocaleString()}
                        </span>
                      </div>
                      <p className="text-sm">{selectedTicket.description}</p>
                    </div>
                  </div>

                  {/* Reply Messages */}
                  {selectedTicket.messages.map((message) => (
                    <div key={message.id} className="flex gap-3">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${
                        message.authorType === 'agent' ? 'bg-primary text-primary-foreground' : 'bg-muted'
                      }`}>
                        {message.author.charAt(0)}
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-semibold">{message.author}</span>
                          {message.authorType === 'agent' && (
                            <span className="px-2 py-0.5 bg-primary/10 text-primary text-xs rounded">
                              Agent
                            </span>
                          )}
                          <span className="text-xs text-muted-foreground">
                            {message.timestamp.toLocaleString()}
                          </span>
                        </div>
                        <p className="text-sm">{message.content}</p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Reply Form */}
                <div className="p-6 border-t border-border">
                  <div className="space-y-3">
                    <textarea
                      placeholder="Type your response..."
                      rows={4}
                      className="w-full px-4 py-2 bg-background border border-border rounded-lg resize-none"
                    />
                    <div className="flex justify-between items-center">
                      <div className="flex gap-2">
                        <button className="text-sm text-muted-foreground hover:text-foreground">
                          📎 Attach File
                        </button>
                        <button className="text-sm text-muted-foreground hover:text-foreground">
                          📝 Use Template
                        </button>
                      </div>
                      <div className="flex gap-2">
                        <button className="px-4 py-2 border border-border rounded-lg text-sm hover:bg-accent">
                          Save as Draft
                        </button>
                        <button className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm hover:opacity-90">
                          Send Reply
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-card border border-border rounded-lg p-12 text-center">
                <p className="text-muted-foreground">Select a ticket to view details</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

function StatCard({ title, value, color }: { title: string; value: string; color: string }) {
  return (
    <div className="bg-card border border-border rounded-lg p-4">
      <p className="text-sm text-muted-foreground mb-1">{title}</p>
      <p className={`text-2xl font-bold ${color}`}>{value}</p>
    </div>
  );
}

function FilterButton({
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
      className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
        active ? 'bg-primary text-primary-foreground' : 'bg-muted hover:bg-accent'
      }`}
    >
      {children}
    </button>
  );
}

function PriorityBadge({ priority }: { priority: Ticket['priority'] }) {
  const colors = {
    low: 'bg-slate-100 text-slate-700 dark:bg-slate-900/30 dark:text-slate-400',
    medium: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
    high: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
    urgent: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
  };

  return (
    <span className={`px-2 py-0.5 rounded text-xs uppercase font-medium ${colors[priority]}`}>
      {priority}
    </span>
  );
}

function StatusBadge({ status }: { status: Ticket['status'] }) {
  const colors = {
    open: 'bg-info/10 text-info',
    in_progress: 'bg-warning/10 text-warning',
    waiting_customer: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400',
    resolved: 'bg-success/10 text-success',
    closed: 'bg-muted text-muted-foreground',
  };

  return (
    <span className={`px-2 py-1 rounded text-sm capitalize ${colors[status]}`}>
      {status.replace('_', ' ')}
    </span>
  );
}

function formatTimeAgo(date: Date): string {
  const seconds = Math.floor((new Date().getTime() - date.getTime()) / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

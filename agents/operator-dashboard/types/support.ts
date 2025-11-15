export interface Ticket {
  id: string;
  subject: string;
  description: string;
  playerId: string;
  playerName: string;
  category: 'technical' | 'payment' | 'account' | 'bonus' | 'general';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'open' | 'in_progress' | 'waiting_customer' | 'resolved' | 'closed';
  assignedTo?: string;
  createdAt: Date;
  updatedAt: Date;
  messages: TicketMessage[];
}

export interface TicketMessage {
  id: string;
  ticketId: string;
  author: string;
  authorType: 'customer' | 'agent';
  content: string;
  timestamp: Date;
  attachments?: string[];
}

export interface KnowledgeArticle {
  id: string;
  title: string;
  slug: string;
  content: string;
  category: string;
  tags: string[];
  views: number;
  helpful: number;
  notHelpful: number;
  status: 'draft' | 'published';
  createdAt: Date;
  updatedAt: Date;
}

export interface MarketingCampaign {
  id: string;
  name: string;
  type: 'email' | 'sms' | 'push' | 'in_app';
  status: 'draft' | 'scheduled' | 'active' | 'paused' | 'completed';
  trigger: 'manual' | 'signup' | 'deposit' | 'inactive' | 'birthday' | 'custom';
  audience: number;
  sent: number;
  opened: number;
  clicked: number;
  converted: number;
  scheduledDate?: Date;
  createdAt: Date;
}

export interface EmailTemplate {
  id: string;
  name: string;
  subject: string;
  previewText: string;
  html: string;
  category: string;
  lastModified: Date;
}

export interface AutomationRule {
  id: string;
  name: string;
  trigger: string;
  conditions: string[];
  actions: string[];
  enabled: boolean;
  executionCount: number;
}

export interface Segment {
  id: string;
  name: string;
  description: string;
  criteria: Record<string, any>;
  playerCount: number;
  createdAt: Date;
}

export interface PlayerRegisteredEvent {
  eventType: 'player.registered';
  tenantId: string;  // Required for multi-tenant isolation
  playerId: string;
  username: string;
  email: string;
  registrationIp: string;
  timestamp: Date;
  metadata?: {
    clickId?: string;
    affiliateId?: string;
    affiliateCode?: string;  // Affiliate code from ref URL parameter
    trackingCode?: string;
    userAgent?: string;
    landingPage?: string;
    source?: string;
    medium?: string;
    campaign?: string;
  };
}

export interface PlayerKycCompletedEvent {
  eventType: 'player.kyc.completed';
  playerId: string;
  kycLevel: 'BASIC' | 'VERIFIED' | 'FULL';
  verifiedAt: Date;
}

export interface PlayerStatusChangedEvent {
  eventType: 'player.status.changed';
  playerId: string;
  previousStatus: string;
  newStatus: string;
  reason?: string;
  timestamp: Date;
}

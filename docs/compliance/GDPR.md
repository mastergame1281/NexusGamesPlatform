# GDPR Compliance Documentation

## Overview

NexusGamesPlatform implements General Data Protection Regulation (GDPR) compliance measures for handling personal data of players in the European Union and other jurisdictions with data privacy requirements. This document outlines the data protection features, privacy controls, and compliance mechanisms implemented across the platform.

## Regulatory Framework

**Regulation**: EU General Data Protection Regulation (GDPR) 2016/679
**Applicability**: EU/EEA players, UK players (UK GDPR), and global privacy best practices
**Data Controller**: Tenant operators using NexusGamesPlatform
**Data Processor**: NexusGamesPlatform as service provider

## GDPR Principles Implemented

### 1. Lawfulness, Fairness, and Transparency

**Player Consent Management**:
- Explicit opt-in required for marketing communications
- Granular consent options (email, SMS, push notifications, phone)
- Consent timestamp and version tracking
- Easy withdrawal of consent
- Privacy policy acceptance required on registration

**Transparency**:
- Privacy policy display during registration
- Terms of service acceptance with version tracking
- Data processing notice in player account settings
- Clear disclosure of data sharing with third parties

**Configuration** (`entities/tenant-config.entity.ts`):
```typescript
communication: {
  email: {
    optInRequired: boolean,        // GDPR: Explicit consent for email marketing
    doubleOptIn: boolean,          // GDPR: Confirmed opt-in via email verification
  },
  sms: {
    optInRequired: boolean,        // GDPR: Explicit consent for SMS marketing
  },
  push: {
    optInRequired: boolean,        // GDPR: Explicit consent for push notifications
  }
}

legal: {
  privacyPolicyUrl: string,        // Link to privacy policy
  termsOfServiceUrl: string,       // Link to terms of service
  dataProcessingNoticeUrl: string, // GDPR: Data processing transparency notice
  cookiePolicyUrl: string,         // Cookie usage disclosure
  gdprCompliant: boolean,          // Enable GDPR features
  ccpaCompliant: boolean,          // Enable CCPA features (California)
}
```

### 2. Purpose Limitation

**Data Collection Purposes**:
- **Account Management**: Email, password, username, date of birth, country
- **Identity Verification (KYC)**: Government-issued ID, proof of address
- **Payment Processing**: Payment method details (tokenized), transaction history
- **Responsible Gaming**: Self-exclusion records, limit settings, session history
- **Marketing Communications**: Email, phone number (with explicit consent)
- **Service Improvement**: Analytics, usage patterns, game preferences
- **Legal Compliance**: AML monitoring, audit logs, regulatory reporting

**Data Minimization**:
- Only collect data necessary for specified purposes
- Optional fields clearly marked during registration
- Progressive profiling (collect additional data only when needed)
- Anonymous/pseudonymous data used where possible

### 3. Data Minimization

**Registration Data**:
```typescript
// Required fields only
{
  email: string,              // Account authentication
  password: string,           // Account security (hashed)
  username: string,           // Player identification
  dateOfBirth: Date,          // Age verification (18+)
  country: string,            // Jurisdiction compliance
  currency: string,           // Transaction processing
  acceptedTerms: boolean,     // Legal agreement
  acceptedPrivacy: boolean,   // Privacy policy consent
}

// Optional marketing consent
{
  marketingEmailOptIn: boolean,
  marketingSmsOptIn: boolean,
  marketingPushOptIn: boolean,
}

// Additional data collected only when needed:
// - Phone number: Only if SMS verification required
// - Address: Only for KYC verification or withdrawals
// - Payment details: Only when making deposits (tokenized)
```

**Third-Party Data Sharing**:
- **KYC Provider (Jumio)**: Only identity verification data
- **Payment Providers**: Only transaction data (tokenized card numbers)
- **Email Service**: Only email addresses with consent
- **SMS Service**: Only phone numbers with consent
- **Game Providers**: Only anonymous player IDs (no PII)

### 4. Accuracy

**Data Update Mechanisms**:
- Players can update profile information in account settings
- Email change requires verification of new email address
- Phone number change requires SMS verification
- KYC re-verification triggered on profile changes
- Audit trail maintained for all profile updates

**Data Correction**:
- Players can request data correction via support
- Compliance team reviews and approves corrections
- Corrections logged in audit trail with reason

### 5. Storage Limitation

**Data Retention Policies**:

```typescript
// Configured per tenant in tenant-config
dataRetention: {
  // Active player data: Retained while account active
  activePlayerData: 'indefinite',

  // Inactive players (no login for X days)
  inactiveAccountDays: 1095,        // 3 years default

  // Data deletion after account closure
  closedAccountDays: 90,            // 90 days after closure

  // Audit logs (regulatory requirement)
  auditLogDays: 2555,              // 7 years (EU requirement)

  // Transaction history (AML/tax requirement)
  transactionHistoryDays: 2555,    // 7 years

  // KYC documents (regulatory requirement)
  kycDocumentDays: 1825,           // 5 years

  // Marketing data (consent-based)
  marketingDataDays: 730,          // 2 years or until consent withdrawn

  // Session logs
  sessionLogDays: 365,             // 1 year

  // PCI audit logs
  pciAuditLogDays: 365,            // 1 year (PCI DSS requirement)

  // AML alerts and SAR reports
  amlRecordsDays: 2555,            // 7 years (AML requirement)
}
```

**Automated Data Deletion**:
- Scheduled jobs clean up expired data based on retention policy
- Soft delete initially (data marked as deleted, not purged)
- Hard delete after verification period (30 days)
- Exception: Regulatory-required data retained longer (audit logs, AML, KYC)

**Regulatory Retention Overrides**:
- AML records: 7 years minimum (even after account closure)
- KYC documents: 5 years minimum
- Audit logs: 7 years minimum
- Tax records: 7 years minimum
- PCI logs: 1 year minimum

### 6. Integrity and Confidentiality (Security)

**Data Encryption**:

**In Transit**:
- TLS 1.3 for all API communications
- HTTPS enforced for all web traffic
- WebSocket connections over TLS
- Database connections encrypted

**At Rest**:
- Database encryption using PostgreSQL encryption
- Payment card data encrypted with AES-256-GCM (see PCI_DSS.md)
- KYC documents stored encrypted with third-party provider
- Backup encryption enabled
- Encryption keys rotated regularly

**Access Controls**:
- Role-based access control (RBAC) for admin users
- Multi-factor authentication (MFA) for admin accounts
- IP whitelist for admin access (optional)
- Session timeout after inactivity
- Audit logging of all admin access to player data

**Password Security**:
- Bcrypt hashing with salt (10+ rounds)
- Password complexity requirements
- Password history (prevent reuse of last 5 passwords)
- Forced password reset after 90 days (configurable)
- Account lockout after failed login attempts

**PII Handling**:
- Personal data masked in logs (email: u***@example.com)
- No PII in error messages or stack traces
- Database views restrict PII access
- Automated PII redaction in API responses (see PCI interceptor)

### 7. Accountability

**Data Protection Officer (DPO)**:
- Contact details in privacy policy
- Available for data subject requests
- Oversees GDPR compliance program

**Data Processing Records**:
- Inventory of all personal data processing activities
- Purpose of processing documented
- Legal basis for processing identified
- Data sharing agreements with processors
- Data retention periods defined

**Privacy Impact Assessments (PIA)**:
- Conducted for new features processing personal data
- Risk assessment for data breaches
- Mitigation measures documented

## GDPR Rights Implementation

### Right to Access (Article 15)

**Data Export**:
```typescript
// Player requests data export
const dataExport = await gdprService.exportPlayerData(playerId, tenantId);

// Returns comprehensive data export:
{
  personalData: {
    email: string,
    username: string,
    firstName: string,
    lastName: string,
    dateOfBirth: Date,
    country: string,
    address: {...},
    phone: string,
    createdAt: Date,
    lastLoginAt: Date
  },

  accountData: {
    status: string,
    currency: string,
    language: string,
    timezone: string,
    kycLevel: string
  },

  financialData: {
    deposits: [...],          // All deposits
    withdrawals: [...],       // All withdrawals
    bonuses: [...],          // Bonus history
    currentBalance: number,
    lifetimeDeposits: number,
    lifetimeWithdrawals: number
  },

  gamingData: {
    gamesPlayed: [...],      // Game history
    bets: [...],             // Bet history
    wins: [...],             // Win history
    sessions: [...],         // Session history
  },

  responsibleGamingData: {
    limits: [...],           // Deposit/loss/wager limits
    selfExclusions: [...],   // Exclusion history
    realityChecks: [...],    // Reality check responses
    gamstopChecks: [...]     // GAMSTOP check history
  },

  communicationData: {
    emailsSent: [...],       // Marketing emails sent
    smsMessagesSent: [...],  // SMS messages sent
    pushNotifications: [...],// Push notifications sent
    consentHistory: [...]    // Consent changes
  },

  complianceData: {
    kycVerifications: [...], // KYC verification history
    amlAlerts: [...],       // AML alerts (if any)
    auditLogs: [...]        // Account activity logs
  }
}

// Format: JSON (default) or CSV
// Delivered via secure download link (expires in 48 hours)
// Encrypted archive if requested
```

**Implementation Status**: Partially implemented (requires gdprService creation)

### Right to Rectification (Article 16)

**Data Correction**:
```typescript
// Player updates profile information
await playerService.updateProfile(playerId, {
  firstName: 'John',
  lastName: 'Doe',
  address: {...},
  phone: '+44...'
});

// Audit log entry created
await auditService.log({
  action: 'PLAYER_DATA_UPDATED',
  playerId,
  oldValues: {...},
  newValues: {...},
  reason: 'Player-initiated correction'
});
```

**KYC Re-verification**:
- Required after significant profile changes
- Ensures data accuracy
- Prevents fraud

**Implementation Status**: Implemented via player update endpoints

### Right to Erasure / Right to be Forgotten (Article 17)

**Account Deletion Request**:
```typescript
// Player requests account deletion
const deletionRequest = await gdprService.requestAccountDeletion(
  playerId,
  tenantId,
  reason  // Optional: player's reason for deletion
);

// Returns:
{
  requestId: 'uuid',
  status: 'pending',
  scheduledDeletionDate: Date,  // After regulatory retention period
  canBeDeleted: boolean,        // False if active balance, pending KYC, etc.
  blockers: [
    'Active balance: €150',
    'Pending withdrawal',
    'AML investigation ongoing'
  ]
}

// Deletion process:
// 1. Verify no active balance
// 2. Verify no pending transactions
// 3. Verify no ongoing AML/fraud investigations
// 4. Close account immediately
// 5. Mark data for deletion after retention period
// 6. Soft delete PII data (replace with anonymized data)
// 7. Hard delete after regulatory retention period
```

**Data Anonymization**:
```typescript
// After retention period expires
await gdprService.anonymizePlayerData(playerId, tenantId);

// Anonymization process:
{
  // Retain for analytics (anonymized)
  playerId: 'anonymized-uuid',  // New random UUID
  email: 'deleted-user-XXX@example.com',
  firstName: 'DELETED',
  lastName: 'USER',
  dateOfBirth: null,
  country: null,
  address: null,
  phone: null,
  ipAddress: null,

  // Retain for regulatory compliance
  transactionHistory: [...],    // Amounts only, no PII
  kycVerificationStatus: 'APPROVED',  // Status only, no documents
  amlRiskScore: number,         // Score only, no personal factors
  auditLogs: [...],            // Anonymized logs
}
```

**Exceptions to Erasure**:
- Regulatory retention requirements (AML, tax, audit)
- Legal claims or disputes
- Public interest in the area of public health
- Scientific/historical research with safeguards
- Exercise/defense of legal claims

**Implementation Status**: Requires implementation

### Right to Restriction of Processing (Article 18)

**Processing Restriction**:
```typescript
// Player requests processing restriction
await gdprService.restrictProcessing(playerId, tenantId, {
  reason: 'Contesting data accuracy',  // GDPR Article 18(1)(a-d)
  restrictedOperations: [
    'marketing',      // Stop marketing communications
    'profiling',      // Stop behavioral profiling
    'analytics'       // Stop analytics tracking
  ]
});

// Effects:
// - Marketing emails/SMS stopped
// - Game recommendations disabled
// - Analytics tracking disabled
// - Data retained but not processed
// - Essential processing continues (transactions, compliance)
```

**Implementation Status**: Requires implementation

### Right to Data Portability (Article 20)

**Data Export in Machine-Readable Format**:
```typescript
// Export player data for transfer to another operator
const portableData = await gdprService.exportPortableData(playerId, tenantId);

// Format: JSON (structured, machine-readable)
// Includes:
// - Personal information
// - Account settings
// - Transaction history
// - Gaming preferences
// - Communication preferences
// - Responsible gaming settings
//
// Excludes:
// - Derived data (analytics, risk scores)
// - Data from third parties
// - Confidential business information
```

**Implementation Status**: Requires implementation

### Right to Object (Article 21)

**Object to Processing**:
```typescript
// Player objects to direct marketing
await gdprService.objectToProcessing(playerId, tenantId, {
  processingType: 'direct_marketing',
  reason: 'No longer interested'
});

// Effects:
// - All marketing consent withdrawn immediately
// - Marketing emails stopped
// - Marketing SMS stopped
// - Push notifications stopped
// - Profiling for marketing stopped
// - Record kept to prevent re-contact
```

**Implementation Status**: Implemented via consent management

### Rights Related to Automated Decision-Making (Article 22)

**No Fully Automated Decisions with Legal Effects**:
- Platform does not make fully automated decisions with legal/significant effects
- KYC decisions reviewed by compliance team
- AML alerts reviewed by compliance officers
- Withdrawal approvals require human review for high-risk cases

**Automated Processing with Safeguards**:
- Bonus eligibility: Automated but player can request manual review
- Game recommendations: Opt-out available in settings
- Risk scoring: Used for review flagging, not automatic blocking

## Data Breach Notification

**Breach Detection**:
- Automated monitoring for suspicious database access
- Failed login attempt tracking
- Unusual data export activity alerts
- Third-party security scanning

**Breach Response Plan**:
1. **Detection & Containment** (0-2 hours):
   - Identify scope of breach
   - Stop unauthorized access
   - Preserve evidence

2. **Assessment** (2-24 hours):
   - Determine data affected
   - Identify affected players
   - Assess risk to individuals

3. **Notification** (24-72 hours):
   - Report to supervisory authority (within 72 hours)
   - Notify affected players (without undue delay)
   - Document breach and response

**Breach Notification Template**:
```
Subject: Important Security Notice - Data Breach Notification

Dear [Player Name],

We are writing to inform you of a data security incident that may affect your personal information.

What Happened:
[Description of breach]

What Information Was Involved:
[List of data types]

What We Are Doing:
[Remediation steps]

What You Can Do:
[Recommended actions for players]

Additional Information:
[Contact details for questions]

Data Protection Officer Contact:
dpo@[tenant-domain].com
```

## Privacy by Design

**Default Privacy Settings**:
- All marketing communications opt-in by default (not pre-checked)
- Minimal data collection on registration
- Privacy-friendly default settings

**Data Protection Impact Assessment (DPIA)**:
- Conducted for new features
- High-risk processing identified
- Safeguards implemented
- DPO consulted

**Vendor Management**:
- Data Processing Agreements (DPA) with all processors
- Jumio (KYC): GDPR-compliant, EU-based storage
- Payment providers: PCI DSS compliant, tokenization
- Email/SMS providers: GDPR-compliant, opt-in verified

## Cookie Consent

**Cookie Categories**:
```typescript
{
  essential: true,          // Cannot be disabled (authentication, security)
  functional: boolean,      // Remember preferences
  analytics: boolean,       // Usage statistics (anonymized)
  marketing: boolean,       // Tracking for marketing purposes
}
```

**Cookie Banner**:
- Displayed on first visit
- Granular consent options
- Easy to update preferences
- Consent stored with timestamp

## Cross-Border Data Transfers

**EU/EEA Data Storage**:
- Primary database hosted in EU region (configurable)
- Player data stored in EU for EU players
- Standard Contractual Clauses (SCC) for non-EU processors

**Data Transfer Safeguards**:
- Adequacy decisions (EU Commission approved countries)
- Standard Contractual Clauses (SCC) 2021
- Binding Corporate Rules (BCR) where applicable
- Player consent for specific transfers (if required)

## Compliance Monitoring

**Audit Logs**:
- All access to personal data logged
- Admin access to player accounts tracked
- Data exports logged with justification
- Consent changes logged

**Regular Reviews**:
- Quarterly GDPR compliance audit
- Annual privacy policy review
- Data retention policy enforcement
- Vendor compliance verification

## Environment Variables

```bash
# GDPR Configuration
GDPR_ENABLED=true
GDPR_DPO_EMAIL=dpo@example.com
GDPR_DPO_NAME="Data Protection Officer"
GDPR_SUPERVISORY_AUTHORITY="Information Commissioner's Office (ICO)"

# Data Retention (days)
DATA_RETENTION_INACTIVE_ACCOUNT_DAYS=1095    # 3 years
DATA_RETENTION_CLOSED_ACCOUNT_DAYS=90        # 90 days
DATA_RETENTION_AUDIT_LOG_DAYS=2555           # 7 years
DATA_RETENTION_TRANSACTION_DAYS=2555         # 7 years
DATA_RETENTION_KYC_DAYS=1825                 # 5 years
DATA_RETENTION_MARKETING_DAYS=730            # 2 years

# Cookie Consent
COOKIE_CONSENT_REQUIRED=true
COOKIE_BANNER_ENABLED=true

# Data Export
DATA_EXPORT_ENCRYPTION_ENABLED=true
DATA_EXPORT_LINK_EXPIRY_HOURS=48
```

## Compliance Checklist

### Lawfulness, Fairness, and Transparency
- [x] Privacy policy published and accessible
- [x] Consent required for marketing communications
- [x] Granular consent options (email, SMS, push)
- [x] Data processing notice available
- [ ] Cookie consent banner (requires implementation)
- [ ] Consent management dashboard (requires implementation)

### Purpose Limitation
- [x] Data collection purposes documented
- [x] Data used only for specified purposes
- [x] Third-party sharing limited and documented

### Data Minimization
- [x] Minimal registration data required
- [x] Optional fields clearly marked
- [x] PII tokenization for payments (PCI_DSS.md)
- [x] Anonymous player IDs for game providers

### Accuracy
- [x] Profile update functionality
- [x] Email/phone verification on change
- [x] KYC re-verification on profile changes
- [ ] Data correction request workflow (requires implementation)

### Storage Limitation
- [x] Data retention policies defined
- [ ] Automated data deletion (requires implementation)
- [ ] Soft delete with verification period (requires implementation)
- [x] Regulatory retention overrides documented

### Integrity and Confidentiality
- [x] TLS 1.3 for data in transit
- [x] Database encryption at rest
- [x] AES-256-GCM for payment data
- [x] Bcrypt password hashing
- [x] RBAC for admin access
- [x] MFA for admin accounts
- [x] PII masking in logs

### Accountability
- [ ] DPO appointed and contactable (requires configuration)
- [ ] Data processing records maintained (requires implementation)
- [ ] Privacy impact assessments (requires process)
- [x] Audit logging comprehensive

### GDPR Rights
- [ ] Right to access (data export) (requires implementation)
- [x] Right to rectification (implemented via profile updates)
- [ ] Right to erasure (requires implementation)
- [ ] Right to restriction (requires implementation)
- [ ] Right to portability (requires implementation)
- [x] Right to object (implemented via consent management)
- [x] Automated decision-making safeguards (manual reviews in place)

### Data Breach Notification
- [ ] Breach detection monitoring (requires implementation)
- [ ] Breach response plan (documented, requires tooling)
- [ ] 72-hour notification process (requires implementation)

### Privacy by Design
- [x] Default privacy settings (opt-in marketing)
- [x] Minimal data collection
- [ ] DPIA process for new features (requires process)
- [x] Vendor DPAs in place

### Cross-Border Transfers
- [ ] EU/EEA data storage configuration (requires implementation)
- [ ] Standard Contractual Clauses (requires legal)
- [ ] Transfer impact assessments (requires process)

## Implementation Roadmap

### Phase 1 (Critical - Q1 2024)
- [ ] Implement GDPR service module
- [ ] Data export API (Right to Access)
- [ ] Account deletion API (Right to Erasure)
- [ ] Data anonymization process
- [ ] Cookie consent banner
- [ ] DPO contact configuration

### Phase 2 (Important - Q2 2024)
- [ ] Automated data retention enforcement
- [ ] Consent management dashboard
- [ ] Data portability export
- [ ] Processing restriction API
- [ ] Data correction workflow
- [ ] DPIA templates and process

### Phase 3 (Enhancement - Q3 2024)
- [ ] Breach detection automation
- [ ] Breach notification workflow
- [ ] Privacy dashboard for players
- [ ] Consent audit reports
- [ ] Data processing inventory tool

## Related Documentation
- PCI DSS Compliance: `docs/compliance/PCI_DSS.md`
- KYC/AML Compliance: `docs/compliance/KYC_AML.md`
- Security Architecture: `docs/architecture/security.md`
- Audit Logging: `docs/architecture/audit-trail.md`

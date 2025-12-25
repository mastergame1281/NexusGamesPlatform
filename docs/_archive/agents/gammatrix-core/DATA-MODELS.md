# Gammatrix Core Data Models

## Overview

This document describes the core entity schemas and data models used in Gammatrix Core.

---

## Entity Relationship Diagram

```
┌──────────────┐       ┌───────────────┐       ┌──────────────────┐
│    Player    │       │    Wallet     │       │   Transaction    │
├──────────────┤       ├───────────────┤       ├──────────────────┤
│ id (PK)      │──┐    │ id (PK)       │──┐    │ id (PK)          │
│ tenantId     │  │    │ playerId (FK) │  │    │ walletId (FK)    │
│ email        │  └───<│ walletType    │  └───<│ externalId       │
│ username     │       │ currency      │       │ type             │
│ password     │       │ balance       │       │ amount           │
│ status       │       │ status        │       │ status           │
│ vipTier      │       └───────────────┘       └──────────────────┘
└──────────────┘
       │
       │        ┌───────────────┐       ┌──────────────────┐
       │        │    Session    │       │   KycDocument    │
       │        ├───────────────┤       ├──────────────────┤
       └───────<│ playerId (FK) │       │ playerId (FK)    │>───┘
                │ tokenHash     │       │ documentType     │
                │ ipAddress     │       │ status           │
                │ expiresAt     │       │ verifiedAt       │
                └───────────────┘       └──────────────────┘
```

---

## Player Entity

**Table:** `players`

**Description:** Stores player account information, profile data, and settings.

### Schema

```typescript
@Entity('players')
export class Player {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column({ unique: true })
  email: string;

  @Column({ unique: true })
  username: string;

  @Column({ select: false })
  password: string;

  @Column({ name: 'first_name' })
  firstName: string;

  @Column({ name: 'last_name' })
  lastName: string;

  @Column({ type: 'date', name: 'date_of_birth' })
  dateOfBirth: Date;

  @Column()
  country: string;

  @Column({ nullable: true })
  city: string;

  @Column({ nullable: true })
  address: string;

  @Column({ name: 'postal_code', nullable: true })
  postalCode: string;

  @Column()
  phone: string;

  @Column({ name: 'phone_verified', default: false })
  phoneVerified: boolean;

  @Column({ name: 'email_verified', default: false })
  emailVerified: boolean;

  @Column({ type: 'enum', enum: PlayerStatus, default: PlayerStatus.PENDING_VERIFICATION })
  status: PlayerStatus;

  @Column({ type: 'enum', enum: VipTier, default: VipTier.BRONZE, name: 'vip_tier' })
  vipTier: VipTier;

  @Column({ name: 'kyc_verified', default: false })
  kycVerified: boolean;

  @Column({ type: 'jsonb', nullable: true, name: 'kyc_data' })
  kycData: Record<string, any>;

  @Column({ default: 'USD' })
  currency: string;

  @Column()
  locale: string;

  @Column()
  timezone: string;

  @Column({ type: 'jsonb', nullable: true, name: 'responsible_gaming_limits' })
  responsibleGamingLimits: ResponsibleGamingLimits;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true, name: 'marketing_preferences' })
  marketingPreferences: MarketingPreferences;

  @Column({ type: 'inet', nullable: true, name: 'registration_ip' })
  registrationIp: string;

  @Column({ type: 'inet', nullable: true, name: 'last_login_ip' })
  lastLoginIp: string;

  @Column({ type: 'timestamp', nullable: true, name: 'last_login_at' })
  lastLoginAt: Date;

  @Column({ name: 'login_count', default: 0 })
  loginCount: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  // Relations
  @OneToMany(() => Wallet, wallet => wallet.player)
  wallets: Wallet[];

  @OneToMany(() => Session, session => session.player)
  sessions: Session[];

  @OneToMany(() => KycDocument, doc => doc.player)
  kycDocuments: KycDocument[];
}
```

### Enums

```typescript
enum PlayerStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  SELF_EXCLUDED = 'SELF_EXCLUDED',
  CLOSED = 'CLOSED',
  PENDING_VERIFICATION = 'PENDING_VERIFICATION',
}

enum VipTier {
  BRONZE = 'BRONZE',
  SILVER = 'SILVER',
  GOLD = 'GOLD',
  PLATINUM = 'PLATINUM',
  DIAMOND = 'DIAMOND',
  VIP = 'VIP',
}
```

### Embedded Types

```typescript
interface ResponsibleGamingLimits {
  dailyDepositLimit?: number;
  weeklyDepositLimit?: number;
  monthlyDepositLimit?: number;
  sessionTimeLimit?: number;       // minutes
  coolingOffPeriod?: Date;
  selfExclusionUntil?: Date;
}

interface MarketingPreferences {
  email: boolean;
  sms: boolean;
  push: boolean;
}
```

### Indexes

| Index | Columns | Type |
|-------|---------|------|
| `PK_players` | `id` | Primary |
| `IDX_players_email` | `email` | Unique |
| `IDX_players_username` | `username` | Unique |
| `IDX_players_tenant_email` | `tenantId, email` | Composite |
| `IDX_players_tenant` | `tenantId` | Standard |

---

## Wallet Entity

**Table:** `wallets`

**Description:** Stores player wallet balances by type and currency.

### Schema

```typescript
@Entity('wallets')
@Index(['playerId', 'walletType', 'currency'], { unique: true })
export class Wallet {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'player_id' })
  playerId: string;

  @Column({ type: 'enum', enum: WalletType, name: 'wallet_type' })
  walletType: WalletType;

  @Column({ length: 3 })
  currency: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  balance: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, name: 'reserved_balance' })
  reservedBalance: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, name: 'available_balance' })
  availableBalance: number;

  @Column({ type: 'enum', enum: WalletStatus, default: WalletStatus.ACTIVE })
  status: WalletStatus;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true, name: 'last_transaction_at' })
  lastTransactionAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  // Relations
  @ManyToOne(() => Player, player => player.wallets)
  @JoinColumn({ name: 'player_id' })
  player: Player;

  @OneToMany(() => Transaction, transaction => transaction.wallet)
  transactions: Transaction[];
}
```

### Enums

```typescript
enum WalletType {
  REAL_MONEY = 'REAL_MONEY',
  BONUS = 'BONUS',
  PENDING_WITHDRAWAL = 'PENDING_WITHDRAWAL',
  TOURNAMENT = 'TOURNAMENT',
}

enum WalletStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  LOCKED = 'LOCKED',
  CLOSED = 'CLOSED',
}
```

### Balance Calculations

```
availableBalance = balance - reservedBalance
```

- **balance**: Total funds in wallet
- **reservedBalance**: Funds reserved for pending operations (e.g., withdrawals)
- **availableBalance**: Funds available for use

### Indexes

| Index | Columns | Type |
|-------|---------|------|
| `PK_wallets` | `id` | Primary |
| `IDX_wallets_player_type_currency` | `playerId, walletType, currency` | Unique |

---

## Transaction Entity

**Table:** `transactions`

**Description:** Records all wallet transactions for auditing and history.

### Schema

```typescript
@Entity('transactions')
@Index(['walletId', 'createdAt'])
@Index(['externalId'], { unique: true, where: 'external_id IS NOT NULL' })
@Index(['referenceId'])
export class Transaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'wallet_id' })
  walletId: string;

  @Column({ name: 'external_id', nullable: true })
  externalId: string;

  @Column({ name: 'reference_id', nullable: true })
  referenceId: string;

  @Column({ type: 'enum', enum: TransactionType })
  type: TransactionType;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  amount: number;

  @Column({ length: 3 })
  currency: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, name: 'balance_before' })
  balanceBefore: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, name: 'balance_after' })
  balanceAfter: number;

  @Column({ type: 'enum', enum: TransactionStatus, default: TransactionStatus.PENDING })
  status: TransactionStatus;

  @Column({ nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'payment_method', nullable: true })
  paymentMethod: string;

  @Column({ name: 'payment_provider', nullable: true })
  paymentProvider: string;

  @Column({ name: 'provider_transaction_id', nullable: true })
  providerTransactionId: string;

  @Column({ nullable: true, name: 'error_code' })
  errorCode: string;

  @Column({ nullable: true, name: 'error_message' })
  errorMessage: string;

  @Column({ type: 'timestamp', nullable: true, name: 'processed_at' })
  processedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  // Relations
  @ManyToOne(() => Wallet, wallet => wallet.transactions)
  @JoinColumn({ name: 'wallet_id' })
  wallet: Wallet;
}
```

### Enums

```typescript
enum TransactionType {
  DEPOSIT = 'DEPOSIT',
  WITHDRAWAL = 'WITHDRAWAL',
  BET = 'BET',
  WIN = 'WIN',
  BONUS_AWARD = 'BONUS_AWARD',
  BONUS_CANCEL = 'BONUS_CANCEL',
  BONUS_CONVERT = 'BONUS_CONVERT',
  REFUND = 'REFUND',
  ADJUSTMENT = 'ADJUSTMENT',
  FEE = 'FEE',
  TRANSFER = 'TRANSFER',
}

enum TransactionStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED',
  REVERSED = 'REVERSED',
}
```

### Key Fields

| Field | Purpose |
|-------|---------|
| `externalId` | Idempotency key from external systems |
| `referenceId` | Links related transactions (e.g., bet to win) |
| `balanceBefore/After` | Audit trail for balance changes |
| `metadata` | Flexible JSON for additional context |

### Indexes

| Index | Columns | Type |
|-------|---------|------|
| `PK_transactions` | `id` | Primary |
| `IDX_transactions_wallet_created` | `walletId, createdAt` | Composite |
| `IDX_transactions_external_id` | `externalId` | Unique (partial) |
| `IDX_transactions_reference_id` | `referenceId` | Standard |

---

## Session Entity

**Table:** `sessions`

**Description:** Tracks active player sessions for security and limits.

### Schema

```typescript
@Entity('sessions')
export class Session {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'player_id' })
  playerId: string;

  @Column({ name: 'token_hash', length: 64 })
  tokenHash: string;

  @Column({ type: 'inet', name: 'ip_address' })
  ipAddress: string;

  @Column({ name: 'user_agent', type: 'text' })
  userAgent: string;

  @Column({ type: 'timestamp', name: 'expires_at' })
  expiresAt: Date;

  @Column({ default: false })
  revoked: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  // Relations
  @ManyToOne(() => Player, player => player.sessions)
  @JoinColumn({ name: 'player_id' })
  player: Player;
}
```

---

## DTOs (Data Transfer Objects)

### CreateWalletDto

```typescript
export class CreateWalletDto {
  @IsUUID()
  playerId: string;

  @IsString()
  @Length(3, 3)
  currency: string;

  @IsEnum(WalletType)
  @IsOptional()
  walletType?: WalletType;
}
```

### CreditWalletDto

```typescript
export class CreditWalletDto {
  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsEnum(TransactionType)
  type: TransactionType;

  @IsString()
  @IsOptional()
  transactionId?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsObject()
  @IsOptional()
  metadata?: Record<string, any>;
}
```

### DebitWalletDto

```typescript
export class DebitWalletDto {
  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsEnum(TransactionType)
  type: TransactionType;

  @IsString()
  @IsOptional()
  transactionId?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsObject()
  @IsOptional()
  metadata?: Record<string, any>;
}
```

### PlayerSearchDto

```typescript
export class PlayerSearchDto {
  @IsString()
  @IsOptional()
  email?: string;

  @IsString()
  @IsOptional()
  username?: string;

  @IsString()
  @IsOptional()
  firstName?: string;

  @IsString()
  @IsOptional()
  lastName?: string;

  @IsEnum(PlayerStatus)
  @IsOptional()
  status?: PlayerStatus;

  @IsEnum(VipTier)
  @IsOptional()
  vipTier?: VipTier;

  @IsDateString()
  @IsOptional()
  registeredAfter?: string;

  @IsDateString()
  @IsOptional()
  registeredBefore?: string;

  @IsNumber()
  @IsOptional()
  @Min(1)
  limit?: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  offset?: number;
}
```

---

## Database Migrations

### Initial Schema

```sql
-- Create players table
CREATE TABLE players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  username VARCHAR(255) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  first_name VARCHAR(255) NOT NULL,
  last_name VARCHAR(255) NOT NULL,
  date_of_birth DATE NOT NULL,
  country VARCHAR(2) NOT NULL,
  city VARCHAR(255),
  address TEXT,
  postal_code VARCHAR(20),
  phone VARCHAR(20) NOT NULL,
  phone_verified BOOLEAN DEFAULT FALSE,
  email_verified BOOLEAN DEFAULT FALSE,
  status VARCHAR(50) DEFAULT 'PENDING_VERIFICATION',
  vip_tier VARCHAR(20) DEFAULT 'BRONZE',
  kyc_verified BOOLEAN DEFAULT FALSE,
  kyc_data JSONB,
  currency VARCHAR(3) DEFAULT 'USD',
  locale VARCHAR(10) NOT NULL,
  timezone VARCHAR(50) NOT NULL,
  responsible_gaming_limits JSONB,
  metadata JSONB,
  marketing_preferences JSONB,
  registration_ip INET,
  last_login_ip INET,
  last_login_at TIMESTAMP,
  login_count INTEGER DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  deleted_at TIMESTAMP
);

-- Create wallets table
CREATE TABLE wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL REFERENCES players(id),
  wallet_type VARCHAR(30) NOT NULL,
  currency VARCHAR(3) NOT NULL,
  balance DECIMAL(18, 2) DEFAULT 0,
  reserved_balance DECIMAL(18, 2) DEFAULT 0,
  available_balance DECIMAL(18, 2) DEFAULT 0,
  status VARCHAR(20) DEFAULT 'ACTIVE',
  metadata JSONB,
  last_transaction_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(player_id, wallet_type, currency)
);

-- Create transactions table
CREATE TABLE transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_id UUID NOT NULL REFERENCES wallets(id),
  external_id VARCHAR(255),
  reference_id VARCHAR(255),
  type VARCHAR(30) NOT NULL,
  amount DECIMAL(18, 2) NOT NULL,
  currency VARCHAR(3) NOT NULL,
  balance_before DECIMAL(18, 2) NOT NULL,
  balance_after DECIMAL(18, 2) NOT NULL,
  status VARCHAR(20) DEFAULT 'PENDING',
  description TEXT,
  metadata JSONB,
  payment_method VARCHAR(50),
  payment_provider VARCHAR(50),
  provider_transaction_id VARCHAR(255),
  error_code VARCHAR(50),
  error_message TEXT,
  processed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Create indexes
CREATE INDEX idx_players_tenant ON players(tenant_id);
CREATE INDEX idx_players_tenant_email ON players(tenant_id, email);
CREATE INDEX idx_wallets_player ON wallets(player_id);
CREATE INDEX idx_transactions_wallet_created ON transactions(wallet_id, created_at DESC);
CREATE UNIQUE INDEX idx_transactions_external_id ON transactions(external_id) WHERE external_id IS NOT NULL;
CREATE INDEX idx_transactions_reference ON transactions(reference_id);
```

---

## Related Documentation

- [API Reference](./API-REFERENCE.md)
- [Authentication](./AUTHENTICATION.md)
- [Kafka Events](./KAFKA-EVENTS.md)

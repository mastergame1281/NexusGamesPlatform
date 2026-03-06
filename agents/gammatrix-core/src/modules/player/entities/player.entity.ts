import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index, OneToMany } from 'typeorm';
import { Wallet } from '../../wallet/entities/wallet.entity';
import { Session } from '../../session/entities/session.entity';
import { KycDocument } from '../../kyc/entities/kyc-document.entity';

export enum PlayerStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  SELF_EXCLUDED = 'SELF_EXCLUDED',
  CLOSED = 'CLOSED',
  PENDING_VERIFICATION = 'PENDING_VERIFICATION',
}

export enum VipTier {
  BRONZE = 'BRONZE',
  SILVER = 'SILVER',
  GOLD = 'GOLD',
  PLATINUM = 'PLATINUM',
  DIAMOND = 'DIAMOND',
  VIP = 'VIP',
}

@Entity('players')
@Index(['email', 'tenantId'], { unique: true })
@Index(['username', 'tenantId'], { unique: true })
export class Player {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column()
  email: string;

  @Column()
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

  @Column({ type: 'varchar', nullable: true })
  city: string;

  @Column({ type: 'varchar', nullable: true })
  address: string;

  @Column({ type: 'varchar', name: 'postal_code', nullable: true })
  postalCode: string;

  @Column()
  phone: string;

  @Column({ name: 'phone_verified', default: false })
  phoneVerified: boolean;

  @Column({ type: 'varchar', length: 8, nullable: true, name: 'account_number' })
  @Index()
  accountNumber: string;

  @Column({ name: 'email_verified', default: false })
  emailVerified: boolean;

  @Column({ type: 'enum', enum: PlayerStatus, default: PlayerStatus.ACTIVE })
  status: PlayerStatus;

  @Column({ type: 'enum', enum: VipTier, default: VipTier.BRONZE, name: 'vip_tier' })
  vipTier: VipTier;

  @Column({ name: 'kyc_verified', default: false })
  kycVerified: boolean;

  @Column({ type: 'jsonb', nullable: true, name: 'kyc_data' })
  kycData: Record<string, any>;

  @Column({ default: 'USD' })
  currency: string;

  @Column({ default: 'en' })
  locale: string;

  @Column({ default: 'UTC' })
  timezone: string;

  @Column({ type: 'jsonb', nullable: true, name: 'responsible_gaming_limits' })
  responsibleGamingLimits: {
    dailyDepositLimit?: number;
    weeklyDepositLimit?: number;
    monthlyDepositLimit?: number;
    sessionTimeLimit?: number;
    coolingOffPeriod?: Date;
    selfExclusionUntil?: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true, name: 'marketing_preferences' })
  marketingPreferences: {
    email: boolean;
    sms: boolean;
    push: boolean;
  };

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

  @OneToMany(() => Wallet, wallet => wallet.player)
  wallets: Wallet[];

  @OneToMany(() => Session, session => session.player)
  sessions: Session[];

  @OneToMany(() => KycDocument, doc => doc.player)
  kycDocuments: KycDocument[];
}

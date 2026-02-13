import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum VerificationType {
  EMAIL = 'email',
  SMS = 'sms',
  WHATSAPP = 'whatsapp',
}

export enum VerificationStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  EXPIRED = 'expired',
  CANCELLED = 'cancelled',
  MAX_ATTEMPTS = 'max_attempts',
}

export enum VerificationPurpose {
  REGISTRATION = 'registration',
  LOGIN_2FA = 'login_2fa',
  PASSWORD_RESET = 'password_reset',
  EMAIL_CHANGE = 'email_change',
  PHONE_CHANGE = 'phone_change',
  WITHDRAWAL = 'withdrawal',
  HIGH_VALUE_ACTION = 'high_value_action',
}

@Entity('verification_attempts')
@Index(['userId', 'status'])
@Index(['contact', 'status'])
@Index(['externalId'])
export class VerificationAttempt {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', nullable: true })
  userId?: string;

  @Column()
  contact: string; // Email or phone number

  @Column({ type: 'enum', enum: VerificationType })
  type: VerificationType;

  @Column({ type: 'enum', enum: VerificationPurpose })
  purpose: VerificationPurpose;

  @Column({ type: 'enum', enum: VerificationStatus, default: VerificationStatus.PENDING })
  status: VerificationStatus;

  @Column({ name: 'external_id', nullable: true })
  externalId?: string; // Twilio verification SID or Knock workflow run ID

  @Column({ length: 6, nullable: true })
  otp?: string; // Self-generated OTP for email via Knock

  @Column({ name: 'attempts_count', default: 0 })
  attemptsCount: number;

  @Column({ name: 'max_attempts', default: 3 })
  maxAttempts: number;

  @Column({ name: 'expires_at' })
  expiresAt: Date;

  @Column({ name: 'verified_at', nullable: true })
  verifiedAt?: Date;

  @Column({ name: 'ip_address', nullable: true })
  ipAddress?: string;

  @Column({ name: 'user_agent', nullable: true })
  userAgent?: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

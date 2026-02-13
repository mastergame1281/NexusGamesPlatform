import {
  Entity,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum SmsOtpPurpose {
  PHONE_VERIFICATION = 'phone_verification',
  LOGIN_2FA = 'login_2fa',
  PASSWORD_RESET = 'password_reset',
  WITHDRAWAL_CONFIRM = 'withdrawal_confirm',
}

export enum SmsOtpStatus {
  PENDING = 'pending',
  VERIFIED = 'verified',
  EXPIRED = 'expired',
}

@Entity('sms_otps')
@Index(['phoneNumber', 'purpose', 'status'])
export class SmsOtp {
  @Column({ type: 'uuid', primary: true, default: () => 'uuid_generate_v4()' })
  id: string;

  @Column({ type: 'varchar', length: 20, name: 'phone_number' })
  @Index()
  phoneNumber: string;

  @Column({ type: 'varchar', length: 6 })
  otp: string;

  @Column({ type: 'enum', enum: SmsOtpPurpose })
  purpose: SmsOtpPurpose;

  @Column({ type: 'enum', enum: SmsOtpStatus, default: SmsOtpStatus.PENDING })
  status: SmsOtpStatus;

  @Column({ type: 'int', default: 0 })
  attempts: number;

  @Column({ type: 'int', default: 3, name: 'max_attempts' })
  maxAttempts: number;

  @Column({ type: 'timestamp', name: 'expires_at' })
  expiresAt: Date;

  @Column({ type: 'varchar', length: 50, name: 'tenant_id' })
  tenantId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

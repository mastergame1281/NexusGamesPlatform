import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
} from 'typeorm';

import { VerificationType } from './verification-attempt.entity';

@Entity('verified_contacts')
@Unique(['userId', 'type'])
@Index(['contact'])
export class VerifiedContact {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id' })
  userId: string;

  @Column()
  contact: string; // Email or phone number (normalized)

  @Column({ type: 'enum', enum: VerificationType })
  type: VerificationType;

  @Column({ name: 'is_primary', default: false })
  isPrimary: boolean;

  @Column({ name: 'verified_at' })
  verifiedAt: Date;

  @Column({ name: 'last_verified_at' })
  lastVerifiedAt: Date;

  @Column({ name: 'verification_count', default: 1 })
  verificationCount: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

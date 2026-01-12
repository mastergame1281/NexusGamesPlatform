import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  Index,
} from 'typeorm';

export type ConsentType = 'marketing' | 'transactional' | 'rg_communications';

@Entity('marketing_consents')
@Index(['playerId', 'type', 'createdAt'])
export class MarketingConsent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  @Index()
  playerId: string;

  @Column({
    type: 'varchar',
    length: 30,
  })
  type: ConsentType;

  @Column()
  consented: boolean;

  @Column({ nullable: true })
  ipAddress: string;

  @Column({ nullable: true })
  userAgent: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  source: string; // e.g., 'registration', 'settings', 'preference_center'

  @CreateDateColumn()
  createdAt: Date;
}

import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum ScreeningType {
  PEP = 'PEP',
  SANCTIONS = 'SANCTIONS',
  ADVERSE_MEDIA = 'ADVERSE_MEDIA',
  COMBINED = 'COMBINED',
}

export enum ScreeningStatus {
  CLEAR = 'CLEAR',
  POTENTIAL_MATCH = 'POTENTIAL_MATCH',
  CONFIRMED_MATCH = 'CONFIRMED_MATCH',
  FALSE_POSITIVE = 'FALSE_POSITIVE',
  PENDING_REVIEW = 'PENDING_REVIEW',
}

export interface ScreeningMatch {
  matchId: string;
  matchScore: number;
  matchedName: string;
  categories: string[];
  sources: string[];
  countries: string[];
  dateOfBirth?: string;
  positions?: string[];
  sanctionLists?: string[];
  pepLevel?: string;
  lastUpdated?: Date;
  additionalInfo?: Record<string, any>;
}

@Entity('screening_results')
@Index(['tenantId', 'playerId', 'screeningType'])
@Index(['status', 'createdAt'])
export class ScreeningResult {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  @Index()
  tenantId: string;

  @Column()
  @Index()
  playerId: string;

  @Column({
    type: 'enum',
    enum: ScreeningType,
  })
  screeningType: ScreeningType;

  @Column({
    type: 'enum',
    enum: ScreeningStatus,
    default: ScreeningStatus.CLEAR,
  })
  status: ScreeningStatus;

  @Column({ type: 'jsonb', nullable: true })
  searchCriteria: {
    firstName: string;
    lastName: string;
    dateOfBirth?: string;
    nationality?: string;
    countryOfResidence?: string;
  };

  @Column({ type: 'jsonb', default: [] })
  matches: ScreeningMatch[];

  @Column({ type: 'float', default: 0 })
  highestMatchScore: number;

  @Column({ nullable: true })
  provider: string;

  @Column({ nullable: true })
  providerReferenceId: string;

  @Column({ type: 'jsonb', nullable: true })
  providerResponse: Record<string, any>;

  @Column({ nullable: true })
  reviewedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  reviewedAt: Date;

  @Column({ type: 'text', nullable: true })
  reviewNotes: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  @Index()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  expiresAt: Date; // When re-screening is required
}

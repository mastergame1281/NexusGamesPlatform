import {
  Entity,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';
import { Dispute } from './dispute.entity';

export enum TimelineEventType {
  DISPUTE_CREATED = 'DISPUTE_CREATED',
  DISPUTE_ASSIGNED = 'DISPUTE_ASSIGNED',
  DISPUTE_REASSIGNED = 'DISPUTE_REASSIGNED',
  STATUS_CHANGED = 'STATUS_CHANGED',
  PRIORITY_CHANGED = 'PRIORITY_CHANGED',
  ESCALATED = 'ESCALATED',
  EVIDENCE_ADDED = 'EVIDENCE_ADDED',
  EVIDENCE_VERIFIED = 'EVIDENCE_VERIFIED',
  COMMENT_ADDED = 'COMMENT_ADDED',
  PLAYER_CONTACTED = 'PLAYER_CONTACTED',
  PROVIDER_CONTACTED = 'PROVIDER_CONTACTED',
  PROVIDER_RESPONDED = 'PROVIDER_RESPONDED',
  INVESTIGATION_STARTED = 'INVESTIGATION_STARTED',
  REFUND_INITIATED = 'REFUND_INITIATED',
  REFUND_COMPLETED = 'REFUND_COMPLETED',
  RESOLVED = 'RESOLVED',
  REOPENED = 'REOPENED',
  CLOSED = 'CLOSED',
  SLA_WARNING = 'SLA_WARNING',
  SLA_BREACHED = 'SLA_BREACHED',
}

@Entity('dispute_timeline')
@Index(['disputeId', 'createdAt'])
export class DisputeTimeline extends BaseEntity {
  @Column({ name: 'dispute_id' })
  disputeId: string;

  @ManyToOne(() => Dispute, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'dispute_id' })
  dispute: Dispute;

  @Column({
    type: 'enum',
    enum: TimelineEventType,
  })
  eventType: TimelineEventType;

  @Column()
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ name: 'actor_id', nullable: true })
  actorId: string;

  @Column({ name: 'actor_name', nullable: true })
  actorName: string;

  @Column({ name: 'actor_type' })
  actorType: 'PLAYER' | 'STAFF' | 'SYSTEM' | 'PROVIDER';

  @Column({ name: 'old_value', type: 'jsonb', nullable: true })
  oldValue: any;

  @Column({ name: 'new_value', type: 'jsonb', nullable: true })
  newValue: any;

  @Column({ name: 'is_visible_to_player', default: false })
  isVisibleToPlayer: boolean;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;
}

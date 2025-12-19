import {
  Entity,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';
import { Dispute } from './dispute.entity';

export enum CommentType {
  INTERNAL = 'INTERNAL',
  PLAYER_COMMUNICATION = 'PLAYER_COMMUNICATION',
  PROVIDER_COMMUNICATION = 'PROVIDER_COMMUNICATION',
  SYSTEM = 'SYSTEM',
  NOTE = 'NOTE',
}

@Entity('dispute_comments')
@Index(['disputeId', 'createdAt'])
export class DisputeComment extends BaseEntity {
  @Column({ name: 'dispute_id' })
  disputeId: string;

  @ManyToOne(() => Dispute, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'dispute_id' })
  dispute: Dispute;

  @Column({
    type: 'enum',
    enum: CommentType,
    default: CommentType.INTERNAL,
  })
  type: CommentType;

  @Column({ type: 'text' })
  content: string;

  @Column({ name: 'author_id' })
  authorId: string;

  @Column({ name: 'author_name' })
  authorName: string;

  @Column({ name: 'author_email', nullable: true })
  authorEmail: string;

  @Column({ name: 'author_role', nullable: true })
  authorRole: string;

  @Column({ name: 'is_visible_to_player', default: false })
  isVisibleToPlayer: boolean;

  @Column({ name: 'parent_comment_id', nullable: true })
  parentCommentId: string;

  @ManyToOne(() => DisputeComment, { nullable: true })
  @JoinColumn({ name: 'parent_comment_id' })
  parentComment: DisputeComment;

  @Column({ type: 'simple-array', nullable: true })
  attachments: string[]; // Reference to evidence IDs

  @Column({ name: 'is_edited', default: false })
  isEdited: boolean;

  @Column({ name: 'edited_at', type: 'timestamp', nullable: true })
  editedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;
}

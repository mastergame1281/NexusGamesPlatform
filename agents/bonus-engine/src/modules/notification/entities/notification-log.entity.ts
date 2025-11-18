import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, Index } from 'typeorm';
import { ObjectType, Field, ID, registerEnumType } from '@nestjs/graphql';
import { NotificationChannel, NotificationType } from './notification-template.entity';

export enum NotificationStatus {
  PENDING = 'PENDING',
  SENT = 'SENT',
  FAILED = 'FAILED',
  DELIVERED = 'DELIVERED',
  OPENED = 'OPENED',
  CLICKED = 'CLICKED',
}

registerEnumType(NotificationStatus, { name: 'NotificationStatus' });

@Entity('notification_logs')
@Index(['playerId', 'createdAt'])
@ObjectType()
export class NotificationLog {
  @PrimaryGeneratedColumn('uuid')
  @Field(() => ID)
  id: string;

  @Column()
  @Field()
  playerId: string;

  @Column({ type: 'enum', enum: NotificationType })
  @Field(() => NotificationType)
  type: NotificationType;

  @Column({ type: 'enum', enum: NotificationChannel })
  @Field(() => NotificationChannel)
  channel: NotificationChannel;

  @Column({ nullable: true })
  @Field({ nullable: true })
  subject: string;

  @Column({ type: 'text' })
  @Field()
  content: string;

  @Column({ type: 'enum', enum: NotificationStatus, default: NotificationStatus.PENDING })
  @Field(() => NotificationStatus)
  status: NotificationStatus;

  @Column({ type: 'text', nullable: true })
  @Field({ nullable: true })
  error: string;

  @Column({ type: 'timestamp', nullable: true })
  @Field({ nullable: true })
  sentAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  @Field({ nullable: true })
  deliveredAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  @Field({ nullable: true })
  openedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  @Field(() => String, { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  @Field()
  createdAt: Date;
}

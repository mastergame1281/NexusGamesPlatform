import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { ObjectType, Field, ID, registerEnumType } from '@nestjs/graphql';

export enum NotificationChannel {
  EMAIL = 'EMAIL',
  SMS = 'SMS',
  PUSH = 'PUSH',
  IN_APP = 'IN_APP',
}

export enum NotificationType {
  BONUS_CLAIMED = 'BONUS_CLAIMED',
  BONUS_EXPIRING = 'BONUS_EXPIRING',
  WAGERING_PROGRESS = 'WAGERING_PROGRESS',
  WAGERING_COMPLETED = 'WAGERING_COMPLETED',
  ACHIEVEMENT_UNLOCKED = 'ACHIEVEMENT_UNLOCKED',
  LEVEL_UP = 'LEVEL_UP',
  TIER_UPGRADED = 'TIER_UPGRADED',
  CASHBACK_AVAILABLE = 'CASHBACK_AVAILABLE',
  CAMPAIGN_OFFER = 'CAMPAIGN_OFFER',
}

registerEnumType(NotificationChannel, { name: 'NotificationChannel' });
registerEnumType(NotificationType, { name: 'NotificationType' });

@Entity('notification_templates')
@ObjectType()
export class NotificationTemplate {
  @PrimaryGeneratedColumn('uuid')
  @Field(() => ID)
  id: string;

  @Column()
  @Field()
  name: string;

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
  template: string;

  @Column({ type: 'jsonb', nullable: true })
  @Field(() => String, { nullable: true })
  variables: string[];

  @Column({ default: true })
  @Field()
  isActive: boolean;

  @CreateDateColumn()
  @Field()
  createdAt: Date;

  @UpdateDateColumn()
  @Field()
  updatedAt: Date;
}

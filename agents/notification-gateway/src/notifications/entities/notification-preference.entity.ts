import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
} from 'typeorm';
import { NotificationCategory } from './notification.entity';

@Entity('notification_preferences')
@Unique(['playerId', 'category', 'channel'])
export class NotificationPreference {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  @Index()
  playerId: string;

  @Column({
    type: 'varchar',
    length: 50,
    enum: NotificationCategory,
  })
  category: NotificationCategory;

  @Column({
    type: 'varchar',
    length: 20,
    default: 'push',
  })
  channel: 'push' | 'email' | 'sms';

  @Column({ default: true })
  enabled: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

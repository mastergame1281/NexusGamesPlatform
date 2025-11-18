import { Entity, Column, PrimaryGeneratedColumn, ManyToOne, ManyToMany, JoinTable, JoinColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { Provider } from '../provider/provider.entity';
import { Category } from '../category/category.entity';

@Entity('games')
export class Game {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'provider_id' })
  providerId: string;

  @ManyToOne(() => Provider)
  @JoinColumn({ name: 'provider_id' })
  provider: Provider;

  @Column({ name: 'external_id' })
  externalId: string;

  @Column()
  name: string;

  @Column({ unique: true })
  slug: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column()
  type: string;

  @Column({ nullable: true })
  volatility: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  rtp: number;

  @Column({ name: 'max_win', nullable: true })
  maxWin: number;

  @Column({ name: 'min_bet', type: 'decimal', precision: 10, scale: 2, nullable: true })
  minBet: number;

  @Column({ name: 'max_bet', type: 'decimal', precision: 10, scale: 2, nullable: true })
  maxBet: number;

  @Column({ nullable: true })
  lines: number;

  @Column({ nullable: true })
  reels: number;

  @Column({ type: 'jsonb', default: [] })
  features: string[];

  @Column({ type: 'jsonb', default: [] })
  theme: string[];

  @Column({ default: 'active' })
  status: string;

  @Column({ name: 'is_mobile', default: true })
  isMobile: boolean;

  @Column({ name: 'is_demo', default: true })
  isDemo: boolean;

  @Column({ name: 'is_featured', default: false })
  isFeatured: boolean;

  @Column({ name: 'is_new', default: false })
  isNew: boolean;

  @Column({ name: 'launch_date', type: 'date', nullable: true })
  launchDate: Date;

  @Column({ name: 'popularity_score', default: 0 })
  popularityScore: number;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @ManyToMany(() => Category)
  @JoinTable({ name: 'game_categories', joinColumn: { name: 'game_id' }, inverseJoinColumn: { name: 'category_id' } })
  categories: Category[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('search_index')
export class SearchIndex {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'game_id', unique: true })
  gameId: string;

  @Column({ name: 'searchable_text', type: 'text' })
  searchableText: string;

  @Column({ type: 'jsonb', default: [] })
  tags: string[];

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

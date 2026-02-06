import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { League } from '../../events/entities/league.entity';

@Entity('sports')
@Index('idx_sport_tenant', ['tenant_id'])
@Index('idx_sport_tenant_active', ['tenant_id', 'is_active'])
@Index('idx_sport_slug_tenant', ['slug', 'tenant_id'], { unique: true })
export class Sport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  tenant_id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 100 })
  slug: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  icon: string;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'int', default: 0 })
  sort_order: number;

  @OneToMany(() => League, (league) => league.sport)
  leagues: League[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

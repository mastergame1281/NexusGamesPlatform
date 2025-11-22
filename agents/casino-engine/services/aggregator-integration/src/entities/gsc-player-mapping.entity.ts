import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  Unique
} from 'typeorm';

@Entity('gsc_player_mappings')
@Unique(['playerId'])
@Unique(['memberAccount'])
export class GscPlayerMapping {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  @Index()
  playerId: string;

  @Column({ length: 50 })
  @Index()
  memberAccount: string;

  @CreateDateColumn()
  createdAt: Date;
}

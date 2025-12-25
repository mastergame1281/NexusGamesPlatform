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

  @Column({ name: 'player_id', type: 'uuid' })
  @Index()
  playerId: string;

  @Column({ name: 'member_account', length: 50 })
  @Index()
  memberAccount: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

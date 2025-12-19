import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('providers')
export class Provider {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ unique: true })
  code: string;

  @Column({ default: 'active' })
  status: string;

  @Column({ name: 'integration_type' })
  integrationType: string;

  @Column({ name: 'api_endpoint', nullable: true })
  apiEndpoint: string;

  @Column({ name: 'api_key', nullable: true })
  apiKey: string;

  @Column({ type: 'jsonb', default: {} })
  config: Record<string, any>;

  @Column({ name: 'health_status', default: 'healthy' })
  healthStatus: string;

  @Column({ name: 'last_health_check', nullable: true })
  lastHealthCheck: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

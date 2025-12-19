import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('admin_roles')
@Index(['tenantId', 'name'], { unique: true })
export class AdminRole {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  tenantId: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  description: string;

  @Column({ type: 'jsonb', default: '[]' })
  permissions: string[];

  @Column({ type: 'boolean', default: false })
  isSystem: boolean;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

// All available permissions for the admin portal
export const AVAILABLE_PERMISSIONS = {
  // Dashboard
  dashboard: ['view'],

  // Players
  players: ['view', 'create', 'edit', 'delete', 'export', 'block', 'verify'],

  // Games
  games: ['view', 'create', 'edit', 'delete', 'enable', 'disable'],

  // Bonuses
  bonuses: ['view', 'create', 'edit', 'delete', 'approve'],

  // Campaigns
  campaigns: ['view', 'create', 'edit', 'delete', 'activate'],

  // Financial
  financial: ['view', 'export', 'refund', 'adjust'],

  // Transactions
  transactions: ['view', 'export', 'void'],

  // Partners/Affiliates
  partners: ['view', 'create', 'edit', 'delete', 'approve'],

  // Compliance/KYC
  compliance: ['view', 'export', 'approve', 'reject'],

  // Reports
  reports: ['view', 'create', 'export', 'schedule'],

  // Aggregators
  aggregators: ['view', 'create', 'edit', 'delete', 'sync'],

  // Settings
  settings: ['view', 'edit'],

  // Admin Users
  'admin-users': ['view', 'create', 'edit', 'delete', 'reset-password'],

  // Roles
  roles: ['view', 'create', 'edit', 'delete'],

  // Audit Logs
  'audit-logs': ['view', 'export'],

  // Tenants (super admin only)
  tenants: ['view', 'create', 'edit', 'delete'],

  // Free Rounds
  'free-rounds': ['view', 'create', 'edit', 'delete'],

  // Fraud Alerts
  'fraud-alerts': ['view', 'edit', 'dismiss'],

  // Loyalty
  loyalty: ['view', 'create', 'edit', 'delete'],

  // Gamification
  gamification: ['view', 'create', 'edit', 'delete'],

  // Payment Methods
  'payment-methods': ['view', 'create', 'edit', 'delete', 'enable', 'disable'],
};

// Default role templates
export const DEFAULT_ROLES = {
  SUPER_ADMIN: {
    name: 'Super Admin',
    description: 'Full system access across all tenants',
    permissions: ['*:*'],
    isSystem: true,
  },
  TENANT_ADMIN: {
    name: 'Tenant Admin',
    description: 'Full access within assigned tenant',
    permissions: [
      'dashboard:view',
      'players:*',
      'games:*',
      'bonuses:*',
      'campaigns:*',
      'financial:view,export',
      'transactions:view,export',
      'partners:*',
      'compliance:*',
      'reports:*',
      'aggregators:*',
      'settings:*',
      'admin-users:*',
      'roles:view,create,edit,delete',
      'audit-logs:view,export',
      'free-rounds:*',
      'fraud-alerts:*',
      'loyalty:*',
      'gamification:*',
      'payment-methods:*',
    ],
    isSystem: true,
  },
  ADMIN: {
    name: 'Admin',
    description: 'General admin access',
    permissions: [
      'dashboard:view',
      'players:view,edit',
      'games:view,edit',
      'bonuses:view,create,edit',
      'campaigns:view,create,edit',
      'financial:view',
      'transactions:view',
      'partners:view',
      'compliance:view',
      'reports:view',
      'aggregators:view',
      'settings:view',
      'audit-logs:view',
      'free-rounds:view,create,edit',
      'fraud-alerts:view',
      'loyalty:view,edit',
      'gamification:view,edit',
      'payment-methods:view',
    ],
    isSystem: true,
  },
  SUPPORT: {
    name: 'Support Agent',
    description: 'Player support and basic compliance access',
    permissions: [
      'dashboard:view',
      'players:view,edit',
      'transactions:view',
      'compliance:view',
      'audit-logs:view',
    ],
    isSystem: true,
  },
  FINANCE: {
    name: 'Finance Manager',
    description: 'Financial operations and reporting access',
    permissions: [
      'dashboard:view',
      'financial:*',
      'transactions:*',
      'reports:view,create,export',
      'partners:view',
      'audit-logs:view',
      'payment-methods:view,edit',
    ],
    isSystem: true,
  },
  COMPLIANCE: {
    name: 'Compliance Officer',
    description: 'KYC, AML, and regulatory compliance access',
    permissions: [
      'dashboard:view',
      'players:view',
      'compliance:*',
      'fraud-alerts:*',
      'reports:view,export',
      'audit-logs:view,export',
    ],
    isSystem: true,
  },
  MARKETING: {
    name: 'Marketing Manager',
    description: 'Bonuses, campaigns, and promotions access',
    permissions: [
      'dashboard:view',
      'bonuses:*',
      'campaigns:*',
      'free-rounds:*',
      'players:view',
      'reports:view',
      'loyalty:view,edit',
      'gamification:view,edit',
    ],
    isSystem: true,
  },
  GAME_MANAGER: {
    name: 'Game Manager',
    description: 'Game and aggregator management access',
    permissions: [
      'dashboard:view',
      'games:*',
      'aggregators:*',
      'free-rounds:view,create',
      'reports:view',
    ],
    isSystem: true,
  },
  READONLY: {
    name: 'Read-Only Auditor',
    description: 'View-only access for auditing purposes',
    permissions: [
      'dashboard:view',
      'players:view',
      'games:view',
      'bonuses:view',
      'campaigns:view',
      'financial:view',
      'transactions:view',
      'partners:view',
      'compliance:view',
      'reports:view',
      'audit-logs:view,export',
    ],
    isSystem: true,
  },
};

import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../entities/user.entity';

@Injectable()
export class UserRepository {
  constructor(
    @InjectRepository(User)
    private readonly repository: Repository<User>,
  ) {}

  async findById(id: string): Promise<User | null> {
    return this.repository.findOne({ where: { id } });
  }

  async findByEmail(email: string, tenantId: string): Promise<User | null> {
    return this.repository.findOne({
      where: { email, tenantId },
    });
  }

  async findByPhoneNumber(
    phoneNumber: string,
    tenantId: string,
  ): Promise<User | null> {
    // Normalize phone number for lookup
    let normalized = phoneNumber.replace(/[\s\-\(\)\.]/g, '').trim();
    if (!normalized.startsWith('+')) {
      normalized = '+' + normalized;
    }

    return this.repository.findOne({
      where: { phoneNumber: normalized, tenantId },
    });
  }

  async findByPhoneNumber(
    phoneNumber: string,
    tenantId: string,
  ): Promise<User | null> {
    // Normalize phone number
    let normalized = phoneNumber.replace(/[\s\-\(\)\.]/g, '').trim();
    if (!normalized.startsWith('+')) {
      normalized = '+' + normalized;
    }
    return this.repository.findOne({
      where: { phoneNumber: normalized, tenantId },
    });
  }

  async findByUsername(
    username: string,
    tenantId: string,
  ): Promise<User | null> {
    return this.repository.findOne({
      where: { username, tenantId },
    });
  }

  async findByEmailOrUsername(
    identifier: string,
    tenantId: string,
  ): Promise<User | null> {
    return this.repository
      .createQueryBuilder('user')
      .where('user.tenantId = :tenantId', { tenantId })
      .andWhere('(user.email = :identifier OR user.username = :identifier)', {
        identifier,
      })
      .getOne();
  }

  /**
   * Find user by email globally (without tenant filter)
   * Used for cross-tenant login validation
   */
  async findByEmailGlobally(email: string): Promise<User | null> {
    return this.repository.findOne({
      where: { email },
    });
  }

  /**
   * Find user by email or username globally (without tenant filter)
   * Used for cross-tenant login validation when identifier could be either
   */
  async findByIdentifierGlobally(identifier: string): Promise<User | null> {
    return this.repository
      .createQueryBuilder('user')
      .where('user.email = :identifier OR user.username = :identifier', {
        identifier,
      })
      .getOne();
  }

  async create(userData: Partial<User>): Promise<User> {
    const user = this.repository.create(userData);
    return this.repository.save(user);
  }

  async update(id: string, userData: Partial<User>): Promise<User> {
    await this.repository.update(id, userData);
    return this.findById(id);
  }

  async delete(id: string): Promise<void> {
    await this.repository.delete(id);
  }

  async updateLastLogin(id: string, ip: string): Promise<void> {
    await this.repository.update(id, {
      lastLoginAt: new Date(),
      lastLoginIp: ip,
    });
  }

  /**
   * Find all users by type with optional filters
   */
  async findByType(
    type: string,
    filters?: {
      tenantId?: string;
      status?: string;
    },
  ): Promise<User[]> {
    const query = this.repository.createQueryBuilder('user');
    query.where('user.type = :type', { type });

    if (filters?.tenantId) {
      query.andWhere('user.tenantId = :tenantId', { tenantId: filters.tenantId });
    }
    if (filters?.status) {
      query.andWhere('user.status = :status', { status: filters.status });
    }

    return query.orderBy('user.createdAt', 'DESC').getMany();
  }

  /**
   * Find all users for a tenant
   */
  async findByTenant(tenantId: string): Promise<User[]> {
    return this.repository.find({
      where: { tenantId },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Increment failed login attempts and lock account if threshold reached
   * @param id User ID
   * @param maxAttempts Maximum failed attempts before lockout (default: 5)
   * @param lockoutDuration Lockout duration in minutes (default: 30)
   * @returns Updated user with lockout info
   */
  async incrementFailedLoginAttempts(
    id: string,
    maxAttempts: number = 5,
    lockoutDuration: number = 30,
  ): Promise<{ isLocked: boolean; failedAttempts: number; lockoutUntil?: Date }> {
    const user = await this.findById(id);
    if (!user) {
      return { isLocked: false, failedAttempts: 0 };
    }

    const newFailedAttempts = (user.failedLoginAttempts || 0) + 1;
    const updateData: Partial<User> = {
      failedLoginAttempts: newFailedAttempts,
      lastFailedLoginAt: new Date(),
    };

    // Lock account if max attempts reached
    let lockoutUntil: Date | undefined;
    if (newFailedAttempts >= maxAttempts) {
      lockoutUntil = new Date(Date.now() + lockoutDuration * 60 * 1000);
      updateData.lockoutUntil = lockoutUntil;
    }

    await this.repository.update(id, updateData);

    return {
      isLocked: newFailedAttempts >= maxAttempts,
      failedAttempts: newFailedAttempts,
      lockoutUntil,
    };
  }

  /**
   * Reset failed login attempts on successful login
   */
  async resetFailedLoginAttempts(id: string): Promise<void> {
    await this.repository.update(id, {
      failedLoginAttempts: 0,
      lockoutUntil: null,
      lastFailedLoginAt: null,
    });
  }

  /**
   * Check if account is currently locked
   * @returns Object with lock status and remaining lockout time
   */
  async checkAccountLockout(id: string): Promise<{
    isLocked: boolean;
    remainingMinutes?: number;
    lockoutUntil?: Date;
  }> {
    const user = await this.findById(id);
    if (!user || !user.lockoutUntil) {
      return { isLocked: false };
    }

    const now = new Date();
    if (user.lockoutUntil > now) {
      const remainingMs = user.lockoutUntil.getTime() - now.getTime();
      const remainingMinutes = Math.ceil(remainingMs / 60000);
      return {
        isLocked: true,
        remainingMinutes,
        lockoutUntil: user.lockoutUntil,
      };
    }

    // Lockout expired, clear it
    await this.repository.update(id, {
      failedLoginAttempts: 0,
      lockoutUntil: null,
    });

    return { isLocked: false };
  }
}

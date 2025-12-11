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
}

import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AdminRole } from '../entities/admin-role.entity';

@Injectable()
export class AdminRoleRepository {
  constructor(
    @InjectRepository(AdminRole)
    private readonly repository: Repository<AdminRole>,
  ) {}

  async findById(id: string): Promise<AdminRole | null> {
    return this.repository.findOne({ where: { id } });
  }

  async findByName(name: string, tenantId: string): Promise<AdminRole | null> {
    return this.repository.findOne({ where: { name, tenantId } });
  }

  async findByTenant(tenantId: string, includeGlobal = true): Promise<AdminRole[]> {
    const query = this.repository.createQueryBuilder('role');

    if (includeGlobal) {
      query.where('role.tenantId = :tenantId OR role.tenantId = :global', {
        tenantId,
        global: 'global',
      });
    } else {
      query.where('role.tenantId = :tenantId', { tenantId });
    }

    query.andWhere('role.isActive = :isActive', { isActive: true });
    query.orderBy('role.isSystem', 'DESC').addOrderBy('role.name', 'ASC');

    return query.getMany();
  }

  async findAll(): Promise<AdminRole[]> {
    return this.repository.find({
      where: { isActive: true },
      order: { isSystem: 'DESC', name: 'ASC' },
    });
  }

  async findSystemRoles(): Promise<AdminRole[]> {
    return this.repository.find({
      where: { isSystem: true, isActive: true },
      order: { name: 'ASC' },
    });
  }

  async create(roleData: Partial<AdminRole>): Promise<AdminRole> {
    const role = this.repository.create(roleData);
    return this.repository.save(role);
  }

  async update(id: string, roleData: Partial<AdminRole>): Promise<AdminRole> {
    await this.repository.update(id, roleData);
    return this.findById(id);
  }

  async delete(id: string): Promise<void> {
    await this.repository.update(id, { isActive: false });
  }

  async hardDelete(id: string): Promise<void> {
    await this.repository.delete(id);
  }

  async existsByName(name: string, tenantId: string, excludeId?: string): Promise<boolean> {
    const query = this.repository.createQueryBuilder('role')
      .where('role.name = :name', { name })
      .andWhere('role.tenantId = :tenantId', { tenantId });

    if (excludeId) {
      query.andWhere('role.id != :excludeId', { excludeId });
    }

    const count = await query.getCount();
    return count > 0;
  }
}

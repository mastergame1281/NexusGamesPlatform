import { Injectable, NotFoundException, ConflictException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Like } from 'typeorm';
import { Role, RoleStatus } from './entities/role.entity';
import { CreateRoleDto, UpdateRoleDto, ListRolesDto } from './dto/role.dto';

@Injectable()
export class RolesService {
  private readonly logger = new Logger(RolesService.name);

  constructor(
    @InjectRepository(Role)
    private roleRepo: Repository<Role>,
  ) {}

  async listRoles(query: ListRolesDto) {
    const { page = 1, limit = 10, search, status } = query;
    const skip = (page - 1) * limit;

    const qb = this.roleRepo.createQueryBuilder('r');

    if (search) {
      qb.where('(r.name ILIKE :search OR r.description ILIKE :search)', {
        search: `%${search}%`,
      });
    }

    if (status) {
      qb.andWhere('r.status = :status', { status });
    }

    qb.orderBy('r.createdAt', 'DESC')
      .skip(skip)
      .take(limit);

    const [roles, total] = await qb.getManyAndCount();

    return {
      data: roles,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getRole(id: string) {
    const role = await this.roleRepo.findOne({ where: { id } });

    if (!role) {
      throw new NotFoundException(`Role with ID ${id} not found`);
    }

    return role;
  }

  async createRole(dto: CreateRoleDto, createdBy?: string) {
    // Check if role name already exists
    const existingRole = await this.roleRepo.findOne({
      where: { name: dto.name },
    });

    if (existingRole) {
      throw new ConflictException(`Role with name '${dto.name}' already exists`);
    }

    const role = this.roleRepo.create({
      ...dto,
      createdBy,
    });

    await this.roleRepo.save(role);

    this.logger.log(`Role created: ${role.name} (ID: ${role.id})`);

    return role;
  }

  async updateRole(id: string, dto: UpdateRoleDto, updatedBy?: string) {
    const role = await this.getRole(id);

    // Check if new name conflicts with existing role
    if (dto.name && dto.name !== role.name) {
      const existingRole = await this.roleRepo.findOne({
        where: { name: dto.name },
      });

      if (existingRole) {
        throw new ConflictException(`Role with name '${dto.name}' already exists`);
      }
    }

    Object.assign(role, {
      ...dto,
      updatedBy,
    });

    await this.roleRepo.save(role);

    this.logger.log(`Role updated: ${role.name} (ID: ${role.id})`);

    return role;
  }

  async deleteRole(id: string) {
    const role = await this.getRole(id);

    await this.roleRepo.remove(role);

    this.logger.log(`Role deleted: ${role.name} (ID: ${id})`);

    return { message: 'Role deleted successfully', id };
  }
}

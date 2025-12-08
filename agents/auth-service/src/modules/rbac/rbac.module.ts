import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RbacService } from './rbac.service';
import { RoleService } from './role.service';
import { RoleController } from './role.controller';
import { AdminRole } from './entities/admin-role.entity';
import { AdminRoleRepository } from './repositories/admin-role.repository';

@Module({
  imports: [TypeOrmModule.forFeature([AdminRole])],
  controllers: [RoleController],
  providers: [RbacService, RoleService, AdminRoleRepository],
  exports: [RbacService, RoleService, AdminRoleRepository],
})
export class RbacModule {}

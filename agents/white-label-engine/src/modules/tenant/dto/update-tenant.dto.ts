import { PartialType } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { CreateTenantDto } from './create-tenant.dto';
import { TenantStatus } from '../entities/tenant.entity';

export class UpdateTenantDto extends PartialType(CreateTenantDto) {
  @IsEnum(TenantStatus)
  @IsOptional()
  status?: TenantStatus;

  @IsOptional()
  isActive?: boolean;
}

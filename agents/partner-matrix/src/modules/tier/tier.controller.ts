import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
} from '@nestjs/swagger';
import { TierService } from './tier.service';
import { CreateTierDto } from './dto/create-tier.dto';
import { UpdateTierDto } from './dto/update-tier.dto';
import { AssignAffiliatesDto } from './dto/assign-affiliates.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard, Roles } from '../auth/guards/roles.guard';

interface AuthenticatedRequest extends Request {
  user?: {
    sub: string;
    tenantId?: string;
    type?: string;
  };
}

@Controller('partner/api/v1/tiers')
@ApiTags('Affiliate Tiers')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class TierController {
  constructor(private readonly tierService: TierService) {}

  private getTenantId(req: AuthenticatedRequest): string {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      throw new BadRequestException('Tenant context required');
    }
    return tenantId;
  }

  @Post()
  @Roles('ADMIN', 'MASTER_AGENT')
  @ApiOperation({ summary: 'Create a new affiliate tier' })
  @ApiResponse({ status: 201, description: 'Tier created successfully' })
  @ApiResponse({ status: 400, description: 'Invalid input data' })
  @ApiResponse({ status: 409, description: 'Tier with same name or level already exists' })
  create(@Req() req: AuthenticatedRequest, @Body() createTierDto: CreateTierDto) {
    const tenantId = this.getTenantId(req);
    return this.tierService.create(tenantId, createTierDto);
  }

  @Get()
  @Roles('ADMIN', 'MASTER_AGENT')
  @ApiOperation({ summary: 'List all affiliate tiers for the tenant' })
  @ApiResponse({ status: 200, description: 'List of tiers retrieved successfully' })
  findAll(@Req() req: AuthenticatedRequest) {
    const tenantId = this.getTenantId(req);
    return this.tierService.findAll(tenantId);
  }

  @Get(':id')
  @Roles('ADMIN', 'MASTER_AGENT')
  @ApiOperation({ summary: 'Get a tier by ID with affiliate count' })
  @ApiParam({ name: 'id', description: 'Tier ID (UUID)' })
  @ApiResponse({ status: 200, description: 'Tier details retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Tier not found' })
  findOne(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.tierService.findOne(tenantId, id);
  }

  @Put(':id')
  @Roles('ADMIN', 'MASTER_AGENT')
  @ApiOperation({ summary: 'Update an existing tier' })
  @ApiParam({ name: 'id', description: 'Tier ID (UUID)' })
  @ApiResponse({ status: 200, description: 'Tier updated successfully' })
  @ApiResponse({ status: 400, description: 'Invalid input data' })
  @ApiResponse({ status: 404, description: 'Tier not found' })
  @ApiResponse({ status: 409, description: 'Tier with same name or level already exists' })
  update(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() updateTierDto: UpdateTierDto,
  ) {
    const tenantId = this.getTenantId(req);
    return this.tierService.update(tenantId, id, updateTierDto);
  }

  @Delete(':id')
  @Roles('ADMIN', 'MASTER_AGENT')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a tier (fails if affiliates are assigned)' })
  @ApiParam({ name: 'id', description: 'Tier ID (UUID)' })
  @ApiResponse({ status: 200, description: 'Tier deleted successfully' })
  @ApiResponse({ status: 400, description: 'Cannot delete default tier' })
  @ApiResponse({ status: 404, description: 'Tier not found' })
  @ApiResponse({ status: 409, description: 'Tier has affiliates assigned' })
  delete(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.tierService.delete(tenantId, id);
  }

  @Post(':id/activate')
  @Roles('ADMIN', 'MASTER_AGENT')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Activate a tier' })
  @ApiParam({ name: 'id', description: 'Tier ID (UUID)' })
  @ApiResponse({ status: 200, description: 'Tier activated successfully' })
  @ApiResponse({ status: 404, description: 'Tier not found' })
  activate(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.tierService.activate(tenantId, id);
  }

  @Post(':id/deactivate')
  @Roles('ADMIN', 'MASTER_AGENT')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Deactivate a tier' })
  @ApiParam({ name: 'id', description: 'Tier ID (UUID)' })
  @ApiResponse({ status: 200, description: 'Tier deactivated successfully' })
  @ApiResponse({ status: 400, description: 'Cannot deactivate default tier' })
  @ApiResponse({ status: 404, description: 'Tier not found' })
  deactivate(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.tierService.deactivate(tenantId, id);
  }

  @Post(':id/assign-affiliates')
  @Roles('ADMIN', 'MASTER_AGENT')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Bulk assign affiliates to a tier' })
  @ApiParam({ name: 'id', description: 'Tier ID (UUID)' })
  @ApiResponse({ status: 200, description: 'Affiliates assigned successfully' })
  @ApiResponse({ status: 400, description: 'Invalid affiliate IDs or tier is inactive' })
  @ApiResponse({ status: 404, description: 'Tier not found' })
  assignAffiliates(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() assignDto: AssignAffiliatesDto,
  ) {
    const tenantId = this.getTenantId(req);
    return this.tierService.assignAffiliates(tenantId, id, assignDto.affiliateIds);
  }
}

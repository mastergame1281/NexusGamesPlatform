import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  ParseBoolPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiQuery,
  ApiParam,
} from '@nestjs/swagger';
import { SportsService } from './sports.service';
import { CreateSportDto } from './dto/create-sport.dto';
import { UpdateSportDto } from './dto/update-sport.dto';
import { TenantId } from '../../common/decorators/tenant.decorator';
import { Roles } from '../../common/decorators/roles.decorator';

@ApiTags('Sports')
@ApiBearerAuth()
@Controller('sports')
export class SportsController {
  constructor(private readonly sportsService: SportsService) {}

  @Post()
  @Roles('admin', 'operator', 'service')
  @ApiOperation({ summary: 'Create a new sport' })
  create(@TenantId() tenantId: string, @Body() dto: CreateSportDto) {
    return this.sportsService.create(tenantId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all sports' })
  @ApiQuery({ name: 'activeOnly', required: false, type: Boolean })
  findAll(
    @TenantId() tenantId: string,
    @Query('activeOnly', new ParseBoolPipe({ optional: true }))
    activeOnly?: boolean,
  ) {
    return this.sportsService.findAll(tenantId, activeOnly);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a sport by ID' })
  @ApiParam({ name: 'id', type: String })
  findOne(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.sportsService.findOne(tenantId, id);
  }

  @Get('slug/:slug')
  @ApiOperation({ summary: 'Get a sport by slug' })
  findBySlug(
    @TenantId() tenantId: string,
    @Param('slug') slug: string,
  ) {
    return this.sportsService.findBySlug(tenantId, slug);
  }

  @Put(':id')
  @Roles('admin', 'operator', 'service')
  @ApiOperation({ summary: 'Update a sport' })
  update(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSportDto,
  ) {
    return this.sportsService.update(tenantId, id, dto);
  }

  @Delete(':id')
  @Roles('admin', 'service')
  @ApiOperation({ summary: 'Delete a sport' })
  remove(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.sportsService.remove(tenantId, id);
  }
}

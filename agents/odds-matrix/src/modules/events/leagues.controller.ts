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
} from '@nestjs/swagger';
import { LeaguesService } from './leagues.service';
import { CreateLeagueDto } from './dto/create-league.dto';
import { UpdateLeagueDto } from './dto/update-league.dto';
import { TenantId } from '../../common/decorators/tenant.decorator';
import { Roles } from '../../common/decorators/roles.decorator';

@ApiTags('Leagues')
@ApiBearerAuth()
@Controller('leagues')
export class LeaguesController {
  constructor(private readonly leaguesService: LeaguesService) {}

  @Post()
  @Roles('admin', 'operator', 'service')
  @ApiOperation({ summary: 'Create a new league' })
  create(@TenantId() tenantId: string, @Body() dto: CreateLeagueDto) {
    return this.leaguesService.create(tenantId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all leagues' })
  @ApiQuery({ name: 'sportId', required: false })
  @ApiQuery({ name: 'activeOnly', required: false, type: Boolean })
  findAll(
    @TenantId() tenantId: string,
    @Query('sportId') sportId?: string,
    @Query('activeOnly', new ParseBoolPipe({ optional: true }))
    activeOnly?: boolean,
  ) {
    return this.leaguesService.findAll(tenantId, sportId, activeOnly);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a league by ID' })
  findOne(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.leaguesService.findOne(tenantId, id);
  }

  @Put(':id')
  @Roles('admin', 'operator', 'service')
  @ApiOperation({ summary: 'Update a league' })
  update(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLeagueDto,
  ) {
    return this.leaguesService.update(tenantId, id, dto);
  }

  @Delete(':id')
  @Roles('admin', 'service')
  @ApiOperation({ summary: 'Delete a league' })
  remove(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.leaguesService.remove(tenantId, id);
  }
}

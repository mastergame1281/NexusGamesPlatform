import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { FeedsService } from './feeds.service';
import { CreateFeedProviderDto } from './dto/create-feed-provider.dto';
import { UpdateFeedProviderDto } from './dto/update-feed-provider.dto';
import { TenantId } from '../../common/decorators/tenant.decorator';
import { Roles } from '../../common/decorators/roles.decorator';

@ApiTags('Feed Providers')
@ApiBearerAuth()
@Controller('feeds')
export class FeedsController {
  constructor(private readonly feedsService: FeedsService) {}

  @Post('providers')
  @Roles('admin', 'service')
  @ApiOperation({ summary: 'Create a new feed provider' })
  create(
    @TenantId() tenantId: string,
    @Body() dto: CreateFeedProviderDto,
  ) {
    return this.feedsService.create(tenantId, dto);
  }

  @Get('providers')
  @Roles('admin', 'operator', 'service')
  @ApiOperation({ summary: 'Get all feed providers' })
  findAll(@TenantId() tenantId: string) {
    return this.feedsService.findAll(tenantId);
  }

  @Get('providers/status')
  @Roles('admin', 'operator', 'service')
  @ApiOperation({ summary: 'Get status of all feed providers' })
  getStatus(@TenantId() tenantId: string) {
    return this.feedsService.getProviderStatus(tenantId);
  }

  @Get('providers/:id')
  @Roles('admin', 'operator', 'service')
  @ApiOperation({ summary: 'Get a feed provider by ID' })
  findOne(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.feedsService.findOne(tenantId, id);
  }

  @Put('providers/:id')
  @Roles('admin', 'service')
  @ApiOperation({ summary: 'Update a feed provider' })
  update(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFeedProviderDto,
  ) {
    return this.feedsService.update(tenantId, id, dto);
  }

  @Post('providers/:id/sync')
  @Roles('admin', 'operator', 'service')
  @ApiOperation({ summary: 'Trigger a manual sync for a feed provider' })
  triggerSync(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.feedsService.triggerSync(tenantId, id);
  }

  @Delete('providers/:id')
  @Roles('admin', 'service')
  @ApiOperation({ summary: 'Delete a feed provider' })
  remove(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.feedsService.remove(tenantId, id);
  }
}

import { Controller, Get, Param, Logger } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { ProviderService } from './provider.service';

@ApiTags('providers')
@Controller('providers')
export class ProviderController {
  private readonly logger = new Logger(ProviderController.name);

  constructor(private readonly providerService: ProviderService) {}

  @Get()
  @ApiOperation({ summary: 'Get all providers' })
  async findAll() {
    return this.providerService.findAll();
  }

  @Get('stats')
  @ApiOperation({ summary: 'Get provider statistics' })
  async getStats() {
    return this.providerService.getProviderStats();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get provider by ID' })
  async findById(@Param('id') id: string) {
    return this.providerService.findById(id);
  }

  @Get('code/:code')
  @ApiOperation({ summary: 'Get provider by code' })
  async findByCode(@Param('code') code: string) {
    return this.providerService.findByCode(code);
  }
}

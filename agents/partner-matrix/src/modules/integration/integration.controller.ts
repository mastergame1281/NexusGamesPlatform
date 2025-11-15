import { Controller, Post, Body } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { IntegrationService } from './integration.service';

@ApiTags('integrations')
@Controller('integrations')
export class IntegrationController {
  constructor(private readonly integrationService: IntegrationService) {}

  @Post('player-registration')
  @ApiOperation({ summary: 'Handle player registration webhook' })
  handlePlayerRegistration(@Body() data: any) {
    return this.integrationService.handlePlayerRegistration(data);
  }

  @Post('player-activity')
  @ApiOperation({ summary: 'Handle player activity webhook' })
  handlePlayerActivity(@Body() data: any) {
    return this.integrationService.handlePlayerActivity(data);
  }
}

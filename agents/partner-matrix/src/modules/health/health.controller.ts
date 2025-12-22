import { Controller, Get } from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator';

@Controller()
@Public()
export class HealthController {
  @Get('health')
  check() {
    return {
      status: 'ok',
      service: 'partner-matrix',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('api/v1/health')
  apiCheck() {
    return {
      status: 'ok',
      service: 'partner-matrix',
      timestamp: new Date().toISOString(),
    };
  }
}

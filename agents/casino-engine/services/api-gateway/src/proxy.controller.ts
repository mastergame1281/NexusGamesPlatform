import { Controller, All, Req, Res } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

@Controller('api')
export class ProxyController {
  private services = {
    games: process.env.GAME_CATALOG_URL || 'http://localhost:3001',
    lobby: process.env.LOBBY_SERVICE_URL || 'http://localhost:3003',
    sessions: process.env.SESSION_SERVICE_URL || 'http://localhost:3004',
    'free-rounds': process.env.FREE_ROUNDS_URL || 'http://localhost:3005',
    content: process.env.CONTENT_SERVICE_URL || 'http://localhost:3006'
  };

  constructor(private httpService: HttpService) {}

  @All('*')
  async proxy(@Req() req: any, @Res() res: any) {
    const path = req.url.replace('/api/', '');
    const service = path.split('/')[0];
    const serviceUrl = this.services[service];

    if (!serviceUrl) {
      return res.status(404).send({ error: 'Service not found' });
    }

    try {
      const response = await firstValueFrom(
        this.httpService.request({
          method: req.method,
          url: `${serviceUrl}/${path.split('/').slice(1).join('/')}`,
          data: req.body,
          headers: req.headers,
          params: req.query
        })
      );

      res.status(response.status).send(response.data);
    } catch (error) {
      res.status(error.response?.status || 500).send(error.response?.data || { error: 'Gateway error' });
    }
  }
}

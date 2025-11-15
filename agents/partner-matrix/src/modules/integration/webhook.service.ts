import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

@Injectable()
export class WebhookService {
  constructor(private http: HttpService) {}

  async send(url: string, data: any) {
    try {
      const response = await firstValueFrom(
        this.http.post(url, data, {
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      return { success: true, response: response.data };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }
}

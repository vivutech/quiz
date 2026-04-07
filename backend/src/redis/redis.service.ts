import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;

  constructor(private readonly config: ConfigService) {
    const url = config.get<string>('REDIS_URL');
    if (!url) {
      this.logger.warn('REDIS_URL chưa cấu hình — bỏ qua Redis');
      return;
    }
    try {
      this.client = new Redis(url, { maxRetriesPerRequest: 3 });
      this.client.on('error', (e) => this.logger.error(e.message));
    } catch (e) {
      this.logger.error('Không kết nối được Redis', e);
    }
  }

  getClient(): Redis | null {
    return this.client;
  }

  async ping(): Promise<string | null> {
    if (!this.client) return null;
    return this.client.ping();
  }

  async onModuleDestroy() {
    if (this.client) {
      await this.client.quit();
    }
  }
}

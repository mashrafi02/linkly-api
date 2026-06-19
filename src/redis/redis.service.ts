import { Injectable, Inject } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from './redis.constants';

@Injectable()
export class RedisService {
  constructor(
    @Inject(REDIS_CLIENT) private redis: Redis,
  ) {}

  async cacheSlug(slug: string, originalUrl: string): Promise<void> {
    await this.redis.set(`slug:${slug}`, originalUrl, 'EX', 86400); // 24 hours
  }

  async getSlug(slug: string): Promise<string | null> {
    return this.redis.get(`slug:${slug}`);
  }

  async invalidateSlug(slug: string): Promise<void> {
    await this.redis.del(`slug:${slug}`);
  }

  async pushToClickQueue(data: object): Promise<void> {
    await this.redis.lpush('click:queue', JSON.stringify(data));
  }

  async getQueueLength(): Promise<number> {
    return this.redis.llen('click:queue');
  }
}

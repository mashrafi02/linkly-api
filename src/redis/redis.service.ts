import { Injectable, Inject } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from './redis.constants';

export interface CachedLink {
  url: string;
  passwordHash: string | null;
  expiresAt: string | null;
  clickLimit: number | null;
}

@Injectable()
export class RedisService {
  constructor(
    @Inject(REDIS_CLIENT) private redis: Redis,
  ) {}

  async cacheLink(slug: string, data: CachedLink): Promise<void> {
    let ttl = 86400; // 24 hours default

    // If link expires, set TTL to remaining time or 24h, whichever is shorter
    if (data.expiresAt) {
      const remaining = Math.floor(
        (new Date(data.expiresAt).getTime() - Date.now()) / 1000,
      );
      if (remaining <= 0) return; // don't cache already-expired links
      ttl = Math.min(ttl, remaining);
    }

    await this.redis.set(`slug:${slug}`, JSON.stringify(data), 'EX', ttl);
  }

  async getCachedLink(slug: string): Promise<CachedLink | null> {
    const raw = await this.redis.get(`slug:${slug}`);
    if (!raw) return null;

    try {
      return JSON.parse(raw) as CachedLink;
    } catch {
      // Stale entry from an older cache format — treat as a miss
      // so the caller falls back to the DB and re-caches correctly.
      return null;
    }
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

  async incrementClickCount(slug: string): Promise<number> {
    return this.redis.incr(`clicks:${slug}`);
  }

  async getClickCount(slug: string): Promise<number> {
    const count = await this.redis.get(`clicks:${slug}`);
    return count ? parseInt(count, 10) : 0;
  }

  async deleteClickCount(slug: string): Promise<void> {
    await this.redis.del(`clicks:${slug}`);
  }
}
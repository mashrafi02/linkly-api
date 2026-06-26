import { Controller, Get, Inject } from '@nestjs/common';
import Redis from 'ioredis';
import { DataSource } from 'typeorm';
import { REDIS_CLIENT } from './redis/redis.constants';
import { SkipThrottle } from '@nestjs/throttler';

@Controller('health')
@SkipThrottle()
export class HealthController {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  @Get()
  check() {
    const dbOk = this.dataSource.isInitialized;
    const redisOk = this.redis.status === 'ready';

    return {
      status: dbOk && redisOk ? 'healthy' : 'degraded',
      postgres: dbOk ? 'connected' : 'disconnected',
      redis: redisOk ? 'connected' : 'disconnected',
    };
  }
}

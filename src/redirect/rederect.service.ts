import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Link } from '../links/link.entity';
import { RedisService } from '../redis/redis.service';

@Injectable()
export class RedirectService {
  constructor(
    @InjectRepository(Link)
    private linkRepo: Repository<Link>,
    private redisService: RedisService,
  ) {}

  async resolve(slug: string): Promise<string> {
    // 1. Check Redis cache first (sub-millisecond)
    const cached = await this.redisService.getSlug(slug);

    if (cached) {
      console.log(`Cache HIT for slug: ${slug}`);
      return cached;
    }

    console.log(`Cache MISS for slug: ${slug}`);

    // 2. Cache miss → check PostgreSQL
    const link = await this.linkRepo.findOne({
      where: { slug, isActive: true },
    });

    if (!link) {
      throw new NotFoundException('Link not found');
    }

    // 3. Re-populate cache for next time
    await this.redisService.cacheSlug(slug, link.originalUrl);

    return link.originalUrl;
  }
}
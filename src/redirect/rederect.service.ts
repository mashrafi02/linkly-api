import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Link } from '../links/link.entity';
import { RedisService } from '../redis/redis.service';
import { ClickEvent } from './interfaces/click-event.interface';

@Injectable()
export class RedirectService {
  constructor(
    @InjectRepository(Link)
    private linkRepo: Repository<Link>,
    private redisService: RedisService,
  ) {}

  async resolve(slug: string): Promise<string> {
    const cached = await this.redisService.getSlug(slug);

    if (cached) {
      return cached;
    }

    const link = await this.linkRepo.findOne({
      where: { slug, isActive: true },
    });

    if (!link) {
      throw new NotFoundException('Link not found');
    }

    await this.redisService.cacheSlug(slug, link.originalUrl);

    return link.originalUrl;
  }

  async trackClick(clickEvent: ClickEvent): Promise<void> {
    // Fire and forget — don't await in the controller
    // so the redirect is never delayed by analytics
    await this.redisService.pushToClickQueue(clickEvent);
  }
}
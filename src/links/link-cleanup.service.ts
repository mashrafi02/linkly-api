import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan } from 'typeorm';
import { Link } from './link.entity';
import { RedisService } from '../redis/redis.service';

@Injectable()
export class LinkCleanupService {
  constructor(
    @InjectRepository(Link)
    private linkRepo: Repository<Link>,
    private redisService: RedisService,
  ) {}

  // Runs every hour
  @Cron(CronExpression.EVERY_HOUR)
  async cleanupExpiredLinks(): Promise<void> {
    // Find all expired links
    const expiredLinks = await this.linkRepo.find({
      where: {
        expiresAt: LessThan(new Date()),
      },
    });

    if (expiredLinks.length === 0) {
      return;
    }

    // Clear cache for each expired link
    for (const link of expiredLinks) {
      await this.redisService.invalidateSlug(link.slug);
    }

    // Batch delete from database (clicks cascade-delete automatically)
    const ids = expiredLinks.map((link) => link.id);
    await this.linkRepo.delete(ids);

    console.log(`Cleanup: deleted ${expiredLinks.length} expired link(s)`);
  }
}
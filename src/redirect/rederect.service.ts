import {
  Injectable,
  NotFoundException,
  GoneException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { Link } from '../links/link.entity';
import { RedisService, CachedLink } from '../redis/redis.service';
import { ClickEvent } from './interfaces/click-event.interface';
import { VerifyPasswordDto } from './dto/verify-password.dto';

export interface ResolveResult {
  url: string;
  requiresPassword: boolean;
}

@Injectable()
export class RedirectService {
  constructor(
    @InjectRepository(Link)
    private linkRepo: Repository<Link>,
    private redisService: RedisService,
  ) {}

  async resolve(slug: string): Promise<ResolveResult> {
    const linkData = await this.getLinkData(slug);

    // Check expiry
    if (linkData.expiresAt) {
      const expiry = new Date(linkData.expiresAt);
      if (expiry < new Date()) {
        await this.deleteLink(slug);
        throw new GoneException('This link has expired and has been removed');
      }
    }

    // Check click limit BEFORE incrementing
    if (linkData.clickLimit) {
      const currentCount = await this.redisService.getClickCount(slug);
      if (currentCount >= linkData.clickLimit) {
        await this.deleteLink(slug);
        throw new GoneException('This link has reached its click limit and has been removed');
      }
    }

    // Check password
    if (linkData.passwordHash) {
      return { url: linkData.url, requiresPassword: true };
    }

    // Increment click count in Redis (fast, no DB hit)
    await this.redisService.incrementClickCount(slug);

    return { url: linkData.url, requiresPassword: false };
  }

  async verifyPassword(slug: string, verifyPasswordDto: VerifyPasswordDto): Promise<string> {
    const linkData = await this.getLinkData(slug);

    // Check expiry
    if (linkData.expiresAt) {
      const expiry = new Date(linkData.expiresAt);
      if (expiry < new Date()) {
        await this.deleteLink(slug);
        throw new GoneException('This link has expired and has been removed');
      }
    }

    // Check click limit
    if (linkData.clickLimit) {
      const currentCount = await this.redisService.getClickCount(slug);
      if (currentCount >= linkData.clickLimit) {
        await this.deleteLink(slug);
        throw new GoneException('This link has reached its click limit and has been removed');
      }
    }

    if (!linkData.passwordHash) {
      await this.redisService.incrementClickCount(slug);
      return linkData.url;
    }

    const valid = await bcrypt.compare(verifyPasswordDto.password, linkData.passwordHash);

    if (!valid) {
      throw new UnauthorizedException('Wrong password');
    }

    // Increment only after successful password verification
    await this.redisService.incrementClickCount(slug);

    return linkData.url;
  }

  async trackClick(clickEvent: ClickEvent): Promise<void> {
    await this.redisService.pushToClickQueue(clickEvent);
  }

  private async getLinkData(slug: string): Promise<CachedLink> {
    const cached = await this.redisService.getCachedLink(slug);
    if (cached) {
      return cached;
    }

    const link = await this.linkRepo.findOne({
      where: { slug, isActive: true },
    });

    if (!link) {
      throw new NotFoundException('Link not found');
    }

    const data: CachedLink = {
      url: link.originalUrl,
      passwordHash: link.passwordHash,
      expiresAt: link.expiresAt ? link.expiresAt.toISOString() : null,
      clickLimit: link.clickLimit,
    };

    await this.redisService.cacheLink(slug, data);

    return data;
  }

  private async deleteLink(slug: string): Promise<void> {
    await this.redisService.invalidateSlug(slug);
    await this.redisService.deleteClickCount(slug);
    await this.linkRepo.delete({ slug });
    console.log(`Link deleted: ${slug}`);
  }
}
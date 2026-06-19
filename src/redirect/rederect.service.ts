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

    // Check expiry — delete the link entirely
    if (linkData.expiresAt) {
      const expiry = new Date(linkData.expiresAt);
      if (expiry < new Date()) {
        await this.deleteExpiredLink(slug);
        throw new GoneException('This link has expired and has been removed');
      }
    }

    if (linkData.passwordHash) {
      return { url: linkData.url, requiresPassword: true };
    }

    return { url: linkData.url, requiresPassword: false };
  }

  async verifyPassword(slug: string, verifyPassword: VerifyPasswordDto): Promise<string> {
    const linkData = await this.getLinkData(slug);

    if (linkData.expiresAt) {
      const expiry = new Date(linkData.expiresAt);
      if (expiry < new Date()) {
        await this.deleteExpiredLink(slug);
        throw new GoneException('This link has expired and has been removed');
      }
    }

    if (!linkData.passwordHash) {
      return linkData.url;
    }

    const valid = await bcrypt.compare(verifyPassword.password, linkData.passwordHash);

    if (!valid) {
      throw new UnauthorizedException('Wrong password');
    }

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
    };

    await this.redisService.cacheLink(slug, data);

    return data;
  }

  private async deleteExpiredLink(slug: string): Promise<void> {
    // Remove from cache
    await this.redisService.invalidateSlug(slug);

    // Remove from database (clicks cascade-delete automatically)
    await this.linkRepo.delete({ slug });

    console.log(`Expired link deleted: ${slug}`);
  }
}
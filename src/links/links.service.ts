import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { Link } from './link.entity';
import { CreateLinkDto } from './dto/create-link.dto';
import { UpdateLinkDto } from './dto/update-link.dto';
import { RedisService, CachedLink } from '../redis/redis.service';
import { generateSlug } from './utils/generate-slug';
import { RESERVED_SLUGS } from './constant/reserved-slugs';

@Injectable()
export class LinksService {
  constructor(
    @InjectRepository(Link)
    private linkRepo: Repository<Link>,
    private redisService: RedisService,
  ) {}

  async create(userId: string, dto: CreateLinkDto): Promise<Link> {
    let slug: string;

    if (dto.customSlug) {
      if (RESERVED_SLUGS.has(dto.customSlug.toLowerCase())) {
        throw new ConflictException('This slug is reserved and cannot be used');
      }
      const existing = await this.linkRepo.findOne({
        where: { slug: dto.customSlug },
      });
      if (existing) {
        throw new ConflictException('This slug is already taken');
      }
      slug = dto.customSlug;
    } else {
      slug = await this.generateUniqueSlug();
    }

    // Hash password if provided
    let passwordHash: string | null = null;
    if (dto.password) {
      passwordHash = await bcrypt.hash(dto.password, 10);
    }

    const link = this.linkRepo.create({
      userId,
      slug,
      originalUrl: dto.originalUrl,
      title: dto.title || null,
      passwordHash,
      expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
      clickLimit: dto.clickLimit || null,
    });

    const saved = await this.linkRepo.save(link);

    await this.cacheLinkData(saved);

    return saved;
  }

  async findAllByUser(userId: string): Promise<Link[]> {
    return this.linkRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: string, userId: string): Promise<Link> {
    const link = await this.linkRepo.findOne({
      where: { id, userId },
    });

    if (!link) {
      throw new NotFoundException('Link not found');
    }

    return link;
  }

  async update(id: string, userId: string, dto: UpdateLinkDto): Promise<Link> {
    const link = await this.findOne(id, userId);

    await this.redisService.invalidateSlug(link.slug);

    if (dto.originalUrl !== undefined) link.originalUrl = dto.originalUrl;
    if (dto.title !== undefined) link.title = dto.title;
    if (dto.isActive !== undefined) link.isActive = dto.isActive;
    if (dto.expiresAt !== undefined) link.expiresAt = new Date(dto.expiresAt);
    if (dto.clickLimit !== undefined) link.clickLimit = dto.clickLimit;

    // Change password
    if (dto.password) {
      link.passwordHash = await bcrypt.hash(dto.password, 10);
    }

    // Remove password entirely
    if (dto.removePassword) {
      link.passwordHash = null;
    }

    const saved = await this.linkRepo.save(link);

    if (saved.isActive) {
      await this.cacheLinkData(saved);
    }

    return saved;
  }

  async remove(id: string, userId: string): Promise<void> {
    const link = await this.findOne(id, userId);
    await this.redisService.invalidateSlug(link.slug);
    await this.redisService.deleteClickCount(link.slug);
    await this.linkRepo.remove(link);
  }

  private async cacheLinkData(link: Link): Promise<void> {
    const cached: CachedLink = {
      url: link.originalUrl,
      passwordHash: link.passwordHash,
      expiresAt: link.expiresAt ? link.expiresAt.toISOString() : null,
      clickLimit: link.clickLimit,
    };
    await this.redisService.cacheLink(link.slug, cached);
  }

  private async generateUniqueSlug(): Promise<string> {
    let slug: string;
    let exists: boolean;

    do {
      slug = generateSlug();
      const found = await this.linkRepo.findOne({ where: { slug } });
      exists = !!found;
    } while (exists);

    return slug;
  }
}
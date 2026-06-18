import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Link } from './link.entity';
import { CreateLinkDto } from './dto/create-link.dto';
import { UpdateLinkDto } from './dto/update-link.dto';
import { generateSlug } from './utils/generate-slug';

@Injectable()
export class LinksService {
  constructor(
    @InjectRepository(Link)
    private linkRepo: Repository<Link>,
  ) {}

  async create(userId: string, dto: CreateLinkDto): Promise<Link> {
    let slug: string;

    if (dto.customSlug) {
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

    const link = this.linkRepo.create({
      userId,
      slug,
      originalUrl: dto.originalUrl,
      title: dto.title || null,
      expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
      clickLimit: dto.clickLimit || null,
    });

    return this.linkRepo.save(link);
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

    if (dto.originalUrl !== undefined) link.originalUrl = dto.originalUrl;
    if (dto.title !== undefined) link.title = dto.title;
    if (dto.isActive !== undefined) link.isActive = dto.isActive;
    if (dto.expiresAt !== undefined) link.expiresAt = new Date(dto.expiresAt);
    if (dto.clickLimit !== undefined) link.clickLimit = dto.clickLimit;

    return this.linkRepo.save(link);
  }

  async remove(id: string, userId: string): Promise<void> {
    const link = await this.findOne(id, userId);
    await this.linkRepo.remove(link);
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

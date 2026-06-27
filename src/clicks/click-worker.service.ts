import { Injectable, Inject, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import Redis from 'ioredis';
import * as geoip from 'geoip-lite';
import { UAParser } from 'ua-parser-js';
import { Click } from './click.entity';
import { Link } from '../links/link.entity';
import { REDIS_CLIENT } from 'src/redis/redis.constants';
import { ClickEvent } from 'src/redirect/interfaces/click-event.interface';


@Injectable()
export class ClickWorkerService implements OnModuleInit, OnModuleDestroy {
  private running = false;

  // Separate Redis connection for BRPOP
  // because BRPOP blocks the connection
  private workerRedis: Redis;

  constructor(
    @InjectRepository(Click)
    private clickRepo: Repository<Click>,
    @InjectRepository(Link)
    private linkRepo: Repository<Link>,
    @Inject(REDIS_CLIENT) private redis: Redis,
  ) {}

  // onModuleInit() {
  //   // Clone the connection config for a dedicated blocking connection
  //   const options = this.redis.options;
  //   this.workerRedis = new Redis({
  //     host: options.host,
  //     port: options.port,
  //   });
  onModuleInit() {
    // Dedicated blocking connection using the same URL
    this.workerRedis = new Redis(process.env.REDIS_URL!, {
      tls: process.env.REDIS_URL?.startsWith('rediss://') ? {} : undefined,
    });

    this.running = true;
    void this.processQueue();
    console.log('Click worker started');
  }

  onModuleDestroy() {
    this.running = false;
    this.workerRedis.disconnect();
    console.log('Click worker stopped');
  }

  private async processQueue(): Promise<void> {
    while (this.running) {
      try {
        // BRPOP blocks until an item is available (5 second timeout)
        const result = await this.workerRedis.brpop('click:queue', 5);

        if (!result) {
          // Timeout, no items — loop again
          continue;
        }

        const [, raw] = result; // result is [key, value]
        const event = JSON.parse(raw) as ClickEvent;

        await this.handleEvent(event);
      } catch (err) {
        if (this.running) {
          console.error('Click worker error:', err);
          // Brief pause before retrying to avoid tight error loops
          await this.sleep(1000);
        }
      }
    }
  }

  private async handleEvent(event: ClickEvent): Promise<void> {
    // 1. Find the link by slug to get linkId
    const link = await this.linkRepo.findOne({
      where: { slug: event.slug },
    });

    if (!link) {
      console.warn(`Link not found for slug: ${event.slug}, skipping`);
      return;
    }

    // 2. Parse IP → country, city
    const geo = this.parseGeo(event.ip);

    // 3. Parse user-agent → device, browser, OS
    const ua = this.parseUserAgent(event.userAgent);

    // 4. Save to database
    const click = this.clickRepo.create({
      linkId: link.id,
      clickedAt: new Date(event.timestamp),
      country: geo.country,
      city: geo.city,
      device: ua.device,
      browser: ua.browser,
      os: ua.os,
      referrer: event.referrer || null,
      utmSource: event.utmSource,
      utmMedium: event.utmMedium,
      utmCampaign: event.utmCampaign,
    });

    await this.clickRepo.save(click);

    console.log(`Click saved: ${event.slug} → ${geo.country || 'unknown'}, ${ua.browser}, ${ua.device}`);
  }

  private parseGeo(ip: string): { country: string | null; city: string | null } {
    // Clean up IPv6 localhost
    const cleanIp = ip === '::1' || ip === '127.0.0.1' ? null : ip;

    if (!cleanIp) {
      return { country: null, city: null };
    }

    // Handle x-forwarded-for (may contain multiple IPs)
    const firstIp = cleanIp.split(',')[0].trim();

    const lookup = geoip.lookup(firstIp);

    if (!lookup) {
      return { country: null, city: null };
    }

    return {
      country: lookup.country,
      city: lookup.city || null,
    };
  }

  private parseUserAgent(userAgent: string): {
    device: string;
    browser: string;
    os: string;
  } {
    const parser = new UAParser(userAgent);
    const result = parser.getResult();

    // Determine device type
    let device = result.device.type || 'desktop';
    if (device === 'mobile' || device === 'tablet') {
      // keep as is
    } else {
      device = 'desktop';
    }

    return {
      device,
      browser: result.browser.name || 'unknown',
      os: result.os.name || 'unknown',
    };
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
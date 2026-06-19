import { Controller, Get, Post, Param, Req, Res, Body } from '@nestjs/common';
import type { Request, Response } from 'express';
import { VerifyPasswordDto } from './dto/verify-password.dto';
import { ClickEvent } from './interfaces/click-event.interface';
import { RedirectService } from './rederect.service';

@Controller('r')
export class RedirectController {
  constructor(private redirectService: RedirectService) {}

  @Get(':slug')
  async redirect(
    @Param('slug') slug: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const result = await this.redirectService.resolve(slug);

    if (result.requiresPassword) {
      return res.status(403).json({
        requiresPassword: true,
        slug,
      });
    }

    this.fireClickEvent(slug, req);

    return res.redirect(301, result.url);
  }

  @Post(':slug/verify')
  async verifyPassword(
    @Param('slug') slug: string,
    @Body() verifyPasswordDto: VerifyPasswordDto,
    @Req() req: Request,
  ) {
    const url = await this.redirectService.verifyPassword(slug, verifyPasswordDto);

    this.fireClickEvent(slug, req);

    return { url };
  }

  private fireClickEvent(slug: string, req: Request): void {
    const query = req.query;

    const clickEvent: ClickEvent = {
      slug,
      ip: (req.headers['x-forwarded-for'] as string) || req.ip || 'unknown',
      userAgent: req.headers['user-agent'] || 'unknown',
      referrer: req.headers['referer'] || '',
      utmSource: (query.utm_source as string) || null,
      utmMedium: (query.utm_medium as string) || null,
      utmCampaign: (query.utm_campaign as string) || null,
      timestamp: Date.now(),
    };

    this.redirectService.trackClick(clickEvent).catch((err) => {
      console.error('Failed to track click:', err);
    });
  }
}
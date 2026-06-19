import { Controller, Get, Param, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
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
    const url = await this.redirectService.resolve(slug);

    // Build click event from request
    const query = req.query;
    const clickEvent: ClickEvent = {
      slug,
      ip: req.headers['x-forwarded-for'] as string || req.ip || 'unknown',
      userAgent: req.headers['user-agent'] || 'unknown',
      referrer: req.headers['referer'] || '',
      utmSource: (query.utm_source as string) || null,
      utmMedium: (query.utm_medium as string) || null,
      utmCampaign: (query.utm_campaign as string) || null,
      timestamp: Date.now(),
    };

    // Push to queue without waiting — redirect goes out immediately
    this.redirectService.trackClick(clickEvent).catch((err) => {
      console.error('Failed to track click:', err);
    });

    return res.redirect(301, url);
  }
}
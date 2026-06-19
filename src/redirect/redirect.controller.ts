import { Controller, Get, Param, Res } from '@nestjs/common';
import type { Response } from 'express';
import { RedirectService } from './rederect.service';

@Controller('r')
export class RedirectController {
  constructor(private redirectService: RedirectService) {}

  @Get(':slug')
  async redirect(
    @Param('slug') slug: string,
    @Res() res: Response,
  ) {
    const url = await this.redirectService.resolve(slug);
    return res.redirect(301, url);
  }
}

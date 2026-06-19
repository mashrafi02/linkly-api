import {
  Controller,
  Get,
  Param,
  Query,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { AnalyticsService } from './analytics.service';
import { AnalyticsQueryDto } from './dto/analytics-query.dto';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';

@Controller('analytics')
@UseGuards(JwtAuthGuard)
export class AnalyticsController {
  constructor(private analyticsService: AnalyticsService) {}

  @Get(':linkId')
  getStats(
    @Param('linkId', ParseUUIDPipe) linkId: string,
    @CurrentUser() user: { id: string },
    @Query() query: AnalyticsQueryDto,
  ) {
    // Default: last 30 days
    const from = query.from
      ? new Date(query.from)
      : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const to = query.to ? new Date(query.to) : new Date();
    // Include the entire "to" day
    to.setHours(23, 59, 59, 999);

    return this.analyticsService.getStats(linkId, user.id, from, to);
  }
}
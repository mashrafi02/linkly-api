import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Click } from '../clicks/click.entity';
import { Link } from '../links/link.entity';
import { User } from '../users/user.entity';
import { getPlanFeatures } from '../common/constants/plan-features';
import { getUserPlan } from '../common/helpers/get-user-plan';

export interface TotalRow {
  total: number;
}

export interface TimeseriesRow {
  date: string;
  clicks: number;
}

export interface BreakdownRow {
  label: string;
  clicks: number;
}

@Injectable()
export class AnalyticsService {
  constructor(
    @InjectRepository(Click)
    private clickRepo: Repository<Click>,
    @InjectRepository(Link)
    private linkRepo: Repository<Link>,
    @InjectRepository(User)
    private userRepo: Repository<User>,
    private dataSource: DataSource,
  ) {}

  async getStats(linkId: string, userId: string, from: Date, to: Date) {
    // Verify link belongs to this user
    const link = await this.linkRepo.findOne({
      where: { id: linkId, userId },
    });

    if (!link) {
      throw new NotFoundException('Link not found');
    }

    if (!link) {
      throw new NotFoundException('Link not found');
    }

    // Enforce analytics retention by plan
    const plan = await getUserPlan(this.dataSource, userId);
    const features = getPlanFeatures(plan);

    if (features.analyticsRetentionDays !== Infinity) {
      const earliest = new Date(
        Date.now() - features.analyticsRetentionDays * 24 * 60 * 60 * 1000,
      );
      if (from < earliest) {
        from = earliest;
      }
    }

    const params = [linkId, from, to];

    // Run all queries in parallel
    const [
      totalResult,
      timeseries,
      countries,
      devices,
      browsers,
      osList,
      referrers,
    ] = await Promise.all([
      this.clickRepo.query<TotalRow[]>(
        `SELECT COUNT(*)::int as total
         FROM clicks
         WHERE "linkId" = $1 AND "clickedAt" >= $2 AND "clickedAt" <= $3`,
        params,
      ),
      this.clickRepo.query<TimeseriesRow[]>(
        `SELECT "clickedAt"::date as date, COUNT(*)::int as clicks
         FROM clicks
         WHERE "linkId" = $1 AND "clickedAt" >= $2 AND "clickedAt" <= $3
         GROUP BY "clickedAt"::date
         ORDER BY date ASC`,
        params,
      ),
      this.getBreakdown('country', params),
      this.getBreakdown('device', params),
      this.getBreakdown('browser', params),
      this.getBreakdown('os', params),
      this.getBreakdown('referrer', params),
    ]);

    return {
      totalClicks: totalResult[0]?.total || 0,
      timeseries,
      countries,
      devices,
      browsers,
      os: osList,
      referrers,
    };
  }

  private async getBreakdown(
    column: string,
    params: unknown[],
  ): Promise<BreakdownRow[]> {
    const allowed = ['country', 'device', 'browser', 'os', 'referrer'];
    if (!allowed.includes(column)) {
      throw new Error(`Invalid column: ${column}`);
    }

    return this.clickRepo.query<BreakdownRow[]>(
      `SELECT COALESCE("${column}", 'unknown') as label, COUNT(*)::int as clicks
       FROM clicks
       WHERE "linkId" = $1 AND "clickedAt" >= $2 AND "clickedAt" <= $3
       GROUP BY COALESCE("${column}", 'unknown')
       ORDER BY clicks DESC
       LIMIT 20`,
      params,
    );
  }
}

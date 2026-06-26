import { Controller, Post, Get, Body, UseGuards } from '@nestjs/common';
import { BillingService } from './billing.service';
import { SubscribeDto } from './dto/subscribe.dto';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';

@Controller('billing')
@UseGuards(JwtAuthGuard)
export class BillingController {
  constructor(private billingService: BillingService) {}

  @Post('subscribe')
  subscribe(
    @CurrentUser() user: { id: string },
    @Body() dto: SubscribeDto,
  ) {
    return this.billingService.createSubscription(user.id, dto.plan);
  }

  @Get('status')
  getStatus(@CurrentUser() user: { id: string }) {
    return this.billingService.getStatus(user.id);
  }

  @Post('cancel')
  cancel(@CurrentUser() user: { id: string }) {
    return this.billingService.cancelSubscription(user.id);
  }
}
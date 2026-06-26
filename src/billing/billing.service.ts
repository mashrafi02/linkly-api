import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import Stripe from 'stripe';
import { User } from '../users/user.entity';

@Injectable()
export class BillingService {
  private stripe: Stripe;
  private proPriceId: string;
  private businessPriceId: string;

  constructor(
    private config: ConfigService,
    @InjectRepository(User)
    private userRepo: Repository<User>,
  ) {
    this.stripe = new Stripe(this.config.getOrThrow<string>('STRIPE_SECRET_KEY'), {
      apiVersion: '2026-06-24.dahlia',
    });
    this.proPriceId = this.config.getOrThrow<string>('STRIPE_PRO_PRICE_ID');
    this.businessPriceId = this.config.getOrThrow<string>('STRIPE_BUSINESS_PRICE_ID');
  }

  async createSubscription(
    userId: string,
    plan: 'pro' | 'business',
  ): Promise<{ clientSecret: string; subscriptionId: string }> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    if (user.plan === plan) {
      throw new BadRequestException(`You are already on the ${plan} plan`);
    }

    // Create or reuse Stripe customer
    let customerId = user.stripeCustomerId;

    if (!customerId) {
      const customer = await this.stripe.customers.create({
        email: user.email,
        metadata: { userId: user.id },
      });
      customerId = customer.id;
      await this.userRepo.update(user.id, { stripeCustomerId: customerId });
    }

    // Cancel existing subscription if upgrading
    if (user.plan !== 'free') {
      await this.cancelExistingSubscription(customerId);
    }

    // Create subscription (incomplete until payment confirmed)
    const priceId = plan === 'pro' ? this.proPriceId : this.businessPriceId;

    const subscription = await this.stripe.subscriptions.create({
      customer: customerId,
      items: [{ price: priceId }],
      payment_behavior: 'default_incomplete',
      payment_settings: {
        save_default_payment_method: 'on_subscription',
      },
      expand: ['latest_invoice.confirmation_secret'],
      metadata: { userId: user.id, plan },
    });

    const invoice = subscription.latest_invoice as Stripe.Invoice;

    return {
      clientSecret: invoice.confirmation_secret!.client_secret,
      subscriptionId: subscription.id,
    };
  }

  async getStatus(userId: string) {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    let subscription: {
      id: string;
      status: Stripe.Subscription.Status;
      currentPeriodEnd: Date;
      cancelAtPeriodEnd: boolean;
    } | null = null;

    if (user.stripeCustomerId) {
      const subs = await this.stripe.subscriptions.list({
        customer: user.stripeCustomerId,
        status: 'active',
        limit: 1,
      });

      if (subs.data.length > 0) {
        const sub = subs.data[0];
        subscription = {
          id: sub.id,
          status: sub.status,
          currentPeriodEnd: new Date(sub.items.data[0].current_period_end * 1000),
          cancelAtPeriodEnd: sub.cancel_at_period_end,
        };
      }
    }

    return {
      plan: user.plan,
      subscription,
    };
  }

  async cancelSubscription(userId: string) {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    if (!user.stripeCustomerId) {
      throw new BadRequestException('No active subscription');
    }

    const subs = await this.stripe.subscriptions.list({
      customer: user.stripeCustomerId,
      status: 'active',
      limit: 1,
    });

    if (subs.data.length === 0) {
      throw new BadRequestException('No active subscription');
    }

    // Cancel at period end (user keeps access until billing cycle ends)
    await this.stripe.subscriptions.update(subs.data[0].id, {
      cancel_at_period_end: true,
    });

    return { message: 'Subscription will cancel at end of billing period' };
  }

  // Called by webhook
  async handleSubscriptionUpdate(subscription: Stripe.Subscription) {
    const userId = subscription.metadata.userId;
    const plan = subscription.metadata.plan;

    if (!userId) return;

    if (subscription.status === 'active' && plan) {
      await this.userRepo.update(userId, { plan });
      console.log(`User ${userId} upgraded to ${plan}`);
    }
  }

  // Called by webhook
  async handleSubscriptionDeleted(subscription: Stripe.Subscription) {
    const userId = subscription.metadata.userId;
    if (!userId) return;

    await this.userRepo.update(userId, { plan: 'free' });
    console.log(`User ${userId} downgraded to free`);
  }

  private async cancelExistingSubscription(customerId: string) {
    const subs = await this.stripe.subscriptions.list({
      customer: customerId,
      status: 'active',
    });

    for (const sub of subs.data) {
      await this.stripe.subscriptions.cancel(sub.id);
    }
  }
}
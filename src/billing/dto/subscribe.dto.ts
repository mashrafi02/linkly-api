import { IsIn } from 'class-validator';

export class SubscribeDto {
  @IsIn(['pro', 'business'])
  plan: 'pro' | 'business';
}
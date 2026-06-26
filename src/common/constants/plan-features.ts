export const PLAN_FEATURES = {
  free: {
    maxLinks: 20,
    analyticsRetentionDays: 7,
    qrFormats: ['png'] as string[],
    passwordProtection: false,
    linkExpiry: false,
    clickLimits: false,
    utmTracking: false,
  },
  pro: {
    maxLinks: Infinity,
    analyticsRetentionDays: Infinity,
    qrFormats: ['png', 'svg'] as string[],
    passwordProtection: true,
    linkExpiry: true,
    clickLimits: true,
    utmTracking: true,
  },
  business: {
    maxLinks: Infinity,
    analyticsRetentionDays: Infinity,
    qrFormats: ['png', 'svg'] as string[],
    passwordProtection: true,
    linkExpiry: true,
    clickLimits: true,
    utmTracking: true,
  },
} as const;

export type PlanName = keyof typeof PLAN_FEATURES;

export function getPlanFeatures(plan: string) {
  return PLAN_FEATURES[plan as PlanName] || PLAN_FEATURES.free;
}
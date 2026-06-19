export interface ClickEvent {
  slug: string;
  ip: string;
  userAgent: string;
  referrer: string;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  timestamp: number;
}
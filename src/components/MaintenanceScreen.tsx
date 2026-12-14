import { Lock, Send } from 'lucide-react';
import { safeHref } from '../lib/url';
import type { SiteSettings } from '../types/raavankingx';
import { BrandMark } from './BrandMark';

interface MaintenanceScreenProps {
  siteSettings: SiteSettings;
}

export function MaintenanceScreen({ siteSettings }: MaintenanceScreenProps) {
  return (
    <div className="min-h-screen rkx-ambient-bg flex flex-col items-center justify-center px-6 py-12">
      <div className="max-w-xl w-full rounded-[26px] border rkx-card p-8 md:p-10 text-center">
        <div className="flex justify-center">
          <BrandMark
            brandName={siteSettings.brandName}
            logoUrl={siteSettings.logoUrl}
            size="lg"
            shape="square"
            animated
          />
        </div>

        <div className="mt-6 inline-flex items-center gap-2 text-xs font-semibold rkx-text-accent">
          <Lock className="h-3.5 w-3.5" />
          <span>Website Access Paused</span>
        </div>

        <h1 className="mt-3 text-2xl md:text-3xl font-bold rkx-text-primary text-balance">
          {siteSettings.maintenanceTitle || 'Portal Temporarily Closed'}
        </h1>

        <p className="mt-3 text-sm md:text-base rkx-text-muted leading-relaxed">
          {siteSettings.maintenanceMessage ||
            'The administrator has temporarily closed public access. Please check back shortly.'}
        </p>

        {siteSettings.telegramEnabled && safeHref(siteSettings.telegramUrl) && (
          <div className="mt-8 flex justify-center">
            <a
              href={safeHref(siteSettings.telegramUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-2xl rkx-cta-primary px-6 py-3 text-sm font-bold shadow-[0_10px_30px_rgba(56,189,248,0.22)] hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
            >
              <Send className="h-4 w-4" />
              Join {siteSettings.telegramChannelName || 'Telegram'}
            </a>
          </div>
        )}

        <p className="mt-8 text-[11px] uppercase tracking-[0.18em] rkx-text-muted">
          {siteSettings.poweredByText}
        </p>
      </div>
    </div>
  );
}

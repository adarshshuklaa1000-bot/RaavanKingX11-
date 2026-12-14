import { motion } from 'motion/react';
import type { SiteLoadingAnimation } from '../types/raavankingx';
import { BrandMark } from './BrandMark';

interface LoadingScreenProps {
  brandName: string;
  poweredByText: string;
  logoUrl: string;
  loadingLogoUrl?: string;
  loadingAnimation?: SiteLoadingAnimation;
}

export function LoadingScreen({
  brandName,
  poweredByText,
  logoUrl,
  loadingLogoUrl,
  loadingAnimation = 'orbit',
}: LoadingScreenProps) {
  const effectiveLogo = (loadingLogoUrl || '').trim() || logoUrl;

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center rkx-ambient-bg px-6"
    >
      <div className="relative flex flex-col items-center text-center max-w-md w-full">
        <BrandMark
          brandName={brandName}
          logoUrl={effectiveLogo}
          size="lg"
          animated={loadingAnimation !== 'none'}
          animationStyle={loadingAnimation}
        />

        <motion.h1
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.1 }}
          className="mt-8 text-3xl font-extrabold tracking-tight rkx-text-primary"
        >
          {brandName}
        </motion.h1>

        <p className="mt-2 text-sm rkx-text-muted">
          Initializing secure study &amp; key verification portal
        </p>

        <div className="mt-6 h-1.5 w-64 overflow-hidden rounded-full rkx-surface-2 border rkx-border">
          <div className="h-full w-1/2 rounded-full rkx-cta-primary rkx-shimmer" />
        </div>

        <p className="mt-6 text-xs font-semibold rkx-text-brand-accent tracking-wide">
          {poweredByText}
        </p>
      </div>
    </motion.div>
  );
}

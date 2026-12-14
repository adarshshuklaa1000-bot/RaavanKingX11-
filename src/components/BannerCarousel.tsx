import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import { handleBannerError, safeHref } from '../lib/url';
import type { HomeBannerSlide } from '../types/raavankingx';

interface BannerCarouselProps {
  slides: HomeBannerSlide[];
  fallbackUrl?: string;
  fallbackTitle?: string;
  brandName: string;
}

export function BannerCarousel({
  slides,
  fallbackUrl,
  fallbackTitle,
  brandName,
}: BannerCarouselProps) {
  const effectiveSlides: HomeBannerSlide[] =
    slides && slides.length > 0
      ? slides.slice(0, 7)
      : fallbackUrl
        ? [
            {
              id: 'legacy_1',
              imageUrl: fallbackUrl,
              title: fallbackTitle || '',
              textStyle: 'white',
              textPosition: 'bottom',
            },
          ]
        : [];

  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    setActiveIndex(0);
  }, [effectiveSlides.length]);

  useEffect(() => {
    if (effectiveSlides.length <= 1 || paused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % effectiveSlides.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [effectiveSlides.length, paused]);

  if (effectiveSlides.length === 0) {
    return null;
  }

  const current = effectiveSlides[activeIndex % effectiveSlides.length];
  const safeBannerLink = safeHref(current.linkUrl);
  const hasOverlay = Boolean(current.title || current.subtitle || safeBannerLink);
  const isCentered = current.textPosition === 'center';
  const textStyle = current.textStyle || 'white';

  return (
    <div
      className="relative overflow-hidden rounded-[28px] border rkx-border rkx-card"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="relative aspect-[16/8] sm:aspect-[16/7] min-h-[250px] sm:min-h-[340px] max-h-[500px] w-full overflow-hidden rkx-surface">
        <img
          src={current.imageUrl}
          alt={current.title || `${brandName} Banner ${activeIndex + 1}`}
          referrerPolicy="no-referrer"
          onError={handleBannerError}
          className="h-full w-full object-cover transition-opacity duration-300"
        />

        {hasOverlay && (
          <div
            className={`absolute inset-0 flex px-5 sm:px-9 py-6 sm:py-8 ${
              isCentered
                ? 'flex-col items-center justify-center text-center bg-black/50'
                : 'items-end justify-between gap-4 bg-gradient-to-t from-black/85 via-black/35 to-transparent'
            }`}
          >
            <div className={`space-y-2 ${isCentered ? 'max-w-2xl' : 'max-w-2xl'}`}>
              {current.title && (
                <h2
                  className={`font-display text-xl sm:text-3xl md:text-4xl font-extrabold tracking-tight drop-shadow-md text-balance leading-tight ${
                    textStyle === 'red_white'
                      ? 'inline-block rounded-xl bg-red-600 px-4 py-1.5 text-white shadow-xl border border-white/25'
                      : textStyle === 'orange'
                        ? 'text-orange-400'
                        : textStyle === 'gold'
                          ? 'text-amber-300'
                          : 'text-white'
                  }`}
                >
                  {current.title}
                </h2>
              )}

              {current.subtitle && (
                <p
                  className={`text-xs sm:text-base font-semibold leading-snug drop-shadow ${
                    textStyle === 'red_white'
                      ? 'text-white bg-black/65 inline-block rounded-lg px-3 py-1 border border-red-500/40'
                      : 'text-slate-100'
                  }`}
                >
                  {current.subtitle}
                </p>
              )}

              {isCentered && safeBannerLink && (
                <div className="pt-2">
                  <a
                    href={safeBannerLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs sm:text-sm font-extrabold shadow-lg whitespace-nowrap ${
                      textStyle === 'red_white'
                        ? 'bg-white text-red-600 hover:bg-red-50'
                        : 'rkx-cta-primary'
                    }`}
                  >
                    Open Link
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              )}
            </div>

            {!isCentered && safeBannerLink && (
              <a
                href={safeBannerLink}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold shadow-lg whitespace-nowrap shrink-0 ${
                  textStyle === 'red_white'
                    ? 'bg-red-600 text-white border border-white/30 hover:bg-red-700'
                    : 'rkx-cta-primary'
                }`}
              >
                Open Link
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        )}

        {effectiveSlides.length > 1 && (
          <>
            <button
              type="button"
              onClick={() =>
                setActiveIndex((prev) => (prev - 1 + effectiveSlides.length) % effectiveSlides.length)
              }
              aria-label="Previous banner"
              className="absolute left-3 top-1/2 -translate-y-1/2 rounded-xl bg-black/55 hover:bg-black/80 border border-white/15 p-2.5 text-white backdrop-blur-sm transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setActiveIndex((prev) => (prev + 1) % effectiveSlides.length)}
              aria-label="Next banner"
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-xl bg-black/55 hover:bg-black/80 border border-white/15 p-2.5 text-white backdrop-blur-sm transition-colors"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            <div className="absolute top-3.5 right-3.5 rounded-lg bg-black/65 border border-white/15 px-3 py-1 font-mono-tabular text-[11px] font-bold text-white backdrop-blur-sm">
              {activeIndex + 1} / {effectiveSlides.length}
            </div>
          </>
        )}
      </div>

      {effectiveSlides.length > 1 && (
        <div className="flex items-center justify-center gap-2 py-3 px-4 border-t rkx-border rkx-surface">
          {effectiveSlides.map((slide, idx) => (
            <button
              key={slide.id || idx}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`View banner ${idx + 1}`}
              className={`h-2 rounded-full transition-all ${
                idx === activeIndex ? 'w-7 rkx-cta-primary' : 'w-2 bg-slate-500/40 hover:bg-slate-400/70'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { DEFAULT_LOGO_URL } from '../lib/url';
import type { SiteLoadingAnimation } from '../types/raavankingx';

interface BrandMarkProps {
  brandName: string;
  logoUrl: string;
  size?: 'sm' | 'md' | 'lg';
  animated?: boolean;
  animationStyle?: SiteLoadingAnimation;
  shape?: 'circle' | 'square';
}

export function BrandMark({
  brandName,
  logoUrl,
  size = 'md',
  animated = true,
  animationStyle,
  shape = 'circle',
}: BrandMarkProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [triedDefault, setTriedDefault] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    setTriedDefault(false);
  }, [logoUrl]);

  const effectiveSrc = triedDefault ? DEFAULT_LOGO_URL : (logoUrl || '').trim() || DEFAULT_LOGO_URL;
  const activeAnim: SiteLoadingAnimation = !animated ? 'none' : animationStyle || 'orbit';

  const dims =
    size === 'lg'
      ? 'h-20 w-20'
      : size === 'md'
        ? 'h-14 w-14'
        : 'h-9 w-9';

  const outerRingDims =
    size === 'lg' ? 'h-24 w-24' : size === 'md' ? 'h-18 w-18' : 'h-12 w-12';
  const innerRingDims =
    size === 'lg' ? 'h-22 w-22' : size === 'md' ? 'h-16 w-16' : 'h-10 w-10';

  const isSquare = shape === 'square';
  const containerAnimClass =
    activeAnim === 'orbit'
      ? 'rkx-pulse-scale'
      : activeAnim === 'float'
        ? 'rkx-anim-float'
        : activeAnim === 'flip3d'
          ? 'rkx-anim-flip3d'
          : activeAnim === 'pulse'
            ? 'rkx-pulse-scale'
            : '';

  return (
    <div className="relative inline-flex items-center justify-center shrink-0">
      {activeAnim === 'orbit' && !isSquare && (
        <>
          <svg
            viewBox="0 0 100 100"
            className={`absolute -inset-2 pointer-events-none rkx-spin-slow ${outerRingDims}`}
            aria-hidden="true"
          >
            <circle
              cx="50"
              cy="50"
              r="46"
              fill="none"
              stroke="url(#rkxGoldOrbit)"
              strokeWidth="1.5"
              strokeDasharray="18 10 6 10"
              strokeLinecap="round"
            />
            <defs>
              <linearGradient id="rkxGoldOrbit" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FBBF24" />
                <stop offset="50%" stopColor="#22D3EE" />
                <stop offset="100%" stopColor="#A855F7" />
              </linearGradient>
            </defs>
          </svg>
          <svg
            viewBox="0 0 100 100"
            className={`absolute -inset-1 pointer-events-none rkx-spin-reverse ${innerRingDims}`}
            aria-hidden="true"
          >
            <circle
              cx="50"
              cy="50"
              r="44"
              fill="none"
              stroke="rgba(251, 191, 36, 0.35)"
              strokeWidth="1"
              strokeDasharray="4 14"
            />
          </svg>
        </>
      )}

      {activeAnim === 'pulse' && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-2 ${
            isSquare ? 'rounded-2xl' : 'rounded-full'
          } border-2 border-cyan-400/75 shadow-[0_0_24px_rgba(34,211,238,0.45)] rkx-anim-neon-ring`}
        />
      )}

      {activeAnim === 'radar' && (
        <>
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute -inset-1.5 ${
              isSquare ? 'rounded-2xl' : 'rounded-full'
            } border-2 border-amber-400/70 rkx-anim-radar-1`}
          />
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute -inset-1.5 ${
              isSquare ? 'rounded-2xl' : 'rounded-full'
            } border-2 border-cyan-400/60 rkx-anim-radar-2`}
          />
        </>
      )}

      <div
        className={`relative overflow-hidden ${
          isSquare
            ? 'rounded-2xl border-2 border-amber-400/90 bg-[#0D1326] shadow-[0_0_24px_rgba(245,158,11,0.28)]'
            : 'rounded-full border border-amber-400/50 bg-[#0D1326] shadow-[0_0_24px_rgba(245,158,11,0.22)]'
        } flex items-center justify-center ${dims} ${containerAnimClass}`}
      >
        {!imgFailed && effectiveSrc ? (
          <img
            src={effectiveSrc}
            alt={`${brandName} emblem`}
            referrerPolicy="no-referrer"
            onError={() => {
              if (!triedDefault && effectiveSrc !== DEFAULT_LOGO_URL) {
                setTriedDefault(true);
              } else {
                setImgFailed(true);
              }
            }}
            className="h-full w-full object-cover"
          />
        ) : (
          <svg viewBox="0 0 64 64" className="h-3/4 w-3/4 text-amber-400" fill="none" aria-hidden="true">
            <path
              d="M12 44L16 22L27 31L32 14L37 31L48 22L52 44H12Z"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinejoin="round"
              fill="rgba(251, 191, 36, 0.14)"
            />
            <path d="M14 50H50" stroke="#22D3EE" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
        )}
      </div>
    </div>
  );
}

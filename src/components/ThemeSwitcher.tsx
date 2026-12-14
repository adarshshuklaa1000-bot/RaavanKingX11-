import { Moon, Palette, Sparkles, Sun, Type } from 'lucide-react';
import type { SiteTextAccent, SiteThemeMode } from '../types/raavankingx';

interface ThemeSwitcherProps {
  themeMode: SiteThemeMode;
  textAccent: SiteTextAccent;
  onChangeTheme: (mode: SiteThemeMode) => void;
  onToggleAccent: (accent: SiteTextAccent) => void;
  compact?: boolean;
}

export function ThemeSwitcher({
  themeMode,
  textAccent,
  onChangeTheme,
  onToggleAccent,
  compact = false,
}: ThemeSwitcherProps) {
  const modes: Array<{ id: SiteThemeMode; label: string; icon: typeof Sun }> = [
    { id: 'red_white', label: 'Red & White', icon: Sparkles },
    { id: 'obsidian', label: 'Obsidian', icon: Sparkles },
    { id: 'white', label: 'White', icon: Sun },
    { id: 'black', label: 'Black', icon: Moon },
  ];

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5 rounded-2xl border rkx-border rkx-surface p-1">
      {!compact && (
        <span className="inline-flex items-center gap-1 px-2 text-[11px] font-semibold rkx-text-muted">
          <Palette className="h-3 w-3" />
          Theme
        </span>
      )}

      {modes.map((m) => {
        const Icon = m.icon;
        const active = themeMode === m.id;
        return (
          <button
            key={m.id}
            type="button"
            onClick={() => onChangeTheme(m.id)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition-all whitespace-nowrap shrink-0 ${
              active
                ? 'rkx-cta-primary shadow-sm'
                : 'rkx-text-muted hover:opacity-90'
            }`}
          >
            <Icon className="h-3 w-3" />
            {m.label}
          </button>
        );
      })}

      <button
        type="button"
        onClick={() => onToggleAccent(textAccent === 'orange' ? 'default' : 'orange')}
        className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition-all whitespace-nowrap shrink-0 ${
          textAccent === 'orange'
            ? 'border-orange-500 bg-orange-500 text-white shadow-sm'
            : 'rkx-border rkx-surface-2 text-orange-500 hover:border-orange-400/60'
        }`}
        title="Toggle vibrant Orange Text Theme"
      >
        <Type className="h-3 w-3" />
        Orange Text
      </button>
    </div>
  );
}

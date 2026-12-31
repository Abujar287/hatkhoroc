import React, { useState, useMemo, useCallback } from 'react';
import { Palette, Check } from 'lucide-react';
import { APP_THEMES, AppThemeId, applyAppTheme, getSavedAppTheme, saveUserLocalTheme } from '../constants/themes';

interface ThemeTabProps {
  currentTheme?: AppThemeId;
  onSelectTheme?: (theme: AppThemeId) => void;
  lang: 'en' | 'bn';
  t: (en: string, bn: string) => string;
}

export const ThemeTab: React.FC<ThemeTabProps> = React.memo(({
  currentTheme,
  onSelectTheme,
  t
}) => {
  const [localTheme, setLocalTheme] = useState<AppThemeId>(() => currentTheme ?? getSavedAppTheme());
  const activeTheme = currentTheme ?? localTheme;

  const themes = useMemo(() => APP_THEMES, []);

  const handleSelect = useCallback((id: AppThemeId) => {
    applyAppTheme(id);
    setLocalTheme(id);
    try {
      const savedUser = localStorage.getItem('active_user_v2');
      if (savedUser) {
        const parsed = JSON.parse(savedUser);
        if (parsed?.username) {
          saveUserLocalTheme(parsed.username, id);
        }
      }
    } catch {}
    if (onSelectTheme) {
      onSelectTheme(id);
    }
  }, [onSelectTheme]);

  return (
    <div className="w-full max-w-xl mx-auto space-y-3 pb-16 pt-1 px-0.5 sm:px-3 select-none">
      <div className="rounded-2xl bg-[#1B1F26]/95 border border-white/10 px-4 py-3 shadow-lg shadow-black/25 flex items-center gap-3">
        <div
          className="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0"
          style={{
            backgroundColor: 'var(--theme-accent-soft, rgba(14, 165, 233, 0.15))',
            borderColor: 'var(--theme-border-strong, rgba(56, 189, 248, 0.30))',
            color: 'var(--theme-accent, #7DD3FC)'
          }}
        >
          <Palette className="w-4.5 h-4.5" />
        </div>
        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-extrabold text-white tracking-tight truncate">
            {t('Theme', 'থিম')}
          </h2>
          <p className="text-[11px] text-zinc-400 truncate">
            {t('Select a theme — contrast adjusts automatically', 'পছন্দের থিম বেছে নিন — কনট্রাস্ট অটো সেট হবে')}
          </p>
        </div>
      </div>

      <div className="rounded-2xl bg-[#1B1F26]/95 border border-white/10 divide-y divide-white/[0.07] overflow-hidden shadow-lg shadow-black/25">
        {themes.map(theme => {
          const isSelected = activeTheme === theme.id;
          return (
            <button
              key={theme.id}
              type="button"
              onClick={() => handleSelect(theme.id)}
              className={`w-full px-3.5 py-3 flex items-center justify-between gap-3 transition-colors duration-100 cursor-pointer active:scale-[0.995] ${
                isSelected
                  ? 'bg-white/[0.07]'
                  : 'bg-transparent hover:bg-white/[0.04]'
              }`}
            >
              <span className="text-sm font-bold text-white truncate">
                {theme.name}
              </span>

              <div className="flex items-center gap-3 shrink-0">
                <div className="flex items-center gap-1.5">
                  {theme.swatches.map((color, idx) => (
                    <span
                      key={idx}
                      className="w-4 h-4 rounded-full border shadow-xs"
                      style={{
                        backgroundColor: color,
                        borderColor: 'var(--theme-border-strong, rgba(255, 255, 255, 0.25))'
                      }}
                    />
                  ))}
                </div>

                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center border transition-colors duration-100 ${
                    isSelected
                      ? 'bg-sky-500 border-sky-300 text-white'
                      : 'bg-transparent border-white/15 text-transparent'
                  }`}
                  style={
                    isSelected
                      ? {
                          backgroundColor: 'var(--theme-accent, #0EA5E9)',
                          borderColor: 'var(--theme-accent-hover, #7DD3FC)',
                          color: 'var(--theme-on-accent, #FFFFFF)'
                        }
                      : undefined
                  }
                >
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
});

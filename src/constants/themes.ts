export type AppThemeId =
  | 'default'
  | 'porcelain_light'
  | 'sage_mist'
  | 'slate_forest'
  | 'carbon_charcoal'
  | 'deep_emerald'
  | 'midnight_teal';

export const APP_THEME_STORAGE_KEY = 'app_theme_v1';

export interface ThemeSeed {
  id: AppThemeId;
  isLight: boolean;
  nameEn: string;
  nameBn: string;
  baseBg: string;
  surfaceBg: string;
  cardBg: string;
  elevatedBg: string;
  heroFrom: string;
  heroVia: string;
  heroTo: string;
  dockBg: string;
  headerBg: string;
  accent: string;
  accentHover: string;
  accentSoft: string;
  incomeColor: string;
  expenseColor: string;
  warningText: string;
  positiveBg: string;
  negativeBg: string;
  warningBg: string;
  activePillBg: string;
  activePillText: string;
  borderSubtle: string;
  borderStrong: string;
  tileBg: string;
  tileHoverBg: string;
  inputBg: string;
  inputBorder: string;
  donutTrack: string;
  glowColor: string;
  toastBg: string;
  toastBorder: string;
  fabFrom: string;
  fabVia: string;
  fabTo: string;
  dueBannerBg: string;
  dueBannerText: string;
  dueBtnBg: string;
  dueBtnText: string;
  swatchColors: [string, string, string];
}

export interface DerivedThemeTokens extends ThemeSeed {
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textOnAccent: string;
  incomeText: string;
  expenseText: string;
  contrastRatioPrimary: number;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean.split('').map(c => c + c).join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function toLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function pickAccessibleText(
  bgHex: string,
  lightCandidate: string,
  darkCandidate: string
): string {
  return getContrastRatio(bgHex, lightCandidate) >= getContrastRatio(bgHex, darkCandidate)
    ? lightCandidate
    : darkCandidate;
}

function deriveThemeTokens(seed: ThemeSeed): DerivedThemeTokens {
  const textPrimary = seed.isLight
    ? pickAccessibleText(seed.cardBg, '#FFFFFF', '#0F172A')
    : pickAccessibleText(seed.cardBg, '#FFFFFF', '#0F172A');
  const textSecondary = seed.isLight ? '#334155' : '#CBD5E1';
  const textMuted = seed.isLight ? '#475569' : '#94A3B8';
  const textOnAccent = pickAccessibleText(seed.accent, '#FFFFFF', '#09090B');

  return {
    ...seed,
    textPrimary,
    textSecondary,
    textMuted,
    textOnAccent,
    incomeText: seed.incomeColor,
    expenseText: seed.expenseColor,
    contrastRatioPrimary: Number(getContrastRatio(seed.cardBg, textPrimary).toFixed(2))
  };
}

const THEME_SEEDS: ThemeSeed[] = [
  {
    id: 'default',
    isLight: false,
    nameEn: 'Default',
    nameBn: 'ডিফল্ট',
    baseBg: '#121417',
    surfaceBg: '#0D131E',
    cardBg: '#1B1F26',
    elevatedBg: '#222730',
    heroFrom: '#16202A',
    heroVia: '#18222C',
    heroTo: '#131A22',
    dockBg: '#131926',
    headerBg: '#0D131E',
    accent: '#0EA5E9',
    accentHover: '#38BDF8',
    accentSoft: 'rgba(14, 165, 233, 0.18)',
    incomeColor: '#38BDF8',
    expenseColor: '#FF6B4A',
    warningText: '#FCD34D',
    positiveBg: 'rgba(16, 185, 129, 0.12)',
    negativeBg: 'rgba(244, 63, 94, 0.15)',
    warningBg: 'rgba(245, 158, 11, 0.15)',
    activePillBg: '#FFFFFF',
    activePillText: '#09090B',
    borderSubtle: 'rgba(255, 255, 255, 0.11)',
    borderStrong: 'rgba(255, 255, 255, 0.20)',
    tileBg: 'rgba(255, 255, 255, 0.05)',
    tileHoverBg: 'rgba(255, 255, 255, 0.10)',
    inputBg: 'rgba(28, 31, 38, 0.85)',
    inputBorder: 'rgba(255, 255, 255, 0.12)',
    donutTrack: 'rgba(255, 255, 255, 0.08)',
    glowColor: 'rgba(20, 184, 166, 0.12)',
    toastBg: 'rgba(30, 34, 42, 0.95)',
    toastBorder: 'rgba(255, 255, 255, 0.12)',
    fabFrom: '#4FA8FF',
    fabVia: '#4D79FF',
    fabTo: '#5F4DFF',
    dueBannerBg: '#D95338',
    dueBannerText: '#FFFFFF',
    dueBtnBg: '#FFFFFF',
    dueBtnText: '#C24127',
    swatchColors: ['#121417', '#1B1F26', '#0EA5E9']
  },
  {
    id: 'porcelain_light',
    isLight: true,
    nameEn: 'Porcelain Light',
    nameBn: 'পোরসেলিন লাইট',
    baseBg: '#F1F4F8',
    surfaceBg: '#FFFFFF',
    cardBg: '#FFFFFF',
    elevatedBg: '#E6ECF3',
    heroFrom: '#FFFFFF',
    heroVia: '#F7FAFD',
    heroTo: '#ECF3FA',
    dockBg: '#FFFFFF',
    headerBg: '#FFFFFF',
    accent: '#0284C7',
    accentHover: '#0369A1',
    accentSoft: 'rgba(2, 132, 199, 0.12)',
    incomeColor: '#047857',
    expenseColor: '#C81E1E',
    warningText: '#B45309',
    positiveBg: 'rgba(5, 150, 105, 0.10)',
    negativeBg: 'rgba(220, 38, 38, 0.10)',
    warningBg: 'rgba(217, 119, 6, 0.12)',
    activePillBg: '#0F172A',
    activePillText: '#FFFFFF',
    borderSubtle: 'rgba(15, 23, 42, 0.12)',
    borderStrong: 'rgba(15, 23, 42, 0.22)',
    tileBg: 'rgba(15, 23, 42, 0.04)',
    tileHoverBg: 'rgba(15, 23, 42, 0.09)',
    inputBg: '#F8FAFC',
    inputBorder: 'rgba(15, 23, 42, 0.18)',
    donutTrack: 'rgba(15, 23, 42, 0.09)',
    glowColor: 'rgba(2, 132, 199, 0.12)',
    toastBg: '#FFFFFF',
    toastBorder: 'rgba(15, 23, 42, 0.14)',
    fabFrom: '#0284C7',
    fabVia: '#0369A1',
    fabTo: '#1D4ED8',
    dueBannerBg: '#DC2626',
    dueBannerText: '#FFFFFF',
    dueBtnBg: '#FFFFFF',
    dueBtnText: '#B91C1C',
    swatchColors: ['#F1F4F8', '#FFFFFF', '#0284C7']
  },
  {
    id: 'sage_mist',
    isLight: true,
    nameEn: 'Sage Mist',
    nameBn: 'সেজ মিস্ট',
    baseBg: '#ECF2EE',
    surfaceBg: '#F8FBF9',
    cardBg: '#FFFFFF',
    elevatedBg: '#E1ECE5',
    heroFrom: '#FFFFFF',
    heroVia: '#F4FAF6',
    heroTo: '#E8F3EC',
    dockBg: '#F8FBF9',
    headerBg: '#F8FBF9',
    accent: '#047857',
    accentHover: '#065F46',
    accentSoft: 'rgba(4, 120, 87, 0.12)',
    incomeColor: '#0369A1',
    expenseColor: '#C81E1E',
    warningText: '#B45309',
    positiveBg: 'rgba(4, 120, 87, 0.10)',
    negativeBg: 'rgba(220, 38, 38, 0.10)',
    warningBg: 'rgba(180, 83, 9, 0.12)',
    activePillBg: '#064E3B',
    activePillText: '#FFFFFF',
    borderSubtle: 'rgba(15, 36, 29, 0.12)',
    borderStrong: 'rgba(15, 36, 29, 0.22)',
    tileBg: 'rgba(15, 36, 29, 0.045)',
    tileHoverBg: 'rgba(15, 36, 29, 0.09)',
    inputBg: '#F4F8F5',
    inputBorder: 'rgba(15, 36, 29, 0.18)',
    donutTrack: 'rgba(15, 36, 29, 0.09)',
    glowColor: 'rgba(4, 120, 87, 0.12)',
    toastBg: '#FFFFFF',
    toastBorder: 'rgba(15, 36, 29, 0.15)',
    fabFrom: '#10B981',
    fabVia: '#059669',
    fabTo: '#047857',
    dueBannerBg: '#C81E1E',
    dueBannerText: '#FFFFFF',
    dueBtnBg: '#FFFFFF',
    dueBtnText: '#991B1B',
    swatchColors: ['#ECF2EE', '#FFFFFF', '#047857']
  },
  {
    id: 'slate_forest',
    isLight: false,
    nameEn: 'Slate Forest',
    nameBn: 'স্লেট ফরেস্ট',
    baseBg: '#111917',
    surfaceBg: '#16211E',
    cardBg: '#1B2925',
    elevatedBg: '#233530',
    heroFrom: '#192924',
    heroVia: '#1D2F29',
    heroTo: '#13201C',
    dockBg: '#141E1B',
    headerBg: '#141E1B',
    accent: '#10B981',
    accentHover: '#34D399',
    accentSoft: 'rgba(16, 185, 129, 0.16)',
    incomeColor: '#34D399',
    expenseColor: '#FF7B63',
    warningText: '#FCD34D',
    positiveBg: 'rgba(16, 185, 129, 0.14)',
    negativeBg: 'rgba(255, 123, 99, 0.15)',
    warningBg: 'rgba(251, 191, 36, 0.14)',
    activePillBg: '#FFFFFF',
    activePillText: '#09090B',
    borderSubtle: 'rgba(255, 255, 255, 0.11)',
    borderStrong: 'rgba(255, 255, 255, 0.21)',
    tileBg: 'rgba(255, 255, 255, 0.05)',
    tileHoverBg: 'rgba(255, 255, 255, 0.10)',
    inputBg: '#20302B',
    inputBorder: 'rgba(255, 255, 255, 0.14)',
    donutTrack: 'rgba(255, 255, 255, 0.09)',
    glowColor: 'rgba(16, 185, 129, 0.15)',
    toastBg: 'rgba(27, 41, 37, 0.96)',
    toastBorder: 'rgba(255, 255, 255, 0.14)',
    fabFrom: '#34D399',
    fabVia: '#10B981',
    fabTo: '#059669',
    dueBannerBg: '#D95338',
    dueBannerText: '#FFFFFF',
    dueBtnBg: '#FFFFFF',
    dueBtnText: '#991B1B',
    swatchColors: ['#111917', '#1B2925', '#10B981']
  },
  {
    id: 'carbon_charcoal',
    isLight: false,
    nameEn: 'Carbon Charcoal',
    nameBn: 'কার্বন চারকোল',
    baseBg: '#0A0B0E',
    surfaceBg: '#101217',
    cardBg: '#151820',
    elevatedBg: '#1E222D',
    heroFrom: '#161922',
    heroVia: '#1B1F2A',
    heroTo: '#10131A',
    dockBg: '#0F1116',
    headerBg: '#0F1116',
    accent: '#38BDF8',
    accentHover: '#7DD3FC',
    accentSoft: 'rgba(56, 189, 248, 0.16)',
    incomeColor: '#38BDF8',
    expenseColor: '#FF735B',
    warningText: '#FCD34D',
    positiveBg: 'rgba(56, 189, 248, 0.14)',
    negativeBg: 'rgba(255, 115, 91, 0.15)',
    warningBg: 'rgba(251, 191, 36, 0.14)',
    activePillBg: '#FFFFFF',
    activePillText: '#09090B',
    borderSubtle: 'rgba(255, 255, 255, 0.11)',
    borderStrong: 'rgba(255, 255, 255, 0.22)',
    tileBg: 'rgba(255, 255, 255, 0.05)',
    tileHoverBg: 'rgba(255, 255, 255, 0.11)',
    inputBg: '#1C202A',
    inputBorder: 'rgba(255, 255, 255, 0.14)',
    donutTrack: 'rgba(255, 255, 255, 0.09)',
    glowColor: 'rgba(56, 189, 248, 0.14)',
    toastBg: 'rgba(21, 24, 32, 0.96)',
    toastBorder: 'rgba(255, 255, 255, 0.14)',
    fabFrom: '#38BDF8',
    fabVia: '#0EA5E9',
    fabTo: '#2563EB',
    dueBannerBg: '#D95338',
    dueBannerText: '#FFFFFF',
    dueBtnBg: '#FFFFFF',
    dueBtnText: '#991B1B',
    swatchColors: ['#0A0B0E', '#151820', '#38BDF8']
  },
  {
    id: 'deep_emerald',
    isLight: false,
    nameEn: 'Deep Emerald',
    nameBn: 'ডিপ এমারেল্ড',
    baseBg: '#071410',
    surfaceBg: '#0B1E18',
    cardBg: '#102921',
    elevatedBg: '#17372D',
    heroFrom: '#0F2B22',
    heroVia: '#14362B',
    heroTo: '#0A1E18',
    dockBg: '#0A1B16',
    headerBg: '#0A1B16',
    accent: '#22C55E',
    accentHover: '#4ADE80',
    accentSoft: 'rgba(34, 197, 94, 0.16)',
    incomeColor: '#4ADE80',
    expenseColor: '#FF7D61',
    warningText: '#FCD34D',
    positiveBg: 'rgba(34, 197, 94, 0.14)',
    negativeBg: 'rgba(255, 125, 97, 0.15)',
    warningBg: 'rgba(251, 191, 36, 0.14)',
    activePillBg: '#FFFFFF',
    activePillText: '#09090B',
    borderSubtle: 'rgba(255, 255, 255, 0.11)',
    borderStrong: 'rgba(255, 255, 255, 0.21)',
    tileBg: 'rgba(255, 255, 255, 0.05)',
    tileHoverBg: 'rgba(255, 255, 255, 0.10)',
    inputBg: '#143127',
    inputBorder: 'rgba(255, 255, 255, 0.14)',
    donutTrack: 'rgba(255, 255, 255, 0.09)',
    glowColor: 'rgba(34, 197, 94, 0.15)',
    toastBg: 'rgba(16, 41, 33, 0.96)',
    toastBorder: 'rgba(255, 255, 255, 0.14)',
    fabFrom: '#4ADE80',
    fabVia: '#22C55E',
    fabTo: '#15803D',
    dueBannerBg: '#D95338',
    dueBannerText: '#FFFFFF',
    dueBtnBg: '#FFFFFF',
    dueBtnText: '#991B1B',
    swatchColors: ['#071410', '#102921', '#22C55E']
  },
  {
    id: 'midnight_teal',
    isLight: false,
    nameEn: 'Midnight Teal',
    nameBn: 'মিডনাইট টিল',
    baseBg: '#071318',
    surfaceBg: '#0B1D24',
    cardBg: '#102730',
    elevatedBg: '#173540',
    heroFrom: '#0E2833',
    heroVia: '#13323F',
    heroTo: '#091D26',
    dockBg: '#0A1A21',
    headerBg: '#0A1A21',
    accent: '#14B8A6',
    accentHover: '#2DD4BF',
    accentSoft: 'rgba(20, 184, 166, 0.16)',
    incomeColor: '#2DD4BF',
    expenseColor: '#FF7B63',
    warningText: '#FCD34D',
    positiveBg: 'rgba(20, 184, 166, 0.14)',
    negativeBg: 'rgba(255, 123, 99, 0.15)',
    warningBg: 'rgba(251, 191, 36, 0.14)',
    activePillBg: '#FFFFFF',
    activePillText: '#09090B',
    borderSubtle: 'rgba(255, 255, 255, 0.11)',
    borderStrong: 'rgba(255, 255, 255, 0.21)',
    tileBg: 'rgba(255, 255, 255, 0.05)',
    tileHoverBg: 'rgba(255, 255, 255, 0.10)',
    inputBg: '#15313B',
    inputBorder: 'rgba(255, 255, 255, 0.14)',
    donutTrack: 'rgba(255, 255, 255, 0.09)',
    glowColor: 'rgba(20, 184, 166, 0.16)',
    toastBg: 'rgba(16, 39, 48, 0.96)',
    toastBorder: 'rgba(255, 255, 255, 0.14)',
    fabFrom: '#2DD4BF',
    fabVia: '#14B8A6',
    fabTo: '#0F766E',
    dueBannerBg: '#D95338',
    dueBannerText: '#FFFFFF',
    dueBtnBg: '#FFFFFF',
    dueBtnText: '#991B1B',
    swatchColors: ['#071318', '#102730', '#14B8A6']
  }
];

export const APP_THEMES: DerivedThemeTokens[] = THEME_SEEDS.map(deriveThemeTokens);

export const APP_THEME_MAP: Record<AppThemeId, DerivedThemeTokens> = APP_THEMES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<AppThemeId, DerivedThemeTokens>
);

export function isValidAppThemeId(value: unknown): value is AppThemeId {
  return (
    value === 'default' ||
    value === 'porcelain_light' ||
    value === 'sage_mist' ||
    value === 'slate_forest' ||
    value === 'carbon_charcoal' ||
    value === 'deep_emerald' ||
    value === 'midnight_teal'
  );
}

export function getSavedAppTheme(): AppThemeId {
  try {
    const raw = localStorage.getItem(APP_THEME_STORAGE_KEY);
    return isValidAppThemeId(raw) ? raw : 'default';
  } catch {
    return 'default';
  }
}

const THEME_CSS_VAR_KEYS = [
  '--theme-base-bg',
  '--theme-surface-bg',
  '--theme-card-bg',
  '--theme-elevated-bg',
  '--theme-hero-from',
  '--theme-hero-via',
  '--theme-hero-to',
  '--theme-dock-bg',
  '--theme-dock-notch',
  '--theme-header-bg',
  '--theme-glow',
  '--theme-border',
  '--theme-border-strong',
  '--theme-text-primary',
  '--theme-text-secondary',
  '--theme-text-muted',
  '--theme-accent',
  '--theme-accent-hover',
  '--theme-accent-soft',
  '--theme-on-accent',
  '--theme-tile-bg',
  '--theme-tile-hover-bg',
  '--theme-active-pill-bg',
  '--theme-active-pill-text',
  '--theme-input-bg',
  '--theme-input-border',
  '--theme-donut-track',
  '--theme-income',
  '--theme-income-text',
  '--theme-expense',
  '--theme-expense-text',
  '--theme-warning-text',
  '--theme-positive-bg',
  '--theme-negative-bg',
  '--theme-warning-bg',
  '--theme-toast-bg',
  '--theme-toast-border',
  '--theme-fab-from',
  '--theme-fab-via',
  '--theme-fab-to',
  '--theme-due-banner-bg',
  '--theme-due-banner-text',
  '--theme-due-btn-bg',
  '--theme-due-btn-text'
] as const;

export function applyAppTheme(themeId: AppThemeId): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const theme = APP_THEME_MAP[themeId] || APP_THEME_MAP.default;

  if (theme.id === 'default') {
    root.dataset.appTheme = 'default';
    delete root.dataset.themeMode;
    root.style.removeProperty('color-scheme');
    for (const key of THEME_CSS_VAR_KEYS) {
      root.style.removeProperty(key);
    }
  } else {
    root.dataset.appTheme = theme.id;
    root.dataset.themeMode = theme.isLight ? 'light' : 'dark';
    root.style.colorScheme = theme.isLight ? 'light' : 'dark';

    root.style.setProperty('--theme-base-bg', theme.baseBg);
    root.style.setProperty('--theme-surface-bg', theme.surfaceBg);
    root.style.setProperty('--theme-card-bg', theme.cardBg);
    root.style.setProperty('--theme-elevated-bg', theme.elevatedBg);
    root.style.setProperty('--theme-hero-from', theme.heroFrom);
    root.style.setProperty('--theme-hero-via', theme.heroVia);
    root.style.setProperty('--theme-hero-to', theme.heroTo);
    root.style.setProperty('--theme-dock-bg', theme.dockBg);
    root.style.setProperty('--theme-dock-notch', theme.dockBg);
    root.style.setProperty('--theme-header-bg', theme.headerBg);
    root.style.setProperty('--theme-glow', theme.glowColor);
    root.style.setProperty('--theme-border', theme.borderSubtle);
    root.style.setProperty('--theme-border-strong', theme.borderStrong);
    root.style.setProperty('--theme-text-primary', theme.textPrimary);
    root.style.setProperty('--theme-text-secondary', theme.textSecondary);
    root.style.setProperty('--theme-text-muted', theme.textMuted);
    root.style.setProperty('--theme-accent', theme.accent);
    root.style.setProperty('--theme-accent-hover', theme.accentHover);
    root.style.setProperty('--theme-accent-soft', theme.accentSoft);
    root.style.setProperty('--theme-on-accent', theme.textOnAccent);
    root.style.setProperty('--theme-tile-bg', theme.tileBg);
    root.style.setProperty('--theme-tile-hover-bg', theme.tileHoverBg);
    root.style.setProperty('--theme-active-pill-bg', theme.activePillBg);
    root.style.setProperty('--theme-active-pill-text', theme.activePillText);
    root.style.setProperty('--theme-input-bg', theme.inputBg);
    root.style.setProperty('--theme-input-border', theme.inputBorder);
    root.style.setProperty('--theme-donut-track', theme.donutTrack);
    root.style.setProperty('--theme-income', theme.incomeColor);
    root.style.setProperty('--theme-income-text', theme.incomeText);
    root.style.setProperty('--theme-expense', theme.expenseColor);
    root.style.setProperty('--theme-expense-text', theme.expenseText);
    root.style.setProperty('--theme-warning-text', theme.warningText);
    root.style.setProperty('--theme-positive-bg', theme.positiveBg);
    root.style.setProperty('--theme-negative-bg', theme.negativeBg);
    root.style.setProperty('--theme-warning-bg', theme.warningBg);
    root.style.setProperty('--theme-toast-bg', theme.toastBg);
    root.style.setProperty('--theme-toast-border', theme.toastBorder);
    root.style.setProperty('--theme-fab-from', theme.fabFrom);
    root.style.setProperty('--theme-fab-via', theme.fabVia);
    root.style.setProperty('--theme-fab-to', theme.fabTo);
    root.style.setProperty('--theme-due-banner-bg', theme.dueBannerBg);
    root.style.setProperty('--theme-due-banner-text', theme.dueBannerText);
    root.style.setProperty('--theme-due-btn-bg', theme.dueBtnBg);
    root.style.setProperty('--theme-due-btn-text', theme.dueBtnText);
  }

  try {
    localStorage.setItem(APP_THEME_STORAGE_KEY, theme.id);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme.baseBg);
    }
  } catch {}
}

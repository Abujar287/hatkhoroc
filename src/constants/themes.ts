export type AppThemeId =
  | 'default'
  | 'slate_forest'
  | 'carbon_charcoal'
  | 'deep_emerald'
  | 'midnight_teal';

export const APP_THEME_STORAGE_KEY = 'app_theme_v1';

export interface ThemeSeed {
  id: AppThemeId;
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
  swatchColors: [string, string, string];
}

export interface DerivedThemeTokens extends ThemeSeed {
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textOnAccent: string;
  borderSubtle: string;
  borderStrong: string;
  tileBg: string;
  tileHoverBg: string;
  inputBg: string;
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
  const textPrimary = pickAccessibleText(seed.cardBg, '#FFFFFF', '#0F172A');
  const textSecondary = '#CBD5E1';
  const textMuted = '#94A3B8';
  const textOnAccent = pickAccessibleText(seed.accent, '#FFFFFF', '#09090B');

  return {
    ...seed,
    textPrimary,
    textSecondary,
    textMuted,
    textOnAccent,
    borderSubtle: 'rgba(255, 255, 255, 0.11)',
    borderStrong: 'rgba(255, 255, 255, 0.20)',
    tileBg: 'rgba(255, 255, 255, 0.05)',
    tileHoverBg: 'rgba(255, 255, 255, 0.10)',
    inputBg: seed.elevatedBg,
    contrastRatioPrimary: Number(getContrastRatio(seed.cardBg, textPrimary).toFixed(2))
  };
}

const THEME_SEEDS: ThemeSeed[] = [
  {
    id: 'default',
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
    swatchColors: ['#121417', '#1B1F26', '#0EA5E9']
  },
  {
    id: 'slate_forest',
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
    accentSoft: 'rgba(16, 185, 129, 0.14)',
    incomeColor: '#34D399',
    expenseColor: '#FF755C',
    swatchColors: ['#111917', '#1B2925', '#10B981']
  },
  {
    id: 'carbon_charcoal',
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
    accentSoft: 'rgba(56, 189, 248, 0.14)',
    incomeColor: '#38BDF8',
    expenseColor: '#FF7058',
    swatchColors: ['#0A0B0E', '#151820', '#E2E8F0']
  },
  {
    id: 'deep_emerald',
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
    accentSoft: 'rgba(34, 197, 94, 0.14)',
    incomeColor: '#4ADE80',
    expenseColor: '#FF785A',
    swatchColors: ['#071410', '#102921', '#22C55E']
  },
  {
    id: 'midnight_teal',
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
    accentSoft: 'rgba(20, 184, 166, 0.15)',
    incomeColor: '#2DD4BF',
    expenseColor: '#FF755C',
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

export function applyAppTheme(themeId: AppThemeId): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const theme = APP_THEME_MAP[themeId] || APP_THEME_MAP.default;

  if (theme.id === 'default') {
    root.dataset.appTheme = 'default';
    root.style.removeProperty('--theme-base-bg');
    root.style.removeProperty('--theme-surface-bg');
    root.style.removeProperty('--theme-card-bg');
    root.style.removeProperty('--theme-elevated-bg');
    root.style.removeProperty('--theme-hero-from');
    root.style.removeProperty('--theme-hero-via');
    root.style.removeProperty('--theme-hero-to');
    root.style.removeProperty('--theme-dock-bg');
    root.style.removeProperty('--theme-header-bg');
    root.style.removeProperty('--theme-border');
    root.style.removeProperty('--theme-border-strong');
    root.style.removeProperty('--theme-text-primary');
    root.style.removeProperty('--theme-text-secondary');
    root.style.removeProperty('--theme-text-muted');
    root.style.removeProperty('--theme-accent');
    root.style.removeProperty('--theme-accent-hover');
    root.style.removeProperty('--theme-accent-soft');
    root.style.removeProperty('--theme-on-accent');
    root.style.removeProperty('--theme-tile-bg');
    root.style.removeProperty('--theme-tile-hover-bg');
    root.style.removeProperty('--theme-input-bg');
    root.style.removeProperty('--theme-income');
    root.style.removeProperty('--theme-expense');
  } else {
    root.dataset.appTheme = theme.id;
    root.style.setProperty('--theme-base-bg', theme.baseBg);
    root.style.setProperty('--theme-surface-bg', theme.surfaceBg);
    root.style.setProperty('--theme-card-bg', theme.cardBg);
    root.style.setProperty('--theme-elevated-bg', theme.elevatedBg);
    root.style.setProperty('--theme-hero-from', theme.heroFrom);
    root.style.setProperty('--theme-hero-via', theme.heroVia);
    root.style.setProperty('--theme-hero-to', theme.heroTo);
    root.style.setProperty('--theme-dock-bg', theme.dockBg);
    root.style.setProperty('--theme-header-bg', theme.headerBg);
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
    root.style.setProperty('--theme-input-bg', theme.inputBg);
    root.style.setProperty('--theme-income', theme.incomeColor);
    root.style.setProperty('--theme-expense', theme.expenseColor);
  }

  try {
    localStorage.setItem(APP_THEME_STORAGE_KEY, theme.id);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme.baseBg);
    }
  } catch {}
}

export type ThemeMode = 'dark' | 'light';

export type AppThemeId =
  | 'default'
  | 'pure-white'
  | 'slate-gray'
  | 'golden-citrine'
  | 'forest-emerald'
  | 'sunset-copper'
  | 'royal-amethyst'
  | 'cobalt-neon';

export const APP_THEME_STORAGE_KEY = 'app_theme_v1';

export interface AppTheme {
  id: AppThemeId;
  name: string;
  mode: ThemeMode;
  isDefault?: boolean;
  themeColor: string;
  swatches: [string, string, string];
}

export const APP_THEMES: AppTheme[] = [
  // 1. Default (Original baseline untouched)
  {
    id: 'default',
    name: 'Default',
    mode: 'dark',
    isDefault: true,
    themeColor: '#121417',
    swatches: ['#121417', '#0EA5E9', '#FF6B4A'],
  },

  // 2. Light - Pure White (Crisp pure white base with royal blue accent)
  {
    id: 'pure-white',
    name: 'Pure White',
    mode: 'light',
    themeColor: '#FFFFFF',
    swatches: ['#FFFFFF', '#2563EB', '#DC2626'],
  },

  // 3. Dark/Cool - Slate Gray (Cool slate-gray / charcoal-gray with soft teal & amber highlights)
  {
    id: 'slate-gray',
    name: 'Slate Gray',
    mode: 'dark',
    themeColor: '#2A2F36',
    swatches: ['#2A2F36', '#2DD4BF', '#FBBF24'],
  },

  // 4. Dark - Golden Citrine (Obsidian amber & warm gold dark theme)
  {
    id: 'golden-citrine',
    name: 'Golden Citrine',
    mode: 'dark',
    themeColor: '#120E04',
    swatches: ['#120E04', '#EAB308', '#4ADE80'],
  },

  // 5. Dark - Forest Emerald (Deep botanical emerald dark theme)
  {
    id: 'forest-emerald',
    name: 'Forest Emerald',
    mode: 'dark',
    themeColor: '#071612',
    swatches: ['#071612', '#10B981', '#F59E0B'],
  },

  // 6. Dark - Sunset Copper (Warm bronze/copper dark theme)
  {
    id: 'sunset-copper',
    name: 'Sunset Copper',
    mode: 'dark',
    themeColor: '#180E0A',
    swatches: ['#180E0A', '#F97316', '#2DD4BF'],
  },

  // 7. Dark - Royal Amethyst (Rich purple/violet dark theme)
  {
    id: 'royal-amethyst',
    name: 'Royal Amethyst',
    mode: 'dark',
    themeColor: '#110A1D',
    swatches: ['#110A1D', '#A855F7', '#22D3EE'],
  },

  // 8. Dark - Cobalt Neon (High-contrast electric cobalt dark theme)
  {
    id: 'cobalt-neon',
    name: 'Cobalt Neon',
    mode: 'dark',
    themeColor: '#090D1A',
    swatches: ['#090D1A', '#3B82F6', '#F97316'],
  },
];

const APP_THEME_BY_ID = new Map<string, AppTheme>(APP_THEMES.map((t) => [t.id, t]));

export function isValidAppThemeId(value: unknown): value is AppThemeId {
  return typeof value === 'string' && APP_THEME_BY_ID.has(value);
}

export function getSavedAppTheme(): AppThemeId {
  try {
    const raw = localStorage.getItem(APP_THEME_STORAGE_KEY);
    if (raw === 'snow-royal') return 'pure-white';
    if (raw === 'rose-ivory' || raw === 'crimson-velvet') return 'slate-gray';
    return isValidAppThemeId(raw) ? raw : 'default';
  } catch {
    return 'default';
  }
}

export function getAppTheme(id?: string | null): AppTheme {
  const normalized =
    id === 'snow-royal'
      ? 'pure-white'
      : id === 'rose-ivory' || id === 'crimson-velvet'
        ? 'slate-gray'
        : id;
  return (normalized ? APP_THEME_BY_ID.get(normalized) : undefined) ?? APP_THEMES[0];
}

let persistTimer: ReturnType<typeof setTimeout> | null = null;
let lastPersistedThemeId: AppThemeId | null = null;
let cachedMetaThemeEl: HTMLMetaElement | null = null;

function persistThemeDebounced(themeId: AppThemeId) {
  if (lastPersistedThemeId === themeId) return;
  if (persistTimer !== null) {
    clearTimeout(persistTimer);
  }
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      if (localStorage.getItem(APP_THEME_STORAGE_KEY) !== themeId) {
        localStorage.setItem(APP_THEME_STORAGE_KEY, themeId);
      }
      lastPersistedThemeId = themeId;
    } catch {}
  }, 150);
}

export function applyAppTheme(id?: string | null, persist = true): AppTheme {
  const theme = getAppTheme(id);
  if (typeof document === 'undefined') return theme;

  const root = document.documentElement;
  if (root.getAttribute('data-app-theme') !== theme.id) {
    root.setAttribute('data-app-theme', theme.id);
  }
  if (root.getAttribute('data-theme-mode') !== theme.mode) {
    root.setAttribute('data-theme-mode', theme.mode);
  }
  if (root.style.colorScheme !== theme.mode) {
    root.style.colorScheme = theme.mode;
  }

  if (!cachedMetaThemeEl) {
    cachedMetaThemeEl = document.querySelector('meta[name="theme-color"]');
  }
  if (cachedMetaThemeEl && cachedMetaThemeEl.getAttribute('content') !== theme.themeColor) {
    cachedMetaThemeEl.setAttribute('content', theme.themeColor);
  }

  if (persist) {
    persistThemeDebounced(theme.id);
  }

  return theme;
}

export function getUserThemeStorageKey(username?: string | null): string | null {
  const clean = typeof username === 'string' ? username.trim().toLowerCase() : '';
  return clean ? `app_theme_user_${clean}` : null;
}

export function getUserLocalTheme(username?: string | null): AppThemeId | null {
  const key = getUserThemeStorageKey(username);
  if (!key) return null;
  try {
    const raw = localStorage.getItem(key);
    if (raw === 'snow-royal') return 'pure-white';
    if (raw === 'rose-ivory' || raw === 'crimson-velvet') return 'slate-gray';
    return isValidAppThemeId(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function saveUserLocalTheme(username: string | null | undefined, themeId: AppThemeId): void {
  const key = getUserThemeStorageKey(username);
  if (!key) return;
  try {
    localStorage.setItem(key, themeId);
  } catch {}
}


import { AppTab, UserRole } from '../types';

export const CURRENT_TAB_SCHEMA_VERSION = 3;

export interface AppTabDefinition {
  id: AppTab;
  labelEn: string;
  labelBn: string;
  superAdminOnly?: boolean;
  hideIfReadOnly?: boolean;
  isModalAction?: boolean;
}

/**
 * Single Source of Truth for ALL app navigation tabs and access-controlled modules.
 * Adding a new module here automatically populates:
 *  - Header navigation menu
 *  - Super Admin Create User / Edit User permission checklists
 *  - Role defaults & backward-compatible permission normalization
 */
export const APP_TABS_REGISTRY: AppTabDefinition[] = [
  { id: 'summary', labelEn: 'Summary', labelBn: 'সারাংশ' },
  { id: 'entry', labelEn: 'Entry', labelBn: 'এন্ট্রি', hideIfReadOnly: true },
  { id: 'details', labelEn: 'Entry Details', labelBn: 'এন্ট্রি বিস্তারিত' },
  { id: 'bajar_list', labelEn: 'Bajar List', labelBn: 'বাজার লিস্ট' },
  { id: 'pocket_audit', labelEn: 'Pocket Audit', labelBn: 'পকেট অডিট' },
  { id: 'budget', labelEn: 'Budget Planner', labelBn: 'বাজেট প্ল্যানার' },
  { id: 'upcoming_cost', labelEn: 'Upcoming Cost', labelBn: 'আপকামিং' },
  { id: 'upcoming_3_month', labelEn: 'Next 3 Month Forecast', labelBn: 'আগামী ৩ মাসের পূর্বাভাস' },
  { id: 'money_plant_365', labelEn: '365 Money Plant', labelBn: '৩৬৫ মানি প্ল্যান্ট' },
  { id: 'monthly_summary', labelEn: 'Monthly Overview', labelBn: 'মাসিক ওভারভিউ' },
  { id: 'monthly_statement', labelEn: 'Monthly Statement', labelBn: 'মাসিক স্টেটমেন্ট' },
  { id: 'lifetime_details', labelEn: 'Lifetime Entry Details', labelBn: 'লাইফটাইম এন্ট্রি বিস্তারিত' },
  { id: 'settings', labelEn: 'Month Mapping', labelBn: 'মাস ম্যাপিং' },
  { id: 'theme', labelEn: 'Theme', labelBn: 'থিম' },
  { id: 'users', labelEn: 'User Management', labelBn: 'ইউজার ম্যানেজমেন্ট', superAdminOnly: true },
  { id: 'automation_scripts', labelEn: 'Automation Scripts', labelBn: 'অটোমেশন স্ক্রিপ্ট', superAdminOnly: true, isModalAction: true },
];

export const ALL_APP_TAB_IDS: AppTab[] = APP_TABS_REGISTRY.map(item => item.id);

const VALID_APP_TAB_SET = new Set<string>(ALL_APP_TAB_IDS);

export function isValidAppTabId(value: unknown): value is AppTab {
  return typeof value === 'string' && VALID_APP_TAB_SET.has(value);
}

/**
 * Tabs added after initial user permission schemas were persisted;
 * merged automatically for legacy / pre-v3 user records so existing users aren't locked out.
 */
const LEGACY_BACKFILL_TABS: AppTab[] = [
  'upcoming_3_month',
  'monthly_summary',
  'monthly_statement',
  'lifetime_details',
  'pocket_audit',
  'money_plant_365',
  'bajar_list',
  'budget',
  'settings',
  'theme',
];

export function getDefaultTabsForRole(role?: UserRole, username?: string): AppTab[] {
  const isSuper = role === 'super_admin' || username?.trim().toLowerCase() === 'abujar287';
  if (isSuper) {
    return [...ALL_APP_TAB_IDS];
  }
  if (role === 'super_admin_2') {
    return [
      'money_plant_365',
      'summary',
      'details',
      'pocket_audit',
      'upcoming_3_month',
      'monthly_summary',
      'monthly_statement',
      'lifetime_details',
      'theme',
    ];
  }
  if (role === 'admin') {
    return [
      'money_plant_365',
      'summary',
      'details',
      'entry',
      'upcoming_cost',
      'upcoming_3_month',
      'pocket_audit',
      'bajar_list',
      'budget',
      'monthly_summary',
      'monthly_statement',
      'lifetime_details',
      'settings',
      'theme',
      'users',
    ];
  }
  return [
    'money_plant_365',
    'summary',
    'details',
    'entry',
    'upcoming_cost',
    'upcoming_3_month',
    'pocket_audit',
    'bajar_list',
    'budget',
    'monthly_summary',
    'monthly_statement',
    'lifetime_details',
    'settings',
    'theme',
  ];
}

export function normalizeUserTabs(
  role?: UserRole,
  username?: string,
  rawTabs?: (AppTab | string)[],
  tabSchemaVersion?: number
): AppTab[] {
  const isSuper = role === 'super_admin' || username?.trim().toLowerCase() === 'abujar287';
  if (isSuper) {
    return [...ALL_APP_TAB_IDS];
  }

  const cleanRaw: AppTab[] = Array.isArray(rawTabs)
    ? Array.from(
        new Set(
          rawTabs
            .map(t => String(t || '').trim().toLowerCase())
            .filter((t): t is AppTab => isValidAppTabId(t))
        )
      )
    : [];

  if (cleanRaw.length === 0) {
    return getDefaultTabsForRole(role, username);
  }

  // Schema v3+: respect explicit Super Admin allow/deny choices from the unified registry
  if (typeof tabSchemaVersion === 'number' && tabSchemaVersion >= CURRENT_TAB_SCHEMA_VERSION) {
    let explicitTabs = cleanRaw;
    if (role === 'super_admin_2') {
      explicitTabs = explicitTabs.filter(t => t !== 'entry');
    }
    const hasNavTab = explicitTabs.some(t => t !== 'automation_scripts');
    if (!hasNavTab) {
      explicitTabs = ['summary', ...explicitTabs];
    }
    return explicitTabs;
  }

  // Pre-v3 schema: backfill newly added default tabs (including upcoming_3_month) safely
  if (role === 'super_admin_2') {
    const viewerTabs = [...cleanRaw];
    if (!viewerTabs.includes('upcoming_3_month')) viewerTabs.push('upcoming_3_month');
    if (!viewerTabs.includes('theme')) viewerTabs.push('theme');
    return viewerTabs.filter(tab => tab !== 'entry' && tab !== 'users' && tab !== 'automation_scripts');
  }

  const merged = [...cleanRaw];
  for (const t of LEGACY_BACKFILL_TABS) {
    if (!merged.includes(t)) merged.push(t);
  }
  if (!merged.includes('upcoming_cost')) {
    merged.push('upcoming_cost');
  }
  return merged.filter(
    tab => (role === 'admin' || tab !== 'users') && tab !== 'automation_scripts'
  );
}

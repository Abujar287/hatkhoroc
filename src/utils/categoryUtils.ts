// Category helpers & realistic daily-life icon pack mapping.

export type DailyIconId =
  | 'home_rent'
  | 'wifi'
  | 'electricity'
  | 'gas_cooking'
  | 'water'
  | 'grocery'
  | 'food_meal'
  | 'tea_coffee'
  | 'medicine'
  | 'doctor_health'
  | 'transport_bus'
  | 'car_ride'
  | 'fuel_bike'
  | 'mobile'
  | 'shopping'
  | 'family'
  | 'personal'
  | 'office'
  | 'education'
  | 'salary'
  | 'bank_savings'
  | 'borrowed'
  | 'arrears'
  | 'gift'
  | 'repair'
  | 'laundry'
  | 'salon'
  | 'fitness'
  | 'travel'
  | 'entertainment'
  | 'wallet_cash'
  | 'other';

export interface DailyIconMeta {
  id: DailyIconId;
  label: string;
  emoji: string;
  colorClass: string;
  textClass: string;
  bgClass: string;
  keywords: string[];
}

export const DAILY_LIFE_ICON_PACK: DailyIconMeta[] = [
  {
    id: 'home_rent',
    label: 'Home / Rent',
    emoji: '🏠',
    colorClass: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
    textClass: 'text-amber-300',
    bgClass: 'bg-amber-500/15 border-amber-500/25',
    keywords: ['rent', 'room', 'house', 'flat', 'apartment', 'vara', 'basha', 'বাসা', 'ভাড়া']
  },
  {
    id: 'wifi',
    label: 'WiFi / Net',
    emoji: '📶',
    colorClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/25',
    textClass: 'text-cyan-300',
    bgClass: 'bg-cyan-500/15 border-cyan-500/25',
    keywords: ['wifi', 'internet', 'broadband', 'net', 'data', 'mb', 'ওয়াইফাই', 'ইন্টারনেট']
  },
  {
    id: 'electricity',
    label: 'Electricity',
    emoji: '⚡',
    colorClass: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/25',
    textClass: 'text-yellow-300',
    bgClass: 'bg-yellow-500/15 border-yellow-500/25',
    keywords: ['electric', 'electricity', 'power', 'current', 'desco', 'dpdc', 'nesco', 'biddut', 'বিদ্যুৎ', 'কারেন্ট']
  },
  {
    id: 'gas_cooking',
    label: 'Gas / Fuel',
    emoji: '🔥',
    colorClass: 'bg-orange-500/15 text-orange-300 border-orange-500/25',
    textClass: 'text-orange-300',
    bgClass: 'bg-orange-500/15 border-orange-500/25',
    keywords: ['gas', 'cylinder', 'lpg', 'stove', 'cooking', 'titas', 'গ্যাস', 'সিলিন্ডার']
  },
  {
    id: 'water',
    label: 'Water Bill',
    emoji: '💧',
    colorClass: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
    textClass: 'text-sky-300',
    bgClass: 'bg-sky-500/15 border-sky-500/25',
    keywords: ['water', 'wasa', 'drink', 'pani', 'পানি', 'জল']
  },
  {
    id: 'grocery',
    label: 'Grocery / Bajar',
    emoji: '🛒',
    colorClass: 'bg-orange-500/15 text-orange-300 border-orange-500/25',
    textClass: 'text-orange-300',
    bgClass: 'bg-orange-500/15 border-orange-500/25',
    keywords: ['grocery', 'bajar', 'bazar', 'market', 'vegetable', 'rice', 'fish', 'meat', 'super', 'বাজার', 'মুদি']
  },
  {
    id: 'food_meal',
    label: 'Food / Meal',
    emoji: '🍽️',
    colorClass: 'bg-rose-500/15 text-rose-300 border-rose-500/25',
    textClass: 'text-rose-300',
    bgClass: 'bg-rose-500/15 border-rose-500/25',
    keywords: ['food', 'meal', 'lunch', 'dinner', 'breakfast', 'eat', 'restaurant', 'hotel', 'khawa', 'khabar', 'খাবার', 'হোটেল']
  },
  {
    id: 'tea_coffee',
    label: 'Tea / Snacks',
    emoji: '☕',
    colorClass: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
    textClass: 'text-amber-300',
    bgClass: 'bg-amber-500/15 border-amber-500/25',
    keywords: ['tea', 'coffee', 'snack', 'nasta', 'cha', 'cafe', 'চা', 'নাস্তা', 'কফি']
  },
  {
    id: 'medicine',
    label: 'Medicines',
    emoji: '💊',
    colorClass: 'bg-red-500/15 text-red-300 border-red-500/25',
    textClass: 'text-red-300',
    bgClass: 'bg-red-500/15 border-red-500/25',
    keywords: ['medicine', 'medicines', 'med', 'pharmacy', 'drug', 'tablet', 'oshudh', 'oushod', 'ওষুধ', 'ঔষধ']
  },
  {
    id: 'doctor_health',
    label: 'Doctor / Clinic',
    emoji: '🩺',
    colorClass: 'bg-pink-500/15 text-pink-300 border-pink-500/25',
    textClass: 'text-pink-300',
    bgClass: 'bg-pink-500/15 border-pink-500/25',
    keywords: ['doctor', 'hospital', 'clinic', 'health', 'medical', 'test', 'checkup', 'ডাক্তার', 'চিকিৎসা', 'হাসপাতাল']
  },
  {
    id: 'transport_bus',
    label: 'Bus / Commute',
    emoji: '🚌',
    colorClass: 'bg-blue-500/15 text-blue-300 border-blue-500/25',
    textClass: 'text-blue-300',
    bgClass: 'bg-blue-500/15 border-blue-500/25',
    keywords: ['transport', 'bus', 'rickshaw', 'train', 'metro', 'commute', 'fare', 'jatayat', 'যাতায়াত', 'ভাড়া', 'বাস']
  },
  {
    id: 'car_ride',
    label: 'Car / Ride',
    emoji: '🚕',
    colorClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/25',
    textClass: 'text-indigo-300',
    bgClass: 'bg-indigo-500/15 border-indigo-500/25',
    keywords: ['car', 'taxi', 'uber', 'pathao', 'cng', 'auto', 'ride', 'cab', 'গাড়ি', 'উবার']
  },
  {
    id: 'fuel_bike',
    label: 'Fuel / Bike',
    emoji: '⛽',
    colorClass: 'bg-orange-500/15 text-orange-300 border-orange-500/25',
    textClass: 'text-orange-300',
    bgClass: 'bg-orange-500/15 border-orange-500/25',
    keywords: ['fuel', 'petrol', 'octane', 'diesel', 'oil', 'bike', 'motorcycle', 'তেল', 'পেট্রোল', 'বাইক']
  },
  {
    id: 'mobile',
    label: 'Mobile / Recharge',
    emoji: '📱',
    colorClass: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
    textClass: 'text-sky-300',
    bgClass: 'bg-sky-500/15 border-sky-500/25',
    keywords: ['mobile', 'phone', 'recharge', 'sim', 'flexiload', 'bkash', 'call', 'মোবাইল', 'রিচার্জ']
  },
  {
    id: 'shopping',
    label: 'Shopping',
    emoji: '🛍️',
    colorClass: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/25',
    textClass: 'text-fuchsia-300',
    bgClass: 'bg-fuchsia-500/15 border-fuchsia-500/25',
    keywords: ['shopping', 'shop', 'buy', 'mall', 'dress', 'shoe', 'watch', 'kenakata', 'শপিং', 'কেনাকাটা']
  },
  {
    id: 'family',
    label: 'Family Cost',
    emoji: '👨‍👩‍👧',
    colorClass: 'bg-rose-500/15 text-[#FF8066] border-rose-500/25',
    textClass: 'text-[#FF8066]',
    bgClass: 'bg-rose-500/15 border-rose-500/25',
    keywords: ['family', 'home', 'parents', 'mother', 'father', 'wife', 'bou', 'mrs', 'relatives', 'relative', 'abujar', 'baby', 'bari', 'পরিবার', 'বাড়ি', 'মা', 'বাবা']
  },
  {
    id: 'personal',
    label: 'Personal',
    emoji: '👤',
    colorClass: 'bg-white/10 text-zinc-200 border-white/20',
    textClass: 'text-zinc-200',
    bgClass: 'bg-white/10 border-white/20',
    keywords: ['personal', 'self', 'own', 'pocket', 'ব্যক্তিগত', 'নিজের']
  },
  {
    id: 'office',
    label: 'Official / Work',
    emoji: '💼',
    colorClass: 'bg-zinc-500/15 text-zinc-300 border-zinc-500/25',
    textClass: 'text-zinc-300',
    bgClass: 'bg-zinc-500/15 border-zinc-500/25',
    keywords: ['official', 'office', 'work', 'business', 'job', 'client', 'অফিস', 'অফিশিয়াল', 'কাজ']
  },
  {
    id: 'education',
    label: 'Education',
    emoji: '🎓',
    colorClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/25',
    textClass: 'text-indigo-300',
    bgClass: 'bg-indigo-500/15 border-indigo-500/25',
    keywords: ['education', 'book', 'books', 'tuition', 'school', 'college', 'course', 'exam', 'fee', 'বই', 'পড়াশোনা', 'বেতন']
  },
  {
    id: 'salary',
    label: 'Salary / Income',
    emoji: '💵',
    colorClass: 'bg-white/10 text-white border-white/20',
    textClass: 'text-white',
    bgClass: 'bg-white/10 border-white/20',
    keywords: ['salary', 'wage', 'pay', 'income', 'bonus', 'freelance', 'earning', 'বেতন', 'আয়', 'বোনাস']
  },
  {
    id: 'bank_savings',
    label: 'Bank / Savings',
    emoji: '🏦',
    colorClass: 'bg-blue-500/15 text-blue-300 border-blue-500/25',
    textClass: 'text-blue-300',
    bgClass: 'bg-blue-500/15 border-blue-500/25',
    keywords: ['bank', 'saving', 'savings', 'dps', 'deposit', 'profit', 'ব্যাংক', 'সঞ্চয়', 'জমা']
  },
  {
    id: 'borrowed',
    label: 'Borrowed / Loan',
    emoji: '🤝',
    colorClass: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
    textClass: 'text-amber-300',
    bgClass: 'bg-amber-500/15 border-amber-500/25',
    keywords: ['borrow', 'borrowed', 'loan', 'debt', 'lend', 'emi', 'dhar', 'rin', 'ধার', 'ঋণ', 'কিস্তি']
  },
  {
    id: 'arrears',
    label: 'Arrears / Due',
    emoji: '📅',
    colorClass: 'bg-purple-500/15 text-purple-300 border-purple-500/25',
    textClass: 'text-purple-300',
    bgClass: 'bg-purple-500/15 border-purple-500/25',
    keywords: ['arrears', 'previous', 'due', 'balance', 'carry', 'bokeya', 'বকেয়া', 'আগের']
  },
  {
    id: 'gift',
    label: 'Gift / Charity',
    emoji: '🎁',
    colorClass: 'bg-pink-500/15 text-pink-300 border-pink-500/25',
    textClass: 'text-pink-300',
    bgClass: 'bg-pink-500/15 border-pink-500/25',
    keywords: ['gift', 'charity', 'donate', 'zakat', 'sadaka', 'eid', 'present', 'উপহার', 'দান']
  },
  {
    id: 'repair',
    label: 'Repair / Service',
    emoji: '🔧',
    colorClass: 'bg-zinc-500/15 text-zinc-300 border-zinc-500/25',
    textClass: 'text-zinc-300',
    bgClass: 'bg-zinc-500/15 border-zinc-500/25',
    keywords: ['repair', 'fix', 'service', 'maintenance', 'mechanic', 'plumber', 'মেরামত', 'সার্ভিস']
  },
  {
    id: 'laundry',
    label: 'Clothes / Laundry',
    emoji: '👕',
    colorClass: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
    textClass: 'text-sky-300',
    bgClass: 'bg-sky-500/15 border-sky-500/25',
    keywords: ['laundry', 'wash', 'iron', 'cloth', 'clothes', 'shirt', 'pant', 'tailor', 'কাপড়', 'লন্ড্রি']
  },
  {
    id: 'salon',
    label: 'Salon / Care',
    emoji: '✂️',
    colorClass: 'bg-violet-500/15 text-violet-300 border-violet-500/25',
    textClass: 'text-violet-300',
    bgClass: 'bg-violet-500/15 border-violet-500/25',
    keywords: ['salon', 'hair', 'haircut', 'barber', 'grooming', 'beauty', 'cosmetic', 'সেলুন', 'চুল']
  },
  {
    id: 'fitness',
    label: 'Gym / Sports',
    emoji: '🏋️',
    colorClass: 'bg-white/10 text-zinc-200 border-white/20',
    textClass: 'text-zinc-200',
    bgClass: 'bg-white/10 border-white/20',
    keywords: ['gym', 'fitness', 'workout', 'sport', 'cricket', 'football', 'জিম', 'খেলা']
  },
  {
    id: 'travel',
    label: 'Travel / Trip',
    emoji: '✈️',
    colorClass: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
    textClass: 'text-sky-300',
    bgClass: 'bg-sky-500/15 border-sky-500/25',
    keywords: ['travel', 'trip', 'tour', 'ticket', 'flight', 'vacation', 'ভ্রমণ', 'টিকিট', 'ট্যুর']
  },
  {
    id: 'entertainment',
    label: 'Entertainment',
    emoji: '📺',
    colorClass: 'bg-purple-500/15 text-purple-300 border-purple-500/25',
    textClass: 'text-purple-300',
    bgClass: 'bg-purple-500/15 border-purple-500/25',
    keywords: ['movie', 'cinema', 'netflix', 'youtube', 'game', 'sub', 'tv', 'বিনোদন', 'সিনেমা']
  },
  {
    id: 'wallet_cash',
    label: 'Cash / Expenses',
    emoji: '👛',
    colorClass: 'bg-white/10 text-zinc-200 border-white/20',
    textClass: 'text-zinc-200',
    bgClass: 'bg-white/10 border-white/20',
    keywords: ['cash', 'wallet', 'pocket', 'hand', 'spend', 'খরচ', 'নগদ']
  },
  {
    id: 'other',
    label: 'Other / General',
    emoji: '🏷️',
    colorClass: 'bg-white/10 text-zinc-300 border-white/20',
    textClass: 'text-zinc-300',
    bgClass: 'bg-white/10 border-white/20',
    keywords: ['other', 'others', 'misc', 'general', 'extra', 'অন্যান্য']
  }
];

const CATEGORY_ICONS_STORAGE_KEY = 'app_category_icons_v1';

let savedIconsCache: Record<string, DailyIconId> | null = null;
const resolvedIconIdCache = new Map<string, DailyIconId>();

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (!e.key || e.key === CATEGORY_ICONS_STORAGE_KEY) {
      savedIconsCache = null;
      resolvedIconIdCache.clear();
    }
  });
}

const cleanCategoryCache = new Map<string, string>();
const MAX_CLEAN_CATEGORY_CACHE = 1000;

export function cleanCategoryName(cat: string, _targetLang: 'en' | 'bn' = 'en'): string {
  if (!cat) return '';
  const raw = String(cat);
  const cached = cleanCategoryCache.get(raw);
  if (cached !== undefined) return cached;

  let cleaned = raw.trim();

  // Strip trailing redundant type suffixes like "- Expense", "(Expense)", "- Income", "(Income)" if present
  cleaned = cleaned.replace(/\s*[-:(]\s*(?:expense|income|খরচ|ব্যয়|আয়)\s*\)?$/gi, '').trim();

  if (cleanCategoryCache.size >= MAX_CLEAN_CATEGORY_CACHE) {
    const firstKey = cleanCategoryCache.keys().next().value;
    if (firstKey !== undefined) cleanCategoryCache.delete(firstKey);
  }
  cleanCategoryCache.set(raw, cleaned);
  return cleaned;
}

export function getSavedCategoryIcons(): Record<string, DailyIconId> {
  if (savedIconsCache) return savedIconsCache;
  try {
    const raw = localStorage.getItem(CATEGORY_ICONS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        savedIconsCache = parsed;
        return parsed;
      }
    }
  } catch {}
  savedIconsCache = {};
  return savedIconsCache;
}

export function saveCategoryIcon(catName: string, iconId: DailyIconId): void {
  const clean = cleanCategoryName(catName, 'en').toLowerCase();
  if (!clean) return;
  try {
    const map = { ...getSavedCategoryIcons(), [clean]: iconId };
    savedIconsCache = map;
    resolvedIconIdCache.clear();
    localStorage.setItem(CATEGORY_ICONS_STORAGE_KEY, JSON.stringify(map));
  } catch {}
}

const ICON_META_MAP = new Map<DailyIconId, DailyIconMeta>(
  DAILY_LIFE_ICON_PACK.map(item => [item.id, item])
);
const FALLBACK_ICON_META = DAILY_LIFE_ICON_PACK[DAILY_LIFE_ICON_PACK.length - 1];

export function getIconMetaById(iconId: DailyIconId): DailyIconMeta {
  return ICON_META_MAP.get(iconId) || FALLBACK_ICON_META;
}

export function resolveCategoryIconId(catName: string): DailyIconId {
  if (!catName) return 'other';
  const cacheKey = String(catName);
  const cached = resolvedIconIdCache.get(cacheKey);
  if (cached) return cached;

  const clean = cleanCategoryName(catName, 'en').toLowerCase().trim();

  let result: DailyIconId | null = null;

  // 1. User-selected custom icon mapping
  const saved = getSavedCategoryIcons();
  if (saved[clean]) {
    result = saved[clean];
  } else {
    const rawLower = cacheKey.toLowerCase().trim();
    if (saved[rawLower]) {
      result = saved[rawLower];
    }
  }

  // 2. Smart semantic keyword match for everyday daily-life items
  if (!result && (clean.includes('loan') || clean.includes('borrow') || clean.includes('ঋণ') || clean.includes('ধার'))) {
    result = 'borrowed';
  }

  if (!result) {
    for (const meta of DAILY_LIFE_ICON_PACK) {
      if (meta.id === 'other') continue;
      for (const kw of meta.keywords) {
        if (clean.includes(kw)) {
          result = meta.id;
          break;
        }
      }
      if (result) break;
    }
  }

  // Fallback check for 'other' keywords
  if (!result && (clean.includes('other') || clean.includes('অন্যান্য'))) {
    result = 'other';
  }

  // 3. Deterministic realistic fallback across core daily-life icons
  if (!result) {
    const fallbackPool: DailyIconId[] = [
      'wallet_cash',
      'shopping',
      'food_meal',
      'transport_bus',
      'home_rent',
      'mobile',
      'office',
      'personal'
    ];
    let hash = 0;
    for (let i = 0; i < clean.length; i++) {
      hash = clean.charCodeAt(i) + ((hash << 5) - hash);
    }
    result = fallbackPool[Math.abs(hash) % fallbackPool.length];
  }

  if (resolvedIconIdCache.size > 500) {
    resolvedIconIdCache.clear();
  }
  resolvedIconIdCache.set(cacheKey, result);
  return result;
}

export function resolveCategoryIconMeta(catName: string): DailyIconMeta {
  return getIconMetaById(resolveCategoryIconId(catName));
}

export function getCategoryEmoji(catName: string): string {
  if (!catName) return '🏷️';

  // If the category name itself starts with an emoji, preserve it
  const match = String(catName).match(/^(\p{Extended_Pictographic}|\p{Emoji})/u);
  if (match && !/^[0-9#*]$/.test(match[0])) return match[0];

  return resolveCategoryIconMeta(catName).emoji;
}

export function getCategoryColor(catName: string): string {
  if (!catName) return 'bg-white/10 text-zinc-200 border-white/20';
  return resolveCategoryIconMeta(catName).colorClass;
}

export function isOthersCategory(catName: string, type: 'Income' | 'Expense'): boolean {
  if (!catName) return false;
  const lower = String(catName).toLowerCase().trim();
  if (type === 'Income') {
    return lower.includes('others income') || lower.includes('other income') || lower.includes('অন্যান্য আয়');
  }
  return lower.includes('others') || lower.includes('অন্যান্য');
}

const MAX_DATE_CACHE_SIZE = 2000;
const normalizeDateCache = new Map<string, string>();
const cleanMappingCache = new Map<string, string>();
const monthKeyCache = new Map<string, string>();
const dayHeaderCache = new Map<string, string>();
const dateShortDemoCache = new Map<string, string>();
const cleanDateTimeCache = new Map<string, string>();
const month2DigitCache = new Map<string, string>();
const normalizeTimeCache = new Map<string, string>();

const enNumberFormatter = new Intl.NumberFormat('en-US');
const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
const MONTHS_PROPER = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LOWER = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAY_NAMES_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const BN_DAYS_SHORT = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];
const BN_MONTHS_SHORT = ['জানু', 'ফেব্রু', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে'];

function toBnDigitsStr(v: number | string): string {
  return String(v).replace(/\d/g, d => BN_DIGITS[Number(d)]);
}

function setBoundedCache(cache: Map<string, string>, key: string, val: string) {
  if (cache.size >= MAX_DATE_CACHE_SIZE) {
    const firstKey = cache.keys().next().value;
    if (firstKey !== undefined) cache.delete(firstKey);
  }
  cache.set(key, val);
}

function isSimpleIsoDate(str: string): boolean {
  if (str.length !== 10) return false;
  for (let i = 0; i < 10; i++) {
    const c = str.charCodeAt(i);
    if (i === 4 || i === 7) {
      if (c !== 45) return false;
    } else if (c < 48 || c > 57) {
      return false;
    }
  }
  return true;
}

export function normalizeDate(rawDate: any): string {
  if (!rawDate) {
    const today = new Date();
    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, '0');
    const d = String(today.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  if (typeof rawDate === 'string') {
    if (isSimpleIsoDate(rawDate) && !rawDate.startsWith('1899')) {
      return rawDate;
    }
    const cached = normalizeDateCache.get(rawDate);
    if (cached !== undefined) return cached;
  }

  const s = String(rawDate).trim();
  const finish = (val: string) => {
    if (typeof rawDate === 'string' && s) {
      setBoundedCache(normalizeDateCache, rawDate, val);
    }
    return val;
  };

  // Ignore 1899 (Google Sheets default epoch for time-only cells)
  if (s.includes('1899')) {
    const today = new Date();
    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, '0');
    const d = String(today.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // If already a Date object
  if (rawDate instanceof Date) {
    if (isNaN(rawDate.getTime()) || rawDate.getFullYear() < 2000) return normalizeDate(null);
    const y = rawDate.getFullYear();
    const m = String(rawDate.getMonth() + 1).padStart(2, '0');
    const d = String(rawDate.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // 1. Standard ISO format or partial: YYYY-MM-DD
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const y = isoMatch[1];
    const m = String(Number(isoMatch[2])).padStart(2, '0');
    const d = String(Number(isoMatch[3])).padStart(2, '0');
    return finish(`${y}-${m}-${d}`);
  }

  // 2. Full Date / ISO string like "2026-10-09T14:30:00.000Z"
  if (s.includes('T')) {
    const datePart = s.split('T')[0];
    const parts = datePart.split(/[-/]/);
    if (parts.length === 3 && parts[0].length === 4) {
      return finish(`${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`);
    }
  }

  // 3. Formats with slashes or dashes like DD/MM/YYYY or MM/DD/YYYY
  const slashMatch = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (slashMatch) {
    const p1 = Number(slashMatch[1]);
    const p2 = Number(slashMatch[2]);
    const y = slashMatch[3];

    // Heuristic: If p1 > 12, it must be DD/MM/YYYY
    if (p1 > 12) {
      return finish(`${y}-${String(p2).padStart(2, '0')}-${String(p1).padStart(2, '0')}`);
    }
    // Heuristic: If p2 > 12, it must be MM/DD/YYYY
    if (p2 > 12) {
      return finish(`${y}-${String(p1).padStart(2, '0')}-${String(p2).padStart(2, '0')}`);
    }
    // If ambiguous (both <= 12), we default to DD/MM/YYYY as it's common in many locales
    return finish(`${y}-${String(p2).padStart(2, '0')}-${String(p1).padStart(2, '0')}`);
  }

  // 3.5. GMT or full date string like "Tue Oct 27 2026 00:00:00 GMT+0600..." or "Thu Oct 01 2026..."
  const gmtTextMatch = s.match(/(?:[A-Za-z]{3},\s*)?(?:[A-Za-z]{3}\s+)?([A-Za-z]{3})\s+(\d{1,2})\s+(\d{4})/);
  if (gmtTextMatch) {
    const mStr = gmtTextMatch[1].toLowerCase();
    const d = String(Number(gmtTextMatch[2])).padStart(2, '0');
    const y = gmtTextMatch[3];
    const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    const mIdx = months.findIndex(m => mStr.startsWith(m));
    if (mIdx !== -1) {
      return finish(`${y}-${String(mIdx + 1).padStart(2, '0')}-${d}`);
    }
  }

  // 4. Alphabetic months like "12-Oct-26" or "Oct-2026"
  const alphaMatch = s.match(/^(\d{1,2})[-\/\s]([A-Za-z]{3,9})[-\/\s](\d{2,4})/);
  if (alphaMatch) {
    const d = alphaMatch[1];
    const mStr = alphaMatch[2].toLowerCase();
    let y = alphaMatch[3];
    if (y.length === 2) y = '20' + y;
    
    const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    const mIdx = months.findIndex(m => mStr.startsWith(m));
    if (mIdx !== -1) {
      return finish(`${y}-${String(mIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    }
  }

  // 5. Month-Year format like "Oct-2026" or "10-2026" (for mappings)
  const myMatch = s.match(/^([A-Za-z]{3,9}|[\d]{1,2})[-\/\s](\d{2,4})$/);
  if (myMatch) {
    const mStr = myMatch[1].toLowerCase();
    let y = myMatch[2];
    if (y.length === 2) y = '20' + y;
    
    const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    const mIdx = months.findIndex(m => mStr.startsWith(m)) + 1 || Number(mStr);
    if (!isNaN(mIdx) && mIdx >= 1 && mIdx <= 12) {
      return finish(`${y}-${String(mIdx).padStart(2, '0')}`);
    }
  }

  // 6. Try parsing as numeric timestamp or other formats
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    // Extract local components to avoid UTC shift
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return finish(`${y}-${m}-${d}`);
  }


  // Fallback: today's date
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function normalizeTime(rawTime: any): string {
  if (!rawTime) return '09:00';
  const s = String(rawTime).trim();
  if (!s) return '09:00';

  const cached = normalizeTimeCache.get(s);
  if (cached !== undefined) return cached;

  // Extract HH:MM from strings like "21:00", "09:30 AM", "Sat Dec 30 1899 21:00:00 GMT+0553 (孟加拉標準時間)"
  const timeMatch = s.match(/(?:^|\s|T)(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM|am|pm)?/);
  if (timeMatch) {
    let hours = parseInt(timeMatch[1], 10);
    const minutes = parseInt(timeMatch[2], 10);
    const ampm = timeMatch[4] ? timeMatch[4].toUpperCase() : null;

    if (ampm === 'PM' && hours < 12) hours += 12;
    if (ampm === 'AM' && hours === 12) hours = 0;

    const hrStr = String(hours % 24).padStart(2, '0');
    const minStr = String(minutes % 60).padStart(2, '0');
    const out = `${hrStr}:${minStr}`;
    setBoundedCache(normalizeTimeCache, s, out);
    return out;
  }

  setBoundedCache(normalizeTimeCache, s, '09:00');
  return '09:00';
}

export function formatTime12h(rawTime: any): string {
  if (!rawTime) return '9:00AM';
  const s = String(rawTime).trim();
  if (!s) return '9:00AM';

  const timeMatch = s.match(/(?:^|\s|T)(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM|am|pm)?/i);
  if (timeMatch) {
    let hours = parseInt(timeMatch[1], 10);
    const minutes = parseInt(timeMatch[2], 10);
    let ampm = timeMatch[4] ? timeMatch[4].toUpperCase() : null;

    if (ampm) {
      if (ampm === 'PM' && hours < 12) hours += 12;
      if (ampm === 'AM' && hours === 12) hours = 0;
    }

    const period = hours >= 12 ? 'PM' : 'AM';
    let h12 = hours % 12;
    if (h12 === 0) h12 = 12;

    const minStr = String(minutes % 60).padStart(2, '0');
    return `${h12}:${minStr}${period}`;
  }

  return '9:00AM';
}

export function formatSyncDateTime(date: Date, lang: 'en' | 'bn'): string {
  if (!date || isNaN(date.getTime())) return lang === 'en' ? 'Just now' : 'এইমাত্র';
  
  if (lang === 'en') {
    const d = String(date.getDate()).padStart(2, '0');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const month = months[date.getMonth()];
    const y = String(date.getFullYear()).slice(-2);
    let hours = date.getHours();
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    return `${d}-${month}-${y} ${String(hours).padStart(2, '0')}:${minutes}${ampm}`;
  }

  // Bengali numbers & month names
  const toBnDigits = (n: number | string) => {
    const bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
    return String(n).replace(/\d/g, d => bnDigits[Number(d)]);
  };

  const bnMonths = ['জানু', 'ফেব্রু', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে'];
  const d = toBnDigits(String(date.getDate()).padStart(2, '0'));
  const month = bnMonths[date.getMonth()];
  const y = toBnDigits(date.getFullYear());
  let hours = date.getHours();
  const minutes = toBnDigits(String(date.getMinutes()).padStart(2, '0'));
  const period = hours >= 12 ? 'অপরাহ্ন' : 'পূর্বাহ্ন';
  hours = hours % 12 || 12;
  const hoursBn = toBnDigits(String(hours).padStart(2, '0'));

  return `${d} ${month} ${y}, ${hoursBn}:${minutes} ${period}`;
}

export function formatCleanDateTime(rawStr: string | undefined | null, lang: 'en' | 'bn' = 'en'): string {
  if (!rawStr) return '';
  const s = String(rawStr).trim();
  if (!s) return '';

  const cacheKey = `${s}|${lang}`;
  const cached = cleanDateTimeCache.get(cacheKey);
  if (cached !== undefined) return cached;

  // Clean bracketed timezone annotations like (Bangladesh Standard Time) or (孟加拉標準時間)
  const cleaned = s.replace(/\s*\([^)]*\)/g, '').trim();

  // Try parsing date (preserve HH:mm[:ss] on non-Z local ISO/space-separated datetimes; keep Z strings on native Date)
  const localMatch = !/[zZ]|[+-]\d{2}:?\d{2}$/.test(cleaned)
    ? cleaned.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/)
    : null;
  let parsed: Date;
  if (localMatch) {
    parsed = new Date(
      parseInt(localMatch[1], 10),
      parseInt(localMatch[2], 10) - 1,
      parseInt(localMatch[3], 10),
      localMatch[4] ? parseInt(localMatch[4], 10) : 0,
      localMatch[5] ? parseInt(localMatch[5], 10) : 0,
      localMatch[6] ? parseInt(localMatch[6], 10) : 0
    );
  } else {
    parsed = new Date(cleaned);
  }
  
  if (!isNaN(parsed.getTime())) {
    const dayNamesEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const monthNamesEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const wday = dayNamesEn[parsed.getDay()];
    const m = monthNamesEn[parsed.getMonth()];
    const day = String(parsed.getDate()).padStart(2, '0');
    const yr = parsed.getFullYear();
    let hours = parsed.getHours();
    const mins = String(parsed.getMinutes()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    const hrStr = String(hours).padStart(2, '0');

    let out: string;
    if (lang === 'bn') {
      const bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
      const toBn = (v: any) => String(v).replace(/\d/g, digit => bnDigits[Number(digit)]);
      const bnDays = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];
      const bnMonths = ['জানু', 'ফেব্রু', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে'];
      const period = parsed.getHours() >= 12 ? 'অপরাহ্ন' : 'পূর্বাহ্ন';
      out = `${bnDays[parsed.getDay()]} ${toBn(day)} ${bnMonths[parsed.getMonth()]} ${toBn(yr)}, ${toBn(hrStr)}:${toBn(mins)} ${period}`;
    } else {
      out = `${wday} ${m} ${day} ${yr} ${hrStr}:${mins}${ampm}`;
    }
    setBoundedCache(cleanDateTimeCache, cacheKey, out);
    return out;
  }

  // Fallback: strip GMT+... and parentheses via regex directly
  const fallback = s
    .replace(/\s*GMT[+-]\d{4}/gi, '')
    .replace(/\s*\([^)]*\)/g, '')
    .trim();
  setBoundedCache(cleanDateTimeCache, cacheKey, fallback);
  return fallback;
}

export function formatNumberLocale(num: number, lang: 'en' | 'bn'): string {
  if (isNaN(num)) return '0';
  const formatted = enNumberFormatter.format(num);
  if (lang === 'en') return formatted;
  return formatted.replace(/\d/g, d => BN_DIGITS[Number(d)]);
}

export function formatDayDisplay(dayNum: number, lang: 'en' | 'bn'): string {
  const s = String(dayNum).padStart(2, '0');
  if (lang === 'en') return s;
  return toBnDigitsStr(s);
}

export function formatDateFull(dateStr: string, lang: 'en' | 'bn'): string {
  try {
    const clean = normalizeDate(dateStr);
    const [y, m, d] = clean.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    if (isNaN(date.getTime())) return dateStr;

    if (lang === 'en') {
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      return `${String(d).padStart(2, '0')} ${months[m - 1]} ${y}, ${days[date.getDay()]}`;
    }

    const bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
    const toBn = (n: number | string) => String(n).replace(/\d/g, digit => bnDigits[Number(digit)]);
    const bnMonths = ['জানু', 'ফেব্রু', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে'];
    const bnDays = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];
    return `${toBn(String(d).padStart(2, '0'))} ${bnMonths[m - 1]} ${toBn(y)}, ${bnDays[date.getDay()]}`;
  } catch {
    return dateStr;
  }
}

export function formatDateShortDemo(dateStr: string, lang: 'en' | 'bn'): string {
  try {
    const clean = normalizeDate(dateStr);
    const cacheKey = `${clean}|${lang}`;
    const cached = dateShortDemoCache.get(cacheKey);
    if (cached !== undefined) return cached;

    const [y, m, d] = clean.split('-').map(Number);
    const dayStr = String(d).padStart(2, '0');
    const yr2 = String(y).slice(-2);
    const monStr = MONTHS_PROPER[m - 1] || 'Oct';

    const out = lang === 'bn'
      ? `${toBnDigitsStr(dayStr)}-${BN_MONTHS_SHORT[m - 1] || 'অক্টো'}-${toBnDigitsStr(yr2)}`
      : `${dayStr}-${monStr}-${yr2}`;
    setBoundedCache(dateShortDemoCache, cacheKey, out);
    return out;
  } catch {
    return dateStr;
  }
}

export function formatDayHeader(dateStr: string, lang: 'en' | 'bn'): string {
  try {
    const clean = normalizeDate(dateStr);
    const cacheKey = `${clean}|${lang}`;
    const cached = dayHeaderCache.get(cacheKey);
    if (cached !== undefined) return cached;

    const [y, m, d] = clean.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    if (isNaN(date.getTime())) return dateStr;

    const wday = DAY_NAMES_EN[date.getDay()];
    const mon = MONTHS_PROPER[m - 1];
    const dayStr = String(d).padStart(2, '0');
    const yrStr = String(y).slice(-2);

    const out = lang === 'bn'
      ? `${BN_DAYS_SHORT[date.getDay()]}, ${toBnDigitsStr(dayStr)}-${BN_MONTHS_SHORT[m - 1]}-${toBnDigitsStr(yrStr)}`
      : `${wday}, ${dayStr}-${mon}-${yrStr}`;
    setBoundedCache(dayHeaderCache, cacheKey, out);
    return out;
  } catch {
    return dateStr;
  }
}

/**
 * Normalizes any month label (e.g. from Google Sheets Date string, "Thu Oct 01 2026...",
 * "2026-10", "oct-26", "October 2026") into standardized "Oct-2026"
 */
export function cleanMappingLabel(rawLabel: any): string {
  if (!rawLabel) return '';
  const s = String(rawLabel).trim();
  if (!s) return '';

  const cached = cleanMappingCache.get(s);
  if (cached !== undefined) return cached;

  const monthsProper = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthsLower = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

  // 1. GMT / ISO / Full Date String (e.g. "Thu Oct 01 2026 00:00:00 GMT+0600...") or "Oct 01 2026"
  const gmtTextMatch = s.match(/(?:[A-Za-z]{3}\s+)?([A-Za-z]{3})\s+(\d{1,2})\s+(\d{4})/);
  if (gmtTextMatch) {
    const mStr = gmtTextMatch[1].toLowerCase();
    const y = gmtTextMatch[3];
    const idx = monthsLower.findIndex(m => mStr.startsWith(m));
    if (idx !== -1) {
      const out = `${monthsProper[idx]}-${y}`;
      setBoundedCache(cleanMappingCache, s, out);
      return out;
    }
  }

  // 2. YYYY-MM or YYYY-MM-DD
  const ymMatch = s.match(/^(\d{4})[-/](\d{1,2})/);
  if (ymMatch) {
    const y = ymMatch[1];
    const m = parseInt(ymMatch[2], 10);
    if (m >= 1 && m <= 12) {
      const out = `${monthsProper[m - 1]}-${y}`;
      setBoundedCache(cleanMappingCache, s, out);
      return out;
    }
  }

  // 3. Month name and year (e.g. "Oct-2026", "oct-26", "October 2026", "oct 26")
  const alphaMatch = s.match(/^([A-Za-z]{3,9})[-\s/]?(\d{2,4})$/);
  if (alphaMatch) {
    const mStr = alphaMatch[1].toLowerCase();
    let y = alphaMatch[2];
    if (y.length === 2) y = '20' + y;
    const idx = monthsLower.findIndex(m => mStr.startsWith(m));
    if (idx !== -1) {
      const out = `${monthsProper[idx]}-${y}`;
      setBoundedCache(cleanMappingCache, s, out);
      return out;
    }
  }

  setBoundedCache(cleanMappingCache, s, s);
  return s;
}

/**
 * Returns YYYY-MM key from any month label or date representation
 * e.g., "Oct-2026" -> "2026-10", "Thu Oct 01 2026..." -> "2026-10"
 */
export function getMonthKeyFromLabel(labelOrDate: any): string {
  if (!labelOrDate) return '';
  const s = String(labelOrDate).trim();
  if (!s) return '';

  const cached = monthKeyCache.get(s);
  if (cached !== undefined) return cached;

  const monthsLower = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

  // GMT or Full Date string
  const gmtTextMatch = s.match(/(?:[A-Za-z]{3}\s+)?([A-Za-z]{3})\s+(\d{1,2})\s+(\d{4})/);
  if (gmtTextMatch) {
    const mStr = gmtTextMatch[1].toLowerCase();
    const y = gmtTextMatch[3];
    const idx = monthsLower.findIndex(m => mStr.startsWith(m));
    if (idx !== -1) {
      const out = `${y}-${String(idx + 1).padStart(2, '0')}`;
      setBoundedCache(monthKeyCache, s, out);
      return out;
    }
  }

  // YYYY-MM
  const ymMatch = s.match(/^(\d{4})[-/](\d{1,2})/);
  if (ymMatch) {
    const out = `${ymMatch[1]}-${String(Number(ymMatch[2])).padStart(2, '0')}`;
    setBoundedCache(monthKeyCache, s, out);
    return out;
  }

  // Month-Year alphabetic e.g. "Oct-2026" or "oct 2026"
  const alphaMatch = s.match(/([A-Za-z]{3,9})[-\s/]?(\d{2,4})/);
  if (alphaMatch) {
    const mStr = alphaMatch[1].toLowerCase();
    let y = alphaMatch[2];
    if (y.length === 2) y = '20' + y;
    const idx = monthsLower.findIndex(m => mStr.startsWith(m));
    if (idx !== -1) {
      const out = `${y}-${String(idx + 1).padStart(2, '0')}`;
      setBoundedCache(monthKeyCache, s, out);
      return out;
    }
  }

  setBoundedCache(monthKeyCache, s, s);
  return s;
}

/**
 * Universally finds the corresponding MonthMapping for a given selectedMonth query.
 * Matches whether query is "Oct-2026", "2026-10", "Thu Oct 01 2026...", "Oct 2026", etc.
 */
export function findMonthMapping<T extends { label: string; startDate: string; endDate: string }>(
  mappings: T[] | undefined | null,
  query: string | undefined | null
): T | undefined {
  if (!mappings || !Array.isArray(mappings) || mappings.length === 0 || !query) {
    return undefined;
  }

  const cleanQuery = cleanMappingLabel(query).toLowerCase();
  const queryMonthKey = getMonthKeyFromLabel(query);
  const rawQuery = String(query).trim().toLowerCase();

  return mappings.find(m => {
    if (!m || !m.label) return false;
    const rawLabel = String(m.label).trim().toLowerCase();
    if (rawLabel === rawQuery) return true;

    const cleanedLabel = cleanMappingLabel(m.label).toLowerCase();
    if (cleanedLabel === cleanQuery) return true;

    const mMonthKey = getMonthKeyFromLabel(m.label);
    if (queryMonthKey && mMonthKey && queryMonthKey === mMonthKey) return true;

    // Check if query is YYYY-MM and mapping range covers this month
    if (queryMonthKey) {
      const startKey = m.startDate ? m.startDate.slice(0, 7) : '';
      const endKey = m.endDate ? m.endDate.slice(0, 7) : '';
      if (cleanedLabel.toLowerCase().includes(cleanQuery)) return true;
      if (startKey === queryMonthKey || endKey === queryMonthKey) {
        if (cleanedLabel.toLowerCase() === cleanQuery || mMonthKey === queryMonthKey) {
          return true;
        }
      }
    }

    return false;
  });
}

/**
 * Formats a task creation date strictly to "YYYY-MM-DD HH:mm" (e.g. "2026-11-07 15:38")
 * Strips seconds, milliseconds, and ISO 'T'/'Z' formatting.
 */
export function formatTaskCreatedAt(raw?: string | null): string {
  if (!raw) {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const h = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${day} ${h}:${min}`;
  }

  const s = String(raw).trim();
  if (!s) return '';

  // Match existing "YYYY-MM-DD HH:mm"
  if (/^\d{4}-\d{2}-\d{2}\s\d{2}:\d{2}$/.test(s)) {
    return s;
  }

  // Handle ISO string like "2026-11-07T15:38:47.094Z"
  if (s.includes('T')) {
    try {
      const parsed = new Date(s);
      if (!isNaN(parsed.getTime())) {
        const y = parsed.getFullYear();
        const m = String(parsed.getMonth() + 1).padStart(2, '0');
        const day = String(parsed.getDate()).padStart(2, '0');
        const h = String(parsed.getHours()).padStart(2, '0');
        const min = String(parsed.getMinutes()).padStart(2, '0');
        return `${y}-${m}-${day} ${h}:${min}`;
      }
    } catch {}

    const [datePart, timePart] = s.split('T');
    const timeClean = (timePart || '').split('.')[0];
    const timeMatch = timeClean.match(/^(\d{1,2}):(\d{2})/);
    if (timeMatch) {
      const h = String(timeMatch[1]).padStart(2, '0');
      const min = String(timeMatch[2]).padStart(2, '0');
      return `${datePart} ${h}:${min}`;
    }
    return datePart;
  }

  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const day = String(parsed.getDate()).padStart(2, '0');
    const h = String(parsed.getHours()).padStart(2, '0');
    const min = String(parsed.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${day} ${h}:${min}`;
  }

  return s.replace('T', ' ').substring(0, 16);
}

/**
 * Formats any month representation into strict MMM-YY format with 2-digit year
 * e.g., "NOV-2026" -> "Nov-26", "Nov-2026" -> "Nov-26", "2026-11" -> "Nov-26", "Jan-2027" -> "Jan-27"
 */
export function formatMonth2DigitYear(rawLabel: any): string {
  if (!rawLabel) return '';
  const s = String(rawLabel).trim();
  if (!s) return '';

  const cached = month2DigitCache.get(s);
  if (cached !== undefined) return cached;

  // 1. GMT / ISO / Full Date String (e.g. "Thu Oct 01 2026 00:00:00 GMT+0600...") or "Oct 01 2026"
  const gmtTextMatch = s.match(/(?:[A-Za-z]{3}\s+)?([A-Za-z]{3})\s+(\d{1,2})\s+(\d{4})/);
  if (gmtTextMatch) {
    const mStr = gmtTextMatch[1].toLowerCase();
    const y2 = gmtTextMatch[3].slice(-2);
    const idx = MONTHS_LOWER.findIndex(m => mStr.startsWith(m));
    if (idx !== -1) {
      const out = `${MONTHS_PROPER[idx]}-${y2}`;
      setBoundedCache(month2DigitCache, s, out);
      return out;
    }
  }

  // 2. YYYY-MM or YYYY-MM-DD (e.g. "2026-11" or "2026-11-01")
  const ymMatch = s.match(/^(\d{4})[-/](\d{1,2})/);
  if (ymMatch) {
    const y2 = ymMatch[1].slice(-2);
    const m = parseInt(ymMatch[2], 10);
    if (m >= 1 && m <= 12) {
      const out = `${MONTHS_PROPER[m - 1]}-${y2}`;
      setBoundedCache(month2DigitCache, s, out);
      return out;
    }
  }

  // 3. Month name and year (e.g. "NOV-2026", "Nov-2026", "nov-26", "November 2026", "oct 26", "Oct-26")
  const alphaMatch = s.match(/^([A-Za-z]{3,9})[-\s/]?(\d{2,4})$/i);
  if (alphaMatch) {
    const mStr = alphaMatch[1].toLowerCase();
    const y2 = alphaMatch[2].slice(-2);
    const idx = MONTHS_LOWER.findIndex(m => mStr.startsWith(m));
    if (idx !== -1) {
      const out = `${MONTHS_PROPER[idx]}-${y2}`;
      setBoundedCache(month2DigitCache, s, out);
      return out;
    }
  }

  // 4. MM-YYYY or MM-YY (e.g. "11-2026" or "11-26")
  const myNumericMatch = s.match(/^(\d{1,2})[-\s/](\d{2,4})$/);
  if (myNumericMatch) {
    const m = parseInt(myNumericMatch[1], 10);
    const y2 = myNumericMatch[2].slice(-2);
    if (m >= 1 && m <= 12) {
      const out = `${MONTHS_PROPER[m - 1]}-${y2}`;
      setBoundedCache(month2DigitCache, s, out);
      return out;
    }
  }

  // Fallback: check if cleanMappingLabel can parse it first
  const cleaned = cleanMappingLabel(s);
  if (cleaned && cleaned !== s) {
    const out = formatMonth2DigitYear(cleaned);
    setBoundedCache(month2DigitCache, s, out);
    return out;
  }

  setBoundedCache(month2DigitCache, s, s);
  return s;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function isMonthMappingArrived(
  mapping: { label?: string; startDate?: string; endDate?: string } | undefined | null,
  todayStr: string = getTodayIsoDate()
): boolean {
  if (!mapping) return false;
  const rawStart = mapping.startDate ? normalizeDate(mapping.startDate) : '';
  const rawEnd = mapping.endDate ? normalizeDate(mapping.endDate) : '';
  const effectiveStart =
    rawStart && rawEnd ? (rawStart <= rawEnd ? rawStart : rawEnd) : rawStart;

  if (effectiveStart) {
    return effectiveStart <= todayStr;
  }

  const mKey = getMonthKeyFromLabel(mapping.label);
  const currentMonthKey = todayStr.slice(0, 7);
  return mKey ? mKey <= currentMonthKey : true;
}

export function addDaysIso(isoDate: string, days: number): string {
  const clean = normalizeDate(isoDate);
  const parts = clean.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return clean;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDaysBetweenInclusive(startIso: string, endIso: string): number {
  const s = normalizeDate(startIso).split('-').map(Number);
  const e = normalizeDate(endIso).split('-').map(Number);
  if (s.length !== 3 || e.length !== 3 || s.some(isNaN) || e.some(isNaN)) return 0;
  const sMs = Date.UTC(s[0], s[1] - 1, s[2]);
  const eMs = Date.UTC(e[0], e[1] - 1, e[2]);
  if (eMs < sMs) return 0;
  return Math.round((eMs - sMs) / 86_400_000) + 1;
}

export function getMappingMonthIndex(mapping: { label?: string; startDate?: string } | undefined | null): number | null {
  if (!mapping) return null;
  const key = getMonthKeyFromLabel(mapping.label) || (mapping.startDate ? normalizeDate(mapping.startDate).slice(0, 7) : '');
  const match = key.match(/^(\d{4})-(\d{1,2})/);
  if (!match) return null;
  const y = Number(match[1]);
  const mo = Number(match[2]);
  if (isNaN(y) || isNaN(mo) || mo < 1 || mo > 12) return null;
  return y * 12 + (mo - 1);
}

export function monthLabelFromIndex(totalMonths: number): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const y = Math.floor(totalMonths / 12);
  const m = ((totalMonths % 12) + 12) % 12;
  return `${months[m]}-${y}`;
}

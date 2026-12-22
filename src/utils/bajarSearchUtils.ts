// Keyword auto-mapping + automatic Bengali-to-Banglish phonetic indexing
// so searches like "cal", "chal", "rice" all match "চাল" (and all other products) instantly.

const BAJAR_SEARCH_ALIASES: Record<string, string[]> = {
  // Vegetables
  'আলু': ['alu', 'aloo', 'aalu', 'potato', 'potatoes'],
  'টমেটো': ['tomato', 'tometo', 'tomatoes', 'tamatar'],
  'কাঁচা মরিচ': ['kacha morich', 'kachamorich', 'kacamoric', 'morich', 'moric', 'marich', 'jhal', 'kachajhal', 'kacha jhal', 'green chili', 'chilli', 'chili', 'pepper'],
  'ধনেপাতা': ['dhonepata', 'dhone pata', 'dhoniapata', 'dhonia', 'coriander', 'cilantro'],
  'বেগুন': ['begun', 'begoon', 'baigun', 'brinjal', 'eggplant', 'aubergine'],
  'পটল': ['potol', 'patal', 'parwal', 'pointed gourd'],
  'ঢেঁড়স': ['dherosh', 'dheros', 'bhindi', 'vendi', 'okra', 'ladies finger', 'lady finger'],
  'চিচিঙ্গা': ['chichinga', 'cicinga', 'snake gourd'],
  'ফুলকপি': ['fulkopi', 'phulkopi', 'cauliflower', 'kopi'],
  'বাঁধাকপি': ['badhakopi', 'bandhakopi', 'cabbage', 'kopi'],
  'লাউ': ['lau', 'kodu', 'bottle gourd', 'gourd'],
  'মিষ্টি কুমড়া': ['misti kumra', 'mishti kumra', 'kumra', 'pumpkin', 'sweet pumpkin'],
  'সিম': ['sim', 'shim', 'seem', 'bean', 'beans', 'hyacinth bean'],
  'বরবটি': ['borboti', 'barboti', 'yardlong bean', 'long bean', 'string bean'],
  'পেঁপে': ['pepe', 'papaya'],
  'লাল শাক': ['lal shak', 'lalshak', 'shak', 'red spinach', 'amaranth'],
  'সবুজ শাক': ['sobuj shak', 'shobuj shak', 'sabuj shak', 'sobuj', 'shak', 'green spinach', 'leafy green'],
  'পালং শাক': ['palong shak', 'palong', 'palak', 'shak', 'spinach'],
  'পুঁই শাক': ['pui shak', 'puishak', 'pui', 'shak', 'malabar spinach'],
  'লেবু': ['lebu', 'kagoji lebu', 'lemon', 'lime'],
  'শুকনা ঝাল': ['shukna jhal', 'shukna morich', 'shukno morich', 'sukna jhal', 'red chili', 'dry chili', 'dried chili', 'jhal', 'morich'],

  // Fish
  'রুই': ['rui', 'rohu', 'fish', 'mach', 'machh'],
  'কাতলা': ['katla', 'catla', 'fish', 'mach', 'machh'],
  'ইলিশ': ['ilish', 'elish', 'hilsa', 'hilsha', 'fish', 'mach', 'machh'],
  'পাঙাশ': ['pangas', 'pangash', 'fish', 'mach'],
  'তেলাপিয়া': ['telapia', 'tilapia', 'fish', 'mach'],
  'চিংড়ি': ['chingri', 'cingri', 'shrimp', 'prawn', 'prawns', 'fish', 'mach'],
  'টেংরা': ['tengra', 'tangra', 'fish', 'mach'],
  'কই': ['koi', 'koy', 'climbing perch', 'fish', 'mach'],
  'ছোট মাছ': ['choto mach', 'chotomach', 'small fish', 'mola', 'kachki', 'mach'],
  'শুঁটকি মাছ': ['shutki', 'sutki', 'shukti', 'dry fish', 'dried fish', 'mach'],

  // Meat
  'গরুর মাংস': ['goru', 'gorur mangsho', 'gorur mangso', 'mangsho', 'mangso', 'beef', 'meat'],
  'ভুঁড়ি': ['bhuri', 'vuri', 'vhuri', 'bot', 'tripe', 'meat'],
  'খাসির মাংস': ['khasi', 'khashi', 'khasir mangsho', 'mutton', 'goat meat', 'lamb', 'mangsho', 'meat'],
  'ব্রয়লার মুরগি': ['broiler', 'boylar', 'murgi', 'murgir mangsho', 'chicken', 'poultry', 'meat'],
  'সোনালি মুরগি': ['sonali', 'sonaly', 'murgi', 'murgir mangsho', 'chicken', 'meat'],

  // Grocery
  'চাল': ['cal', 'chal', 'chaal', 'chaul', 'caul', 'rice', 'miniket', 'najirshail', 'nazirshail', 'basmati', 'polao', 'atap'],
  'ডাল': ['dal', 'daal', 'mosur', 'moshur', 'masoor', 'mug', 'lentil', 'lentils'],
  'সয়াবিন তেল': ['soyabin', 'soyabean', 'soybean', 'soabin', 'tel', 'tail', 'oil', 'cooking oil'],
  'সরিষার তেল': ['sorisha', 'shorisha', 'sorishar tel', 'mustard oil', 'tel', 'oil'],
  'আটা': ['ata', 'aata', 'atta', 'moyda', 'maida', 'flour', 'wheat flour'],
  'চিনি': ['chini', 'cini', 'cheeni', 'sugar'],
  'লবণ': ['lobon', 'labon', 'noon', 'nun', 'salt'],
  'পেঁয়াজ': ['peyaj', 'piyaj', 'piaj', 'peaj', 'onion', 'onions'],
  'রসুন': ['roshun', 'rosun', 'rashun', 'garlic'],
  'আদা': ['ada', 'aada', 'ginger'],
  'হলুদ': ['holud', 'halud', 'haldi', 'turmeric'],
  'মাংসের মসলা': ['mangsher mosla', 'mosla', 'masala', 'moshla', 'meat masala', 'spice', 'spices'],
  'জিরা': ['jira', 'jeera', 'zeera', 'cumin'],
  'এলাচ': ['elach', 'elachi', 'elaichi', 'cardamom'],
  'দারচিনি এবং অন্যান্য': ['darchini', 'daruchini', 'cinnamon', 'lobongo', 'tejpata', 'spices', 'garam masala'],
  'চা পাতা': ['cha', 'ca', 'cha pata', 'chapata', 'tea', 'tea leaf', 'tea leaves'],
  'দুধ': ['dudh', 'doodh', 'milk', 'powder milk', 'liquid milk'],
  'ডিম': ['dim', 'deem', 'egg', 'eggs'],
  'নুডুলস': ['noodles', 'noodle', 'nuduls', 'maggi', 'maggie'],
  'সেমাই': ['semai', 'shemai', 'vermicelli'],
  'বিস্কুট': ['biscuit', 'biscuits', 'biskut', 'cookie', 'cookies'],
  'মুড়ি': ['muri', 'puffed rice'],
  'চিড়া': ['chira', 'cira', 'flattened rice', 'beaten rice'],
  'সাবান': ['saban', 'shaban', 'sabun', 'soap', 'body soap', 'bathing soap'],
  'শ্যাম্পু': ['shampoo', 'sampu', 'shampu'],
  'ডিটারজেন্ট': ['detergent', 'surf', 'surf excel', 'rin', 'wheel', 'washing powder'],
  'টুথপেস্ট': ['toothpaste', 'paste', 'pepsodent', 'close up', 'colgate'],
  'টিস্যু পেপার': ['tissue', 'tisu', 'tissue paper', 'napkin']
};

const BN_CONSONANTS: Record<string, string> = {
  'ক': 'k', 'খ': 'kh', 'গ': 'g', 'ঘ': 'gh', 'ঙ': 'ng',
  'চ': 'ch', 'ছ': 'ch', 'জ': 'j', 'ঝ': 'jh', 'ঞ': 'n',
  'ট': 't', 'ঠ': 'th', 'ড': 'd', 'ঢ': 'dh', 'ণ': 'n',
  'ত': 't', 'থ': 'th', 'দ': 'd', 'ধ': 'dh', 'ন': 'n',
  'প': 'p', 'ফ': 'f', 'ব': 'b', 'ভ': 'bh', 'ম': 'm',
  'য': 'j', 'র': 'r', 'ল': 'l', 'শ': 'sh', 'ষ': 'sh',
  'স': 's', 'হ': 'h', 'ড়': 'r', 'ঢ়': 'rh', 'য়': 'y',
  'ৎ': 't', 'ং': 'ng', 'ঃ': 'h', 'ঁ': ''
};

const BN_INDEPENDENT_VOWELS: Record<string, string> = {
  'অ': 'o', 'আ': 'a', 'ই': 'i', 'ঈ': 'i', 'উ': 'u', 'ঊ': 'u',
  'ঋ': 'ri', 'এ': 'e', 'ঐ': 'oi', 'ও': 'o', 'ঔ': 'ou'
};

const BN_VOWEL_SIGNS: Record<string, string> = {
  'া': 'a', 'ি': 'i', 'ী': 'i', 'ু': 'u', 'ূ': 'u',
  'ৃ': 'ri', 'ে': 'e', 'ৈ': 'oi', 'ো': 'o', 'ৌ': 'ou',
  '্': ''
};

/**
 * Normalize English/Banglish text so common phonetic spelling differences
 * ("cal" vs "chal", "shaban" vs "saban", "tometo" vs "tomato", "chaal" vs "chal")
 * reduce to the same canonical phonetic form.
 */
export function normalizePhoneticLatin(input: string): string {
  return String(input || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/aa+/g, 'a')
    .replace(/ee+/g, 'i')
    .replace(/oo+/g, 'u')
    .replace(/ph/g, 'f')
    .replace(/bh/g, 'v')
    .replace(/chh?/g, 'c')
    .replace(/sh/g, 's')
    .replace(/kh/g, 'k')
    .replace(/gh/g, 'g')
    .replace(/th/g, 't')
    .replace(/dh/g, 'd')
    .replace(/jh/g, 'j')
    .replace(/z/g, 'j')
    .replace(/w/g, 'v')
    .replace(/([a-z])\1+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Automatically transliterates any Bengali string (including user-created custom items)
 * into Banglish tokens so typing phonetic English finds Bengali items automatically.
 */
export function bengaliToPhoneticTokens(text: string): string[] {
  const clean = String(text || '').normalize('NFC').trim();
  if (!clean) return [];

  let outO = ''; // inherent vowel 'o'
  let outA = ''; // inherent vowel 'a'
  let outCompact = ''; // no inherent vowel

  const chars = Array.from(clean);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];

    if (BN_INDEPENDENT_VOWELS[ch] !== undefined) {
      const v = BN_INDEPENDENT_VOWELS[ch];
      outO += v;
      outA += v;
      outCompact += v;
    } else if (BN_VOWEL_SIGNS[ch] !== undefined) {
      const v = BN_VOWEL_SIGNS[ch];
      outO += v;
      outA += v;
      outCompact += v;
    } else if (BN_CONSONANTS[ch] !== undefined) {
      const c = BN_CONSONANTS[ch];
      const nextIsSign = next !== undefined && BN_VOWEL_SIGNS[next] !== undefined;
      const isWordEnd = next === undefined || next === ' ';
      outO += c;
      outA += c;
      outCompact += c;
      if (!nextIsSign && !isWordEnd) {
        outO += 'o';
        outA += 'a';
      }
    } else {
      outO += ch;
      outA += ch;
      outCompact += ch;
    }
  }

  const rawVariants = [outO, outA, outCompact]
    .map(s => s.toLowerCase().trim())
    .filter(Boolean);
  const phoneticVariants = rawVariants
    .map(normalizePhoneticLatin)
    .filter(Boolean);

  return Array.from(new Set([...rawVariants, ...phoneticVariants]));
}

export interface BajarSearchIndexEntry {
  rawLower: string;
  phonetic: string;
}

export function buildBajarSearchIndex(parts: string[]): BajarSearchIndexEntry {
  const cleaned = parts.map(p => String(p || '').normalize('NFC').trim()).filter(Boolean);
  const aliasTokens: string[] = [];

  for (const part of cleaned) {
    const exactAliases = BAJAR_SEARCH_ALIASES[part];
    if (exactAliases) {
      aliasTokens.push(...exactAliases);
    }
    // Check substring match in alias dictionary for compound product names
    for (const [bnKey, aliases] of Object.entries(BAJAR_SEARCH_ALIASES)) {
      if (part !== bnKey && part.includes(bnKey)) {
        aliasTokens.push(...aliases);
      }
    }
    // Always generate automatic Banglish phonetic tokens for every word
    if (/[\u0980-\u09FF]/.test(part)) {
      aliasTokens.push(...bengaliToPhoneticTokens(part));
    }
  }

  const allRaw = [...cleaned, ...aliasTokens].map(s => s.toLowerCase());
  const rawLower = Array.from(new Set(allRaw)).join(' ');
  const phonetic = Array.from(
    new Set(
      allRaw
        .map(normalizePhoneticLatin)
        .filter(Boolean)
    )
  ).join(' ');

  return { rawLower, phonetic };
}

export function matchesBajarSearch(entry: BajarSearchIndexEntry, query: string): boolean {
  const qRaw = String(query || '').normalize('NFC').trim().toLowerCase();
  if (!qRaw) return true;

  if (entry.rawLower.includes(qRaw)) return true;

  const qTokens = qRaw.split(/\s+/).filter(Boolean);
  if (qTokens.length > 1 && qTokens.every(tok => entry.rawLower.includes(tok))) {
    return true;
  }

  const qPhonetic = normalizePhoneticLatin(qRaw);
  if (!qPhonetic) return false;
  if (entry.phonetic.includes(qPhonetic)) return true;

  const pTokens = qPhonetic.split(/\s+/).filter(Boolean);
  return pTokens.length > 0 && pTokens.every(tok => entry.phonetic.includes(tok));
}

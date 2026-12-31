import { Upcoming3MonthPlan } from '../types';

export interface SimplifiedForecastCategorySpec {
  key: string;
  labelEn: string;
  labelBn: string;
  aliases: string[];
}

export const SIMPLIFIED_CATEGORY_SPECS: SimplifiedForecastCategorySpec[] = [
  { key: 'Room Rent', labelEn: 'Room Rent', labelBn: 'রুম ভাড়া', aliases: ['room rent'] },
  { key: 'Gas', labelEn: 'Gas', labelBn: 'গ্যাস', aliases: ['gas'] },
  { key: 'Wi-Fi', labelEn: 'Wi-Fi', labelBn: 'ওয়াই-ফাই', aliases: ['wi-fi', 'wifi', 'wifi & internet', 'wi-fi & internet'] },
  { key: 'Electricity', labelEn: 'Electricity', labelBn: 'বিদ্যুৎ', aliases: ['electricity'] },
  { key: 'Bazar', labelEn: 'Bazar', labelBn: 'বাজার', aliases: ['bazar', 'বাজার', 'bazar (বাজার)'] },
  { key: 'Hand Cost', labelEn: 'Hand Cost', labelBn: 'হাত খরচ', aliases: ['hand cost'] },
  { key: 'Savings', labelEn: 'Savings', labelBn: 'সেভিংস', aliases: ['savings', 'saving'] },
  { key: 'Shopping', labelEn: 'Shopping', labelBn: 'শপিং', aliases: ['shopping'] },
  { key: 'Family Cost', labelEn: 'Family Cost', labelBn: 'পরিবার খরচ', aliases: ['family cost'] }
];

export function sanitizeNonAdminUpcoming3MonthPlan(
  raw?: Partial<Upcoming3MonthPlan> | null
): Upcoming3MonthPlan {
  const toTuple = (arr: unknown): [number, number, number] => [
    Number((arr as any)?.[0]) || 0,
    Number((arr as any)?.[1]) || 0,
    Number((arr as any)?.[2]) || 0
  ];

  const rawVals =
    raw && raw.categoryValues && typeof raw.categoryValues === 'object'
      ? raw.categoryValues
      : {};
  const lowerValMap = new Map<string, [number, number, number]>();
  Object.keys(rawVals).forEach(k => {
    const cleanKey = String(k || '').trim().toLowerCase();
    if (cleanKey) {
      lowerValMap.set(cleanKey, toTuple(rawVals[k]));
    }
  });

  const categories: string[] = [];
  const categoryValues: Record<string, [number, number, number]> = {};
  SIMPLIFIED_CATEGORY_SPECS.forEach(spec => {
    categories.push(spec.key);
    const matchedKey = lowerValMap.has(spec.key.toLowerCase())
      ? spec.key.toLowerCase()
      : spec.aliases.find(alias => lowerValMap.has(alias));
    categoryValues[spec.key] = matchedKey
      ? ([...(lowerValMap.get(matchedKey) || [0, 0, 0])] as [number, number, number])
      : [0, 0, 0];
  });

  return {
    monthLabels: Array.isArray(raw?.monthLabels)
      ? [
          String(raw.monthLabels[0] || ''),
          String(raw.monthLabels[1] || ''),
          String(raw.monthLabels[2] || '')
        ]
      : undefined,
    categories,
    categoryValues,
    salary: [
      Number(raw?.salary?.[0]) || 0,
      Number(raw?.salary?.[1]) || 0,
      Number(raw?.salary?.[2]) || 0
    ],
    have: toTuple(raw?.have),
    loan: toTuple(raw?.loan),
    bkashLoanTotal: 0,
    forceRebuild: raw?.forceRebuild
  };
}

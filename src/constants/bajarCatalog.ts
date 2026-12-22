import { BajarCatalogItem } from '../types';

export const DEFAULT_BAJAR_CATEGORIES = ['Vegetables', 'Fish', 'Meat', 'Grocery'] as const;

export const DEFAULT_BAJAR_UNITS = ['kg', 'gm', 'ltr', 'ml', 'packet', 'pcs', 'bundle', 'dozen'] as const;

export const DEFAULT_BAJAR_CATALOG: BajarCatalogItem[] = [
  // Vegetables (22)
  { id: 'def_v_01', category: 'Vegetables', product: 'আলু', unit: 'kg' },
  { id: 'def_v_02', category: 'Vegetables', product: 'টমেটো', unit: 'kg' },
  { id: 'def_v_03', category: 'Vegetables', product: 'কাঁচা মরিচ', unit: 'kg' },
  { id: 'def_v_04', category: 'Vegetables', product: 'ধনেপাতা', unit: 'kg' },
  { id: 'def_v_05', category: 'Vegetables', product: 'বেগুন', unit: 'kg' },
  { id: 'def_v_06', category: 'Vegetables', product: 'পটল', unit: 'kg' },
  { id: 'def_v_07', category: 'Vegetables', product: 'ঢেঁড়স', unit: 'kg' },
  { id: 'def_v_08', category: 'Vegetables', product: 'চিচিঙ্গা', unit: 'kg' },
  { id: 'def_v_09', category: 'Vegetables', product: 'ফুলকপি', unit: 'pcs' },
  { id: 'def_v_10', category: 'Vegetables', product: 'বাঁধাকপি', unit: 'pcs' },
  { id: 'def_v_11', category: 'Vegetables', product: 'লাউ', unit: 'pcs' },
  { id: 'def_v_12', category: 'Vegetables', product: 'মিষ্টি কুমড়া', unit: 'kg' },
  { id: 'def_v_13', category: 'Vegetables', product: 'সিম', unit: 'kg' },
  { id: 'def_v_14', category: 'Vegetables', product: 'বরবটি', unit: 'kg' },
  { id: 'def_v_15', category: 'Vegetables', product: 'পেঁপে', unit: 'kg' },
  { id: 'def_v_16', category: 'Vegetables', product: 'লাল শাক', unit: 'bundle' },
  { id: 'def_v_17', category: 'Vegetables', product: 'সবুজ শাক', unit: 'bundle' },
  { id: 'def_v_18', category: 'Vegetables', product: 'পালং শাক', unit: 'bundle' },
  { id: 'def_v_19', category: 'Vegetables', product: 'পুঁই শাক', unit: 'bundle' },
  { id: 'def_v_20', category: 'Vegetables', product: 'লেবু', unit: 'pcs' },
  { id: 'def_v_21', category: 'Vegetables', product: 'কাচাঝাল', unit: 'kg' },
  { id: 'def_v_22', category: 'Vegetables', product: 'শুকনা ঝাল', unit: 'kg' },

  // Fish (10)
  { id: 'def_f_01', category: 'Fish', product: 'রুই', unit: 'kg' },
  { id: 'def_f_02', category: 'Fish', product: 'কাতলা', unit: 'kg' },
  { id: 'def_f_03', category: 'Fish', product: 'ইলিশ', unit: 'kg' },
  { id: 'def_f_04', category: 'Fish', product: 'পাঙাশ', unit: 'kg' },
  { id: 'def_f_05', category: 'Fish', product: 'তেলাপিয়া', unit: 'kg' },
  { id: 'def_f_06', category: 'Fish', product: 'চিংড়ি', unit: 'kg' },
  { id: 'def_f_07', category: 'Fish', product: 'টেংরা', unit: 'kg' },
  { id: 'def_f_08', category: 'Fish', product: 'কই', unit: 'kg' },
  { id: 'def_f_09', category: 'Fish', product: 'ছোট মাছ', unit: 'kg' },
  { id: 'def_f_10', category: 'Fish', product: 'শুঁটকি মাছ', unit: 'kg' },

  // Meat (5)
  { id: 'def_m_01', category: 'Meat', product: 'গরুর মাংস', unit: 'kg' },
  { id: 'def_m_02', category: 'Meat', product: 'ভুঁড়ি', unit: 'kg' },
  { id: 'def_m_03', category: 'Meat', product: 'খাসির মাংস', unit: 'kg' },
  { id: 'def_m_04', category: 'Meat', product: 'ব্রয়লার মুরগি', unit: 'kg' },
  { id: 'def_m_05', category: 'Meat', product: 'সোনালি মুরগি', unit: 'kg' },

  // Grocery (27)
  { id: 'def_g_01', category: 'Grocery', product: 'ডাল', unit: 'kg' },
  { id: 'def_g_02', category: 'Grocery', product: 'সয়াবিন তেল', unit: 'ltr' },
  { id: 'def_g_03', category: 'Grocery', product: 'সরিষার তেল', unit: 'ltr' },
  { id: 'def_g_04', category: 'Grocery', product: 'আটা', unit: 'kg' },
  { id: 'def_g_05', category: 'Grocery', product: 'চিনি', unit: 'kg' },
  { id: 'def_g_06', category: 'Grocery', product: 'লবণ', unit: 'kg' },
  { id: 'def_g_07', category: 'Grocery', product: 'পেঁয়াজ', unit: 'kg' },
  { id: 'def_g_08', category: 'Grocery', product: 'রসুন', unit: 'kg' },
  { id: 'def_g_09', category: 'Grocery', product: 'আদা', unit: 'kg' },
  { id: 'def_g_10', category: 'Grocery', product: 'হলুদ', unit: 'kg' },
  { id: 'def_g_11', category: 'Grocery', product: 'মাংসের মসলা', unit: 'packet' },
  { id: 'def_g_12', category: 'Grocery', product: 'জিরা', unit: 'kg' },
  { id: 'def_g_13', category: 'Grocery', product: 'এলাচ', unit: 'kg' },
  { id: 'def_g_14', category: 'Grocery', product: 'দারচিনি এবং অন্যান্য', unit: 'kg' },
  { id: 'def_g_15', category: 'Grocery', product: 'চা পাতা', unit: 'kg' },
  { id: 'def_g_16', category: 'Grocery', product: 'দুধ', unit: 'packet' },
  { id: 'def_g_17', category: 'Grocery', product: 'ডিম', unit: 'pcs' },
  { id: 'def_g_18', category: 'Grocery', product: 'নুডুলস', unit: 'packet' },
  { id: 'def_g_19', category: 'Grocery', product: 'সেমাই', unit: 'packet' },
  { id: 'def_g_20', category: 'Grocery', product: 'বিস্কুট', unit: 'packet' },
  { id: 'def_g_21', category: 'Grocery', product: 'মুড়ি', unit: 'kg' },
  { id: 'def_g_22', category: 'Grocery', product: 'চিড়া', unit: 'kg' },
  { id: 'def_g_23', category: 'Grocery', product: 'সাবান', unit: 'pcs' },
  { id: 'def_g_24', category: 'Grocery', product: 'শ্যাম্পু', unit: 'pcs' },
  { id: 'def_g_25', category: 'Grocery', product: 'ডিটারজেন্ট', unit: 'packet' },
  { id: 'def_g_26', category: 'Grocery', product: 'টুথপেস্ট', unit: 'pcs' },
  { id: 'def_g_27', category: 'Grocery', product: 'টিস্যু পেপার', unit: 'packet' }
];

// Category helpers & category-wise icon library (70 categorized icons + legacy aliases).

export type DailyIconId =
  // 1. Food & Drinks (খাবার ও পানীয়)
  | 'food_meal'
  | 'food_cupcake'
  | 'tea_coffee'
  | 'food_pizza'
  | 'food_cake'
  | 'food_burger'
  | 'food_icecream'
  | 'food_bread'
  // 2. Shopping & Groceries (বাজার ও কেনাকাটা)
  | 'grocery'
  | 'shopping_cart'
  | 'shopping'
  | 'shop_warehouse'
  | 'shop_trolley'
  | 'gift'
  | 'other'
  | 'shop_handbag'
  // 3. Transport & Vehicles (যাতায়াত ও গাড়ি)
  | 'car_ride'
  | 'transport_motorbike'
  | 'transport_bus'
  | 'fuel_bike'
  | 'transport_train'
  | 'travel'
  | 'transport_metro'
  | 'transport_traffic'
  // 4. Home & Utilities (বাসা ও ইউটিলিটি বিল)
  | 'home_rent'
  | 'electricity'
  | 'water'
  | 'utility_dish'
  | 'gas_cooking'
  | 'utility_bill'
  | 'home_apartment'
  | 'wifi'
  // 5. Health & Medical (স্বাস্থ্য ও চিকিৎসা)
  | 'health_hospital'
  | 'medicine'
  | 'doctor_health'
  | 'health_heart'
  | 'fitness'
  | 'health_bandage'
  | 'health_shield'
  | 'health_pulse'
  // 6. Education & Books (শিক্ষা ও বই)
  | 'education'
  | 'edu_book'
  | 'edu_backpack'
  | 'edu_notebook'
  | 'edu_certificate'
  | 'edu_contact'
  // 7. Income, Salary & Business (আয়, বেতন ও ব্যবসা)
  | 'wallet_cash'
  | 'salary'
  | 'office'
  | 'business_store'
  | 'income_dollar'
  | 'bank_savings'
  | 'income_growth'
  | 'income_coin'
  // 8. Freelancing, Tech & Marketing (ফ্রিল্যান্সিং, টেক ও মার্কেটিং)
  | 'tech_laptop'
  | 'tech_monitor'
  | 'tech_marketing'
  | 'tech_code'
  | 'mobile'
  | 'tech_content'
  | 'tech_video'
  | 'tech_puzzle'
  // 9. Family & Entertainment (পরিবার ও বিনোদন)
  | 'family'
  | 'family_baby'
  | 'family_party'
  | 'entertainment'
  | 'family_game'
  | 'family_pet'
  | 'family_shapes'
  | 'family_star'
  // Legacy aliases kept for backward compatibility with saved categories
  | 'personal'
  | 'borrowed'
  | 'arrears'
  | 'repair'
  | 'laundry'
  | 'salon';

export interface DailyIconMeta {
  id: DailyIconId;
  label: string;
  bnLabel: string;
  emoji: string;
  colorClass: string;
  textClass: string;
  bgClass: string;
  keywords: string[];
}

export interface IconCategoryGroup {
  id: string;
  titleEn: string;
  titleBn: string;
  iconIds: DailyIconId[];
}

export const CATEGORY_ICON_GROUPS: IconCategoryGroup[] = [
  {
    id: 'food_drinks',
    titleEn: 'Food & Drinks',
    titleBn: 'খাবার ও পানীয়',
    iconIds: [
      'food_meal',
      'food_cupcake',
      'tea_coffee',
      'food_pizza',
      'food_cake',
      'food_burger',
      'food_icecream',
      'food_bread'
    ]
  },
  {
    id: 'shopping_groceries',
    titleEn: 'Shopping & Groceries',
    titleBn: 'বাজার ও কেনাকাটা',
    iconIds: [
      'grocery',
      'shopping_cart',
      'shopping',
      'shop_warehouse',
      'shop_trolley',
      'gift',
      'other',
      'shop_handbag'
    ]
  },
  {
    id: 'transport_vehicles',
    titleEn: 'Transport & Vehicles',
    titleBn: 'যাতায়াত ও গাড়ি',
    iconIds: [
      'car_ride',
      'transport_motorbike',
      'transport_bus',
      'fuel_bike',
      'transport_train',
      'travel',
      'transport_metro',
      'transport_traffic'
    ]
  },
  {
    id: 'home_utilities',
    titleEn: 'Home & Utilities',
    titleBn: 'বাসা ও ইউটিলিটি বিল',
    iconIds: [
      'home_rent',
      'electricity',
      'water',
      'utility_dish',
      'gas_cooking',
      'utility_bill',
      'home_apartment',
      'wifi'
    ]
  },
  {
    id: 'health_medical',
    titleEn: 'Health & Medical',
    titleBn: 'স্বাস্থ্য ও চিকিৎসা',
    iconIds: [
      'health_hospital',
      'medicine',
      'doctor_health',
      'health_heart',
      'fitness',
      'health_bandage',
      'health_shield',
      'health_pulse'
    ]
  },
  {
    id: 'education_books',
    titleEn: 'Education & Books',
    titleBn: 'শিক্ষা ও বই',
    iconIds: [
      'education',
      'edu_book',
      'edu_backpack',
      'edu_notebook',
      'edu_certificate',
      'edu_contact'
    ]
  },
  {
    id: 'income_business',
    titleEn: 'Income, Salary & Business',
    titleBn: 'আয়, বেতন ও ব্যবসা',
    iconIds: [
      'wallet_cash',
      'salary',
      'office',
      'business_store',
      'income_dollar',
      'bank_savings',
      'income_growth',
      'income_coin'
    ]
  },
  {
    id: 'freelancing_tech',
    titleEn: 'Freelancing, Tech & Marketing',
    titleBn: 'ফ্রিল্যান্সিং, টেক ও মার্কেটিং',
    iconIds: [
      'tech_laptop',
      'tech_monitor',
      'tech_marketing',
      'tech_code',
      'mobile',
      'tech_content',
      'tech_video',
      'tech_puzzle'
    ]
  },
  {
    id: 'family_entertainment',
    titleEn: 'Family & Entertainment',
    titleBn: 'পরিবার ও বিনোদন',
    iconIds: [
      'family',
      'family_baby',
      'family_party',
      'entertainment',
      'family_game',
      'family_pet',
      'family_shapes',
      'family_star'
    ]
  }
];

export const DAILY_LIFE_ICON_PACK: DailyIconMeta[] = [
  // 1. Food & Drinks
  {
    id: 'food_meal',
    label: 'Food / Meal',
    bnLabel: 'খাবার / মিল',
    emoji: '🍽️',
    colorClass: 'bg-rose-500/15 text-rose-300 border-rose-500/25',
    textClass: 'text-rose-300',
    bgClass: 'bg-rose-500/15 border-rose-500/25',
    keywords: ['food', 'meal', 'lunch', 'dinner', 'breakfast', 'eat', 'restaurant', 'hotel', 'khawa', 'khabar', 'খাবার', 'হোটেল']
  },
  {
    id: 'food_cupcake',
    label: 'Cupcake / Dessert',
    bnLabel: 'কাপকেক / মিষ্টি',
    emoji: '🧁',
    colorClass: 'bg-pink-500/15 text-pink-300 border-pink-500/25',
    textClass: 'text-pink-300',
    bgClass: 'bg-pink-500/15 border-pink-500/25',
    keywords: ['cupcake', 'muffin', 'sweet', 'dessert', 'pastry', 'মিষ্টি', 'কেক']
  },
  {
    id: 'tea_coffee',
    label: 'Tea / Hangout',
    bnLabel: 'চা / আড্ডা',
    emoji: '☕',
    colorClass: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
    textClass: 'text-amber-300',
    bgClass: 'bg-amber-500/15 border-amber-500/25',
    keywords: ['tea', 'coffee', 'snack', 'nasta', 'cha', 'cafe', 'hangout', 'adda', 'চা', 'নাস্তা', 'কফি', 'আড্ডা']
  },
  {
    id: 'food_pizza',
    label: 'Pizza / Fast Food',
    bnLabel: 'পিজ্জা / ফাস্টফুড',
    emoji: '🍕',
    colorClass: 'bg-orange-500/15 text-orange-300 border-orange-500/25',
    textClass: 'text-orange-300',
    bgClass: 'bg-orange-500/15 border-orange-500/25',
    keywords: ['pizza', 'fastfood', 'fast food', 'পিজ্জা']
  },
  {
    id: 'food_cake',
    label: 'Cake / Bakery',
    bnLabel: 'কেক / বেকারি',
    emoji: '🎂',
    colorClass: 'bg-rose-500/15 text-rose-300 border-rose-500/25',
    textClass: 'text-rose-300',
    bgClass: 'bg-rose-500/15 border-rose-500/25',
    keywords: ['cake', 'birthday', 'bakery', 'জন্মদিন']
  },
  {
    id: 'food_burger',
    label: 'Burger / Snacks',
    bnLabel: 'বার্গার / নাস্তা',
    emoji: '🍔',
    colorClass: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
    textClass: 'text-amber-300',
    bgClass: 'bg-amber-500/15 border-amber-500/25',
    keywords: ['burger', 'sandwich', 'বার্গার']
  },
  {
    id: 'food_icecream',
    label: 'Ice Cream / Drinks',
    bnLabel: 'আইসক্রিম / পানীয়',
    emoji: '🍦',
    colorClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/25',
    textClass: 'text-cyan-300',
    bgClass: 'bg-cyan-500/15 border-cyan-500/25',
    keywords: ['ice cream', 'icecream', 'juice', 'drink', 'cold', 'আইসক্রিম', 'জুুস']
  },
  {
    id: 'food_bread',
    label: 'Bread / Breakfast',
    bnLabel: 'রুটি / সকালের নাস্তা',
    emoji: '🍞',
    colorClass: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/25',
    textClass: 'text-yellow-300',
    bgClass: 'bg-yellow-500/15 border-yellow-500/25',
    keywords: ['bread', 'toast', 'ruti', 'paratha', 'রুটি', 'পাউরুটি']
  },

  // 2. Shopping & Groceries
  {
    id: 'grocery',
    label: 'Grocery / Bazar',
    bnLabel: 'বাজার / মুদি',
    emoji: '🧺',
    colorClass: 'bg-orange-500/15 text-orange-300 border-orange-500/25',
    textClass: 'text-orange-300',
    bgClass: 'bg-orange-500/15 border-orange-500/25',
    keywords: ['grocery', 'bajar', 'bazar', 'market', 'vegetable', 'rice', 'fish', 'meat', 'super', 'বাজার', 'মুদি']
  },
  {
    id: 'shopping_cart',
    label: 'Supermarket Cart',
    bnLabel: 'সুপারশপ কার্ট',
    emoji: '🛒',
    colorClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
    textClass: 'text-emerald-300',
    bgClass: 'bg-emerald-500/15 border-emerald-500/25',
    keywords: ['supermarket', 'mart', 'cart', 'supershop', 'সুপারশপ']
  },
  {
    id: 'shopping',
    label: 'Shopping',
    bnLabel: 'শপিং / কেনাকাটা',
    emoji: '🛍️',
    colorClass: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/25',
    textClass: 'text-fuchsia-300',
    bgClass: 'bg-fuchsia-500/15 border-fuchsia-500/25',
    keywords: ['shopping', 'shop', 'buy', 'mall', 'dress', 'shoe', 'watch', 'kenakata', 'শপিং', 'কেনাকাটা']
  },
  {
    id: 'shop_warehouse',
    label: 'Wholesale / Store',
    bnLabel: 'পাইকারি / দোকান',
    emoji: '🏪',
    colorClass: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
    textClass: 'text-amber-300',
    bgClass: 'bg-amber-500/15 border-amber-500/25',
    keywords: ['wholesale', 'warehouse', 'godown', 'পাইকারি']
  },
  {
    id: 'shop_trolley',
    label: 'Daily Trolley',
    bnLabel: 'দৈনন্দিন কেনাকাটা',
    emoji: '🛒',
    colorClass: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
    textClass: 'text-sky-300',
    bgClass: 'bg-sky-500/15 border-sky-500/25',
    keywords: ['trolley', 'order', 'delivery', 'ডেলিভারি']
  },
  {
    id: 'gift',
    label: 'Gift / Charity',
    bnLabel: 'উপহার / দান',
    emoji: '🎁',
    colorClass: 'bg-pink-500/15 text-pink-300 border-pink-500/25',
    textClass: 'text-pink-300',
    bgClass: 'bg-pink-500/15 border-pink-500/25',
    keywords: ['gift', 'charity', 'donate', 'zakat', 'sadaka', 'eid', 'present', 'উপহার', 'দান']
  },
  {
    id: 'other',
    label: 'Tag / Other',
    bnLabel: 'ট্যাগ / অন্যান্য',
    emoji: '🏷️',
    colorClass: 'bg-white/10 text-zinc-300 border-white/20',
    textClass: 'text-zinc-300',
    bgClass: 'bg-white/10 border-white/20',
    keywords: ['other', 'others', 'misc', 'general', 'extra', 'tag', 'discount', 'অন্যান্য']
  },
  {
    id: 'shop_handbag',
    label: 'Fashion / Bag',
    bnLabel: 'ফ্যাশন / ব্যাগ',
    emoji: '👜',
    colorClass: 'bg-violet-500/15 text-violet-300 border-violet-500/25',
    textClass: 'text-violet-300',
    bgClass: 'bg-violet-500/15 border-violet-500/25',
    keywords: ['fashion', 'handbag', 'purse', 'cosmetic', 'clothes', 'cloth', 'shirt', 'pant', 'কাপড়', 'ব্যাগ', 'ফ্যাশন']
  },

  // 3. Transport & Vehicles
  {
    id: 'car_ride',
    label: 'Car / Ride',
    bnLabel: 'গাড়ি / রাইড',
    emoji: '🚗',
    colorClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/25',
    textClass: 'text-indigo-300',
    bgClass: 'bg-indigo-500/15 border-indigo-500/25',
    keywords: ['car', 'taxi', 'uber', 'pathao', 'cng', 'auto', 'ride', 'cab', 'গাড়ি', 'উবার']
  },
  {
    id: 'transport_motorbike',
    label: 'Bike / Motorcycle',
    bnLabel: 'বাইক / মোটরসাইকেল',
    emoji: '🏍️',
    colorClass: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
    textClass: 'text-sky-300',
    bgClass: 'bg-sky-500/15 border-sky-500/25',
    keywords: ['bike', 'motorcycle', 'motorbike', 'scooter', 'বাইক', 'মোটরসাইকেল']
  },
  {
    id: 'transport_bus',
    label: 'Bus / Commute',
    bnLabel: 'বাস / যাতায়াত',
    emoji: '🚌',
    colorClass: 'bg-blue-500/15 text-blue-300 border-blue-500/25',
    textClass: 'text-blue-300',
    bgClass: 'bg-blue-500/15 border-blue-500/25',
    keywords: ['transport', 'bus', 'rickshaw', 'commute', 'fare', 'jatayat', 'যাতায়াত', 'ভাড়া', 'বাস']
  },
  {
    id: 'fuel_bike',
    label: 'Fuel / Petrol',
    bnLabel: 'তেল / ফুয়েল',
    emoji: '⛽',
    colorClass: 'bg-orange-500/15 text-orange-300 border-orange-500/25',
    textClass: 'text-orange-300',
    bgClass: 'bg-orange-500/15 border-orange-500/25',
    keywords: ['fuel', 'petrol', 'octane', 'diesel', 'oil', 'তেল', 'পেট্রোল', 'অকটেন']
  },
  {
    id: 'transport_train',
    label: 'Train / Rail',
    bnLabel: 'ট্রেন / রেল',
    emoji: '🚆',
    colorClass: 'bg-teal-500/15 text-teal-300 border-teal-500/25',
    textClass: 'text-teal-300',
    bgClass: 'bg-teal-500/15 border-teal-500/25',
    keywords: ['train', 'rail', 'railway', 'ট্রেন', 'রেল']
  },
  {
    id: 'travel',
    label: 'Travel / Flight',
    bnLabel: 'ভ্রমণ / ফ্লাইট',
    emoji: '✈️',
    colorClass: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
    textClass: 'text-sky-300',
    bgClass: 'bg-sky-500/15 border-sky-500/25',
    keywords: ['travel', 'trip', 'tour', 'ticket', 'flight', 'vacation', 'ভ্রমণ', 'টিকিট', 'ট্যুর']
  },
  {
    id: 'transport_metro',
    label: 'Metro Rail',
    bnLabel: 'মেট্রোরেল',
    emoji: '🚇',
    colorClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
    textClass: 'text-emerald-300',
    bgClass: 'bg-emerald-500/15 border-emerald-500/25',
    keywords: ['metro', 'subway', 'mrt', 'মেট্রো']
  },
  {
    id: 'transport_traffic',
    label: 'Toll / Parking',
    bnLabel: 'টোল / পার্কিং',
    emoji: '🚦',
    colorClass: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
    textClass: 'text-amber-300',
    bgClass: 'bg-amber-500/15 border-amber-500/25',
    keywords: ['traffic', 'toll', 'parking', 'fine', 'পার্কিং', 'টোল']
  },

  // 4. Home & Utilities
  {
    id: 'home_rent',
    label: 'Home / Rent',
    bnLabel: 'বাসা / রুম ভাড়া',
    emoji: '🏠',
    colorClass: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
    textClass: 'text-amber-300',
    bgClass: 'bg-amber-500/15 border-amber-500/25',
    keywords: ['rent', 'room', 'house', 'vara', 'basha', 'বাসা', 'ভাড়া']
  },
  {
    id: 'electricity',
    label: 'Electricity',
    bnLabel: 'বিদ্যুৎ বিল',
    emoji: '⚡',
    colorClass: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/25',
    textClass: 'text-yellow-300',
    bgClass: 'bg-yellow-500/15 border-yellow-500/25',
    keywords: ['electric', 'electricity', 'power', 'current', 'desco', 'dpdc', 'nesco', 'biddut', 'বিদ্যুৎ', 'কারেন্ট']
  },
  {
    id: 'water',
    label: 'Water Bill',
    bnLabel: 'পানির বিল',
    emoji: '💧',
    colorClass: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
    textClass: 'text-sky-300',
    bgClass: 'bg-sky-500/15 border-sky-500/25',
    keywords: ['water', 'wasa', 'drink', 'pani', 'পানি', 'জল']
  },
  {
    id: 'utility_dish',
    label: 'Dish / Cable',
    bnLabel: 'ডিশ / কেবল',
    emoji: '📡',
    colorClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/25',
    textClass: 'text-indigo-300',
    bgClass: 'bg-indigo-500/15 border-indigo-500/25',
    keywords: ['dish', 'cable', 'satellite', 'tv bill', 'ডিশ']
  },
  {
    id: 'gas_cooking',
    label: 'Gas / Cylinder',
    bnLabel: 'গ্যাস বিল',
    emoji: '🔥',
    colorClass: 'bg-orange-500/15 text-orange-300 border-orange-500/25',
    textClass: 'text-orange-300',
    bgClass: 'bg-orange-500/15 border-orange-500/25',
    keywords: ['gas', 'cylinder', 'lpg', 'stove', 'cooking', 'titas', 'গ্যাস', 'সিলিন্ডার']
  },
  {
    id: 'utility_bill',
    label: 'Utility / Receipt',
    bnLabel: 'বিল / রসিদ',
    emoji: '🧾',
    colorClass: 'bg-zinc-500/15 text-zinc-200 border-zinc-500/25',
    textClass: 'text-zinc-200',
    bgClass: 'bg-zinc-500/15 border-zinc-500/25',
    keywords: ['bill', 'utility', 'receipt', 'service charge', 'invoice', 'বিল', 'রসিদ']
  },
  {
    id: 'home_apartment',
    label: 'Room / Apartment',
    bnLabel: 'ফ্ল্যাট / রুম সামগ্রী',
    emoji: '🏢',
    colorClass: 'bg-teal-500/15 text-teal-300 border-teal-500/25',
    textClass: 'text-teal-300',
    bgClass: 'bg-teal-500/15 border-teal-500/25',
    keywords: ['accessories', 'furniture', 'flat', 'apartment', 'building', 'ফ্ল্যাট', 'আসবাব']
  },
  {
    id: 'wifi',
    label: 'WiFi / Internet',
    bnLabel: 'ওয়াইফাই / ইন্টারনেট',
    emoji: '📡',
    colorClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/25',
    textClass: 'text-cyan-300',
    bgClass: 'bg-cyan-500/15 border-cyan-500/25',
    keywords: ['wifi', 'internet', 'broadband', 'net', 'data', 'mb', 'ওয়াইফাই', 'ওয়াইফাই', 'ইন্টারনেট']
  },

  // 5. Health & Medical
  {
    id: 'health_hospital',
    label: 'Hospital',
    bnLabel: 'হাসপাতাল',
    emoji: '🏥',
    colorClass: 'bg-rose-500/15 text-rose-300 border-rose-500/25',
    textClass: 'text-rose-300',
    bgClass: 'bg-rose-500/15 border-rose-500/25',
    keywords: ['hospital', 'clinic', 'হাসপাতাল', 'ক্লিনিক']
  },
  {
    id: 'medicine',
    label: 'Medicines',
    bnLabel: 'ওষুধ',
    emoji: '💊',
    colorClass: 'bg-red-500/15 text-red-300 border-red-500/25',
    textClass: 'text-red-300',
    bgClass: 'bg-red-500/15 border-red-500/25',
    keywords: ['medicine', 'medicines', 'med', 'pharmacy', 'drug', 'tablet', 'oshudh', 'oushod', 'ওষুধ', 'ঔষধ']
  },
  {
    id: 'doctor_health',
    label: 'Medical Kit / Doctor',
    bnLabel: 'ডাক্তার / চিকিৎসা',
    emoji: '🩺',
    colorClass: 'bg-pink-500/15 text-pink-300 border-pink-500/25',
    textClass: 'text-pink-300',
    bgClass: 'bg-pink-500/15 border-pink-500/25',
    keywords: ['doctor', 'health', 'medical', 'checkup', 'ডাক্তার', 'চিকিৎসা']
  },
  {
    id: 'health_heart',
    label: 'Wellness / Care',
    bnLabel: 'স্বাস্থ্য / যত্ন',
    emoji: '❤️',
    colorClass: 'bg-rose-500/15 text-rose-300 border-rose-500/25',
    textClass: 'text-rose-300',
    bgClass: 'bg-rose-500/15 border-rose-500/25',
    keywords: ['care', 'wellness', 'স্বাস্থ্য']
  },
  {
    id: 'fitness',
    label: 'Gym / Sports',
    bnLabel: 'জিম / ব্যায়াম',
    emoji: '🏋️',
    colorClass: 'bg-white/10 text-zinc-200 border-white/20',
    textClass: 'text-zinc-200',
    bgClass: 'bg-white/10 border-white/20',
    keywords: ['gym', 'fitness', 'workout', 'sport', 'cricket', 'football', 'জিম', 'খেলা']
  },
  {
    id: 'health_bandage',
    label: 'First Aid / Bandage',
    bnLabel: 'প্রাথমিক চিকিৎসা',
    emoji: '🩹',
    colorClass: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
    textClass: 'text-amber-300',
    bgClass: 'bg-amber-500/15 border-amber-500/25',
    keywords: ['bandage', 'first aid', 'injury', 'ব্যান্ডেজ']
  },
  {
    id: 'health_shield',
    label: 'Health Insurance',
    bnLabel: 'স্বাস্থ্য সুরক্ষা',
    emoji: '🛡️',
    colorClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
    textClass: 'text-emerald-300',
    bgClass: 'bg-emerald-500/15 border-emerald-500/25',
    keywords: ['insurance', 'protection', 'বীমা']
  },
  {
    id: 'health_pulse',
    label: 'Medical Test / ECG',
    bnLabel: 'টেস্ট / ডায়াগনস্টিক',
    emoji: '💓',
    colorClass: 'bg-red-500/15 text-red-300 border-red-500/25',
    textClass: 'text-red-300',
    bgClass: 'bg-red-500/15 border-red-500/25',
    keywords: ['test', 'diagnostic', 'lab', 'blood', 'ecg', 'টেস্ট']
  },

  // 6. Education & Books
  {
    id: 'education',
    label: 'Education / Tuition',
    bnLabel: 'শিক্ষা / টিউশন',
    emoji: '🎓',
    colorClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/25',
    textClass: 'text-indigo-300',
    bgClass: 'bg-indigo-500/15 border-indigo-500/25',
    keywords: ['education', 'tuition', 'school', 'college', 'university', 'exam', 'fee', 'পড়াশোনা', 'শিক্ষা']
  },
  {
    id: 'edu_book',
    label: 'Books / Reading',
    bnLabel: 'বই / পড়া',
    emoji: '📖',
    colorClass: 'bg-blue-500/15 text-blue-300 border-blue-500/25',
    textClass: 'text-blue-300',
    bgClass: 'bg-blue-500/15 border-blue-500/25',
    keywords: ['book', 'books', 'library', 'reading', 'বই']
  },
  {
    id: 'edu_backpack',
    label: 'School Bag',
    bnLabel: 'স্কুল ব্যাগ',
    emoji: '🎒',
    colorClass: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
    textClass: 'text-amber-300',
    bgClass: 'bg-amber-500/15 border-amber-500/25',
    keywords: ['backpack', 'school bag', 'stationery', 'স্টেশনারি']
  },
  {
    id: 'edu_notebook',
    label: 'Notebook / Diary',
    bnLabel: 'খাতা / নোটবুক',
    emoji: '📓',
    colorClass: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
    textClass: 'text-sky-300',
    bgClass: 'bg-sky-500/15 border-sky-500/25',
    keywords: ['notebook', 'diary', 'pen', 'note', 'খাতা', 'কলম']
  },
  {
    id: 'edu_certificate',
    label: 'Course / Certificate',
    bnLabel: 'কোর্স / সার্টিফিকেট',
    emoji: '📜',
    colorClass: 'bg-purple-500/15 text-purple-300 border-purple-500/25',
    textClass: 'text-purple-300',
    bgClass: 'bg-purple-500/15 border-purple-500/25',
    keywords: ['course', 'certificate', 'training', 'কোর্স']
  },
  {
    id: 'edu_contact',
    label: 'Coaching / Directory',
    bnLabel: 'কোচিং / ডিরেক্টরি',
    emoji: '📒',
    colorClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/25',
    textClass: 'text-cyan-300',
    bgClass: 'bg-cyan-500/15 border-cyan-500/25',
    keywords: ['coaching', 'tutor', 'কোচিং']
  },

  // 7. Income, Salary & Business
  {
    id: 'wallet_cash',
    label: 'Wallet / Cash',
    bnLabel: 'ওয়ালেট / নগদ',
    emoji: '👛',
    colorClass: 'bg-white/10 text-zinc-200 border-white/20',
    textClass: 'text-zinc-200',
    bgClass: 'bg-white/10 border-white/20',
    keywords: ['cash', 'wallet', 'pocket', 'hand', 'spend', 'খরচ', 'নগদ']
  },
  {
    id: 'salary',
    label: 'Salary / Income',
    bnLabel: 'বেতন / আয়',
    emoji: '💵',
    colorClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
    textClass: 'text-emerald-300',
    bgClass: 'bg-emerald-500/15 border-emerald-500/25',
    keywords: ['salary', 'wage', 'pay', 'income', 'bonus', 'earning', 'বেতন', 'আয়', 'বোনাস']
  },
  {
    id: 'office',
    label: 'Official / Work',
    bnLabel: 'অফিস / কাজ',
    emoji: '💼',
    colorClass: 'bg-zinc-500/15 text-zinc-300 border-zinc-500/25',
    textClass: 'text-zinc-300',
    bgClass: 'bg-zinc-500/15 border-zinc-500/25',
    keywords: ['official', 'office', 'work', 'job', 'client', 'অফিস', 'অফিশিয়াল', 'কাজ']
  },
  {
    id: 'business_store',
    label: 'Business / Shop',
    bnLabel: 'ব্যবসা / দোকান',
    emoji: '🏬',
    colorClass: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
    textClass: 'text-amber-300',
    bgClass: 'bg-amber-500/15 border-amber-500/25',
    keywords: ['business', 'store', 'trade', 'ব্যবসা', 'দোকান']
  },
  {
    id: 'income_dollar',
    label: 'Dollar / Remittance',
    bnLabel: 'ডলার / রেমিট্যান্স',
    emoji: '💲',
    colorClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
    textClass: 'text-emerald-300',
    bgClass: 'bg-emerald-500/15 border-emerald-500/25',
    keywords: ['dollar', 'remittance', 'usd', 'ডলার']
  },
  {
    id: 'bank_savings',
    label: 'Savings / Piggy Bank',
    bnLabel: 'সঞ্চয় / ব্যাংক',
    emoji: '🐷',
    colorClass: 'bg-blue-500/15 text-blue-300 border-blue-500/25',
    textClass: 'text-blue-300',
    bgClass: 'bg-blue-500/15 border-blue-500/25',
    keywords: ['bank', 'saving', 'savings', 'dps', 'deposit', 'ব্যাংক', 'সঞ্চয়', 'জমা']
  },
  {
    id: 'income_growth',
    label: 'Profit / Investment',
    bnLabel: 'লাভ / বিনিয়োগ',
    emoji: '📈',
    colorClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
    textClass: 'text-emerald-300',
    bgClass: 'bg-emerald-500/15 border-emerald-500/25',
    keywords: ['profit', 'investment', 'share', 'stock', 'trading', 'লাভ', 'বিনিয়োগ']
  },
  {
    id: 'income_coin',
    label: 'Other Income / Coin',
    bnLabel: 'অন্যান্য আয় / কয়েন',
    emoji: '🪙',
    colorClass: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/25',
    textClass: 'text-yellow-300',
    bgClass: 'bg-yellow-500/15 border-yellow-500/25',
    keywords: ['others income', 'other income', 'coin', 'tip', 'refund', 'অন্যান্য আয়']
  },

  // 8. Freelancing, Tech & Marketing
  {
    id: 'tech_laptop',
    label: 'Electronics / Laptop',
    bnLabel: 'ইলেকট্রনিক্স / ল্যাপটপ',
    emoji: '💻',
    colorClass: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
    textClass: 'text-sky-300',
    bgClass: 'bg-sky-500/15 border-sky-500/25',
    keywords: ['electronics', 'electronic', 'laptop', 'computer', 'pc', 'gadget', 'hardware', 'freelance', 'ইলেকট্রনিক্স', 'ল্যাপটপ']
  },
  {
    id: 'tech_monitor',
    label: 'Desktop / Monitor',
    bnLabel: 'ডেস্কটপ / মনিটর',
    emoji: '🖥️',
    colorClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/25',
    textClass: 'text-indigo-300',
    bgClass: 'bg-indigo-500/15 border-indigo-500/25',
    keywords: ['monitor', 'desktop', 'display', 'screen', 'মনিটর']
  },
  {
    id: 'tech_marketing',
    label: 'Marketing / Ads',
    bnLabel: 'মার্কেটিং / অ্যাড',
    emoji: '📣',
    colorClass: 'bg-orange-500/15 text-orange-300 border-orange-500/25',
    textClass: 'text-orange-300',
    bgClass: 'bg-orange-500/15 border-orange-500/25',
    keywords: ['marketing', 'ads', 'boost', 'promo', 'facebook ad', 'মার্কেটিং']
  },
  {
    id: 'tech_code',
    label: 'Coding / Software',
    bnLabel: 'কোডিং / সফটওয়্যার',
    emoji: '💻',
    colorClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
    textClass: 'text-emerald-300',
    bgClass: 'bg-emerald-500/15 border-emerald-500/25',
    keywords: ['code', 'coding', 'dev', 'hosting', 'domain', 'server', 'api', 'ডোমেইন', 'হোস্টিং']
  },
  {
    id: 'mobile',
    label: 'Mobile / Recharge',
    bnLabel: 'মোবাইল / রিচার্জ',
    emoji: '📱',
    colorClass: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
    textClass: 'text-sky-300',
    bgClass: 'bg-sky-500/15 border-sky-500/25',
    keywords: ['mobile', 'phone', 'recharge', 'sim', 'flexiload', 'bkash', 'call', 'মোবাইল', 'রিচার্জ']
  },
  {
    id: 'tech_content',
    label: 'Content / Writing',
    bnLabel: 'কনটেন্ট / লেখা',
    emoji: '📝',
    colorClass: 'bg-zinc-500/15 text-zinc-200 border-zinc-500/25',
    textClass: 'text-zinc-200',
    bgClass: 'bg-zinc-500/15 border-zinc-500/25',
    keywords: ['content', 'blog', 'article', 'copywriting']
  },
  {
    id: 'tech_video',
    label: 'Video / Editing',
    bnLabel: 'ভিডিও / এডিটিং',
    emoji: '🎥',
    colorClass: 'bg-purple-500/15 text-purple-300 border-purple-500/25',
    textClass: 'text-purple-300',
    bgClass: 'bg-purple-500/15 border-purple-500/25',
    keywords: ['video', 'camera', 'youtube', 'editing', 'ভিডিও']
  },
  {
    id: 'tech_puzzle',
    label: 'Apps / Subscription',
    bnLabel: 'অ্যাপস / সাবস্ক্রিপশন',
    emoji: '🧩',
    colorClass: 'bg-violet-500/15 text-violet-300 border-violet-500/25',
    textClass: 'text-violet-300',
    bgClass: 'bg-violet-500/15 border-violet-500/25',
    keywords: ['plugin', 'software', 'subscription', 'app', 'saas', 'সাবস্ক্রিপশন']
  },

  // 9. Family & Entertainment
  {
    id: 'family',
    label: 'Family Cost',
    bnLabel: 'পরিবার',
    emoji: '👨‍👩‍👧',
    colorClass: 'bg-rose-500/15 text-[#FF8066] border-rose-500/25',
    textClass: 'text-[#FF8066]',
    bgClass: 'bg-rose-500/15 border-rose-500/25',
    keywords: ['family', 'parents', 'mother', 'father', 'wife', 'bou', 'mrs', 'relatives', 'relative', 'abujar', 'bari', 'পরিবার', 'বাড়ি', 'মা', 'বাবা']
  },
  {
    id: 'family_baby',
    label: 'Baby / Kids',
    bnLabel: 'শিশু / বাচ্চা',
    emoji: '👶',
    colorClass: 'bg-pink-500/15 text-pink-300 border-pink-500/25',
    textClass: 'text-pink-300',
    bgClass: 'bg-pink-500/15 border-pink-500/25',
    keywords: ['baby', 'kid', 'kids', 'child', 'diaper', 'বাচ্চা', 'শিশু']
  },
  {
    id: 'family_party',
    label: 'Party / Celebration',
    bnLabel: 'পার্টি / অনুষ্ঠান',
    emoji: '🎉',
    colorClass: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
    textClass: 'text-amber-300',
    bgClass: 'bg-amber-500/15 border-amber-500/25',
    keywords: ['party', 'event', 'festival', 'wedding', 'অনুষ্ঠান', 'পার্টি']
  },
  {
    id: 'entertainment',
    label: 'Movie / Entertainment',
    bnLabel: 'সিনেমা / বিনোদন',
    emoji: '🎬',
    colorClass: 'bg-purple-500/15 text-purple-300 border-purple-500/25',
    textClass: 'text-purple-300',
    bgClass: 'bg-purple-500/15 border-purple-500/25',
    keywords: ['movie', 'cinema', 'netflix', 'entertainment', 'tv', 'বিনোদন', 'সিনেমা']
  },
  {
    id: 'family_game',
    label: 'Gaming',
    bnLabel: 'গেমিং',
    emoji: '🎮',
    colorClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/25',
    textClass: 'text-indigo-300',
    bgClass: 'bg-indigo-500/15 border-indigo-500/25',
    keywords: ['game', 'gaming', 'playstation', 'গেম']
  },
  {
    id: 'family_pet',
    label: 'Pet / Care',
    bnLabel: 'পোষা প্রাণী',
    emoji: '🐾',
    colorClass: 'bg-orange-500/15 text-orange-300 border-orange-500/25',
    textClass: 'text-orange-300',
    bgClass: 'bg-orange-500/15 border-orange-500/25',
    keywords: ['pet', 'cat', 'dog', 'বিড়াল', 'পোষা']
  },
  {
    id: 'family_shapes',
    label: 'Toys / Hobbies',
    bnLabel: 'খেলনা / শখ',
    emoji: '🧸',
    colorClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/25',
    textClass: 'text-cyan-300',
    bgClass: 'bg-cyan-500/15 border-cyan-500/25',
    keywords: ['toy', 'toys', 'hobby', 'খেলনা']
  },
  {
    id: 'family_star',
    label: 'Favorite / Special',
    bnLabel: 'বিশেষ / ফেভারিট',
    emoji: '⭐',
    colorClass: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/25',
    textClass: 'text-yellow-300',
    bgClass: 'bg-yellow-500/15 border-yellow-500/25',
    keywords: ['special', 'vip', 'star', 'favorite', 'বিশেষ']
  },

  // Legacy aliases (kept for backward compatibility with previously saved category icons)
  {
    id: 'personal',
    label: 'Personal',
    bnLabel: 'ব্যক্তিগত',
    emoji: '👤',
    colorClass: 'bg-white/10 text-zinc-200 border-white/20',
    textClass: 'text-zinc-200',
    bgClass: 'bg-white/10 border-white/20',
    keywords: ['personal', 'self', 'own', 'pocket', 'ব্যক্তিগত', 'নিজের']
  },
  {
    id: 'borrowed',
    label: 'Borrowed / Loan',
    bnLabel: 'ধার / ঋণ',
    emoji: '🤝',
    colorClass: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
    textClass: 'text-amber-300',
    bgClass: 'bg-amber-500/15 border-amber-500/25',
    keywords: ['borrow', 'borrowed', 'loan', 'debt', 'lend', 'emi', 'dhar', 'rin', 'ধার', 'ঋণ', 'কিস্তি']
  },
  {
    id: 'arrears',
    label: 'Arrears / Due',
    bnLabel: 'বকেয়া',
    emoji: '📅',
    colorClass: 'bg-purple-500/15 text-purple-300 border-purple-500/25',
    textClass: 'text-purple-300',
    bgClass: 'bg-purple-500/15 border-purple-500/25',
    keywords: ['arrears', 'previous', 'due', 'balance', 'carry', 'bokeya', 'বকেয়া', 'আগের']
  },
  {
    id: 'repair',
    label: 'Repair / Service',
    bnLabel: 'মেরামত',
    emoji: '🔧',
    colorClass: 'bg-zinc-500/15 text-zinc-300 border-zinc-500/25',
    textClass: 'text-zinc-300',
    bgClass: 'bg-zinc-500/15 border-zinc-500/25',
    keywords: ['repair', 'fix', 'service', 'maintenance', 'mechanic', 'plumber', 'মেরামত', 'সার্ভিস']
  },
  {
    id: 'laundry',
    label: 'Clothes / Laundry',
    bnLabel: 'লন্ড্রি',
    emoji: '👕',
    colorClass: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
    textClass: 'text-sky-300',
    bgClass: 'bg-sky-500/15 border-sky-500/25',
    keywords: ['laundry', 'wash', 'iron', 'tailor', 'লন্ড্রি']
  },
  {
    id: 'salon',
    label: 'Salon / Care',
    bnLabel: 'সেলুন',
    emoji: '✂️',
    colorClass: 'bg-violet-500/15 text-violet-300 border-violet-500/25',
    textClass: 'text-violet-300',
    bgClass: 'bg-violet-500/15 border-violet-500/25',
    keywords: ['salon', 'hair', 'haircut', 'barber', 'grooming', 'beauty', 'সেলুন', 'চুল']
  }
];

export type CategoryColorId =
  | 'auto'
  | 'red'
  | 'orange'
  | 'amber'
  | 'emerald'
  | 'teal'
  | 'cyan'
  | 'sky'
  | 'indigo'
  | 'purple'
  | 'pink'
  | 'zinc';

export interface CategoryColorPreset {
  id: CategoryColorId;
  label: string;
  bnLabel: string;
  swatchClass: string;
  bgClass: string;
  textClass: string;
  solidClass: string;
  ringClass: string;
  colorClass: string;
}

export const CATEGORY_COLOR_PRESETS: CategoryColorPreset[] = [
  {
    id: 'auto',
    label: 'Default',
    bnLabel: 'ডিফল্ট',
    swatchClass: 'bg-zinc-600 border border-white/30',
    bgClass: 'bg-[#1D2129]/85 border-white/10',
    textClass: 'text-zinc-200',
    solidClass: 'bg-white text-zinc-950 shadow-md',
    ringClass: 'bg-white/15 text-white',
    colorClass: 'bg-white/10 text-zinc-200 border-white/20'
  },
  {
    id: 'red',
    label: 'Red',
    bnLabel: 'লাল',
    swatchClass: 'bg-rose-500',
    bgClass: 'bg-rose-500/15 border-rose-500/35',
    textClass: 'text-rose-400',
    solidClass: 'bg-[#E04F33] text-white shadow-md shadow-rose-500/20',
    ringClass: 'bg-rose-500/15 text-rose-200 ring-1 ring-rose-500/40',
    colorClass: 'bg-rose-500/15 text-rose-400 border-rose-500/35'
  },
  {
    id: 'orange',
    label: 'Orange',
    bnLabel: 'কমলা',
    swatchClass: 'bg-orange-500',
    bgClass: 'bg-orange-500/15 border-orange-500/35',
    textClass: 'text-orange-400',
    solidClass: 'bg-orange-500 text-white shadow-md shadow-orange-500/20',
    ringClass: 'bg-orange-500/15 text-orange-200 ring-1 ring-orange-500/40',
    colorClass: 'bg-orange-500/15 text-orange-400 border-orange-500/35'
  },
  {
    id: 'amber',
    label: 'Amber',
    bnLabel: 'হলুদ',
    swatchClass: 'bg-amber-400',
    bgClass: 'bg-amber-500/15 border-amber-500/35',
    textClass: 'text-amber-300',
    solidClass: 'bg-amber-500 text-zinc-950 shadow-md shadow-amber-500/20',
    ringClass: 'bg-amber-500/15 text-amber-200 ring-1 ring-amber-400/40',
    colorClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35'
  },
  {
    id: 'emerald',
    label: 'Green',
    bnLabel: 'সবুজ',
    swatchClass: 'bg-emerald-500',
    bgClass: 'bg-emerald-500/15 border-emerald-500/35',
    textClass: 'text-emerald-400',
    solidClass: 'bg-emerald-500 text-white shadow-md shadow-emerald-500/20',
    ringClass: 'bg-emerald-500/15 text-emerald-200 ring-1 ring-emerald-500/40',
    colorClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35'
  },
  {
    id: 'teal',
    label: 'Teal',
    bnLabel: 'টিল',
    swatchClass: 'bg-teal-400',
    bgClass: 'bg-teal-500/15 border-teal-500/35',
    textClass: 'text-teal-300',
    solidClass: 'bg-teal-500 text-white shadow-md shadow-teal-500/20',
    ringClass: 'bg-teal-500/15 text-teal-200 ring-1 ring-teal-400/40',
    colorClass: 'bg-teal-500/15 text-teal-300 border-teal-500/35'
  },
  {
    id: 'cyan',
    label: 'Cyan',
    bnLabel: 'আকাশি',
    swatchClass: 'bg-cyan-400',
    bgClass: 'bg-cyan-500/15 border-cyan-500/35',
    textClass: 'text-cyan-300',
    solidClass: 'bg-cyan-500 text-zinc-950 shadow-md shadow-cyan-500/20',
    ringClass: 'bg-cyan-500/15 text-cyan-200 ring-1 ring-cyan-400/40',
    colorClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35'
  },
  {
    id: 'sky',
    label: 'Blue',
    bnLabel: 'নীল',
    swatchClass: 'bg-sky-500',
    bgClass: 'bg-sky-500/15 border-sky-500/35',
    textClass: 'text-sky-400',
    solidClass: 'bg-[#0EA5E9] text-white shadow-md shadow-sky-500/20',
    ringClass: 'bg-sky-500/15 text-sky-200 ring-1 ring-sky-400/40',
    colorClass: 'bg-sky-500/15 text-sky-400 border-sky-500/35'
  },
  {
    id: 'indigo',
    label: 'Indigo',
    bnLabel: 'ইন্ডিগো',
    swatchClass: 'bg-indigo-500',
    bgClass: 'bg-indigo-500/15 border-indigo-500/35',
    textClass: 'text-indigo-400',
    solidClass: 'bg-indigo-500 text-white shadow-md shadow-indigo-500/20',
    ringClass: 'bg-indigo-500/15 text-indigo-200 ring-1 ring-indigo-400/40',
    colorClass: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/35'
  },
  {
    id: 'purple',
    label: 'Purple',
    bnLabel: 'বেগুনি',
    swatchClass: 'bg-purple-500',
    bgClass: 'bg-purple-500/15 border-purple-500/35',
    textClass: 'text-purple-400',
    solidClass: 'bg-purple-500 text-white shadow-md shadow-purple-500/20',
    ringClass: 'bg-purple-500/15 text-purple-200 ring-1 ring-purple-400/40',
    colorClass: 'bg-purple-500/15 text-purple-400 border-purple-500/35'
  },
  {
    id: 'pink',
    label: 'Pink',
    bnLabel: 'গোলাপি',
    swatchClass: 'bg-pink-500',
    bgClass: 'bg-pink-500/15 border-pink-500/35',
    textClass: 'text-pink-400',
    solidClass: 'bg-pink-500 text-white shadow-md shadow-pink-500/20',
    ringClass: 'bg-pink-500/15 text-pink-200 ring-1 ring-pink-400/40',
    colorClass: 'bg-pink-500/15 text-pink-400 border-pink-500/35'
  },
  {
    id: 'zinc',
    label: 'Silver',
    bnLabel: 'সিলভার',
    swatchClass: 'bg-zinc-200',
    bgClass: 'bg-zinc-300/15 border-zinc-300/30',
    textClass: 'text-zinc-200',
    solidClass: 'bg-zinc-200 text-zinc-950 shadow-md',
    ringClass: 'bg-white/15 text-white ring-1 ring-white/40',
    colorClass: 'bg-zinc-300/15 text-zinc-200 border-zinc-300/30'
  }
];

const COLOR_PRESET_MAP = new Map<CategoryColorId, CategoryColorPreset>(
  CATEGORY_COLOR_PRESETS.map(c => [c.id, c])
);

const CATEGORY_ICONS_STORAGE_KEY = 'app_category_icons_v1';
const CATEGORY_COLORS_STORAGE_KEY = 'app_category_colors_v1';

let savedIconsCache: Record<string, DailyIconId> | null = null;
let savedColorsCache: Record<string, CategoryColorId> | null = null;
const resolvedIconIdCache = new Map<string, DailyIconId>();

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (!e.key || e.key === CATEGORY_ICONS_STORAGE_KEY) {
      savedIconsCache = null;
      resolvedIconIdCache.clear();
    }
    if (!e.key || e.key === CATEGORY_COLORS_STORAGE_KEY) {
      savedColorsCache = null;
      resolvedColorIdCache.clear();
    }
  });
}

const resolvedColorIdCache = new Map<string, CategoryColorId>();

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

export function getSavedCategoryColors(): Record<string, CategoryColorId> {
  if (savedColorsCache) return savedColorsCache;
  try {
    const raw = localStorage.getItem(CATEGORY_COLORS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        savedColorsCache = parsed;
        return parsed;
      }
    }
  } catch {}
  savedColorsCache = {};
  return savedColorsCache;
}

export function getSavedCategoryColorId(catName: string): CategoryColorId {
  if (!catName) return 'auto';
  const cacheKey = String(catName);
  const cached = resolvedColorIdCache.get(cacheKey);
  if (cached !== undefined) return cached;

  const clean = cleanCategoryName(catName, 'en').toLowerCase().trim();
  const saved = getSavedCategoryColors();
  const result: CategoryColorId = saved[clean]
    ? saved[clean]
    : (saved[cacheKey.toLowerCase().trim()] || 'auto');

  if (resolvedColorIdCache.size > 500) {
    resolvedColorIdCache.clear();
  }
  resolvedColorIdCache.set(cacheKey, result);
  return result;
}

export function saveCategoryColor(catName: string, colorId: CategoryColorId): void {
  const clean = cleanCategoryName(catName, 'en').toLowerCase();
  if (!clean) return;
  try {
    const map = { ...getSavedCategoryColors() };
    if (!colorId || colorId === 'auto') {
      delete map[clean];
    } else {
      map[clean] = colorId;
    }
    savedColorsCache = map;
    resolvedColorIdCache.clear();
    localStorage.setItem(CATEGORY_COLORS_STORAGE_KEY, JSON.stringify(map));
  } catch {}
}

export function getCategoryColorPreset(colorId?: CategoryColorId): CategoryColorPreset | null {
  if (!colorId || colorId === 'auto') return null;
  return COLOR_PRESET_MAP.get(colorId) || null;
}

export function resolveEntryCategoryColor(catName: string): CategoryColorPreset | null {
  const colorId = getSavedCategoryColorId(catName);
  return getCategoryColorPreset(colorId);
}

const ICON_META_MAP = new Map<DailyIconId, DailyIconMeta>(
  DAILY_LIFE_ICON_PACK.map(item => [item.id, item])
);
const FALLBACK_ICON_META = ICON_META_MAP.get('other') || DAILY_LIFE_ICON_PACK[0];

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

  // 2. Specific high-priority semantic overrides before generic keyword loop
  if (!result && (clean.includes('loan') || clean.includes('borrow') || clean.includes('ঋণ') || clean.includes('ধার'))) {
    result = 'borrowed';
  }
  if (!result && (clean.includes('others income') || clean.includes('other income') || clean.includes('অন্যান্য আয়'))) {
    result = 'income_coin';
  }
  if (!result && (clean.includes('accessories') || clean.includes('furniture') || clean.includes('apartment') || clean.includes('flat'))) {
    result = 'home_apartment';
  }
  if (!result && (clean.includes('electronic') || clean.includes('gadget') || clean.includes('laptop') || clean.includes('ইলেকট্রনিক্স'))) {
    result = 'tech_laptop';
  }
  if (!result && (clean.includes('hangout') || clean.includes('adda') || clean.includes('আড্ডা'))) {
    result = 'tea_coffee';
  }
  if (!result && (clean.includes('other') || clean.includes('অন্যান্য'))) {
    result = 'other';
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
  const base = getIconMetaById(resolveCategoryIconId(catName));
  const customPreset = resolveEntryCategoryColor(catName);
  if (!customPreset) return base;
  return {
    ...base,
    bgClass: customPreset.bgClass,
    textClass: customPreset.textClass,
    colorClass: customPreset.colorClass
  };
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

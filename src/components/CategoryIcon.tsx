import React from 'react';
import {
  Utensils,
  Coffee,
  Pizza,
  Cake,
  Hamburger,
  IceCreamCone,
  ShoppingBasket,
  ShoppingCart,
  ShoppingBag,
  Warehouse,
  Gift,
  Tag,
  Handbag,
  Car,
  Motorbike,
  Bus,
  Fuel,
  TrainFront,
  Plane,
  TramFront,
  Home,
  Zap,
  Droplet,
  SatelliteDish,
  Flame,
  ReceiptText,
  Building2,
  Radio,
  Hospital,
  Pill,
  BriefcaseMedical,
  Heart,
  Dumbbell,
  Bandage,
  ShieldPlus,
  HeartPulse,
  GraduationCap,
  BookOpen,
  Backpack,
  Notebook,
  ScrollText,
  BookUser,
  Wallet,
  Banknote,
  Briefcase,
  Store,
  DollarSign,
  PiggyBank,
  TrendingUp,
  CircleDollarSign,
  Laptop,
  Monitor,
  Megaphone,
  Code2,
  Smartphone,
  AlignLeft,
  Video,
  Puzzle,
  Users,
  Baby,
  PartyPopper,
  Clapperboard,
  Gamepad2,
  PawPrint,
  Shapes,
  Star,
  User,
  Handshake,
  CalendarClock,
  Wrench,
  Shirt,
  Scissors
} from 'lucide-react';
import {
  CategoryColorId,
  DailyIconId,
  getCategoryColorPreset,
  getIconMetaById,
  resolveCategoryIconId,
  resolveEntryCategoryColor
} from '../utils/categoryUtils';

const CupcakeIcon: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M5.5 13h13l-1.5 7.5a1 1 0 0 1-1 .8H8a1 1 0 0 1-1-.8L5.5 13Z" />
    <path d="M9.5 13v8.3" />
    <path d="M14.5 13v8.3" />
    <path d="M5 13a3 3 0 0 1-.5-5.8A4.5 4.5 0 0 1 12 4.5a4.5 4.5 0 0 1 7.5 2.7A3 3 0 0 1 19 13" />
    <path d="M12 4.5c0-1.1.7-2 1.8-2.2" />
  </svg>
);

const BreadIcon: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M6 10a4 4 0 0 1-1.5-7.7A13.5 13.5 0 0 1 12 1.5c2.7 0 5.3.4 7.5 1.8A4 4 0 0 1 18 10v8a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-8Z" />
  </svg>
);

const TrolleyIcon: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M2 4h3l2.6 10.5a1.5 1.5 0 0 0 1.5 1.1h9.2a1.5 1.5 0 0 0 1.4-1.1L21 7H6" />
    <circle cx="9.5" cy="19.5" r="1.5" />
    <circle cx="17.5" cy="19.5" r="1.5" />
  </svg>
);

const TrafficLightIcon: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <rect x="7" y="2" width="10" height="20" rx="4" />
    <circle cx="12" cy="7" r="1.5" />
    <circle cx="12" cy="12" r="1.5" />
    <circle cx="12" cy="17" r="1.5" />
  </svg>
);

const ICON_COMPONENTS: Record<DailyIconId, React.FC<{ className?: string }>> = {
  // 1. Food & Drinks
  food_meal: Utensils,
  food_cupcake: CupcakeIcon,
  tea_coffee: Coffee,
  food_pizza: Pizza,
  food_cake: Cake,
  food_burger: Hamburger,
  food_icecream: IceCreamCone,
  food_bread: BreadIcon,

  // 2. Shopping & Groceries
  grocery: ShoppingBasket,
  shopping_cart: ShoppingCart,
  shopping: ShoppingBag,
  shop_warehouse: Warehouse,
  shop_trolley: TrolleyIcon,
  gift: Gift,
  other: Tag,
  shop_handbag: Handbag,

  // 3. Transport & Vehicles
  car_ride: Car,
  transport_motorbike: Motorbike,
  transport_bus: Bus,
  fuel_bike: Fuel,
  transport_train: TrainFront,
  travel: Plane,
  transport_metro: TramFront,
  transport_traffic: TrafficLightIcon,

  // 4. Home & Utilities
  home_rent: Home,
  electricity: Zap,
  water: Droplet,
  utility_dish: SatelliteDish,
  gas_cooking: Flame,
  utility_bill: ReceiptText,
  home_apartment: Building2,
  wifi: Radio,

  // 5. Health & Medical
  health_hospital: Hospital,
  medicine: Pill,
  doctor_health: BriefcaseMedical,
  health_heart: Heart,
  fitness: Dumbbell,
  health_bandage: Bandage,
  health_shield: ShieldPlus,
  health_pulse: HeartPulse,

  // 6. Education & Books
  education: GraduationCap,
  edu_book: BookOpen,
  edu_backpack: Backpack,
  edu_notebook: Notebook,
  edu_certificate: ScrollText,
  edu_contact: BookUser,

  // 7. Income, Salary & Business
  wallet_cash: Wallet,
  salary: Banknote,
  office: Briefcase,
  business_store: Store,
  income_dollar: DollarSign,
  bank_savings: PiggyBank,
  income_growth: TrendingUp,
  income_coin: CircleDollarSign,

  // 8. Freelancing, Tech & Marketing
  tech_laptop: Laptop,
  tech_monitor: Monitor,
  tech_marketing: Megaphone,
  tech_code: Code2,
  mobile: Smartphone,
  tech_content: AlignLeft,
  tech_video: Video,
  tech_puzzle: Puzzle,

  // 9. Family & Entertainment
  family: Users,
  family_baby: Baby,
  family_party: PartyPopper,
  entertainment: Clapperboard,
  family_game: Gamepad2,
  family_pet: PawPrint,
  family_shapes: Shapes,
  family_star: Star,

  // Legacy aliases
  personal: User,
  borrowed: Handshake,
  arrears: CalendarClock,
  repair: Wrench,
  laundry: Shirt,
  salon: Scissors
};

interface CategoryIconProps {
  category?: string;
  iconId?: DailyIconId;
  colorId?: CategoryColorId;
  className?: string;
  withBadge?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

export const CategoryIcon: React.FC<CategoryIconProps> = React.memo(({
  category = '',
  iconId,
  colorId,
  className = '',
  withBadge = false,
  size = 'md'
}) => {
  const resolvedId = iconId || resolveCategoryIconId(category);
  const baseMeta = getIconMetaById(resolvedId);
  const customPreset = colorId ? getCategoryColorPreset(colorId) : (category ? resolveEntryCategoryColor(category) : null);
  const meta = customPreset
    ? { ...baseMeta, bgClass: customPreset.bgClass, textClass: customPreset.textClass }
    : baseMeta;
  const IconComp = ICON_COMPONENTS[resolvedId] || Tag;

  const sizeClass =
    size === 'xs'
      ? 'w-3.5 h-3.5'
      : size === 'sm'
      ? 'w-4 h-4'
      : size === 'lg'
      ? 'w-6 h-6'
      : 'w-5 h-5';

  if (withBadge) {
    const boxSize =
      size === 'xs'
        ? 'w-6 h-6'
        : size === 'sm'
        ? 'w-8 h-8'
        : size === 'lg'
        ? 'w-12 h-12'
        : 'w-10 h-10';
    return (
      <div
        className={`${boxSize} rounded-full flex items-center justify-center shrink-0 border shadow-xs ${meta.bgClass} ${meta.textClass} ${className}`}
      >
        <IconComp className={sizeClass} />
      </div>
    );
  }

  return <IconComp className={`${sizeClass} ${className}`} />;
});

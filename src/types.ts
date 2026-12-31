import { AppThemeId } from './constants/themes';

export type TransactionType = 'Expense' | 'Income';

export type UserRole = 'super_admin' | 'super_admin_2' | 'senior_member' | 'member' | 'admin';

export type AppTab =
  | 'summary'
  | 'entry'
  | 'details'
  | 'lifetime_details'
  | 'bajar_list'
  | 'budget'
  | 'upcoming_cost'
  | 'monthly_summary'
  | 'monthly_statement'
  | 'upcoming_3_month'
  | 'users'
  | 'settings'
  | 'pocket_audit'
  | 'money_plant_365'
  | 'theme'
  | 'automation_scripts';

export interface CostTask {
  id: string;
  title: string;
  dueDate: string; // YYYY-MM-DD
  dueTime?: string; // HH:mm
  amount: number;
  category: string;
  priority: 'high' | 'medium' | 'low';
  notes?: string;
  status: 'pending' | 'completed' | 'paid';
  reminderDaysBefore: number; // e.g. 0 = on due date, 1 = 1 day before, 2 = 2 days before
  autoNotify: boolean;
  createdBy: string;
  createdAt: string;
}

export interface Transaction {
  id: string;
  rowNumber?: number;
  datetime?: string;
  type: TransactionType;
  category: string;
  date: string; // YYYY-MM-DD
  value: number;
  note?: string;
  isAutoArrear?: boolean;
}

export interface DaySummary {
  day: number;
  dateStr: string;
  dayOfWeek: string;
  exp: number;
  inc: number;
  net: number;
  count: number;
  hasActivity: boolean;
}

export interface AppUser {
  username: string;
  password: string;
  displayName: string;
  sheetTab: string;
  initialUsername: string;
  createdAt: string;
  needsSetup?: boolean;
  role?: UserRole;
  isActive?: boolean;
  allowedTabs?: AppTab[];
  tabSchemaVersion?: number;
  assignedTheme?: AppThemeId;
  isReadOnly?: boolean;
  viewTargetTab?: string;
  googleId?: string;
  googleEmail?: string;
  spreadsheetId?: string;
  recordCount?: number;
}

export interface MonthMapping {
  id: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  label: string;     // e.g., "Oct-2026"
  isDefault?: boolean;
  defaultMonth?: string;
  budget?: number;
}

export interface BouGiftEntry {
  month: string;
  budget: number;
  give: number;
}

export interface Upcoming3MonthPlan {
  monthLabels?: [string, string, string];
  categories: string[];
  categoryValues: Record<string, [number, number, number]>;
  salary: [number, number, number];
  have: [number, number, number];
  loan: [number, number, number];
  bkashLoanTotal: number;
  forceRebuild?: boolean;
}

export type NotificationKind = 'due_today' | 'overdue' | 'upcoming' | 'budget' | 'offline_sync' | 'update' | 'info';

export interface PocketAuditMetrics {
  cityBank: string;
  bkash: string;
  nagad: string;
  cash: string;
  moneyBag: string;
}

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  message: string;
  badgeText?: string;
  targetTab?: AppTab;
  task?: CostTask;
  actionType?: 'pay_task' | 'sync' | 'update' | 'navigate';
}

export type BajarCategory = 'Grocery' | 'Vegetables' | 'Fish' | 'Meat' | string;

export interface BajarCatalogItem {
  id: string;
  category: BajarCategory;
  product: string;
  unit: string;
  isCustom?: boolean;
}

export interface BajarListItem {
  id: string;
  date: string; // YYYY-MM-DD
  category: BajarCategory;
  product: string;
  quantity: string; // e.g. '1 kg', '2 ltr', '12 pcs'
  amount: number;
  bought?: boolean;
}

export interface MoneyPlantDayRecord {
  day: number; // 1..365
  date: string; // YYYY-MM-DD
  amount: number;
  status?: string; // 'Paid'
  txId?: string;
}

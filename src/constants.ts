import { Transaction } from './types';

export const DEFAULT_EXPENSE_CATEGORIES: string[] = [
  'Bazar',
  'Personal',
  'Others Expense',
  'Hangout',
  'Room Accessories',
  'Medicines',
  'Shopping',
  'Electricity',
  'Room Rent',
  'WiFi & Internet',
  'Electronics',
  'Gas'
];

export const DEFAULT_INCOME_CATEGORIES: string[] = [
  'Salary',
  'Previous Month Arrears',
  'Others Income'
];

export const EXPENSE_CATEGORIES = DEFAULT_EXPENSE_CATEGORIES;
export const INCOME_CATEGORIES = DEFAULT_INCOME_CATEGORIES;

export const INITIAL_TRANSACTIONS: Transaction[] = [];

export { GOOGLE_SCRIPT_URL, DIRECT_GOOGLE_SCRIPT_URL } from './utils/sheetApi';

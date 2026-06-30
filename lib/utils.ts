export const CATEGORIES = [
  { id: 'food', name: 'Food & Dining', icon: '🍔', color: '#f97316' },
  { id: 'transport', name: 'Transport', icon: '🚗', color: '#3b82f6' },
  { id: 'rent', name: 'Rent', icon: '🏠', color: '#8b5cf6' },
  { id: 'entertainment', name: 'Entertainment', icon: '🎬', color: '#ec4899' },
  { id: 'health', name: 'Health', icon: '💊', color: '#10b981' },
  { id: 'shopping', name: 'Shopping', icon: '🛍️', color: '#f59e0b' },
  { id: 'bills', name: 'Bills & Utilities', icon: '⚡', color: '#64748b' },
  { id: 'savings', name: 'Savings', icon: '🐷', color: '#06b6d4' },
  { id: 'sip', name: 'SIP / Investment', icon: '📈', color: '#84cc16' },
  { id: 'salary', name: 'Salary', icon: '💰', color: '#22c55e' },
  { id: 'other', name: 'Other', icon: '📦', color: '#94a3b8' },
];

export const ACCOUNTS = [
  { id: 'cash', name: 'Cash', icon: '💵', color: '#22c55e' },
  { id: 'card', name: 'Card', icon: '💳', color: '#3b82f6' },
  { id: 'savings', name: 'Savings', icon: '🏦', color: '#8b5cf6' },
  { id: 'upi', name: 'UPI', icon: '📱', color: '#f97316' },
];

export const getCategoryById = (id: string) =>
  CATEGORIES.find((c) => c.id === id) || CATEGORIES[CATEGORIES.length - 1];

export const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

export const getMonthYear = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

export const getMonthLabel = (monthYear: string) => {
  const [year, month] = monthYear.split('-');
  return new Date(parseInt(year), parseInt(month) - 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
};

export const navigateMonth = (monthYear: string, direction: 1 | -1) => {
  const [year, month] = monthYear.split('-').map(Number);
  const date = new Date(year, month - 1 + direction);
  return getMonthYear(date);
};
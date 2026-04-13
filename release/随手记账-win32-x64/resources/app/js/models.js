/**
 * models.js - Data models, constants, and factory functions
 * Exposed via window.Models
 */

(function () {
  // ── Category Constants ──────────────────────────────────────────────

  const EXPENSE_CATEGORIES = [
    { id: 'food', name: '餐饮', icon: '🍜', color: '#ff6b6b' },
    { id: 'transport', name: '交通', icon: '🚗', color: '#ffa94d' },
    { id: 'shopping', name: '购物', icon: '🛒', color: '#ffd43b' },
    { id: 'entertainment', name: '娱乐', icon: '🎮', color: '#69db7c' },
    { id: 'housing', name: '住房', icon: '🏠', color: '#4dabf7' },
    { id: 'medical', name: '医疗', icon: '💊', color: '#9775fa' },
    { id: 'education', name: '教育', icon: '📚', color: '#f783ac' },
    { id: 'communication', name: '通讯', icon: '📱', color: '#66d9e8' },
    { id: 'daily', name: '日用', icon: '🧴', color: '#a9e34b' },
    { id: 'other_expense', name: '其他', icon: '📦', color: '#868e96' }
  ];

  const INCOME_CATEGORIES = [
    { id: 'salary', name: '工资', icon: '💰', color: '#4caf50' },
    { id: 'bonus', name: '奖金', icon: '🎁', color: '#ff9800' },
    { id: 'investment', name: '投资', icon: '📈', color: '#2196f3' },
    { id: 'side_job', name: '兼职', icon: '💼', color: '#9c27b0' },
    { id: 'refund', name: '退款', icon: '🔄', color: '#00bcd4' },
    { id: 'gift', name: '礼金', icon: '🧧', color: '#f44336' },
    { id: 'other_income', name: '其他', icon: '💵', color: '#8bc34a' }
  ];

  const DEFAULT_ACCOUNTS = [
    { id: 'cash', name: '现金', icon: '💵', color: '#4caf50', initialBalance: 0 },
    { id: 'wechat', name: '微信', icon: '💚', color: '#07c160', initialBalance: 0 },
    { id: 'alipay', name: '支付宝', icon: '💙', color: '#1677ff', initialBalance: 0 },
    { id: 'bank', name: '银行卡', icon: '💳', color: '#f59e0b', initialBalance: 0 }
  ];

  // Build a flat lookup map: { id -> category }
  const ALL_CATEGORIES = {};
  [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES].forEach(cat => {
    ALL_CATEGORIES[cat.id] = cat;
  });

  // ── ID Generation ───────────────────────────────────────────────────

  /**
   * Generate a UUID v4-like string.
   */
  function generateId() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  // ── Factory Functions ───────────────────────────────────────────────

  /**
   * Create a new transaction with sensible defaults.
   * @param {Object} overrides - Partial transaction fields.
   * @returns {Object} Full transaction object.
   */
  function createTransaction(overrides = {}) {
    const now = new Date().toISOString();
    return {
      id: generateId(),
      type: overrides.type || 'expense',
      amount: overrides.amount || 0,
      categoryId: overrides.categoryId || '',
      accountId: overrides.accountId || '',
      note: overrides.note || '',
      tags: Array.isArray(overrides.tags) ? overrides.tags : [],
      date: overrides.date || now.slice(0, 16), // "YYYY-MM-DDTHH:mm"
      createdAt: now,
      updatedAt: now,
      ...overrides
    };
  }

  /**
   * Create a new account with defaults.
   * @param {Object} overrides - Partial account fields.
   * @returns {Object} Full account object.
   */
  function createAccount(overrides = {}) {
    return {
      id: overrides.id || generateId(),
      name: overrides.name || '新账户',
      icon: overrides.icon || '💰',
      color: overrides.color || '#868e96',
      initialBalance: overrides.initialBalance || 0,
      createdAt: overrides.createdAt || new Date().toISOString(),
      ...overrides
    };
  }

  /**
   * Create a new recurring rule with defaults.
   * @param {Object} overrides - Partial rule fields.
   * @returns {Object} Full recurring rule object.
   */
  function createRecurringRule(overrides = {}) {
    const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
    return {
      id: generateId(),
      type: overrides.type || 'expense',
      amount: overrides.amount || 0,
      categoryId: overrides.categoryId || '',
      accountId: overrides.accountId || '',
      note: overrides.note || '',
      tags: Array.isArray(overrides.tags) ? overrides.tags : [],
      frequency: overrides.frequency || 'monthly',
      startDate: overrides.startDate || today,
      endDate: overrides.endDate || null,
      nextRunDate: overrides.nextRunDate || today,
      createdAt: overrides.createdAt || new Date().toISOString(),
      ...overrides
    };
  }

  /**
   * Create a new budget with defaults.
   * @param {Object} overrides - Partial budget fields.
   * @returns {Object} Full budget object.
   */
  function createBudget(overrides = {}) {
    return {
      id: overrides.id || generateId(),
      amount: overrides.amount || 0,
      categoryId: overrides.categoryId || null,
      month: overrides.month || '',
      createdAt: overrides.createdAt || new Date().toISOString(),
      ...overrides
    };
  }

  // ── Lookup Helpers ──────────────────────────────────────────────────

  /**
   * Look up a category by its id.
   * @param {string} id - Category id.
   * @returns {Object|null} Category or null.
   */
  function getCategoryById(id) {
    return ALL_CATEGORIES[id] || null;
  }

  /**
   * Look up an account by its id (reads from store if available).
   * @param {string} id - Account id.
   * @returns {Object|null} Account or null.
   */
  function getAccountById(id) {
    // If the store module is already loaded, use it; otherwise fall back to defaults
    const store = window.Store;
    let accounts = DEFAULT_ACCOUNTS;
    if (store && typeof store.getAllAccounts === 'function') {
      accounts = store.getAllAccounts();
    }
    return accounts.find(a => a.id === id) || null;
  }

  // ── Formatting ──────────────────────────────────────────────────────

  /**
   * Format a number with thousands separators and two decimal places.
   * e.g. 1234.56 -> "1,234.56"
   */
  function formatAmount(amount) {
    if (amount == null || isNaN(amount)) return '0.00';
    return Number(amount).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  // ── Public API ──────────────────────────────────────────────────────

  window.Models = {
    EXPENSE_CATEGORIES,
    INCOME_CATEGORIES,
    DEFAULT_ACCOUNTS,
    ALL_CATEGORIES,
    generateId,
    createTransaction,
    createAccount,
    createRecurringRule,
    createBudget,
    getCategoryById,
    getAccountById,
    formatAmount
  };
})();

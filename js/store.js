/**
 * store.js - LocalStorage wrapper with CRUD operations for all entities.
 * Exposed via window.Store
 *
 * Storage keys:
 *   app_transactions  - Array<Transaction>
 *   app_accounts      - Array<Account>
 *   app_recurring     - Array<RecurringRule>
 *   app_budgets       - Array<Budget>
 *   app_settings      - Settings object
 */

(function () {

  const KEYS = {
    transactions: 'app_transactions',
    accounts: 'app_accounts',
    recurring: 'app_recurring',
    budgets: 'app_budgets',
    settings: 'app_settings'
  };

  // ── Low-level Helpers ───────────────────────────────────────────────

  /**
   * Read a value from localStorage and parse JSON.
   * @param {string} key         - localStorage key.
   * @param {*}      defaultValue - Fallback when key is missing.
   * @returns {*} Parsed value or default.
   */
  function getStore(key, defaultValue) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null || raw === undefined) return defaultValue;
      return JSON.parse(raw);
    } catch (e) {
      console.warn('[Store] Failed to parse key:', key, e);
      return defaultValue;
    }
  }

  /**
   * Stringify a value and write to localStorage.
   */
  function setStore(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      console.error('[Store] Failed to save key:', key, e);
    }
  }

  // ── Transaction CRUD ────────────────────────────────────────────────

  /**
   * Return all transactions sorted by date descending (newest first).
   */
  function getAllTransactions() {
    const txs = getStore(KEYS.transactions, []);
    return txs.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }

  /**
   * Filter transactions for a specific month.
   * @param {number} year  - e.g. 2026
   * @param {number} month - 1-based month (1-12)
   */
  function getTransactionsByMonth(year, month) {
    const prefix = `${year}-${String(month).padStart(2, '0')}`;
    return getAllTransactions().filter(tx => (tx.date || '').startsWith(prefix));
  }

  /**
   * Filter transactions within a date range (inclusive).
   * Dates should be "YYYY-MM-DD" or full ISO strings.
   */
  function getTransactionsByDateRange(startDate, endDate) {
    return getAllTransactions().filter(tx => {
      const d = (tx.date || '').slice(0, 10); // compare date portion only
      return d >= startDate && d <= endDate;
    });
  }

  /**
   * Add a transaction and update the associated account balance.
   */
  function addTransaction(tx) {
    const txs = getStore(KEYS.transactions, []);
    txs.push(tx);
    setStore(KEYS.transactions, txs);

    // Update account balance
    _adjustAccountBalance(tx.accountId, tx.type, tx.amount);
  }

  /**
   * Update an existing transaction. Recalculates balance impact.
   * @param {string} id      - Transaction id.
   * @param {Object} updates - Fields to merge.
   */
  function updateTransaction(id, updates) {
    const txs = getStore(KEYS.transactions, []);
    const idx = txs.findIndex(t => t.id === id);
    if (idx === -1) return null;

    const old = txs[idx];

    // If the account changed, reverse old account, apply to new account
    if (old.accountId !== updates.accountId) {
      _adjustAccountBalance(old.accountId, old.type, old.amount, true); // reverse
      if (updates.accountId) {
        _adjustAccountBalance(updates.accountId, updates.type || old.type, updates.amount !== undefined ? updates.amount : old.amount);
      }
    } else if (old.type !== updates.type || old.amount !== updates.amount) {
      // Same account but type or amount changed — reverse old, apply new
      _adjustAccountBalance(old.accountId, old.type, old.amount, true);
      _adjustAccountBalance(old.accountId, updates.type || old.type, updates.amount !== undefined ? updates.amount : old.amount);
    }

    // Merge updates
    txs[idx] = { ...old, ...updates, updatedAt: new Date().toISOString() };
    setStore(KEYS.transactions, txs);
    return txs[idx];
  }

  /**
   * Delete a transaction and reverse its balance impact.
   */
  function deleteTransaction(id) {
    const txs = getStore(KEYS.transactions, []);
    const idx = txs.findIndex(t => t.id === id);
    if (idx === -1) return false;

    const tx = txs[idx];
    _adjustAccountBalance(tx.accountId, tx.type, tx.amount, true); // reverse

    txs.splice(idx, 1);
    setStore(KEYS.transactions, txs);
    return true;
  }

  /**
   * Internal: adjust an account's initialBalance based on a transaction.
   * @param {string} accountId
   * @param {string} type      - 'income' or 'expense'
   * @param {number} amount
   * @param {boolean} reverse  - If true, undo the effect.
   */
  function _adjustAccountBalance(accountId, type, amount, reverse) {
    if (!accountId) return;
    const accounts = getStore(KEYS.accounts, []);
    const acc = accounts.find(a => a.id === accountId);
    if (!acc) return;

    const sign = reverse ? -1 : 1;
    if (type === 'income') {
      acc.initialBalance += amount * sign;
    } else {
      acc.initialBalance -= amount * sign;
    }

    setStore(KEYS.accounts, accounts);
  }

  // ── Account CRUD ────────────────────────────────────────────────────

  /**
   * Return all accounts.
   */
  function getAllAccounts() {
    return getStore(KEYS.accounts, []);
  }

  /**
   * Add a new account.
   */
  function addAccount(acc) {
    const accounts = getStore(KEYS.accounts, []);
    accounts.push(acc);
    setStore(KEYS.accounts, accounts);
    return acc;
  }

  /**
   * Update an existing account.
   */
  function updateAccount(id, updates) {
    const accounts = getStore(KEYS.accounts, []);
    const idx = accounts.findIndex(a => a.id === id);
    if (idx === -1) return null;

    accounts[idx] = { ...accounts[idx], ...updates };
    setStore(KEYS.accounts, accounts);
    return accounts[idx];
  }

  /**
   * Delete an account. Does NOT delete associated transactions.
   */
  function deleteAccount(id) {
    const accounts = getStore(KEYS.accounts, []);
    const idx = accounts.findIndex(a => a.id === id);
    if (idx === -1) return false;

    accounts.splice(idx, 1);
    setStore(KEYS.accounts, accounts);
    return true;
  }

  /**
   * Calculate the current balance of an account.
   * Balance = initialBalance + sum(income txs) - sum(expense txs).
   * The initialBalance stored in the account is kept in sync by
   * _adjustAccountBalance, so this simply returns it.
   * For a fresh calculation from scratch (e.g. after data import):
   */
  function getAccountBalance(id) {
    const accounts = getStore(KEYS.accounts, []);
    const acc = accounts.find(a => a.id === id);
    if (!acc) return 0;

    // Recalculate from the original initialBalance + all transactions
    // to ensure correctness even if state drifts.
    const txs = getStore(KEYS.transactions, []);
    const balance = txs.reduce((sum, tx) => {
      if (tx.accountId !== id) return sum;
      const absAmount = Math.abs(tx.amount || 0);
      if (tx.type === 'income') return sum + absAmount;
      return sum - absAmount;
    }, acc.initialBalance);

    return balance;
  }

  // ── Recurring Rule CRUD ─────────────────────────────────────────────

  /**
   * Return all recurring rules.
   */
  function getAllRecurringRules() {
    return getStore(KEYS.recurring, []);
  }

  /**
   * Add a new recurring rule.
   */
  function addRecurringRule(rule) {
    const rules = getStore(KEYS.recurring, []);
    rules.push(rule);
    setStore(KEYS.recurring, rules);
    return rule;
  }

  /**
   * Update an existing recurring rule.
   */
  function updateRecurringRule(id, updates) {
    const rules = getStore(KEYS.recurring, []);
    const idx = rules.findIndex(r => r.id === id);
    if (idx === -1) return null;

    rules[idx] = { ...rules[idx], ...updates };
    setStore(KEYS.recurring, rules);
    return rules[idx];
  }

  /**
   * Delete a recurring rule.
   */
  function deleteRecurringRule(id) {
    const rules = getStore(KEYS.recurring, []);
    const idx = rules.findIndex(r => r.id === id);
    if (idx === -1) return false;

    rules.splice(idx, 1);
    setStore(KEYS.recurring, rules);
    return true;
  }

  /**
   * Check all recurring rules and create transactions for any that are due.
   * Updates nextRunDate for processed rules.
   * @returns {Array} Newly created transactions.
   */
  function processRecurringRules() {
    const rules = getStore(KEYS.recurring, []);
    const txs = getStore(KEYS.transactions, []);
    const created = [];
    const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD

    const updatedRules = rules.map(rule => {
      // Skip if past end date
      if (rule.endDate && rule.nextRunDate > rule.endDate) return rule;
      // Skip if not yet due
      if (rule.nextRunDate > today) return rule;

      // Build a transaction from the rule
      const tx = {
        id: generateId(),
        type: rule.type,
        amount: rule.amount,
        categoryId: rule.categoryId,
        accountId: rule.accountId,
        note: rule.note,
        tags: [...(rule.tags || [])],
        date: rule.nextRunDate + 'T12:00',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      txs.push(tx);
      created.push(tx);

      // Advance nextRunDate based on frequency
      const next = _advanceDate(rule.nextRunDate, rule.frequency);
      return { ...rule, nextRunDate: next };
    });

    setStore(KEYS.transactions, txs);
    setStore(KEYS.recurring, updatedRules);

    // Also adjust account balances for newly created transactions
    created.forEach(tx => {
      _adjustAccountBalance(tx.accountId, tx.type, tx.amount);
    });

    return created;
  }

  /**
   * Advance a date string by the given frequency.
   */
  function _advanceDate(dateStr, frequency) {
    const d = new Date(dateStr + 'T00:00:00');
    switch (frequency) {
      case 'daily':
        d.setDate(d.getDate() + 1);
        break;
      case 'weekly':
        d.setDate(d.getDate() + 7);
        break;
      case 'monthly':
        d.setMonth(d.getMonth() + 1);
        break;
      case 'yearly':
        d.setFullYear(d.getFullYear() + 1);
        break;
    }
    return d.toISOString().slice(0, 10);
  }

  // ── Budget CRUD ─────────────────────────────────────────────────────

  /**
   * Return all budgets.
   */
  function getAllBudgets() {
    return getStore(KEYS.budgets, []);
  }

  /**
   * Upsert a budget (create or update by id).
   */
  function setBudget(budget) {
    const budgets = getStore(KEYS.budgets, []);
    const idx = budgets.findIndex(b => b.id === budget.id);
    if (idx === -1) {
      budgets.push(budget);
    } else {
      budgets[idx] = { ...budgets[idx], ...budget };
    }
    setStore(KEYS.budgets, budgets);
    return budget;
  }

  /**
   * Delete a budget by id.
   */
  function deleteBudget(id) {
    const budgets = getStore(KEYS.budgets, []);
    const idx = budgets.findIndex(b => b.id === id);
    if (idx === -1) return false;

    budgets.splice(idx, 1);
    setStore(KEYS.budgets, budgets);
    return true;
  }

  /**
   * Get budgets for a specific month (YYYY-MM).
   */
  function getBudgetForMonth(month) {
    return getAllBudgets().filter(b => b.month === month);
  }

  // ── Settings ────────────────────────────────────────────────────────

  /**
   * Return current settings with defaults.
   */
  function getSettings() {
    return getStore(KEYS.settings, {
      theme: 'light',
      currency: '¥'
    });
  }

  /**
   * Save settings (merges with defaults).
   */
  function saveSettings(settings) {
    const current = getSettings();
    setStore(KEYS.settings, { ...current, ...settings });
  }

  // ── Data Management ─────────────────────────────────────────────────

  /**
   * Remove all app data from localStorage.
   */
  function clearAllData() {
    Object.values(KEYS).forEach(key => {
      localStorage.removeItem(key);
    });
  }

  // ── Internal ID Generator (duplicates Models for self-containment) ──
  function generateId() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  // ── Public API ──────────────────────────────────────────────────────

  window.Store = {
    // Low-level
    getStore,
    setStore,

    // Transactions
    getAllTransactions,
    getTransactionsByMonth,
    getTransactionsByDateRange,
    addTransaction,
    updateTransaction,
    deleteTransaction,

    // Accounts
    getAllAccounts,
    addAccount,
    updateAccount,
    deleteAccount,
    getAccountBalance,

    // Recurring
    getAllRecurringRules,
    addRecurringRule,
    updateRecurringRule,
    deleteRecurringRule,
    processRecurringRules,

    // Budgets
    getAllBudgets,
    setBudget,
    deleteBudget,
    getBudgetForMonth,

    // Settings
    getSettings,
    saveSettings,

    // Data management
    clearAllData
  };
})();

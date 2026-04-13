/**
 * utils.js - Utility functions for formatting, date manipulation, search, export
 * Exposed via window.Utils
 */

(function () {

  // ── Date Formatting ─────────────────────────────────────────────────

  /**
   * Pad a number with leading zero if < 10.
   */
  function pad(n) {
    return n < 10 ? '0' + n : '' + n;
  }

  /**
   * Format a date string with a given pattern.
   * Supported tokens: YYYY, MM, DD, YY, M, D
   * @param {string} dateStr - ISO date string.
   * @param {string} format  - Pattern, default "YYYY-MM-DD".
   * @returns {string} Formatted date.
   */
  function formatDate(dateStr, format) {
    if (!dateStr) return '';
    format = format || 'YYYY-MM-DD';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;

    return format
      .replace(/YYYY/g, '' + d.getFullYear())
      .replace(/YY/g, String(d.getFullYear()).slice(-2))
      .replace(/MM/g, pad(d.getMonth() + 1))
      .replace(/DD/g, pad(d.getDate()))
      .replace(/M/g, d.getMonth() + 1)
      .replace(/D/g, d.getDate());
  }

  /**
   * Format a date string as "YYYY-MM-DD HH:mm".
   */
  function formatDateTime(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  /**
   * Format a number with currency symbol.
   * e.g. 1234.56 -> "¥1,234.56"
   */
  function formatMoney(amount, symbol) {
    if (symbol === undefined) {
      symbol = (window.Store && typeof window.Store.getSettings === 'function')
        ? window.Store.getSettings().currency
        : '¥';
    }
    const formatted = (amount || 0).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return `${symbol}${formatted}`;
  }

  // ── Date Helpers ────────────────────────────────────────────────────

  /**
   * Extract "YYYY-MM" from a date string.
   */
  function getMonthKey(dateStr) {
    if (!dateStr) return '';
    return dateStr.slice(0, 7); // "YYYY-MM-DDTHH:mm" or "YYYY-MM-DD"
  }

  /**
   * Today as "YYYY-MM-DD".
   */
  function getToday() {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  /**
   * Current month as "YYYY-MM".
   */
  function getCurrentMonth() {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  }

  /**
   * Return the number of days in a given month.
   * @param {number} year
   * @param {number} month - 1-based month (1 = January).
   */
  function getDaysInMonth(year, month) {
    return new Date(year, month, 0).getDate();
  }

  /**
   * Add (or subtract) months to a date string.
   * @param {string} dateStr - "YYYY-MM" or "YYYY-MM-DD".
   * @param {number} count   - Number of months to add (negative to subtract).
   * @returns {string} Result in same granularity as input.
   */
  function addMonths(dateStr, count) {
    if (!dateStr) return '';
    const hasDay = dateStr.length > 7;
    const parts = dateStr.split('-');
    let y = parseInt(parts[0], 10);
    let m = parseInt(parts[1], 10) - 1; // 0-based
    let d = hasDay ? parseInt(parts[2], 10) : 1;

    m += count;
    const newDate = new Date(y, m, d);

    if (hasDay) {
      return `${newDate.getFullYear()}-${pad(newDate.getMonth() + 1)}-${pad(newDate.getDate())}`;
    }
    return `${newDate.getFullYear()}-${pad(newDate.getMonth() + 1)}`;
  }

  // ── Search ──────────────────────────────────────────────────────────

  /**
   * Search transactions by keyword matching note, tags, or category name.
   * @param {Array} transactions - Array of transaction objects.
   * @param {string} query       - Search keyword.
   * @returns {Array} Filtered transactions.
   */
  function searchTransactions(transactions, query) {
    if (!query || !query.trim()) return transactions || [];
    const q = query.trim().toLowerCase();
    const Models = window.Models;

    return (transactions || []).filter(tx => {
      if (tx.note && tx.note.toLowerCase().includes(q)) return true;
      if (Array.isArray(tx.tags) && tx.tags.some(t => t.toLowerCase().includes(q))) return true;
      const cat = Models ? Models.getCategoryById(tx.categoryId) : null;
      if (cat && cat.name.toLowerCase().includes(q)) return true;
      return false;
    });
  }

  // ── CSV Export ──────────────────────────────────────────────────────

  /**
   * Export transactions to a CSV file and trigger download.
   * Columns: 日期, 类型, 金额, 分类, 账户, 备注, 标签
   */
  function exportToCSV(transactions, filename) {
    if (!transactions || transactions.length === 0) return;

    const Models = window.Models;
    const header = ['日期', '类型', '金额', '分类', '账户', '备注', '标签'];

    const rows = transactions.map(tx => {
      const cat = Models ? Models.getCategoryById(tx.categoryId) : null;
      const acc = Models ? Models.getAccountById(tx.accountId) : null;
      return [
        tx.date || '',
        tx.type === 'income' ? '收入' : '支出',
        tx.amount || 0,
        cat ? cat.name : tx.categoryId || '',
        acc ? acc.name : tx.accountId || '',
        (tx.note || '').replace(/"/g, '""'),
        Array.isArray(tx.tags) ? tx.tags.join(';') : ''
      ].map(cell => `"${cell}"`).join(',');
    });

    const csvContent = '\uFEFF' + [header.join(','), ...rows].join('\n'); // BOM for Excel
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = filename || ('transactions_' + getToday() + '.csv');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // ── Debounce / Throttle ─────────────────────────────────────────────

  /**
   * Debounce: delay invoking fn until after `delay` ms have elapsed since
   * the last time the debounced function was invoked.
   */
  function debounce(fn, delay) {
    let timer = null;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  /**
   * Throttle: ensure fn is invoked at most once per `delay` ms.
   */
  function throttle(fn, delay) {
    let last = 0;
    let timer = null;
    return function (...args) {
      const now = Date.now();
      const remaining = delay - (now - last);
      if (remaining <= 0) {
        last = now;
        fn.apply(this, args);
      } else if (!timer) {
        timer = setTimeout(() => {
          last = Date.now();
          timer = null;
          fn.apply(this, args);
        }, remaining);
      }
    };
  }

  // ── Public API ──────────────────────────────────────────────────────

  window.Utils = {
    formatDate,
    formatDateTime,
    formatMoney,
    getMonthKey,
    getToday,
    getCurrentMonth,
    getDaysInMonth,
    addMonths,
    searchTransactions,
    exportToCSV,
    debounce,
    throttle
  };
})();

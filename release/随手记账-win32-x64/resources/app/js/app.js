/**
 * Application entry point for the bookkeeping app.
 * Orchestrates initialization of all modules.
 */
(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', () => {
    initApp();
  });

  async function initApp() {
    try {
      // 1. Initialize Chart.js global defaults
      if (window.Charts && typeof window.Charts.applyGlobalDefaults === 'function') {
        window.Charts.applyGlobalDefaults();
      }

      // 2. Load settings and apply theme
      loadSettings();

      // 3. Process recurring rules (create pending transactions)
      processRecurringRules();

      // 4. Initialize default accounts if none exist
      ensureDefaultAccounts();

      // 5. Set up UI event listeners and render default page
      if (window.UI && typeof window.UI.init === 'function') {
        window.UI.init();
      }

      console.log('[App] 账本应用初始化完成');

    } catch (err) {
      console.error('[App] 初始化失败:', err);
      // Still try to show something
      if (window.UI && typeof window.UI.showToast === 'function') {
        window.UI.showToast('应用初始化失败，请刷新页面', 'error');
      }
    }
  }

  function loadSettings() {
    try {
      if (window.Store && typeof window.Store.getSettings === 'function') {
        const settings = window.Store.getSettings();
        if (settings && settings.theme) {
          document.documentElement.setAttribute('data-theme', settings.theme);
        }
      }
    } catch (err) {
      console.warn('[App] Failed to load settings:', err);
    }
  }

  function processRecurringRules() {
    try {
      if (window.Store && typeof window.Store.processRecurringRules === 'function') {
        window.Store.processRecurringRules();
      }
    } catch (err) {
      console.warn('[App] Failed to process recurring rules:', err);
    }
  }

  function ensureDefaultAccounts() {
    try {
      if (!window.Store || !window.Models) return;

      const existing = window.Store.getAllAccounts();
      if (existing.length > 0) return;

      // Create default accounts
      const defaults = window.Models.DEFAULT_ACCOUNTS || [
        { name: '现金', icon: '💵', type: 'cash', balance: 0 },
        { name: '微信', icon: '💚', type: 'digital', balance: 0 },
        { name: '支付宝', icon: '🔵', type: 'digital', balance: 0 },
        { name: '银行卡', icon: '💳', type: 'bank', balance: 0 },
      ];

      defaults.forEach(acc => {
        const newAcc = window.Models.createAccount(acc);
        window.Store.addAccount(newAcc);
      });

      console.log('[App] 已创建默认账户');

    } catch (err) {
      console.warn('[App] Failed to create default accounts:', err);
    }
  }

})();

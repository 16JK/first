/**
 * UI rendering and interaction for the bookkeeping app.
 * Exposed on window.UI.
 */
(function () {
  'use strict';

  // ========================
  // State
  // ========================
  let currentTheme = 'light';
  let currentPage = 'home';
  let selectedCategory = null;
  let selectedTransactionType = 'expense'; // 'income' | 'expense'
  let selectedDate = null;
  let statsMonth = null; // defaults to current month on init
  let longPressTimer = null;

  // ========================
  // Helpers
  // ========================
  function $(sel, ctx = document) {
    return ctx.querySelector(sel);
  }

  function $$(sel, ctx = document) {
    return Array.from(ctx.querySelectorAll(sel));
  }

  function el(tag, attrs = {}, children = []) {
    const element = document.createElement(tag);
    for (const [key, val] of Object.entries(attrs)) {
      if (key === 'className') {
        element.className = val;
      } else if (key === 'textContent') {
        element.textContent = val;
      } else if (key === 'innerHTML') {
        element.innerHTML = val;
      } else if (key === 'dataset') {
        for (const [dk, dv] of Object.entries(val)) {
          element.dataset[dk] = dv;
        }
      } else if (key.startsWith('on')) {
        element.addEventListener(key.slice(2).toLowerCase(), val);
      } else if (typeof val === 'boolean') {
        if (val) element.setAttribute(key, '');
      } else if (val != null) {
        element.setAttribute(key, val);
      }
    }
    for (const child of children) {
      if (typeof child === 'string') {
        element.appendChild(document.createTextNode(child));
      } else if (child instanceof Node) {
        element.appendChild(child);
      }
    }
    return element;
  }

  function showToast(message, type = 'info') {
    let toastContainer = $('#toast-container');
    if (!toastContainer) {
      toastContainer = el('div', { id: 'toast-container', className: 'toast-container' });
      document.body.appendChild(toastContainer);
    }

    const toast = el('div', {
      className: `toast toast-${type}`,
      textContent: message,
    });
    toastContainer.appendChild(toast);

    // Trigger animation
    requestAnimationFrame(() => {
      toast.classList.add('toast-show');
    });

    setTimeout(() => {
      toast.classList.remove('toast-show');
      toast.classList.add('toast-hide');
      setTimeout(() => toast.remove(), 300);
    }, 2000);
  }

  // ========================
  // Page switching
  // ========================
  function switchPage(pageId) {
    // Hide all pages
    $$('.page').forEach(p => p.classList.remove('page-active'));

    // Show target page
    const target = $(`#page-${pageId}`);
    if (target) {
      target.classList.add('page-active');
    }

    // Update nav active state
    $$('.nav-tab').forEach(tab => {
      tab.classList.toggle('nav-tab-active', tab.dataset.page === pageId);
    });

    currentPage = pageId;

    // Re-render the page
    const renderers = {
      home: renderHomePage,
      bills: renderBillsPage,
      add: renderAddPage,
      stats: renderStatsPage,
      mine: renderMinePage,
    };
    if (renderers[pageId]) {
      renderers[pageId]();
    }
  }

  // ========================
  // Modal helpers
  // ========================
  function showModal(modalId) {
    const modal = $(`#${modalId}`);
    if (modal) {
      modal.classList.add('modal-show');
      modal.style.display = 'flex';
      requestAnimationFrame(() => {
        modal.classList.add('modal-visible');
      });
    }
  }

  function hideModal(modalId) {
    const modal = $(`#${modalId}`);
    if (modal) {
      modal.classList.remove('modal-visible');
      setTimeout(() => {
        modal.classList.remove('modal-show');
        modal.style.display = 'none';
      }, 250);
    }
  }

  // ========================
  // Empty state
  // ========================
  function emptyState(icon, text) {
    return el('div', { className: 'empty-state' }, [
      el('div', { className: 'empty-state-icon', textContent: icon }),
      el('p', { className: 'empty-state-text', textContent: text }),
    ]);
  }

  // ========================
  // Render: Home Page
  // ========================
  function renderHomePage() {
    try {
      const monthStr = window.Utils ? window.Utils.getCurrentMonth() : new Date().toISOString().slice(0, 7);
      const [year, month] = monthStr.split('-').map(Number);
      const transactions = window.Store ? window.Store.getTransactionsByMonth(year, month) : [];

      const totalIncome = transactions.filter(t => t.type === 'income').reduce((s, t) => s + Math.abs(t.amount), 0);
      const totalExpense = transactions.filter(t => t.type === 'expense').reduce((s, t) => s + Math.abs(t.amount), 0);
      const balance = totalIncome - totalExpense;

      // Update summary cards
      const summaryEl = $('#home-summary');
      if (summaryEl) {
        summaryEl.innerHTML = '';
        const incomeCard = el('div', { className: 'summary-card' }, [
          el('span', { className: 'summary-label', textContent: '本月收入' }),
          el('span', { className: 'summary-value income', textContent: window.Utils ? window.Utils.formatMoney(totalIncome) : `¥${totalIncome.toFixed(2)}` }),
        ]);
        const expenseCard = el('div', { className: 'summary-card' }, [
          el('span', { className: 'summary-label', textContent: '本月支出' }),
          el('span', { className: 'summary-value expense', textContent: window.Utils ? window.Utils.formatMoney(totalExpense) : `¥${totalExpense.toFixed(2)}` }),
        ]);
        const balanceCard = el('div', { className: 'summary-card' }, [
          el('span', { className: 'summary-label', textContent: '结余' }),
          el('span', { className: 'summary-value balance', textContent: window.Utils ? window.Utils.formatMoney(balance) : `¥${balance.toFixed(2)}` }),
        ]);
        summaryEl.appendChild(incomeCard);
        summaryEl.appendChild(expenseCard);
        summaryEl.appendChild(balanceCard);
      }

      // Budget progress
      const budgetSection = $('#home-budget');
      if (budgetSection) {
        budgetSection.innerHTML = '';
        if (window.Store) {
          const monthKey = `${year}-${String(month).padStart(2, '0')}`;
          const budgets = window.Store.getBudgetForMonth(monthKey);
          const budget = budgets && budgets.length > 0 ? budgets[0] : null;
          if (budget) {
            const progress = Math.min((totalExpense / budget.amount) * 100, 100);
            const remaining = budget.amount - totalExpense;

            budgetSection.innerHTML = '';
            const header = el('div', { className: 'budget-header' }, [
              el('span', { className: 'budget-label', textContent: `月度预算` }),
              el('span', { className: 'budget-amount', textContent: window.Utils ? window.Utils.formatMoney(totalExpense) + ' / ' + window.Utils.formatMoney(budget.amount) : `¥${totalExpense.toFixed(2)} / ¥${budget.amount.toFixed(2)}` }),
            ]);
            const bar = el('div', { className: 'budget-bar' }, [
              el('div', {
                className: 'budget-progress',
                dataset: { width: progress.toFixed(0) },
                style: `width: ${progress}%`,
              }),
            ]);
            const remainingText = el('div', {
              className: 'budget-remaining',
              textContent: remaining >= 0 ? `剩余 ${window.Utils ? window.Utils.formatMoney(remaining) : '¥' + remaining.toFixed(2)}` : `已超支 ${window.Utils ? window.Utils.formatMoney(Math.abs(remaining)) : '¥' + Math.abs(remaining).toFixed(2)}`,
            });

            budgetSection.appendChild(header);
            budgetSection.appendChild(bar);
            budgetSection.appendChild(remainingText);
          } else {
            budgetSection.innerHTML = '';
            const link = el('a', {
              className: 'budget-set-link',
              href: 'javascript:;',
              onClick: () => {
                renderBudgetModal();
                showModal('budget-modal');
              },
              textContent: '+ 设置本月预算',
            });
            budgetSection.appendChild(link);
          }
        }
      }

      // 7-day trend chart
      renderSevenDayChart(transactions);

      // Today's transactions
      renderTodayTransactions(transactions);

    } catch (err) {
      console.error('[UI] Error rendering home page:', err);
      showToast('加载首页失败', 'error');
    }
  }

  function renderSevenDayChart(transactions) {
    const canvasId = 'home-trend-chart';
    const canvas = $(`#${canvasId}`);
    if (!canvas) return;

    try {
      const days = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        days.push({
          label: `${d.getMonth() + 1}/${d.getDate()}`,
          dateStr: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
        });
      }

      const data = days.map(day => {
        const dayTx = transactions.filter(t => (t.date || '').slice(0, 10) === day.dateStr);
        const total = dayTx.filter(t => t.type === 'expense').reduce((s, t) => s + Math.abs(t.amount), 0);
        return { label: day.label, value: total };
      });

      if (window.Charts) {
        window.Charts.initBarChart(canvasId, data, { barColor: '#5B8DEF' });
      }
    } catch (err) {
      console.error('[UI] Error rendering 7-day chart:', err);
    }
  }

  function renderTodayTransactions(transactions) {
    const container = $('#home-today-tx');
    if (!container) return;

    try {
      const today = window.Utils ? window.Utils.getToday() : new Date().toISOString().split('T')[0];
      const todayTx = transactions.filter(t => (t.date || '').slice(0, 10) === today);

      container.innerHTML = '';

      if (todayTx.length === 0) {
        container.appendChild(emptyState('📋', '今日暂无记录'));
        return;
      }

      todayTx.sort((a, b) => (b.createdAt || b.id).localeCompare(a.createdAt || a.id));

      const list = el('div', { className: 'transaction-list' });
      todayTx.forEach(tx => {
        list.appendChild(createTransactionItem(tx, false));
      });
      container.appendChild(list);

    } catch (err) {
      console.error('[UI] Error rendering today transactions:', err);
    }
  }

  // ========================
  // Transaction item builder
  // ========================
  function createTransactionItem(tx, showActions = true) {
    const cat = window.Models ? window.Models.getCategoryById(tx.categoryId) : null;
    const icon = cat ? (cat.icon || '📝') : '📝';
    const name = cat ? cat.name : '未分类';
    const isIncome = tx.type === 'income';
    const amountClass = isIncome ? 'income' : 'expense';
    const amountPrefix = isIncome ? '+' : '-';
    const amountStr = window.Utils ? window.Utils.formatMoney(Math.abs(tx.amount)) : `¥${Math.abs(tx.amount).toFixed(2)}`;

    const note = tx.note ? (tx.note.length > 20 ? tx.note.slice(0, 20) + '...' : tx.note) : '';

    const item = el('div', {
      className: 'transaction-item',
      dataset: { id: tx.id },
    });

    const left = el('div', { className: 'tx-left' }, [
      el('div', { className: 'tx-icon', textContent: icon }),
      el('div', { className: 'tx-info' }, [
        el('div', { className: 'tx-name', textContent: name }),
        ...(note ? [el('div', { className: 'tx-note', textContent: note })] : []),
      ]),
    ]);

    const right = el('div', { className: 'tx-right' }, [
      el('div', { className: `tx-amount ${amountClass}`, textContent: `${amountPrefix}${amountStr}` }),
      el('div', { className: 'tx-date', textContent: tx.date || '' }),
    ]);

    item.appendChild(left);
    item.appendChild(right);

    if (showActions) {
      item.addEventListener('click', () => {
        renderEditTransactionModal(tx);
        showModal('edit-tx-modal');
      });
    }

    // Long press for delete
    item.addEventListener('touchstart', (e) => {
      longPressTimer = setTimeout(() => {
        if (confirm('确定删除此记录？')) {
          try {
            if (window.Store) {
              window.Store.deleteTransaction(tx.id);
              showToast('已删除', 'success');
              item.style.opacity = '0';
              item.style.transform = 'translateX(-100%)';
              item.style.transition = 'all 0.3s ease';
              setTimeout(() => {
                item.remove();
                // Re-render current page
                if (currentPage) switchPage(currentPage);
              }, 300);
            }
          } catch (err) {
            console.error('[UI] Error deleting transaction:', err);
            showToast('删除失败', 'error');
          }
        }
      }, 800);
    }, { passive: true });

    item.addEventListener('touchend', () => clearTimeout(longPressTimer));
    item.addEventListener('touchmove', () => clearTimeout(longPressTimer));

    return item;
  }

  // ========================
  // Render: Bills Page
  // ========================
  function renderBillsPage() {
    const container = $('#bills-list');
    if (!container) return;

    try {
      const allTx = window.Store ? window.Store.getAllTransactions() : [];

      container.innerHTML = '';

      if (allTx.length === 0) {
        container.appendChild(emptyState('📄', '暂无账单记录'));
        return;
      }

      // Group by month
      const groups = {};
      allTx.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      allTx.forEach(tx => {
        const monthKey = (tx.date || '').slice(0, 7);
        if (!groups[monthKey]) groups[monthKey] = [];
        groups[monthKey].push(tx);
      });

      for (const [month, txs] of Object.entries(groups)) {
        const totalExpense = txs.filter(t => t.type === 'expense').reduce((s, t) => s + Math.abs(t.amount), 0);
        const totalIncome = txs.filter(t => t.type === 'income').reduce((s, t) => s + Math.abs(t.amount), 0);

        const header = el('div', { className: 'month-header' }, [
          el('span', { className: 'month-label', textContent: month }),
          el('span', {
            className: 'month-summary',
            textContent: `支出 ${window.Utils ? window.Utils.formatMoney(totalExpense) : '¥' + totalExpense.toFixed(2)}`,
          }),
        ]);
        container.appendChild(header);

        const list = el('div', { className: 'transaction-list' });
        txs.forEach(tx => {
          list.appendChild(createTransactionItem(tx, true));
        });
        container.appendChild(list);
      }

    } catch (err) {
      console.error('[UI] Error rendering bills page:', err);
      showToast('加载账单失败', 'error');
    }
  }

  // ========================
  // Render: Add Page
  // ========================
  function renderAddPage() {
    selectedTransactionType = 'expense';
    selectedCategory = null;
    selectedDate = window.Utils ? window.Utils.getToday() : new Date().toISOString().split('T')[0];

    try {
      // Type toggle
      const typeToggle = $('#add-type-toggle');
      if (typeToggle) {
        typeToggle.innerHTML = '';
        const expenseBtn = el('button', {
          className: `type-btn ${selectedTransactionType === 'expense' ? 'type-btn-active' : ''}`,
          dataset: { type: 'expense' },
          textContent: '支出',
          onClick: () => switchTransactionType('expense'),
        });
        const incomeBtn = el('button', {
          className: `type-btn ${selectedTransactionType === 'income' ? 'type-btn-active' : ''}`,
          dataset: { type: 'income' },
          textContent: '收入',
          onClick: () => switchTransactionType('income'),
        });
        typeToggle.appendChild(expenseBtn);
        typeToggle.appendChild(incomeBtn);
      }

      // Amount display
      updateAmountDisplay('0');

      // Category grid
      renderCategoryGrid();

      // Date input
      const dateInput = $('#add-date');
      if (dateInput) {
        dateInput.value = selectedDate;
      }

      // Account selector
      renderAccountSelector();

      // Note input
      const noteInput = $('#add-note');
      if (noteInput) {
        noteInput.value = '';
      }

      // Submit button
      const submitBtn = $('#add-submit');
      if (submitBtn) {
        submitBtn.textContent = '保存';
      }

    } catch (err) {
      console.error('[UI] Error rendering add page:', err);
      showToast('加载页面失败', 'error');
    }
  }

  function switchTransactionType(type) {
    selectedTransactionType = type;
    selectedCategory = null;

    // Update toggle buttons
    $$('.type-btn').forEach(btn => {
      btn.classList.toggle('type-btn-active', btn.dataset.type === type);
    });

    renderCategoryGrid();
  }

  function renderCategoryGrid() {
    const container = $('#add-category-grid');
    if (!container) return;

    const categories = window.Models
      ? (selectedTransactionType === 'expense'
        ? window.Models.EXPENSE_CATEGORIES
        : window.Models.INCOME_CATEGORIES)
      : [];

    container.innerHTML = '';

    categories.forEach(cat => {
      const isSelected = selectedCategory && selectedCategory.id === cat.id;
      const item = el('div', {
        className: `category-item ${isSelected ? 'category-item-selected' : ''}`,
        dataset: { id: cat.id },
      }, [
        el('span', { className: 'category-icon', textContent: cat.icon || '📝' }),
        el('span', { className: 'category-name', textContent: cat.name }),
      ]);

      item.addEventListener('click', () => {
        selectedCategory = cat;
        $$('.category-item').forEach(i => i.classList.remove('category-item-selected'));
        item.classList.add('category-item-selected');
      });

      container.appendChild(item);
    });
  }

  function updateAmountDisplay(value) {
    const display = $('#add-amount-display');
    if (display) {
      display.textContent = window.Utils ? window.Utils.formatMoney(parseFloat(value) || 0) : `¥${(parseFloat(value) || 0).toFixed(2)}`;
    }
    // Also update the hidden input
    const input = $('#add-amount-input');
    if (input) {
      input.value = value || '0';
    }
  }

  function renderAccountSelector() {
    const container = $('#add-account-selector');
    if (!container) return;

    const accounts = window.Store ? window.Store.getAllAccounts() : [];

    container.innerHTML = '';

    if (accounts.length === 0) {
      container.appendChild(el('div', { className: 'account-option', textContent: '暂无账户' }));
      return;
    }

    accounts.forEach(acc => {
      const option = el('div', {
        className: 'account-option',
        dataset: { id: acc.id },
      }, [
        el('span', { className: 'account-option-name', textContent: acc.icon ? `${acc.icon} ${acc.name}` : acc.name }),
        el('span', {
          className: 'account-option-balance',
          textContent: window.Utils ? window.Utils.formatMoney(window.Store ? window.Store.getAccountBalance(acc.id) : 0) : '¥0.00',
        }),
      ]);

      option.addEventListener('click', () => {
        $$('.account-option').forEach(o => o.classList.remove('account-option-selected'));
        option.classList.add('account-option-selected');
        option.dataset.selected = 'true';
      });

      container.appendChild(option);
    });
  }

  // ========================
  // Render: Stats Page
  // ========================
  function renderStatsPage() {
    if (!statsMonth) {
      const now = new Date();
      statsMonth = { year: now.getFullYear(), month: now.getMonth() + 1 };
    }

    try {
      // Month label
      const monthLabel = $('#stats-month-label');
      if (monthLabel) {
        monthLabel.textContent = `${statsMonth.year}年${statsMonth.month}月`;
      }

      // Render chart area
      renderStatsChart();

      // Category ranking
      renderCategoryRanking();

    } catch (err) {
      console.error('[UI] Error rendering stats page:', err);
      showToast('加载统计失败', 'error');
    }
  }

  function renderStatsChart() {
    if (!window.Store || !window.Charts) return;

    const chartType = getCurrentChartType();

    try {
      if (chartType === 'pie') {
        renderPieStats();
      } else if (chartType === 'bar') {
        renderBarStats();
      } else {
        renderTrendStats();
      }
    } catch (err) {
      console.error('[UI] Error rendering stats chart:', err);
    }
  }

  function renderPieStats() {
    const txs = window.Store.getTransactionsByMonth(statsMonth.year, statsMonth.month);
    const expenseTxs = txs.filter(t => t.type === 'expense');

    if (expenseTxs.length === 0) {
      window.Charts.destroyChart('stats-chart');
      const canvas = $('#stats-chart');
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
      return;
    }

    // Group by category
    const catTotals = {};
    expenseTxs.forEach(tx => {
      if (!catTotals[tx.categoryId]) catTotals[tx.categoryId] = 0;
      catTotals[tx.categoryId] += Math.abs(tx.amount);
    });

    const colors = ['#F44336', '#E91E63', '#9C27B0', '#673AB7', '#3F51B5', '#2196F3', '#00BCD4', '#009688', '#4CAF50', '#8BC34A', '#CDDC39', '#FFC107', '#FF9800', '#FF5722', '#795548'];

    const data = Object.entries(catTotals)
      .sort((a, b) => b[1] - a[1])
      .map(([catId, value], i) => {
        const cat = window.Models ? window.Models.getCategoryById(catId) : null;
        return {
          label: cat ? cat.name : '其他',
          value,
          color: colors[i % colors.length],
        };
      });

    window.Charts.initPieChart('stats-chart', data);
  }

  function renderBarStats() {
    const txs = window.Store.getTransactionsByMonth(statsMonth.year, statsMonth.month);
    const expenseTxs = txs.filter(t => t.type === 'expense');

    if (expenseTxs.length === 0) {
      window.Charts.destroyChart('stats-chart');
      const canvas = $('#stats-chart');
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
      return;
    }

    // Group by day
    const dayTotals = {};
    const daysInMonth = new Date(statsMonth.year, statsMonth.month, 0).getDate();

    for (let d = 1; d <= daysInMonth; d++) {
      const dayStr = `${statsMonth.year}-${String(statsMonth.month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      dayTotals[d] = 0;
    }

    expenseTxs.forEach(tx => {
      const day = parseInt((tx.date || '').slice(8, 10));
      if (day && dayTotals.hasOwnProperty(day)) {
        dayTotals[day] += Math.abs(tx.amount);
      }
    });

    const data = Object.entries(dayTotals)
      .filter(([, v]) => v > 0)
      .map(([day, value]) => ({
        label: `${day}日`,
        value,
      }));

    window.Charts.initBarChart('stats-chart', data, { barColor: '#5B8DEF' });
  }

  function renderTrendStats() {
    const months = [];
    for (let i = 5; i >= 0; i--) {
      let m = statsMonth.month - i;
      let y = statsMonth.year;
      while (m <= 0) { m += 12; y--; }
      months.push({ year: y, month: m, label: `${y}/${m}` });
    }

    const income = [];
    const expense = [];

    months.forEach(({ year, month, label }) => {
      const txs = window.Store.getTransactionsByMonth(year, month);
      income.push({
        label,
        value: txs.filter(t => t.type === 'income').reduce((s, t) => s + Math.abs(t.amount), 0),
      });
      expense.push({
        label,
        value: txs.filter(t => t.type === 'expense').reduce((s, t) => s + Math.abs(t.amount), 0),
      });
    });

    window.Charts.initLineChart('stats-chart', { income, expense });
  }

  function renderCategoryRanking() {
    const container = $('#stats-ranking');
    if (!container) return;

    try {
      const txs = window.Store.getTransactionsByMonth(statsMonth.year, statsMonth.month);
      const expenseTxs = txs.filter(t => t.type === 'expense');

      if (expenseTxs.length === 0) {
        container.innerHTML = '';
        container.appendChild(emptyState('🏆', '暂无排行数据'));
        return;
      }

      const catTotals = {};
      const catCounts = {};
      expenseTxs.forEach(tx => {
        if (!catTotals[tx.categoryId]) {
          catTotals[tx.categoryId] = 0;
          catCounts[tx.categoryId] = 0;
        }
        catTotals[tx.categoryId] += Math.abs(tx.amount);
        catCounts[tx.categoryId]++;
      });

      const totalExpense = Object.values(catTotals).reduce((s, v) => s + v, 0);

      const ranking = Object.entries(catTotals)
        .sort((a, b) => b[1] - a[1]);

      container.innerHTML = '';

      ranking.forEach(([catId, amount], index) => {
        const cat = window.Models ? window.Models.getCategoryById(catId) : null;
        const pct = totalExpense > 0 ? ((amount / totalExpense) * 100).toFixed(1) : 0;
        const count = catCounts[catId];

        const item = el('div', { className: 'ranking-item' }, [
          el('span', { className: 'ranking-index', textContent: `${index + 1}` }),
          el('span', { className: 'ranking-icon', textContent: cat ? (cat.icon || '📝') : '📝' }),
          el('div', { className: 'ranking-info' }, [
            el('span', { className: 'ranking-name', textContent: cat ? cat.name : '其他' }),
            el('span', { className: 'ranking-count', textContent: `${count}笔` }),
          ]),
          el('div', { className: 'ranking-right' }, [
            el('span', { className: 'ranking-amount', textContent: window.Utils ? window.Utils.formatMoney(amount) : '¥' + amount.toFixed(2) }),
            el('span', { className: 'ranking-pct', textContent: `${pct}%` }),
          ]),
        ]);

        container.appendChild(item);
      });

    } catch (err) {
      console.error('[UI] Error rendering category ranking:', err);
    }
  }

  function getCurrentChartType() {
    return localStorage.getItem('stats_chart_type') || 'pie';
  }

  // ========================
  // Render: Mine Page
  // ========================
  function renderMinePage() {
    try {
      // Theme checkbox
      const checkbox = $('#theme-toggle-checkbox');
      if (checkbox) {
        checkbox.checked = currentTheme === 'dark';
      }

      // Accounts list
      renderMineAccounts();

      // Days count
      const daysEl = $('#days-count');
      if (daysEl) {
        try {
          const allTx = window.Store ? window.Store.getAllTransactions() : [];
          const uniqueDays = new Set(allTx.map(t => (t.date || '').slice(0, 10)).filter(Boolean));
          daysEl.textContent = uniqueDays.size;
        } catch (e) { /* ignore */ }
      }

    } catch (err) {
      console.error('[UI] Error rendering mine page:', err);
      showToast('加载设置失败', 'error');
    }
  }

  function renderMineAccounts() {
    const container = $('#mine-accounts-list');
    if (!container) return;

    try {
      const accounts = window.Store ? window.Store.getAllAccounts() : [];

      container.innerHTML = '';

      if (accounts.length === 0) {
        container.innerHTML = '<div class="empty-state"><p class="empty-state-text">暂无账户</p></div>';
        return;
      }

      accounts.forEach(acc => {
        const balance = window.Store ? window.Store.getAccountBalance(acc.id) : 0;
        const item = el('div', { className: 'account-list-item' }, [
          el('span', { className: 'account-list-icon', textContent: acc.icon || '💰' }),
          el('span', { className: 'account-list-name', textContent: acc.name }),
          el('span', {
            className: 'account-list-balance',
            textContent: window.Utils ? window.Utils.formatMoney(balance) : '¥' + balance.toFixed(2),
          }),
        ]);
        container.appendChild(item);
      });

    } catch (err) {
      console.error('[UI] Error rendering accounts:', err);
    }
  }

  // ========================
  // Render: Edit Transaction Modal
  // ========================
  function renderEditTransactionModal(tx) {
    try {
      const modal = $('#edit-tx-modal');
      if (!modal) return;

      // Populate form fields
      const typeToggle = $('#edit-type-toggle');
      if (typeToggle) {
        $$('.edit-type-btn', typeToggle).forEach(btn => {
          btn.classList.toggle('edit-type-btn-active', btn.dataset.type === tx.type);
        });
      }

      // Store current tx id
      modal.dataset.editId = tx.id;

      // Amount
      const amountInput = $('#edit-amount-input');
      if (amountInput) {
        amountInput.value = Math.abs(tx.amount);
      }
      updateEditAmountDisplay(Math.abs(tx.amount));

      // Category grid
      selectedCategory = window.Models ? window.Models.getCategoryById(tx.categoryId) : null;
      selectedTransactionType = tx.type;
      renderEditCategoryGrid();

      // Date
      const dateInput = $('#edit-date');
      if (dateInput) {
        dateInput.value = tx.date || '';
      }

      // Note
      const noteInput = $('#edit-note');
      if (noteInput) {
        noteInput.value = tx.note || '';
      }

    } catch (err) {
      console.error('[UI] Error rendering edit modal:', err);
      showToast('加载编辑表单失败', 'error');
    }
  }

  function renderEditCategoryGrid() {
    const container = $('#edit-category-grid');
    if (!container) return;

    const categories = window.Models
      ? (selectedTransactionType === 'expense'
        ? window.Models.EXPENSE_CATEGORIES
        : window.Models.INCOME_CATEGORIES)
      : [];

    container.innerHTML = '';

    categories.forEach(cat => {
      const isSelected = selectedCategory && selectedCategory.id === cat.id;
      const item = el('div', {
        className: `category-item ${isSelected ? 'category-item-selected' : ''}`,
        dataset: { id: cat.id },
      }, [
        el('span', { className: 'category-icon', textContent: cat.icon || '📝' }),
        el('span', { className: 'category-name', textContent: cat.name }),
      ]);

      item.addEventListener('click', () => {
        selectedCategory = cat;
        $$('.category-item', container).forEach(i => i.classList.remove('category-item-selected'));
        item.classList.add('category-item-selected');
      });

      container.appendChild(item);
    });
  }

  function updateEditAmountDisplay(value) {
    const display = $('#edit-amount-display');
    if (display) {
      display.textContent = window.Utils ? window.Utils.formatMoney(parseFloat(value) || 0) : `¥${(parseFloat(value) || 0).toFixed(2)}`;
    }
  }

  // ========================
  // Render: Account Modal
  // ========================
  function renderAccountModal() {
    try {
      const container = $('#account-modal-list');
      if (!container) return;

      const accounts = window.Store ? window.Store.getAllAccounts() : [];

      container.innerHTML = '';

      if (accounts.length === 0) {
        container.innerHTML = '<div class="empty-state"><p class="empty-state-text">暂无账户，点击下方添加</p></div>';
      } else {
        accounts.forEach(acc => {
          const balance = window.Store ? window.Store.getAccountBalance(acc.id) : 0;
          const item = el('div', { className: 'account-modal-item' }, [
            el('span', { textContent: acc.icon || '💰' }),
            el('span', { textContent: acc.name }),
            el('span', {
              className: 'account-modal-balance',
              textContent: window.Utils ? window.Utils.formatMoney(balance) : '¥' + balance.toFixed(2),
            }),
            el('button', {
              className: 'btn-small btn-delete',
              textContent: '删除',
              onClick: () => handleDeleteAccount(acc.id, acc.name),
            }),
          ]);
          container.appendChild(item);
        });
      }

    } catch (err) {
      console.error('[UI] Error rendering account modal:', err);
    }
  }

  function handleDeleteAccount(id, name) {
    if (confirm(`确定删除账户"${name}"？`)) {
      try {
        if (window.Store) {
          window.Store.deleteAccount(id);
          showToast('账户已删除', 'success');
          renderAccountModal();
        }
      } catch (err) {
        console.error('[UI] Error deleting account:', err);
        showToast('删除失败', 'error');
      }
    }
  }

  // ========================
  // Render: Budget Modal
  // ========================
  function renderBudgetModal() {
    try {
      const budgetAmountInput = $('#budget-amount-input');
      if (budgetAmountInput) {
        budgetAmountInput.value = '';
        budgetAmountInput.placeholder = '请输入预算金额';
      }

      // Pre-fill existing budget
      if (window.Store) {
        const monthKey = statsMonth
          ? `${statsMonth.year}-${String(statsMonth.month).padStart(2, '0')}`
          : (window.Utils ? window.Utils.getCurrentMonth() : new Date().toISOString().slice(0, 7));
        const budgets = window.Store.getBudgetForMonth(monthKey);
        const budget = budgets && budgets.length > 0 ? budgets[0] : null;
        if (budget && budgetAmountInput) {
          budgetAmountInput.value = budget.amount;
        }
      }
    } catch (err) {
      console.error('[UI] Error rendering budget modal:', err);
    }
  }

  // ========================
  // Render: Recurring Modal
  // ========================
  function renderRecurringModal() {
    try {
      const container = $('#recurring-modal-list');
      if (!container) return;

      const rules = window.Store ? window.Store.getAllRecurringRules() : [];

      container.innerHTML = '';

      if (rules.length === 0) {
        container.innerHTML = '<div class="empty-state"><p class="empty-state-text">暂无定期规则</p></div>';
        return;
      }

      rules.forEach(rule => {
        const cat = window.Models ? window.Models.getCategoryById(rule.categoryId) : null;
        const item = el('div', { className: 'recurring-item' }, [
          el('span', { className: 'recurring-icon', textContent: cat ? (cat.icon || '🔄') : '🔄' }),
          el('div', { className: 'recurring-info' }, [
            el('span', { className: 'recurring-name', textContent: cat ? cat.name : '未分类' }),
            el('span', { className: 'recurring-freq', textContent: rule.frequency === 'monthly' ? '每月' : rule.frequency === 'weekly' ? '每周' : rule.frequency }),
          ]),
          el('span', {
            className: 'recurring-amount',
            textContent: window.Utils ? window.Utils.formatMoney(Math.abs(rule.amount)) : '¥' + Math.abs(rule.amount).toFixed(2),
          }),
          el('button', {
            className: 'btn-small btn-delete',
            textContent: '删除',
            onClick: () => handleDeleteRecurring(rule.id),
          }),
        ]);
        container.appendChild(item);
      });

    } catch (err) {
      console.error('[UI] Error rendering recurring modal:', err);
    }
  }

  function handleDeleteRecurring(id) {
    if (confirm('确定删除此规则？')) {
      try {
        if (window.Store) {
          window.Store.deleteRecurringRule(id);
          showToast('规则已删除', 'success');
          renderRecurringModal();
        }
      } catch (err) {
        console.error('[UI] Error deleting recurring rule:', err);
        showToast('删除失败', 'error');
      }
    }
  }

  // ========================
  // Event Binding
  // ========================
  function bindEvents() {
    // Nav tab clicks
    document.addEventListener('click', (e) => {
      const tab = e.target.closest('.nav-tab');
      if (tab) {
        e.preventDefault();
        const pageId = tab.dataset.page;
        if (pageId) {
          switchPage(pageId);
        }
        return;
      }

      // Modal close on overlay click
      if (e.target.classList.contains('modal-overlay')) {
        hideModal(e.target.id);
        return;
      }

      // Close button
      const closeBtn = e.target.closest('.modal-close');
      if (closeBtn) {
        const modal = closeBtn.closest('.modal-overlay');
        if (modal) hideModal(modal.id);
        return;
      }

      // Stats: prev month
      if (e.target.closest('#stats-prev-month')) {
        e.preventDefault();
        statsMonth.month--;
        if (statsMonth.month < 1) { statsMonth.month = 12; statsMonth.year--; }
        renderStatsPage();
        return;
      }

      // Stats: next month
      if (e.target.closest('#stats-next-month')) {
        e.preventDefault();
        statsMonth.month++;
        if (statsMonth.month > 12) { statsMonth.month = 1; statsMonth.year++; }
        renderStatsPage();
        return;
      }

      // Stats chart type: pie
      if (e.target.closest('.chart-type-btn[data-type="pie"]')) {
        e.preventDefault();
        localStorage.setItem('stats_chart_type', 'pie');
        updateChartTypeButtons('pie');
        renderStatsChart();
        return;
      }

      // Stats chart type: bar
      if (e.target.closest('.chart-type-btn[data-type="bar"]')) {
        e.preventDefault();
        localStorage.setItem('stats_chart_type', 'bar');
        updateChartTypeButtons('bar');
        renderStatsChart();
        return;
      }

      // Stats chart type: trend
      if (e.target.closest('.chart-type-btn[data-type="trend"]')) {
        e.preventDefault();
        localStorage.setItem('stats_chart_type', 'trend');
        updateChartTypeButtons('trend');
        renderStatsChart();
        return;
      }

      // Theme toggle checkbox change (handled via change event below)
      if (e.target.closest('#export-data-btn')) {
        e.preventDefault();
        handleExportData();
        return;
      }

      // Clear data
      if (e.target.closest('#clear-data-btn')) {
        e.preventDefault();
        handleClearData();
        return;
      }

      // Open account modal
      if (e.target.closest('#open-account-modal-btn')) {
        e.preventDefault();
        renderAccountModal();
        showModal('account-modal');
        return;
      }

      // Add account
      if (e.target.closest('#add-account-btn')) {
        e.preventDefault();
        handleAddAccount();
        return;
      }

      // Save budget
      if (e.target.closest('#save-budget-btn')) {
        e.preventDefault();
        handleSaveBudget();
        return;
      }

      // Clear budget
      if (e.target.closest('#clear-budget-btn')) {
        e.preventDefault();
        handleClearBudget();
        return;
      }

      // Open budget modal
      if (e.target.closest('#open-budget-modal-btn')) {
        e.preventDefault();
        renderBudgetModal();
        showModal('budget-modal');
        return;
      }

      // Open about modal
      if (e.target.closest('#open-about-btn')) {
        e.preventDefault();
        showModal('about-modal');
        return;
      }

      // Delete transaction
      if (e.target.closest('#delete-tx-btn')) {
        e.preventDefault();
        handleDeleteTransaction();
        return;
      }

      // Cancel clear
      if (e.target.closest('#btn-cancel-clear')) {
        e.preventDefault();
        hideModal('modal-clear');
        return;
      }

      // Add recurring rule
      if (e.target.closest('#add-recurring-btn')) {
        e.preventDefault();
        handleAddRecurringRule();
        return;
      }

      // Save edit transaction
      if (e.target.closest('#save-edit-btn')) {
        e.preventDefault();
        handleSaveEditTransaction();
        return;
      }

      // Submit new transaction
      if (e.target.closest('#add-submit')) {
        e.preventDefault();
        handleAddTransaction();
        return;
      }

      // Edit type toggle buttons
      const editTypeBtn = e.target.closest('.edit-type-btn');
      if (editTypeBtn) {
        const type = editTypeBtn.dataset.type;
        if (type) {
          selectedTransactionType = type;
          selectedCategory = null;
          $$('.edit-type-btn').forEach(btn => {
            btn.classList.toggle('edit-type-btn-active', btn.dataset.type === type);
          });
          renderEditCategoryGrid();
        }
        return;
      }
    });

    // Amount input on add page
    const addAmountInput = $('#add-amount-input');
    if (addAmountInput) {
      addAmountInput.addEventListener('input', (e) => {
        updateAmountDisplay(e.target.value);
      });
    }

    // Amount input on edit modal
    const editAmountInput = $('#edit-amount-input');
    if (editAmountInput) {
      editAmountInput.addEventListener('input', (e) => {
        updateEditAmountDisplay(e.target.value);
      });
    }

    // Date change on add page
    const addDateInput = $('#add-date');
    if (addDateInput) {
      addDateInput.addEventListener('change', (e) => {
        selectedDate = e.target.value;
      });
    }

    // Search
    const searchInput = $('#bills-search');
    if (searchInput && window.Utils && typeof window.Utils.debounce === 'function') {
      const debouncedSearch = window.Utils.debounce((query) => {
        filterTransactions(query);
      }, 300);
      searchInput.addEventListener('input', (e) => {
        debouncedSearch(e.target.value.trim());
      });
    }

    // Keypad clicks on add page
    const keypad = $('#keypad');
    if (keypad) {
      keypad.addEventListener('click', (e) => {
        const key = e.target.closest('.key');
        if (!key) return;
        e.preventDefault();
        const val = key.dataset.key;
        const input = $('#add-amount-input');
        let current = input ? input.value : '0';

        if (val === 'delete') {
          current = current.length > 1 ? current.slice(0, -1) : '0';
        } else if (val === '.') {
          if (!current.includes('.')) current += '.';
        } else {
          if (current === '0' && val !== '.') current = val;
          else current += val;
        }

        if (input) input.value = current;
        updateAmountDisplay(current);
      });
    }

    // Filter type change
    const filterType = $('#filter-type');
    if (filterType) {
      filterType.addEventListener('change', () => {
        filterTransactions($('#bills-search') ? $('#bills-search').value.trim() : '');
      });
    }

    // Theme checkbox change
    const themeCheckbox = $('#theme-toggle-checkbox');
    if (themeCheckbox) {
      themeCheckbox.addEventListener('change', (e) => {
        currentTheme = e.target.checked ? 'dark' : 'light';
        applyTheme();
        try {
          if (window.Store && typeof window.Store.saveSettings === 'function') {
            const settings = window.Store.getSettings ? window.Store.getSettings() : {};
            settings.theme = currentTheme;
            window.Store.saveSettings(settings);
          }
        } catch (err) {
          console.error('[UI] Error saving theme:', err);
        }
      });
    }

    // Open recurring modal (no HTML UI currently, kept for future use)
  }

  // ========================
  // Handlers
  // ========================
  function handleAddTransaction() {
    try {
      if (!selectedCategory) {
        showToast('请选择分类', 'error');
        return;
      }

      const amountInput = $('#add-amount-input');
      const amount = parseFloat(amountInput ? amountInput.value : '0');
      if (!amount || amount <= 0) {
        showToast('请输入有效金额', 'error');
        return;
      }

      const dateInput = $('#add-date');
      const date = dateInput ? dateInput.value : (window.Utils ? window.Utils.getToday() : new Date().toISOString().split('T')[0]);

      const noteInput = $('#add-note');
      const note = noteInput ? noteInput.value.trim() : '';

      // Get selected account
      const selectedAccountEl = $('.account-option-selected');
      let accountId = null;
      if (selectedAccountEl) {
        accountId = selectedAccountEl.dataset.id || null;
      }

      const tx = window.Models
        ? window.Models.createTransaction({
            type: selectedTransactionType,
            amount: amount,
            categoryId: selectedCategory.id,
            date,
            note,
            accountId,
          })
        : {
            id: Date.now().toString(),
            type: selectedTransactionType,
            amount: amount,
            categoryId: selectedCategory.id,
            date,
            note,
            accountId,
            createdAt: new Date().toISOString(),
          };

      if (window.Store) {
        window.Store.addTransaction(tx);
      }

      showToast('记录已保存', 'success');

      // Reset form
      selectedCategory = null;
      if (amountInput) amountInput.value = '';
      updateAmountDisplay('0');

      // Switch to home page
      switchPage('home');

    } catch (err) {
      console.error('[UI] Error adding transaction:', err);
      showToast('保存失败，请重试', 'error');
    }
  }

  function handleSaveEditTransaction() {
    try {
      const modal = $('#edit-tx-modal');
      const editId = modal ? modal.dataset.editId : null;
      if (!editId) {
        showToast('缺少记录ID', 'error');
        return;
      }

      if (!selectedCategory) {
        showToast('请选择分类', 'error');
        return;
      }

      const amountInput = $('#edit-amount-input');
      const amount = parseFloat(amountInput ? amountInput.value : '0');
      if (!amount || amount <= 0) {
        showToast('请输入有效金额', 'error');
        return;
      }

      const dateInput = $('#edit-date');
      const date = dateInput ? dateInput.value : '';

      const noteInput = $('#edit-note');
      const note = noteInput ? noteInput.value.trim() : '';

      const updates = {
        type: selectedTransactionType,
        amount: amount,
        categoryId: selectedCategory.id,
        date,
        note,
      };

      if (window.Store) {
        window.Store.updateTransaction(editId, updates);
      }

      showToast('更新成功', 'success');
      hideModal('edit-tx-modal');

      // Re-render current page
      if (currentPage) switchPage(currentPage);

    } catch (err) {
      console.error('[UI] Error updating transaction:', err);
      showToast('更新失败，请重试', 'error');
    }
  }

  function handleAddAccount() {
    try {
      const nameInput = $('#account-name-input');
      const name = nameInput ? nameInput.value.trim() : '';
      if (!name) {
        showToast('请输入账户名称', 'error');
        return;
      }

      const iconInput = $('#account-icon-input');
      const icon = iconInput ? iconInput.value.trim() : '💰';

      const balanceInput = $('#account-balance-input');
      const balance = balanceInput ? parseFloat(balanceInput.value) || 0 : 0;

      const acc = window.Models
        ? window.Models.createAccount({ name, icon, initialBalance: balance })
        : {
            id: Date.now().toString(),
            name,
            icon,
            balance,
            createdAt: new Date().toISOString(),
          };

      if (window.Store) {
        window.Store.addAccount(acc);
      }

      showToast('账户已添加', 'success');

      // Clear inputs
      if (nameInput) nameInput.value = '';
      if (balanceInput) balanceInput.value = '';

      // Re-render modal list
      renderAccountModal();

      // Re-render account selector on add page
      if (currentPage === 'add') {
        renderAccountSelector();
      }
      if (currentPage === 'mine') {
        renderMineAccounts();
      }

    } catch (err) {
      console.error('[UI] Error adding account:', err);
      showToast('添加账户失败', 'error');
    }
  }

  function handleSaveBudget() {
    try {
      const amountInput = $('#budget-amount-input');
      const amount = amountInput ? parseFloat(amountInput.value) : 0;
      if (!amount || amount <= 0) {
        showToast('请输入有效预算金额', 'error');
        return;
      }

      const monthKey = statsMonth
        ? `${statsMonth.year}-${String(statsMonth.month).padStart(2, '0')}`
        : (window.Utils ? window.Utils.getCurrentMonth() : new Date().toISOString().slice(0, 7));

      const budget = window.Models
        ? window.Models.createBudget({ month: monthKey, amount })
        : { id: Date.now().toString(), month: monthKey, amount };

      if (window.Store) {
        window.Store.setBudget(budget);
      }

      showToast('预算已设置', 'success');
      hideModal('budget-modal');

      // Re-render home
      if (currentPage === 'home') renderHomePage();

    } catch (err) {
      console.error('[UI] Error saving budget:', err);
      showToast('设置预算失败', 'error');
    }
  }

  function handleAddRecurringRule() {
    try {
      const catSelect = $('#recurring-category');
      const amountInput = $('#recurring-amount');
      const freqSelect = $('#recurring-frequency');

      if (!catSelect || !amountInput) {
        showToast('请填写完整信息', 'error');
        return;
      }

      const categoryId = catSelect.value;
      const amount = parseFloat(amountInput.value) || 0;
      const frequency = freqSelect ? freqSelect.value : 'monthly';

      if (!categoryId || !amount) {
        showToast('请选择分类并输入金额', 'error');
        return;
      }

      const rule = window.Models
        ? window.Models.createRecurringRule({ categoryId, amount, frequency, type: 'expense' })
        : {
            id: Date.now().toString(),
            categoryId,
            amount,
            frequency,
            active: true,
            createdAt: new Date().toISOString(),
          };

      if (window.Store) {
        window.Store.addRecurringRule(rule);
      }

      showToast('规则已添加', 'success');
      renderRecurringModal();

    } catch (err) {
      console.error('[UI] Error adding recurring rule:', err);
      showToast('添加规则失败', 'error');
    }
  }

  function handleExportData() {
    try {
      const txs = window.Store ? window.Store.getAllTransactions() : [];
      if (txs.length === 0) {
        showToast('暂无数据可导出', 'info');
        return;
      }

      if (window.Utils && typeof window.Utils.exportToCSV === 'function') {
        window.Utils.exportToCSV(txs, '账本数据_' + new Date().toISOString().slice(0, 10));
        showToast('导出成功', 'success');
      } else {
        // Fallback: simple CSV export
        const headers = '日期,类型,分类,金额,备注\n';
        const rows = txs.map(tx => {
          const cat = window.Models ? window.Models.getCategoryById(tx.categoryId) : null;
          return `${tx.date},${tx.type === 'income' ? '收入' : '支出'},${cat ? cat.name : '未知'},${tx.amount},${tx.note || ''}`;
        }).join('\n');
        const csv = '\uFEFF' + headers + rows; // BOM for Excel
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = '账本数据_' + new Date().toISOString().slice(0, 10) + '.csv';
        a.click();
        URL.revokeObjectURL(url);
        showToast('导出成功', 'success');
      }
    } catch (err) {
      console.error('[UI] Error exporting data:', err);
      showToast('导出失败', 'error');
    }
  }

  function handleDeleteTransaction() {
    const modal = $('#edit-tx-modal');
    const editId = modal ? modal.dataset.editId : null;
    if (!editId) {
      showToast('缺少记录ID', 'error');
      return;
    }
    if (confirm('确定删除此记录？')) {
      try {
        if (window.Store) {
          window.Store.deleteTransaction(editId);
          showToast('记录已删除', 'success');
          hideModal('edit-tx-modal');
          if (currentPage) switchPage(currentPage);
        }
      } catch (err) {
        console.error('[UI] Error deleting transaction:', err);
        showToast('删除失败', 'error');
      }
    }
  }

  function handleClearBudget() {
    try {
      const monthKey = statsMonth
        ? `${statsMonth.year}-${String(statsMonth.month).padStart(2, '0')}`
        : (window.Utils ? window.Utils.getCurrentMonth() : new Date().toISOString().slice(0, 7));

      const budgets = window.Store ? window.Store.getBudgetForMonth(monthKey) : [];
      if (budgets && budgets.length > 0) {
        budgets.forEach(b => {
          if (window.Store) window.Store.deleteBudget(b.id);
        });
      }

      showToast('预算已清除', 'success');
      hideModal('budget-modal');
      if (currentPage === 'home') renderHomePage();
    } catch (err) {
      console.error('[UI] Error clearing budget:', err);
      showToast('清除预算失败', 'error');
    }
  }

  function handleClearData() {
    if (confirm('确定要清除所有数据吗？此操作不可恢复！')) {
      try {
        if (window.Store && typeof window.Store.clearAllData === 'function') {
          window.Store.clearAllData();
          showToast('数据已清除', 'success');
          switchPage('home');
        }
      } catch (err) {
        console.error('[UI] Error clearing data:', err);
        showToast('清除数据失败', 'error');
      }
    }
  }

  function filterTransactions(query) {
    try {
      const allTx = window.Store ? window.Store.getAllTransactions() : [];

      // Apply type filter
      const filterSelect = $('#filter-type');
      const filterVal = filterSelect ? filterSelect.value : 'all';
      let filtered = allTx;
      if (filterVal !== 'all') {
        filtered = filtered.filter(tx => tx.type === filterVal);
      }

      // Apply search
      if (query) {
        if (window.Utils && typeof window.Utils.searchTransactions === 'function') {
          filtered = window.Utils.searchTransactions(filtered, query);
        } else {
          filtered = filtered.filter(tx => {
            const cat = window.Models ? window.Models.getCategoryById(tx.categoryId) : null;
            const name = cat ? cat.name : '';
            return (tx.note && tx.note.includes(query)) || name.includes(query);
          });
        }
      }

      const container = $('#bills-list');
      if (!container) return;

      container.innerHTML = '';

      if (filtered.length === 0) {
        container.appendChild(emptyState('🔍', '未找到匹配记录'));
        return;
      }

      // Group by month
      const groups = {};
      filtered.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      filtered.forEach(tx => {
        const monthKey = (tx.date || '').slice(0, 7);
        if (!groups[monthKey]) groups[monthKey] = [];
        groups[monthKey].push(tx);
      });

      for (const [month, txs] of Object.entries(groups)) {
        const header = el('div', { className: 'month-header' }, [
          el('span', { className: 'month-label', textContent: month }),
        ]);
        container.appendChild(header);

        const list = el('div', { className: 'transaction-list' });
        txs.forEach(tx => {
          list.appendChild(createTransactionItem(tx, true));
        });
        container.appendChild(list);
      }

    } catch (err) {
      console.error('[UI] Error filtering transactions:', err);
    }
  }

  function toggleTheme() {
    currentTheme = currentTheme === 'dark' ? 'light' : 'dark';
    applyTheme();

    try {
      if (window.Store && typeof window.Store.saveSettings === 'function') {
        const settings = window.Store.getSettings ? window.Store.getSettings() : {};
        settings.theme = currentTheme;
        window.Store.saveSettings(settings);
      }
    } catch (err) {
      console.error('[UI] Error saving theme:', err);
    }
  }

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', currentTheme);
    const checkbox = $('#theme-toggle-checkbox');
    if (checkbox) {
      checkbox.checked = currentTheme === 'dark';
    }
  }

  function updateChartTypeButtons(activeType) {
    $$('.chart-type-btn').forEach(btn => {
      btn.classList.toggle('chart-type-btn-active', btn.dataset.type === activeType);
    });
  }

  // ========================
  // Initialize
  // ========================
  function init() {
    // Load saved theme
    try {
      if (window.Store && typeof window.Store.getSettings === 'function') {
        const settings = window.Store.getSettings();
        if (settings && settings.theme) {
          currentTheme = settings.theme;
        }
      }
    } catch (err) {
      // ignore
    }

    // Also check localStorage fallback
    const savedTheme = localStorage.getItem('app_theme');
    if (savedTheme) {
      currentTheme = savedTheme;
    }

    applyTheme();

    // Initialize stats month
    if (!statsMonth) {
      const now = new Date();
      statsMonth = { year: now.getFullYear(), month: now.getMonth() + 1 };
    }

    // Initialize selected date
    selectedDate = window.Utils ? window.Utils.getToday() : new Date().toISOString().split('T')[0];

    // Set up event listeners
    bindEvents();

    // Update chart type buttons
    updateChartTypeButtons(getCurrentChartType());

    // Render default page
    switchPage('home');
  }

  // Expose on window
  window.UI = {
    switchPage,
    showModal,
    hideModal,
    showToast,
    renderHomePage,
    renderBillsPage,
    renderAddPage,
    renderStatsPage,
    renderMinePage,
    renderEditTransactionModal,
    renderAccountModal,
    renderBudgetModal,
    renderRecurringModal,
    switchTransactionType,
    updateAmountDisplay,
    toggleTheme,
    applyTheme,
    init,
    // Expose state for debugging
    get currentPage() { return currentPage; },
    get selectedCategory() { return selectedCategory; },
    get selectedTransactionType() { return selectedTransactionType; },
    get statsMonth() { return statsMonth; },
    set statsMonth(val) { statsMonth = val; },
  };

})();

/**
 * Chart.js wrapper for the bookkeeping app.
 * Exposed on window.Charts.
 */
(function () {
  'use strict';

  // Set global Chart.js defaults (flat, clean style)
  function applyGlobalDefaults() {
    if (typeof Chart === 'undefined') {
      console.warn('[Charts] Chart.js not loaded');
      return;
    }

    Chart.defaults.font.family = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
    Chart.defaults.font.size = 12;
    Chart.defaults.color = '#666';
    Chart.defaults.plugins.legend.display = false;
    Chart.defaults.plugins.tooltip.backgroundColor = 'rgba(0,0,0,0.75)';
    Chart.defaults.plugins.tooltip.cornerRadius = 6;
    Chart.defaults.plugins.tooltip.padding = 8;
    Chart.defaults.plugins.tooltip.titleFont = { size: 12, weight: '600' };
    Chart.defaults.plugins.tooltip.bodyFont = { size: 11 };
    Chart.defaults.elements.bar.borderWidth = 0;
    Chart.defaults.elements.bar.borderRadius = 4;
    Chart.defaults.elements.line.borderWidth = 2;
    Chart.defaults.elements.line.pointRadius = 3;
    Chart.defaults.elements.line.pointHoverRadius = 6;
    Chart.defaults.animation.duration = 600;
    Chart.defaults.animation.easing = 'easeOutQuart';
  }

  // Track chart instances by canvas id
  const chartInstances = new Map();

  /**
   * Destroy existing chart for a canvas.
   * @param {string} canvasId
   */
  function destroyChart(canvasId) {
    const existing = chartInstances.get(canvasId);
    if (existing) {
      existing.destroy();
      chartInstances.delete(canvasId);
    }
  }

  /**
   * Create or update a doughnut (pie) chart.
   * @param {string} canvasId - DOM id of the <canvas>
   * @param {Array<{label: string, value: number, color: string}>} data
   */
  function initPieChart(canvasId, data) {
    destroyChart(canvasId);

    const canvas = document.getElementById(canvasId);
    if (!canvas) return null;
    if (!data || data.length === 0) return null;

    const ctx = canvas.getContext('2d');
    const chart = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: data.map(d => d.label),
        datasets: [{
          data: data.map(d => d.value),
          backgroundColor: data.map(d => d.color),
          borderWidth: 2,
          borderColor: '#fff',
          hoverOffset: 6,
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        cutout: '60%',
        plugins: {
          legend: { display: false },
        },
        animation: {
          animateRotate: true,
          animateScale: true,
        }
      }
    });

    chartInstances.set(canvasId, chart);
    return chart;
  }

  /**
   * Create or update a bar chart (flat style).
   * @param {string} canvasId
   * @param {Array<{label: string, value: number}>} data
   * @param {Object} options - optional overrides
   */
  function initBarChart(canvasId, data, options = {}) {
    destroyChart(canvasId);

    const canvas = document.getElementById(canvasId);
    if (!canvas) return null;
    if (!data || data.length === 0) return null;

    const ctx = canvas.getContext('2d');
    const barColor = options.barColor || '#5B8DEF';

    const chart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: data.map(d => d.label),
        datasets: [{
          data: data.map(d => d.value),
          backgroundColor: barColor,
          borderRadius: 4,
          barPercentage: 0.6,
          categoryPercentage: 0.7,
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
          legend: { display: false },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: {
              font: { size: 10 },
              maxRotation: 0,
            },
            border: { display: false },
          },
          y: {
            grid: {
              display: true,
              color: 'rgba(0,0,0,0.04)',
              drawBorder: false,
            },
            ticks: {
              font: { size: 10 },
              callback: function (value) {
                if (window.Utils && typeof window.Utils.formatMoney === 'function') {
                  return window.Utils.formatMoney(value);
                }
                return value;
              }
            },
            border: { display: false },
            beginAtZero: true,
          }
        },
        animation: {
          duration: 600,
          easing: 'easeOutQuart',
        }
      }
    });

    chartInstances.set(canvasId, chart);
    return chart;
  }

  /**
   * Create or update a line chart with two datasets (income & expense).
   * @param {string} canvasId
   * @param {{income: Array<{label, value}>, expense: Array<{label, value}>}} data
   */
  function initLineChart(canvasId, data) {
    destroyChart(canvasId);

    const canvas = document.getElementById(canvasId);
    if (!canvas) return null;

    const incomeData = (data && data.income) || [];
    const expenseData = (data && data.expense) || [];

    // Merge all labels
    const allLabels = [];
    const labelSet = new Set();
    incomeData.forEach(d => { if (!labelSet.has(d.label)) { allLabels.push(d.label); labelSet.add(d.label); } });
    expenseData.forEach(d => { if (!labelSet.has(d.label)) { allLabels.push(d.label); labelSet.add(d.label); } });

    const incomeValues = allLabels.map(label => {
      const item = incomeData.find(d => d.label === label);
      return item ? item.value : 0;
    });
    const expenseValues = allLabels.map(label => {
      const item = expenseData.find(d => d.label === label);
      return item ? item.value : 0;
    });

    const ctx = canvas.getContext('2d');
    const chart = new Chart(ctx, {
      type: 'line',
      data: {
        labels: allLabels,
        datasets: [
          {
            label: '收入',
            data: incomeValues,
            borderColor: '#4CAF50',
            backgroundColor: 'rgba(76, 175, 80, 0.1)',
            tension: 0.4,
            fill: false,
            pointBackgroundColor: '#4CAF50',
            pointBorderColor: '#fff',
            pointBorderWidth: 2,
          },
          {
            label: '支出',
            data: expenseValues,
            borderColor: '#F44336',
            backgroundColor: 'rgba(244, 67, 54, 0.1)',
            tension: 0.4,
            fill: false,
            pointBackgroundColor: '#F44336',
            pointBorderColor: '#fff',
            pointBorderWidth: 2,
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
          legend: {
            display: true,
            position: 'top',
            labels: {
              usePointStyle: true,
              pointStyle: 'circle',
              padding: 16,
              font: { size: 12 },
            }
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { font: { size: 10 }, maxRotation: 0 },
            border: { display: false },
          },
          y: {
            grid: {
              display: true,
              color: 'rgba(0,0,0,0.04)',
              drawBorder: false,
            },
            ticks: {
              font: { size: 10 },
              callback: function (value) {
                if (window.Utils && typeof window.Utils.formatMoney === 'function') {
                  return window.Utils.formatMoney(value);
                }
                return value;
              }
            },
            border: { display: false },
            beginAtZero: true,
          }
        },
        interaction: {
          intersect: false,
          mode: 'index',
        },
        animation: {
          duration: 600,
          easing: 'easeOutQuart',
        }
      }
    });

    chartInstances.set(canvasId, chart);
    return chart;
  }

  // Expose on window
  window.Charts = {
    applyGlobalDefaults,
    initPieChart,
    initBarChart,
    initLineChart,
    destroyChart,
  };

})();

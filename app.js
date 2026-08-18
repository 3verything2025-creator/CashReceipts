(function () {
  'use strict';

  var CATEGORIES = [
    { id: 'online', label: 'Online', ink: '#0A84FF', paper: '#EAF3FF' },
    { id: 'shop', label: 'Shop', ink: '#FF9F0A', paper: '#FFF4E5' },
    { id: 'supermarket', label: 'Supermarket', ink: '#30B858', paper: '#E9F9EE' }
  ];
  var catById = {};
  CATEGORIES.forEach(function (c) { catById[c.id] = c; });

  var STORAGE_KEY = 'cash_receipts_v1';
  var CURRENCY = 'Rs';

  var state = {
    tab: 'add',
    receipts: [],
    category: 'shop',
    listening: false,
    from: '',
    to: '',
    entryDate: '',
    editingId: null
  };

  function todayISO() {
    var d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  }
  function fmtDate(iso) {
    var d = new Date(iso + 'T00:00:00');
    return d.toLocaleDateString(undefined, { day: '2-digit', month: 'short' });
  }
  function fmtMoney(n) {
    return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function loadReceipts() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) state.receipts = JSON.parse(raw);
    } catch (e) { /* ignore, start empty */ }
    if (state.receipts.length) {
      var min = state.receipts.reduce(function (m, r) { return r.date < m ? r.date : m; }, state.receipts[0].date);
      state.from = min;
    } else {
      state.from = todayISO();
    }
    state.to = todayISO();
    state.entryDate = todayISO();
  }
  function saveReceipts() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.receipts)); }
    catch (e) { showToast('Could not save on this device', true); }
  }

  var toastTimer = null;
  function showToast(msg, isError) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'toast' + (isError ? ' error' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.textContent = ''; }, 1600);
  }

  // ---------- Voice input ----------
  var recognition = null;
  function startVoice() {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { showToast('Voice input not supported on this device', true); return; }
    recognition = new SR();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 3;
    recognition.onresult = function (e) {
      var transcript = e.results[0][0].transcript.replace(',', '.');
      var match = transcript.match(/\d+(\.\d+)?/);
      var input = document.getElementById('amount-input');
      if (match) { input.value = match[0]; showToast('Heard "' + transcript + '"'); }
      else showToast('No number heard, try again', true);
    };
    recognition.onerror = function () { setListening(false); showToast('Voice input failed', true); };
    recognition.onend = function () { setListening(false); };
    setListening(true);
    recognition.start();
  }
  function stopVoice() { if (recognition) recognition.stop(); setListening(false); }
  function setListening(val) {
    state.listening = val;
    var btn = document.getElementById('mic-btn');
    var hint = document.getElementById('listening-hint');
    if (!btn) return;
    btn.classList.toggle('listening', val);
    btn.innerHTML = val ? iconSquare() : iconMic();
    if (hint) hint.style.display = val ? 'block' : 'none';
  }

  // ---------- Actions ----------
  function handleSave() {
    var input = document.getElementById('amount-input');
    var val = parseFloat(String(input.value).replace(',', '.'));
    if (!val || val <= 0) { showToast('Enter an amount first', true); return; }
    var date = state.entryDate || todayISO();

    if (state.editingId) {
      var idx = state.receipts.findIndex(function (r) { return r.id === state.editingId; });
      if (idx !== -1) {
        state.receipts[idx] = { id: state.editingId, date: date, category: state.category, amount: val };
      }
      saveReceipts();
      showToast('Receipt updated');
      cancelEdit();
    } else {
      var entry = { id: uid(), date: date, category: state.category, amount: val };
      state.receipts.unshift(entry);
      saveReceipts();
      input.value = '';
      state.entryDate = todayISO();
      var dateInput = document.getElementById('entry-date-input');
      if (dateInput) dateInput.value = state.entryDate;
      showToast('Receipt saved');
    }
    renderRecent();
  }

  function startEdit(id) {
    var entry = state.receipts.find(function (r) { return r.id === id; });
    if (!entry) return;
    state.editingId = id;
    state.category = entry.category;
    state.entryDate = entry.date;
    renderAddTab();
    var input = document.getElementById('amount-input');
    if (input) { input.value = entry.amount; input.focus(); }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function cancelEdit() {
    state.editingId = null;
    state.entryDate = todayISO();
    renderAddTab();
  }

  function deleteEntry(id) {
    state.receipts = state.receipts.filter(function (r) { return r.id !== id; });
    saveReceipts();
    if (state.editingId === id) cancelEdit();
    renderRecent();
    if (state.tab === 'chart') renderChartTab();
  }
  function setCategory(id) {
    state.category = id;
    renderCategoryChips();
  }
  function setTab(tab) {
    state.tab = tab;
    render();
  }

  // ---------- Icons (inline SVG, stroke = currentColor) ----------
  function iconMic() { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>'; }
  function iconSquare() { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2"/></svg>'; }
  function iconReceipt() { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 3h16v18l-3-2-3 2-3-2-3 2-3-2-1 2z"/><line x1="8" y1="7" x2="16" y2="7"/><line x1="8" y1="11" x2="16" y2="11"/></svg>'; }
  function iconChart() { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="20" x2="12" y2="10"/><line x1="18" y1="20" x2="18" y2="4"/><line x1="6" y1="20" x2="6" y2="16"/></svg>'; }
  function iconPlus() { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>'; }
  function iconTrash() { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>'; }
  function iconWallet() { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3"/><path d="M21 12a2 2 0 0 0 0-4h-3a2 2 0 0 0 0 4h3z"/></svg>'; }
  function iconEdit() { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-6"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>'; }
  function iconDownload() { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>'; }
  function iconX() { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>'; }

  // ---------- Rendering ----------
  function render() {
    var root = document.getElementById('app');
    root.innerHTML =
      '<div class="header"><h1>Cash Receipts</h1><div class="today" id="header-date"></div></div>' +
      '<div class="segmented">' +
        '<button class="seg-btn" id="tab-add" data-tab="add">' + iconReceipt() + '<span>New receipt</span></button>' +
        '<button class="seg-btn" id="tab-chart" data-tab="chart">' + iconChart() + '<span>Spending</span></button>' +
      '</div>' +
      '<div id="offline-badge" class="offline-badge">You are offline — new receipts still save on this device</div>' +
      '<div class="card" id="tab-content"></div>';

    document.getElementById('header-date').textContent = fmtDate(todayISO());
    document.getElementById('tab-add').addEventListener('click', function () { setTab('add'); });
    document.getElementById('tab-chart').addEventListener('click', function () { setTab('chart'); });
    updateSegmented();
    updateOfflineBadge();

    if (state.tab === 'add') renderAddTab(); else renderChartTab();
  }

  function updateSegmented() {
    document.getElementById('tab-add').classList.toggle('active', state.tab === 'add');
    document.getElementById('tab-chart').classList.toggle('active', state.tab === 'chart');
  }

  function updateOfflineBadge() {
    var el = document.getElementById('offline-badge');
    if (el) el.classList.toggle('show', !navigator.onLine);
  }

  function renderAddTab() {
    var el = document.getElementById('tab-content');
    var editing = !!state.editingId;
    el.innerHTML =
      (editing ? '<div class="edit-banner"><span>Editing receipt</span><button id="cancel-edit-btn" class="cancel-edit-btn">' + iconX() + '<span>Cancel</span></button></div>' : '') +
      '<div class="date-row"><span class="row-label" style="margin:0">Date</span><input type="date" id="entry-date-input" class="date-input-inline" value="' + state.entryDate + '" max="' + todayISO() + '"/></div>' +
      '<div class="row-label">Category</div>' +
      '<div class="cat-grid" id="cat-grid"></div>' +
      '<div class="row-label">Cash amount</div>' +
      '<div class="amount-row">' +
        '<div class="amount-field"><span class="cur">' + CURRENCY + '</span><input id="amount-input" type="number" inputmode="decimal" placeholder="0.00"/></div>' +
        '<button class="mic-btn" id="mic-btn" aria-label="Speak amount">' + iconMic() + '</button>' +
      '</div>' +
      '<div class="listening-hint" id="listening-hint" style="display:none">Listening… say a number</div>' +
      '<button class="save-btn" id="save-btn">' + (editing ? iconEdit() : iconPlus()) + '<span>' + (editing ? 'Update receipt' : 'Save receipt') + '</span></button>' +
      '<div class="toast" id="toast"></div>' +
      '<div class="recent" id="recent"></div>';

    renderCategoryChips();

    document.getElementById('entry-date-input').addEventListener('change', function (e) {
      state.entryDate = e.target.value || todayISO();
    });
    document.getElementById('mic-btn').addEventListener('click', function () {
      if (state.listening) stopVoice(); else startVoice();
    });
    document.getElementById('save-btn').addEventListener('click', handleSave);
    if (editing) {
      document.getElementById('cancel-edit-btn').addEventListener('click', cancelEdit);
    }

    renderRecent();
  }

  function renderCategoryChips() {
    var grid = document.getElementById('cat-grid');
    if (!grid) return;
    grid.innerHTML = CATEGORIES.map(function (c) {
      var active = state.category === c.id;
      return '<button class="cat-chip' + (active ? ' active' : '') + '" data-cat="' + c.id + '">' + c.label + '</button>';
    }).join('');
    Array.prototype.forEach.call(grid.querySelectorAll('.cat-chip'), function (btn) {
      btn.addEventListener('click', function () { setCategory(btn.getAttribute('data-cat')); });
    });
  }

  function renderRecent() {
    var el = document.getElementById('recent');
    if (!el) return;
    if (!state.receipts.length) {
      el.innerHTML = '<div class="row-label" style="margin-bottom:6px">Recent</div><div class="recent-empty">No receipts yet — add your first one above.</div>';
      return;
    }
    var rows = state.receipts.slice(0, 8).map(function (r) {
      var c = catById[r.category];
      var isEditing = state.editingId === r.id;
      return (
        '<div class="receipt-row' + (isEditing ? ' editing' : '') + '" data-id="' + r.id + '">' +
          '<div class="left">' +
            '<span class="swatch" style="background:' + c.paper + '"><span class="dot" style="background:' + c.ink + '"></span></span>' +
            '<div><div class="cat-name">' + c.label + '</div><div class="date">' + fmtDate(r.date) + '</div></div>' +
          '</div>' +
          '<div class="right">' +
            '<span class="amt">' + CURRENCY + ' ' + fmtMoney(r.amount) + '</span>' +
            '<button class="icon-btn edit-btn" aria-label="Edit" data-id="' + r.id + '">' + iconEdit() + '</button>' +
            '<button class="icon-btn del-btn" aria-label="Delete" data-id="' + r.id + '">' + iconTrash() + '</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');
    el.innerHTML = '<div class="row-label" style="margin-bottom:6px">Recent</div>' + rows;
    Array.prototype.forEach.call(el.querySelectorAll('.del-btn'), function (btn) {
      btn.addEventListener('click', function () { deleteEntry(btn.getAttribute('data-id')); });
    });
    Array.prototype.forEach.call(el.querySelectorAll('.edit-btn'), function (btn) {
      btn.addEventListener('click', function () { startEdit(btn.getAttribute('data-id')); });
    });
  }

  function renderChartTab() {
    var el = document.getElementById('tab-content');
    el.innerHTML =
      '<div class="range-row">' +
        '<div class="range-field"><label>From</label><input type="date" id="from-input" value="' + state.from + '"/></div>' +
        '<div class="range-field"><label>To</label><input type="date" id="to-input" value="' + state.to + '"/></div>' +
      '</div>' +
      '<div id="chart-summary"></div>' +
      '<div class="toast" id="toast"></div>' +
      '<div id="chart-area"></div>';

    document.getElementById('from-input').addEventListener('change', function (e) { state.from = e.target.value; renderChartTab(); });
    document.getElementById('to-input').addEventListener('change', function (e) { state.to = e.target.value; renderChartTab(); });

    var filtered = state.receipts.filter(function (r) {
      return (!state.from || r.date >= state.from) && (!state.to || r.date <= state.to);
    });
    var total = filtered.reduce(function (s, r) { return s + r.amount; }, 0);
    var byCat = CATEGORIES.map(function (c) {
      var sum = filtered.filter(function (r) { return r.category === c.id; }).reduce(function (s, r) { return s + r.amount; }, 0);
      return { c: c, sum: sum };
    });

    document.getElementById('chart-summary').innerHTML =
      '<div class="total-row-wrap">' +
        '<div class="total-row">' + iconWallet() + '<span class="val">' + CURRENCY + ' ' + fmtMoney(total) + '</span></div>' +
        '<button class="export-btn" id="export-btn" aria-label="Export CSV">' + iconDownload() + '<span>Export</span></button>' +
      '</div>' +
      '<div class="total-sub">Total spent in range</div>' +
      '<div class="legend">' + byCat.map(function (x) {
        return '<span class="chip" style="background:' + x.c.paper + '"><span class="dot" style="background:' + x.c.ink + '"></span><span class="name">' + x.c.label + '</span><span class="sum">' + CURRENCY + ' ' + fmtMoney(x.sum) + '</span></span>';
      }).join('') + '</div>';

    document.getElementById('export-btn').addEventListener('click', function () {
      exportCSV(filtered);
    });

    var chartArea = document.getElementById('chart-area');
    if (!filtered.length) {
      chartArea.innerHTML = '<div class="chart-empty">No receipts in this date range.</div>';
      return;
    }
    var byDate = {};
    filtered.forEach(function (r) {
      if (!byDate[r.date]) byDate[r.date] = { date: r.date, online: 0, shop: 0, supermarket: 0 };
      byDate[r.date][r.category] += r.amount;
    });
    var data = Object.keys(byDate).map(function (k) { return byDate[k]; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });

    drawBarChart(chartArea, data);
  }

  function drawBarChart(container, data) {
    var W = container.clientWidth || 380;
    var H = 240;
    var padL = 34, padR = 6, padT = 10, padB = 24;
    var chartW = W - padL - padR;
    var chartH = H - padT - padB;

    var totals = data.map(function (d) { return d.online + d.shop + d.supermarket; });
    var maxVal = Math.max.apply(null, totals.concat([1]));
    var niceMax = niceCeil(maxVal);

    var barCount = data.length;
    var slot = chartW / barCount;
    var barW = Math.min(28, slot * 0.55);

    var gridLines = 4;
    var gridY = [];
    for (var i = 0; i <= gridLines; i++) {
      var v = (niceMax / gridLines) * i;
      var y = padT + chartH - (v / niceMax) * chartH;
      gridY.push({ v: v, y: y });
    }

    var svgParts = [];
    svgParts.push('<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" height="' + H + '" style="display:block">');

    gridY.forEach(function (g) {
      svgParts.push('<line x1="' + padL + '" y1="' + g.y + '" x2="' + (W - padR) + '" y2="' + g.y + '" stroke="#E5E5E9" stroke-width="1"/>');
      svgParts.push('<text x="' + (padL - 8) + '" y="' + (g.y + 3) + '" text-anchor="end" font-size="10" fill="#8A8A8E" font-family="-apple-system,sans-serif">' + fmtCompact(g.v) + '</text>');
    });
    svgParts.push('<line x1="' + padL + '" y1="' + (padT + chartH) + '" x2="' + (W - padR) + '" y2="' + (padT + chartH) + '" stroke="#E5E5E9" stroke-width="1"/>');

    data.forEach(function (d, idx) {
      var x = padL + idx * slot + (slot - barW) / 2;
      var yCursor = padT + chartH;
      ['online', 'shop', 'supermarket'].forEach(function (catId) {
        var val = d[catId];
        if (val <= 0) return;
        var segH = (val / niceMax) * chartH;
        var y = yCursor - segH;
        var isTop = catId === 'supermarket' || (catId === 'shop' && d.supermarket <= 0) || (catId === 'online' && d.supermarket <= 0 && d.shop <= 0);
        var rx = isTop ? 4 : 0;
        svgParts.push(
          '<rect class="bar-seg" data-date="' + d.date + '" data-cat="' + catId + '" data-val="' + val + '" ' +
          'x="' + x + '" y="' + y + '" width="' + barW + '" height="' + Math.max(segH, 0.5) + '" rx="' + rx + '" ' +
          'fill="' + catById[catId].ink + '" style="cursor:pointer"/>'
        );
        yCursor -= segH;
      });
      var labelX = x + barW / 2;
      svgParts.push('<text x="' + labelX + '" y="' + (H - 6) + '" text-anchor="middle" font-size="10" fill="#8A8A8E" font-family="-apple-system,sans-serif">' + fmtDate(d.date) + '</text>');
    });

    svgParts.push('</svg>');

    container.innerHTML =
      '<div class="chart-wrap" style="position:relative">' + svgParts.join('') + '<div id="chart-tooltip"></div></div>' +
      '<div class="chart-legend">' + CATEGORIES.map(function (c) {
        return '<span class="item"><span class="sw" style="background:' + c.ink + '"></span>' + c.label + '</span>';
      }).join('') + '</div>';

    var tooltip = document.getElementById('chart-tooltip');
    var wrap = container.querySelector('.chart-wrap');
    Array.prototype.forEach.call(container.querySelectorAll('.bar-seg'), function (rect) {
      rect.addEventListener('click', function (e) {
        showBarTooltip(tooltip, wrap, rect, e);
      });
    });
    document.addEventListener('click', function hideOnOutside(e) {
      if (!container.contains(e.target)) { tooltip.innerHTML = ''; }
    }, { once: true });
  }

  function showBarTooltip(tooltip, wrap, rect, evt) {
    var date = rect.getAttribute('data-date');
    var cat = rect.getAttribute('data-cat');
    var val = parseFloat(rect.getAttribute('data-val'));
    var c = catById[cat];
    var wrapRect = wrap.getBoundingClientRect();
    var rectBox = rect.getBoundingClientRect();
    var left = rectBox.left - wrapRect.left + rectBox.width / 2;
    var top = rectBox.top - wrapRect.top;
    tooltip.className = 'bar-tooltip';
    tooltip.style.left = left + 'px';
    tooltip.style.top = top + 'px';
    tooltip.innerHTML =
      '<div class="t-date">' + fmtDate(date) + '</div>' +
      '<div class="t-row"><span class="t-dot" style="background:' + c.ink + '"></span>' + c.label + ': ' + CURRENCY + ' ' + fmtMoney(val) + '</div>';
  }

  function exportCSV(rows) {
    if (!rows.length) { showToast('Nothing to export in this range', true); return; }
    var sorted = rows.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    var lines = ['Date,Category,Amount'];
    sorted.forEach(function (r) {
      var label = catById[r.category] ? catById[r.category].label : r.category;
      lines.push(r.date + ',' + label + ',' + r.amount.toFixed(2));
    });
    var csv = lines.join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    var stamp = todayISO().replace(/-/g, '');
    a.href = url;
    a.download = 'cash-receipts-' + stamp + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showToast('CSV exported');
  }

  function niceCeil(val) {
    if (val <= 0) return 10;
    var mag = Math.pow(10, Math.floor(Math.log10(val)));
    var norm = val / mag;
    var niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
    return niceNorm * mag;
  }
  function fmtCompact(v) {
    if (v >= 1000) return (v / 1000).toFixed(v % 1000 === 0 ? 0 : 1) + 'k';
    return Math.round(v).toString();
  }

  // ---------- Init ----------
  window.addEventListener('online', updateOfflineBadge);
  window.addEventListener('offline', updateOfflineBadge);
  window.addEventListener('resize', function () {
    if (state.tab === 'chart') renderChartTab();
  });

  loadReceipts();
  render();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* offline support unavailable */ });
    });
  }
})();

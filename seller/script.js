    const iconPaths = {
      spark: '<path d="m12 2 1.5 6.5L20 10l-6.5 1.5L12 18l-1.5-6.5L4 10l6.5-1.5L12 2Z"/><path d="m19 16 .65 2.35L22 19l-2.35.65L19 22l-.65-2.35L16 19l2.35-.65L19 16Z"/>',
      grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
      boxes: '<path d="m3.5 7 8.5 4 8.5-4"/><path d="M12 21V11"/><path d="M20.5 16.5V7.8a1.5 1.5 0 0 0-.85-1.35l-7-3.28a1.5 1.5 0 0 0-1.3 0l-7 3.28A1.5 1.5 0 0 0 3.5 7.8v8.7a1.5 1.5 0 0 0 .85 1.35l7 3.28a1.5 1.5 0 0 0 1.3 0l7-3.28a1.5 1.5 0 0 0 .85-1.35Z"/>',
      cart: '<circle cx="9" cy="19" r="1.5"/><circle cx="18" cy="19" r="1.5"/><path d="M3 4h2l2.2 10.3a2 2 0 0 0 2 1.7h7.7a2 2 0 0 0 1.9-1.4L20 8H6"/>',
      activity: '<path d="M3 12h4l2-7 4 14 2-7h6"/>',
      scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M8 12h8"/><path d="M12 8v8"/>',
      clipboard: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4.5V3h6v1.5M8.5 9h7M8.5 13h7M8.5 17h4"/>',
      command: '<path d="M18 5 5 18"/><path d="M7 5H5a2 2 0 0 0-2 2v2M17 19h2a2 2 0 0 0 2-2v-2M5 19h2M19 5h-2"/><circle cx="7" cy="7" r="1.5"/><circle cx="17" cy="17" r="1.5"/>',
      search: '<circle cx="10.8" cy="10.8" r="6.5"/><path d="m16 16 4.5 4.5"/>',
      bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4"/>',
      'chevron-down': '<path d="m6 9 6 6 6-6"/>',
      menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
      list: '<path d="M8 6h12M8 12h12M8 18h12"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>',
      alert: '<path d="M10.3 4.2 2.7 18a2 2 0 0 0 1.75 3h15.1a2 2 0 0 0 1.75-3L13.7 4.2a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>',
      wallet: '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H19a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H6a3 3 0 0 1-3-3V7a.5.5 0 0 1 .5-.5H19"/><path d="M20 10h-5a2 2 0 0 0 0 4h5"/><circle cx="15" cy="12" r=".5" fill="currentColor" stroke="none"/>',
      clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
      'arrow-up': '<path d="m6 11 6-6 6 6M12 5v14"/>',
      'arrow-down': '<path d="m6 13 6 6 6-6M12 19V5"/>',
      'arrow-right': '<path d="M5 12h14M13 6l6 6-6 6"/>',
      download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
      x: '<path d="m6 6 12 12M18 6 6 18"/>',
      check: '<path d="m5 12 4 4L19 6"/>',
      info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'
    };

    function icon(name, size = 16) {
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name] || iconPaths.info}</svg>`;
    }

    window.stokmateSellerSession = window.stokmateSellerSession || { authenticated: false };

    function syncSellerLockState() {
      const secureArea = document.getElementById('sellerSecureArea');
      const authenticated = Boolean(window.stokmateSellerSession.authenticated);
      document.body.classList.toggle('seller-authenticated', authenticated);
      if (!secureArea) return;
      secureArea.classList.toggle('is-locked', !authenticated);
      secureArea.classList.toggle('is-unlocked', authenticated);
      secureArea.setAttribute('aria-label', authenticated ? 'Data seller terbuka' : 'Data seller terkunci');
    }

    window.setSellerAuthenticated = async (authenticated = true) => {
      window.stokmateSellerSession.authenticated = Boolean(authenticated);
      if (!window.stokmateSellerSession.authenticated) {
        syncSellerLockState();
        return;
      }
      await hydrateFromSupabase();
      await window.refreshSellerMarketplace?.();
      syncSellerLockState();
    };

    const inventory = [
      { id: 'SKU-001', name: 'Beras Premium', category: 'Sembako', emoji: '🍚', stock: 42, capacity: 100, unit: 'kg', usage: 9.2, days: 4.6, status: 'warning', trend: -4.2, updated: '12 menit lalu' },
      { id: 'SKU-002', name: 'Ayam Potong', category: 'Protein segar', emoji: '🍗', stock: 8, capacity: 45, unit: 'kg', usage: 4.2, days: 1.9, status: 'critical', trend: -12.6, updated: '8 menit lalu' },
      { id: 'SKU-003', name: 'Telur Ayam', category: 'Protein', emoji: '🥚', stock: 18, capacity: 45, unit: 'kg', usage: 3.1, days: 5.8, status: 'warning', trend: -5.3, updated: '18 menit lalu' },
      { id: 'SKU-004', name: 'Minyak Goreng', category: 'Sembako', emoji: '🫗', stock: 26, capacity: 48, unit: 'liter', usage: 3.8, days: 6.8, status: 'warning', trend: 2.2, updated: '22 menit lalu' },
      { id: 'SKU-005', name: 'Kecap Manis', category: 'Bumbu', emoji: '🧴', stock: 31, capacity: 40, unit: 'botol', usage: 1.1, days: 28.2, status: 'good', trend: 3.4, updated: '31 menit lalu' },
      { id: 'SKU-006', name: 'Saus Sambal', category: 'Bumbu', emoji: '🌶️', stock: 24, capacity: 36, unit: 'botol', usage: 1.7, days: 14.1, status: 'good', trend: 1.8, updated: '37 menit lalu' },
      { id: 'SKU-007', name: 'Bawang Merah', category: 'Bumbu segar', emoji: '🧅', stock: 12, capacity: 28, unit: 'kg', usage: 1.5, days: 8, status: 'good', trend: -1.2, updated: '42 menit lalu' },
      { id: 'SKU-008', name: 'Bawang Putih', category: 'Bumbu segar', emoji: '🧄', stock: 9, capacity: 24, unit: 'kg', usage: 1.1, days: 8.2, status: 'good', trend: 1.1, updated: '45 menit lalu' },
      { id: 'SKU-009', name: 'Cabai Rawit', category: 'Bumbu segar', emoji: '🌶️', stock: 4, capacity: 18, unit: 'kg', usage: 1.8, days: 2.2, status: 'critical', trend: -15.8, updated: '5 menit lalu' },
      { id: 'SKU-010', name: 'Bumbu Dapur Dasar', category: 'Bumbu', emoji: '🧂', stock: 16, capacity: 24, unit: 'paket', usage: .6, days: 26.6, status: 'good', trend: 0.8, updated: '1 jam lalu' },
      { id: 'SKU-011', name: 'Gula Pasir', category: 'Sembako', emoji: '🍬', stock: 19, capacity: 30, unit: 'kg', usage: 1.3, days: 14.6, status: 'good', trend: -2.1, updated: '1 jam lalu' },
      { id: 'SKU-012', name: 'Teh Celup', category: 'Minuman', emoji: '🍵', stock: 16, capacity: 20, unit: 'box', usage: .4, days: 40, status: 'good', trend: 4.7, updated: '1 jam lalu' },
      { id: 'SKU-013', name: 'Air Galon', category: 'Operasional', emoji: '💧', stock: 11, capacity: 20, unit: 'galon', usage: 1.6, days: 6.9, status: 'warning', trend: -3.1, updated: '1 jam lalu' },
      { id: 'SKU-014', name: 'Gas LPG 3 kg', category: 'Operasional', emoji: '🟢', stock: 7, capacity: 12, unit: 'tabung', usage: .5, days: 14, status: 'good', trend: 0, updated: '2 jam lalu' },
      { id: 'SKU-015', name: 'Mie Instan', category: 'Sembako', emoji: '🍜', stock: 35, capacity: 50, unit: 'dus', usage: 1.6, days: 21.8, status: 'good', trend: 2.9, updated: '2 jam lalu' },
      { id: 'SKU-016', name: 'Daun Bawang', category: 'Sayur segar', emoji: '🌿', stock: 6, capacity: 12, unit: 'ikat', usage: .7, days: 8.5, status: 'good', trend: -3.8, updated: '2 jam lalu' },
      { id: 'SKU-017', name: 'Tomat', category: 'Sayur segar', emoji: '🍅', stock: 9, capacity: 18, unit: 'kg', usage: 1.2, days: 7.5, status: 'good', trend: 1.6, updated: '2 jam lalu' },
      { id: 'SKU-018', name: 'Garam Halus', category: 'Bumbu', emoji: '🧂', stock: 13, capacity: 20, unit: 'paket', usage: .3, days: 43.3, status: 'good', trend: .4, updated: '3 jam lalu' }
    ];

        const INVENTORY_STORAGE_KEY = 'kulinara_inventory_v1';

    function saveLocalInventory() {
      localStorage.setItem(INVENTORY_STORAGE_KEY, JSON.stringify(inventory));
    }

    function loadLocalInventory() {
      try {
        const saved = localStorage.getItem(INVENTORY_STORAGE_KEY);
        if (!saved) return null;
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) ? parsed : null;
      } catch {
        return null;
      }
    }

    let supplierQuotes = [
      { id: 'berkah', initials: 'AB', name: 'Agen Sembako Berkah', short: 'Agen Grosir', color: 'var(--blue)', total: 1150000, eta: 'Besok · 07:00–09:00', rating: '4,9', note: 'Termurah & stok lengkap' },
      { id: 'segar', initials: 'PP', name: 'Pemasok Pasar Pagi', short: 'Bahan segar', color: 'var(--orange)', total: 1228000, eta: 'Hari ini · 16:00–18:00', rating: '4,7', note: 'Tercepat untuk bahan segar' },
      { id: 'langganan', initials: 'TL', name: 'Toko Langganan Utama', short: 'Partner lokal', color: 'var(--aqua)', total: 1287000, eta: 'Besok · 10:00–12:00', rating: '5,0', note: 'Fleksibel edit kuantitas' }
    ];

    const spendData = [
      { label: 'Sel', value: 580000 }, { label: 'Rab', value: 760000 }, { label: 'Kam', value: 420000 },
      { label: 'Jum', value: 910000 }, { label: 'Sab', value: 630000 }, { label: 'Min', value: 440000 }, { label: 'Sen', value: 1080000, current: true }
    ];

    let selectedSupplierId = 'berkah';
    let auditRunning = false;
    let currentView = 'overview';
    let activeAuditId = null;
    let activePurchaseOrderId = null;
    let activePurchaseOrderPromise = null;
    let activityFilter = 'all';
    let activityDateFilter = '';

    function todayIsoDate() {
      return new Date().toISOString().split('T')[0];
    }

        const ACTIVITY_STORAGE_KEY = 'kulinara_activity_log_v1';

    function saveLocalActivity() {
      localStorage.setItem(ACTIVITY_STORAGE_KEY, JSON.stringify(activityLog));
    }

    let activityLog = (() => {
      try {
        const saved = localStorage.getItem(ACTIVITY_STORAGE_KEY);
        return saved ? JSON.parse(saved) : [];
      } catch {
        return [];
      }
    })();


    const pendingPo = {
      status: 'PENDING_APPROVAL',
      items: [
        { name: 'Beras Premium', emoji: '🍚', quantity: 50, unit: 'kg', price: 650000 },
        { name: 'Minyak Goreng', emoji: '🫗', quantity: 2, unit: 'jerigen', price: 500000 }
      ]
    };

    const viewTitles = { overview: 'Ringkasan operasional', inventory: 'Inventaris bahan baku', procurement: 'Pembelian Bahan Baku', audit: 'Riwayat Aktivitas' };
    const statusMeta = {
      good: { label: 'Aman', color: 'good', icon: '✓', fill: 'var(--good)' },
      warning: { label: 'Menipis', color: 'warning', icon: '!', fill: 'var(--warning)' },
      critical: { label: 'Kritis', color: 'critical', icon: '×', fill: 'var(--critical)' },
      insufficient: { label: 'Belum Cukup Data', color: 'insufficient', icon: '?', fill: 'var(--faint)' }
    };

    function calculateStatus(days) {
      if (days == null || Number.isNaN(days)) return 'insufficient';
      if (days < 3) return 'critical';
      if (days <= 7) return 'warning';
      return 'good';
    }

    function hydrateIcons(root = document) {
      root.querySelectorAll('[data-icon]').forEach((el) => {
        const name = el.getAttribute('data-icon');
        if (!el.children.length) el.innerHTML = icon(name, el.classList.contains('brand-mark') ? 22 : 16);
      });
    }

    function formatCurrency(value) {
      return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value).replace('IDR', 'Rp');
    }

    function formatNumber(value) { return new Intl.NumberFormat('id-ID').format(value); }

    function statusPill(status) {
      const meta = statusMeta[status];
      return `<span class="status-pill status-${meta.color}"><i></i>${meta.label}</span>`;
    }

    function coverageLabel(item) {
      return item.status === 'insufficient' || item.days == null ? '—' : `${item.days} hari`;
    }

    function activityStyle(type) {
      const styles = {
        approval: { color: '#fbcfe8', bg: 'rgba(251,207,232,.11)', line: 'rgba(251,207,232,.28)' },
        success: { color: '#68f0bc', bg: 'rgba(104,240,188,.1)', line: 'rgba(104,240,188,.25)' },
        tool: { color: '#7dd3fc', bg: 'rgba(51,140,237,.1)', line: 'rgba(51,140,237,.25)' },
        thought: { color: '#d6b4ff', bg: 'rgba(155,110,234,.1)', line: 'rgba(155,110,234,.25)' },
        warning: { color: '#ffd26c', bg: 'rgba(251,179,21,.1)', line: 'rgba(251,179,21,.25)' }
      };
      return styles[type] || styles.tool;
    }

    function formatActivityDate(dateStr) {
      if (!dateStr) return '';
      const parts = String(dateStr).split('-');
      if (parts.length === 3) {
        return `${parts[2]}/${parts[1]}/${parts[0]}`;
      }
      return dateStr;
    }

    function activityMarkup(item, index) {
      const style = activityStyle(item.type);
      const dateLabel = formatActivityDate(item.date || todayIsoDate());
      return `<div class="activity-item" style="--activity-color:${style.color};--activity-bg:${style.bg};--activity-line:${style.line};animation-delay:${Math.min(index * 35, 240)}ms"><div class="activity-rail"><span class="activity-icon">${icon(item.icon || 'activity', 12)}</span></div><div class="activity-main"><strong>${item.title}</strong><span>${item.detail}</span></div><time class="activity-time" style="text-align:right;white-space:nowrap">${dateLabel}<br />${item.time}</time></div>`;
    }

    function renderActivity() {
      const list = document.getElementById('activityList');
      const auditList = document.getElementById('auditActivityList');

      let filtered = activityFilter === 'all'
        ? activityLog
        : activityLog.filter(item => item.category === activityFilter);

      if (activityDateFilter) {
        filtered = filtered.filter(item => normalizeDateKey(item.date || todayIsoDate()) === normalizeDateKey(activityDateFilter));
      }

      if (list) {
        list.innerHTML = activityLog.length
          ? activityLog.slice(0, 5).map(activityMarkup).join('')
          : '<p style="color:var(--muted);font-size:13px;padding:14px 4px">Belum ada aktivitas terbaru.</p>';
      }
      if (auditList) {
        auditList.innerHTML = filtered.length
          ? filtered.map(activityMarkup).join('')
          : '<p style="color:var(--muted);font-size:13px;padding:18px 4px">Tidak ada aktivitas di filter ini.</p>';
      }
      const count = document.getElementById('auditEventCount');
      if (count) count.textContent = `${filtered.length} AKTIVITAS`;
      hydrateIcons();
    }

    function logSellerActivity(title, detail, type = 'tool', icon = 'activity', category = 'stok') {
      activityLog.unshift({
        type,
        category,
        title,
        detail,
        time: currentTime(),
        date: todayIsoDate(),
        icon
      });
      saveLocalActivity();
      renderActivity();
    }
    window.logSellerActivity = logSellerActivity;

        function renderStats() {
      const activeBranchId = window.stokmateActiveWarung?.id || 'pusat';
      const branchItems = inventory;
      const critical = branchItems.filter(item => item.status !== 'good').length;
      const criticalEl = document.getElementById('statCritical');
      const totalEl = document.getElementById('statTotalSku');
      const subtitle = document.getElementById('inventorySubtitle');
      if (subtitle) subtitle.textContent = `${branchItems.length} SKU · saldo, pemakaian, dan stock coverage warung`;
      if (criticalEl) criticalEl.textContent = critical;
      if (totalEl) totalEl.textContent = branchItems.length;

      const navBadge = document.querySelector('.nav-link[data-view="inventory"] span:last-child, .nav-link[data-view="inventory"] .badge, .nav-link[data-view="inventory"] .nav-badge');
      if (navBadge) navBadge.textContent = branchItems.length;
    }

    async function hydrateFromSupabase() {
      if (!window.stokmateSellerSession?.authenticated || !window.stokmateDb?.enabled) return;
      try {
        const remoteInventory = await window.stokmateDb.loadInventory();
        const remoteSuppliers = await window.stokmateDb.loadSupplierQuotes?.();
        if (remoteSuppliers?.length) {
          supplierQuotes = remoteSuppliers;
          renderSuppliers();
        }
                        const localSaved = loadLocalInventory();
        if (remoteInventory && remoteInventory.length > 0) {
          inventory.splice(0, inventory.length, ...remoteInventory);
          saveLocalInventory();
        } else if (localSaved && localSaved.length > 0) {
          inventory.splice(0, inventory.length, ...localSaved);
        }
        // Jangan di-splice(0, inventory.length) kalau dua-duanya kosong



          if (inventory.length === 0) {
          activityLog = [];
          pendingPo.items = [];
          supplierQuotes = [];
          renderSuppliers();

          spendData.forEach(item => { item.value = 0; });
          renderSpendChart();

          document.querySelectorAll('strong, span, div, p, b, h3').forEach(el => {
            if (el.children.length > 0) return;
            const t = el.textContent.trim();
            if (t === 'Rp 4,82 jt' || t === 'Rp 8,4 jt') el.textContent = 'Rp 0';
            if (t === '6,4 jam') el.textContent = '0 menit';
            if (/^\d+\s*SKU\s*·\s*\d+%$/.test(t)) el.textContent = '0 SKU · 0%';
            if (t === '+6,5% lebih baik dari') el.textContent = 'Belum ada riwayat';
          });

          const ringCopy = document.querySelector('.health-ring-copy strong');
          if (ringCopy) ringCopy.textContent = '0%';
          const ring = document.querySelector('.health-ring');
          if (ring) ring.style.background = 'conic-gradient(var(--mint) 0 0%, rgba(169,54,50,.12) 0% 100%)';
          document.querySelectorAll('.health-legend, .health-row, .health-breakdown').forEach(el => {
            el.querySelectorAll('span, strong').forEach(node => {
              if (/\d+\s*SKU/.test(node.textContent)) node.textContent = '0 SKU · 0%';
            });
          });

          const welcomeNote = document.querySelector('.welcome-copy p');
          if (welcomeNote) welcomeNote.innerHTML = 'Belum ada bahan baku yang tercatat untuk toko ini. Tambahkan inventaris atau jalankan audit stok.';
          const poBadge = document.querySelector('.nav-link[data-view="procurement"] .nav-count');
          if (poBadge) poBadge.textContent = '0';
          renderActivity();
          renderPoItems();
        }

        renderStats();
        renderCriticalList();
        renderInventoryRows();
        syncInventoryDatalist();
        renderOverviewMetrics();
        const footerLabel = document.querySelector('.sidebar-foot span:first-child');
        if (footerLabel) footerLabel.textContent = 'SUPABASE LIVE';
        showToast('Supabase aktif', `${remoteInventory.length} SKU dimuat dari database.`);
      } catch (error) {
        console.error('Supabase inventory load failed:', error);
        showToast('Supabase belum siap', 'Demo tetap memakai data lokal. Periksa schema dan config.js.');
      }
    }

    function renderSpendChart() {
      const chart = document.getElementById('spendChart');
      if (!chart) return;
      const max = Math.max(...spendData.map(item => item.value));
      chart.innerHTML = spendData.map((item, index) => `<div class="chart-column ${item.current ? 'current' : ''}"><div class="chart-bar-wrap"><div class="chart-bar" tabindex="0" data-tooltip-label="${item.label}" data-tooltip-value="${formatCurrency(item.value)}" style="height:${max > 0 ? Math.max(12, Math.round(item.value / max * 100)) : 2}%;animation-delay:${index * 60}ms" aria-label="${item.label}: ${formatCurrency(item.value)}"></div></div><span class="chart-day">${item.label}</span></div>`).join('');
      bindTooltips('.chart-bar');
    }

    function renderCriticalList() {
      const container = document.getElementById('criticalList');
      if (!container) return;
      const activeBranchId = window.stokmateActiveWarung?.id || 'pusat';
      const critical = inventory
        .filter(item => (!item.branchId || String(item.branchId) === String(activeBranchId)) && item.status !== 'good')
        .sort((a, b) => a.days - b.days)
        .slice(0, 3);
      container.innerHTML = critical.length ? critical.map(item => `<div class="critical-item" data-inventory-id="${item.id}" tabindex="0"><span class="food-thumb">${item.emoji}</span><div class="critical-copy"><strong>${item.name}</strong><span>${item.stock} ${item.unit} tersisa · pakai ${item.usage} / hari</span></div><div class="critical-days"><strong>${coverageLabel(item)}</strong><span>hari stok bertahan</span></div></div>`).join('') : '<p class="critical-empty">Semua bahan dalam level aman.</p>';
      container.querySelectorAll('[data-inventory-id]').forEach(bindInventoryOpen);
    }

    function renderInventoryRows() {
      const body = document.getElementById('inventoryRows');
      if (!body) return;
      const query = (document.getElementById('inventorySearch')?.value || '').trim().toLowerCase();
      const filter = document.getElementById('statusFilter')?.value || 'all';
      const activeBranchId = window.stokmateActiveWarung?.id || 'pusat';
      const filtered = inventory.filter(item => {
      const matchesBranch = true;
        const matchesQuery = !query || [item.id, item.name, item.category].some(value => value.toLowerCase().includes(query));
        return matchesBranch && matchesQuery && (filter === 'all' || item.status === filter);
      });

      body.innerHTML = filtered.map(item => {
        const meta = statusMeta[item.status];
        const percentage = Math.min(100, Math.round(item.stock / item.capacity * 100));
        const trendClass = item.trend < 0 ? 'trend-down' : 'trend-up';
        const trendText = item.trend === 0 ? 'stabil' : `${item.trend > 0 ? '+' : ''}${item.trend}%`;
        return `<tr data-inventory-id="${item.id}" tabindex="0"><td><div class="item-cell"><span class="food-thumb">${item.emoji}</span><div><strong>${item.name}</strong><span>${item.id} · ${item.category}</span></div></div></td><td class="stock-cell"><div class="stock-cell-top"><span class="table-number">${item.stock} ${item.unit}</span><span style="color:var(--faint);font-size:8px">${percentage}%</span></div><div class="mini-track"><div class="mini-fill" style="--width:${percentage}%;--fill:${meta.fill}"></div></div></td><td><span class="table-number" style="color:${item.status === 'critical' ? '#ff9b9b' : item.status === 'warning' ? '#ffd26c' : 'var(--text)'}">${coverageLabel(item)}</span></td><td><span class="table-number">${item.usage} ${item.unit}/hari</span><br /><span class="${trendClass}" style="font-size:8px">${trendText} vs. minggu lalu</span></td><td>${statusPill(item.status)}</td><td>${item.updated}</td></tr>`;
      }).join('');
      const count = document.getElementById('inventoryCount');
      if (count) count.textContent = filtered.length;
      body.querySelectorAll('[data-inventory-id]').forEach(bindInventoryOpen);
    }

    function renderPoItems() {
      const container = document.getElementById('poItems');
      if (!container) return;
      container.innerHTML = pendingPo.items.map(item => `<div class="po-item"><span class="po-item-emoji">${item.emoji}</span><div class="po-item-copy"><strong>${item.name}</strong><span>${item.quantity} ${item.unit} · harga terbaik</span></div><div class="po-item-price">${formatCurrency(item.price)}<span>subtotal</span></div></div>`).join('');
      const total = pendingPo.items.reduce((sum, item) => sum + item.price, 0);
      const totalEl = document.getElementById('poTotal');
      if (totalEl) totalEl.textContent = formatCurrency(total);
    }

    function renderSuppliers() {
      const cards = document.getElementById('supplierCards');
      const bars = document.getElementById('supplierBars');
      if (!cards || !bars) return;
      const max = Math.max(...supplierQuotes.map(supplier => supplier.total));
      cards.innerHTML = supplierQuotes.map(supplier => `<button class="supplier-card ${supplier.id === selectedSupplierId ? 'selected' : ''}" style="--supplier-color:${supplier.color}" data-supplier-id="${supplier.id}" type="button"><span class="supplier-mark" style="--supplier-color:${supplier.color}">${supplier.initials}</span><div><strong>${supplier.name}</strong><span>${supplier.short} · ★ ${supplier.rating}</span></div><b>${formatCurrency(supplier.total)}<small> total</small></b></button>`).join('');
      bars.innerHTML = supplierQuotes.map(supplier => `<div class="supplier-bar-row"><span class="supplier-bar-label">${supplier.name}</span><div class="supplier-bar-track"><div class="supplier-bar" tabindex="0" data-tooltip-label="${supplier.name}" data-tooltip-value="${formatCurrency(supplier.total)} · ${supplier.eta}" style="--width:${Math.round(supplier.total / max * 100)}%;--bar-color:${supplier.color}" aria-label="${supplier.name}: ${formatCurrency(supplier.total)}"></div></div><span class="supplier-bar-value">${formatCurrency(supplier.total)}</span></div>`).join('');
      cards.querySelectorAll('[data-supplier-id]').forEach(card => card.addEventListener('click', () => selectSupplier(card.dataset.supplierId)));
      bindTooltips('.supplier-bar');
    }

    function selectSupplier(id) {
      const supplier = supplierQuotes.find(item => item.id === id);
      if (!supplier) return;
      selectedSupplierId = id;
      const name = document.getElementById('selectedSupplierName');
      const meta = document.getElementById('selectedSupplierMeta');
      const mark = document.getElementById('selectedSupplierMark');
      if (name) name.textContent = supplier.name;
      if (meta) meta.textContent = `${supplier.note} · ${supplier.eta}`;
      if (mark) { mark.textContent = supplier.initials; mark.style.setProperty('--supplier-color', supplier.color); }
      const base = supplierQuotes[0].total;
      const ratio = supplier.total / base;
      pendingPo.items[0].price = Math.round(650000 * ratio);
      pendingPo.items[1].price = Math.round(500000 * ratio);
      renderPoItems();
      renderSuppliers();
      logSellerActivity('Supplier dipilih', `Memilih ${supplier.name} untuk draf belanja`, 'tool', 'cart', 'po');
      showToast('Supplier diperbarui', `${supplier.name} dipilih untuk simulasi draf PO.`);
    }

    function bindInventoryOpen(element) {
      const open = () => openInventoryDetail(element.dataset.inventoryId);
      element.addEventListener('click', open);
      element.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); } });
    }

    function openAddInventoryModal() {
      const warungs = window.stokmateAllWarungs?.length
        ? window.stokmateAllWarungs
        : [{ id: 'pusat', name: document.querySelector('.workspace-copy strong')?.textContent || 'Cabang Utama' }];
      const activeId = window.stokmateActiveWarung?.id || warungs[0].id;
      const branchOptions = warungs.map(w => `<option value="${w.id}" ${String(w.id) === String(activeId) ? 'selected' : ''}>${w.name}</option>`).join('');

      showModal(`
        <div class="modal-card">
          <button class="modal-close" data-close-modal type="button" aria-label="Tutup">${icon('x', 14)}</button>
          <div class="modal-head">
            <span class="modal-eyebrow">INVENTARIS BARU</span>
            <h3>Tambah bahan baku</h3>
            <p>Masukkan saldo awal dan rata-rata pemakaian harian.</p>
          </div>
          <form id="addInventoryForm" class="modal-body po-form-grid">
            <label class="form-label">Cabang
              <select id="invBranch" required>${branchOptions}</select>
            </label>
            <label class="form-label">Nama bahan
              <input id="invName" required placeholder="Contoh: Biji Kopi Arabica" />
            </label>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
              <label class="form-label">Kategori
                <input id="invCategory" required placeholder="Contoh: Bahan utama" value="Bahan baku" />
              </label>
              <label class="form-label">Satuan
                <input id="invUnit" required placeholder="kg / liter / botol" value="kg" />
              </label>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px">
              <label class="form-label">Stok saat ini
                <input id="invStock" type="number" step="any" min="0" required value="0" />
              </label>
              <label class="form-label">Kapasitas maks
                <input id="invCapacity" type="number" step="any" min="1" required value="20" />
              </label>
              <label class="form-label">Pemakaian / hari
                <input id="invUsage" type="number" step="any" min="0" required value="1" />
              </label>
            </div>
            <div class="modal-actions" style="padding:12px 0 0;border-top:0">
              <button class="secondary-btn" data-close-modal type="button">Batal</button>
              <button class="primary-btn" type="submit"><span class="btn-icon">${icon('check', 14)}</span>Simpan bahan</button>
            </div>
          </form>
        </div>
      `);

      document.getElementById('addInventoryForm')?.addEventListener('submit', (event) => {
        event.preventDefault();
        const stock = Number(document.getElementById('invStock').value);
        const capacity = Math.max(Number(document.getElementById('invCapacity').value), stock, 1);
        const usage = Number(document.getElementById('invUsage').value);
        const days = usage > 0 ? Number((stock / usage).toFixed(1)) : null;

        const branchSelect = document.getElementById('invBranch');
        const newItem = {
          id: `SKU-${String(inventory.length + 1).padStart(3, '0')}`,
          branchId: branchSelect.value,
          branchName: branchSelect.options[branchSelect.selectedIndex]?.text || '',
          name: document.getElementById('invName').value.trim(),
          category: document.getElementById('invCategory').value.trim(),
          emoji: '📦',
          stock,
          capacity,
          unit: document.getElementById('invUnit').value.trim(),
          usage,
          days,
          status: calculateStatus(days),
          trend: 0,
          updated: 'Baru saja'
        };

        inventory.unshift(newItem);
        saveLocalInventory();
        renderStats();
        renderCriticalList();
        renderInventoryRows();
        syncInventoryDatalist();
        closeModal();
        showToast('Bahan ditambahkan', `${newItem.name} (${newItem.stock} ${newItem.unit}) masuk ke inventaris.`);
        logSellerActivity('Bahan baku ditambahkan', `${newItem.name} (${newItem.stock} ${newItem.unit})`, 'success', 'boxes', 'stok');
      });
    }

    function openInventoryDetail(id) {
      const item = inventory.find(entry => entry.id === id);
      if (!item) return;
      const meta = statusMeta[item.status];
      showModal(`
        <div class="modal-card">
          <button class="modal-close" data-close-modal type="button" aria-label="Tutup">${icon('x', 14)}</button>
          <div class="modal-head">
            <span class="modal-eyebrow">${item.id} · Detail SKU</span>
            <h3>${item.emoji} ${item.name}</h3>
            <p>${item.category} · terakhir diperbarui ${item.updated}</p>
          </div>
          <div class="modal-body">
            <div class="detail-grid">
              <div class="detail-stat"><span>Stok saat ini</span><strong>${item.stock} ${item.unit}</strong></div>
              <div class="detail-stat"><span>Estimasi stok bertahan</span><strong style="color:${meta.fill}">${coverageLabel(item)}</strong></div>
              <div class="detail-stat"><span>Pakai per hari</span><strong>${item.usage} ${item.unit}</strong></div>
            </div>
            <form id="updateStockForm" class="po-form-grid" style="margin-top:14px">
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
                <label class="form-label">Update stok (${item.unit})
                  <input id="editInvStock" type="number" step="any" min="0" required value="${item.stock}" />
                </label>
                <label class="form-label">Update pemakaian / hari (${item.unit})
                  <input id="editInvUsage" type="number" step="any" min="0" required value="${item.usage}" />
                </label>
              </div>
              <button class="primary-btn" type="submit" style="justify-self:start">
                <span class="btn-icon">${icon('check', 14)}</span>Simpan perubahan stok
              </button>
            </form>
          </div>
          <div class="modal-actions">
            <button class="secondary-btn" data-close-modal type="button">Tutup</button>
            <button class="primary-btn" data-action="open-po" type="button"><span class="btn-icon">${icon('clipboard', 14)}</span>Buka Pembelian Bahan Baku</button>
          </div>
        </div>
      `);

      document.getElementById('updateStockForm')?.addEventListener('submit', (event) => {
        event.preventDefault();
        item.stock = Number(document.getElementById('editInvStock').value);
        item.usage = Number(document.getElementById('editInvUsage').value);
        item.capacity = Math.max(item.capacity, item.stock);
        item.days = item.usage > 0 ? Number((item.stock / item.usage).toFixed(1)) : null;
        item.status = calculateStatus(item.days);
        item.updated = 'Baru saja';
        saveLocalInventory();

        renderStats();
        renderCriticalList();
        renderInventoryRows();
        closeModal();
        showToast('Stok diperbarui', `${item.name} sekarang ${item.stock} ${item.unit}.`);
        logSellerActivity('Stok diperbarui', `${item.name} diubah jadi ${item.stock} ${item.unit}`, 'tool', 'activity', 'stok');
      });
    }

    function showModal(content, rootClass = '') {
      const root = document.getElementById('modalRoot');
      root.innerHTML = `<div class="modal-backdrop" data-close-modal></div><div class="modal-shell ${rootClass}">${content}</div>`;
      root.classList.add('is-open');
      root.setAttribute('aria-hidden', 'false');
      document.body.classList.add('modal-open');
      hydrateIcons(root);
      root.querySelectorAll('[data-close-modal]').forEach(button => button.addEventListener('click', closeModal));
      root.querySelectorAll('[data-action="open-po"]').forEach(button => button.addEventListener('click', () => { closeModal(); setTimeout(openApprovalModal, 100); }));
    }

    function closeModal() {
      const root = document.getElementById('modalRoot');
      root.classList.remove('is-open');
      root.setAttribute('aria-hidden', 'true');
      root.innerHTML = '';
      document.body.classList.remove('modal-open');
    }

    function openApprovalModal() {
      if (pendingPo.status !== 'PENDING_APPROVAL') {
        showToast('PO tidak dapat diedit', `Status saat ini ${pendingPo.status}. Audit baru diperlukan untuk membuat draf berikutnya.`);
        return;
      }
      const supplier = supplierQuotes.find(item => item.id === selectedSupplierId) || supplierQuotes[0];
      const itemRows = pendingPo.items.map((item, index) => `<div class="edit-item"><span class="po-item-emoji">${item.emoji}</span><div class="edit-item-copy"><strong>${item.name}</strong><span>Rekomendasi agent · ${item.unit}</span></div><input class="edit-quantity" data-po-quantity="${index}" type="number" min="1" value="${item.quantity}" aria-label="Jumlah ${item.name}" /></div>`).join('');
      showModal(`<div class="modal-card wide"><button class="modal-close" data-close-modal type="button" aria-label="Tutup">${icon('x', 14)}</button><div class="modal-head"><span class="modal-eyebrow">Human-in-the-loop checkpoint</span><h3>Review & setujui draf PO</h3><p>KULINARA sudah menemukan pilihan terbaik. Periksa kuantitas dan supplier sebelum pesanan dikirim.</p></div><div class="modal-body"><div class="po-form-grid"><div><div class="form-section-title"><span>ITEM YANG DIREKOMENDASIKAN</span><span>EDITABLE</span></div>${itemRows}</div><label class="form-label">Supplier pengiriman<select id="modalSupplierSelect">${supplierQuotes.map(entry => `<option value="${entry.id}" ${entry.id === supplier.id ? 'selected' : ''}>${entry.name} — ${formatCurrency(entry.total)}</option>`).join('')}</select></label><label class="form-label">Catatan untuk supplier<textarea id="poNote" placeholder="Tambahkan instruksi opsional...">Kirim sebelum jam operasional siang warung ini.</textarea></label></div><div class="modal-total"><span>Total estimasi setelah perubahan</span><strong id="modalTotal">${formatCurrency(supplier.total)}</strong></div></div><div class="modal-actions"><button class="secondary-btn" data-close-modal type="button">Batal</button><button class="primary-btn" id="approvePoButton" type="button"><span class="btn-icon">${icon('check', 14)}</span>Setujui PO</button></div></div>`);
      const recalc = () => {
        const selected = supplierQuotes.find(entry => entry.id === document.getElementById('modalSupplierSelect').value) || supplier;
        const baseTotal = selected.total;
        const quantities = [...document.querySelectorAll('[data-po-quantity]')].map(input => Number(input.value) || 0);
        const originalQuantities = pendingPo.items.map(item => item.quantity);
        const quantityRatio = quantities.reduce((sum, value, index) => sum + (value / Math.max(originalQuantities[index], 1)), 0) / originalQuantities.length;
        const total = Math.round(baseTotal * Math.max(quantityRatio, .05));
        document.getElementById('modalTotal').textContent = formatCurrency(total);
      };
      document.getElementById('modalSupplierSelect').addEventListener('change', recalc);
      document.querySelectorAll('[data-po-quantity]').forEach(input => input.addEventListener('input', recalc));
      document.getElementById('approvePoButton').addEventListener('click', approvePo);
    }

    function approvePo() {
      if (pendingPo.status !== 'PENDING_APPROVAL') return;
      const quantities = [...document.querySelectorAll('[data-po-quantity]')].map(input => Number(input.value) || 1);
      pendingPo.items.forEach((item, index) => { item.quantity = quantities[index]; });
      pendingPo.status = 'APPROVED';
      const selected = supplierQuotes.find(entry => entry.id === document.getElementById('modalSupplierSelect')?.value) || supplierQuotes[0];
      selectedSupplierId = selected.id;
      if (window.stokmateDb?.enabled) {
        const total = pendingPo.items.reduce((sum, item) => sum + item.price, 0);
        activePurchaseOrderPromise = window.stokmateDb.createPurchaseOrder({ supplierId: selected.id, total, note: document.getElementById('poNote')?.value }).then(async id => {
          activePurchaseOrderId = id;
          await window.stokmateDb.transitionPurchaseOrder(id, 'APPROVED');
          return id;
        });
        activePurchaseOrderPromise.catch(error => console.error('Supabase purchase order approval failed:', error));
      }
      logSellerActivity('PO disetujui pemilik', `${selected.name} · siap dikirim setelah approval`, 'success', 'check', 'po');
      updatePoState();
      closeModal();
      showToast('PO disetujui', 'Approval manusia tercatat. Klik "Kirim ke supplier" untuk mengeksekusi pengiriman.');
    }

    async function sendPo() {
      if (pendingPo.status !== 'APPROVED') {
        showToast('Approval diperlukan', 'PO harus disetujui pemilik sebelum dikirim ke supplier.');
        return;
      }
      const selected = supplierQuotes.find(entry => entry.id === selectedSupplierId) || supplierQuotes[0];
      if (window.stokmateDb?.enabled) {
        try {
          const remoteId = activePurchaseOrderId || (activePurchaseOrderPromise ? await activePurchaseOrderPromise : null);
          if (remoteId) await window.stokmateDb.transitionPurchaseOrder(remoteId, 'SENT');
        } catch (error) {
          console.error('Supabase purchase order send failed:', error);
          showToast('PO lokal terkirim', 'Supabase gagal menerima status SENT. Periksa policy database.');
        }
      }
      pendingPo.status = 'SENT';
      logSellerActivity('PO dikirim ke supplier', `${selected.name} menerima pesanan · ${formatCurrency(selected.total)}`, 'success', 'check', 'po');
      updatePoState();
      showToast('Purchase Order terkirim', 'Status PO berubah menjadi SENT dan tercatat di Riwayat Aktivitas.');
    }

    function rejectPo() {
      if (pendingPo.status !== 'PENDING_APPROVAL') {
        showToast('Aksi tidak tersedia', 'Hanya PO berstatus PENDING_APPROVAL yang dapat ditolak.');
        return;
      }
      pendingPo.status = 'REJECTED';
      logSellerActivity('Draf PO ditolak pemilik', 'Tidak ada transaksi yang dibuat', 'warning', 'x', 'po');
      updatePoState();
      showToast('Draf PO ditolak', 'Tidak ada uang yang keluar. Agent siap menunggu instruksi baru.');
    }

    function updatePoState() {
      const status = document.getElementById('poStatusText');
      if (status) status.textContent = pendingPo.status;
      const badge = document.querySelector('.po-panel .approval-badge');
      const badgeLabels = { PENDING_APPROVAL: 'HITL GATE', APPROVED: 'APPROVED · SIAP DIKIRIM', SENT: 'TERKIRIM', REJECTED: 'DITOLAK' };
      if (badge) {
        badge.innerHTML = `<i></i>${badgeLabels[pendingPo.status] || pendingPo.status}`;
        badge.classList.toggle('approval-badge-success', pendingPo.status === 'APPROVED' || pendingPo.status === 'SENT');
      }
      const rejectButton = document.querySelector('.po-panel .po-actions [data-action="reject-po"]');
      if (rejectButton) rejectButton.disabled = pendingPo.status !== 'PENDING_APPROVAL';
      const actionButton = document.querySelector('.po-panel .po-actions .primary-btn');
      if (actionButton) {
        const isApproved = pendingPo.status === 'APPROVED';
        const isLocked = pendingPo.status === 'SENT' || pendingPo.status === 'REJECTED';
        actionButton.dataset.action = isApproved ? 'send-po' : 'open-po';
        actionButton.disabled = isLocked;
        actionButton.innerHTML = isApproved
          ? `<span class="btn-icon">${icon('check', 14)}</span>Kirim ke supplier`
          : pendingPo.status === 'SENT'
            ? `<span class="btn-icon">${icon('check', 14)}</span>Sudah terkirim`
            : `<span class="btn-icon">${icon('check', 14)}</span>Edit & setujui`;
      }
      renderPoItems();
    }

    function currentTime() { return new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); }

    function runAudit() {
      if (auditRunning) return;
      auditRunning = true;
      activeAuditId = null;
      if (window.stokmateDb?.enabled) {
        window.stokmateDb.createAuditRun().then(id => { activeAuditId = id; }).catch(error => console.error('Supabase audit start failed:', error));
      }
      const sequence = [
        { type: 'thought', category: 'stok', title: 'Memulai cek stok', detail: 'Menyiapkan pemeriksaan bahan baku sebelum jam ramai', icon: 'spark' },
        { type: 'tool', category: 'stok', title: 'Membaca data stok', detail: `Memeriksa ${inventory.length} bahan baku yang tercatat`, icon: 'boxes' },
        { type: 'tool', category: 'stok', title: 'Menghitung pemakaian harian', detail: 'Menganalisis rata-rata pemakaian 7 hari terakhir', icon: 'activity' },
        { type: 'tool', category: 'po', title: 'Membandingkan harga supplier', detail: 'Mencari penawaran terbaik dari 3 supplier', icon: 'cart' },
        { type: 'success', category: 'po', title: 'Draf belanja siap ditinjau', detail: 'Rekomendasi restock siap disetujui pemilik', icon: 'clipboard' }
      ];
      document.querySelectorAll('[data-action="run-audit"]').forEach(button => { button.classList.add('is-loading'); button.disabled = true; });
      const label = document.getElementById('agentStateLabel');
      if (label) label.textContent = 'RUNNING';
      const summary = document.getElementById('activitySummary');
      if (summary) summary.textContent = 'Sedang memeriksa stok...';
      sequence.forEach((step, index) => {
        setTimeout(() => {
          activityLog.unshift({ ...step, time: currentTime(), date: todayIsoDate() });
          if (activeAuditId && window.stokmateDb?.enabled) {
            window.stokmateDb.appendAuditEvent(activeAuditId, step).catch(error => console.error('Supabase audit event failed:', error));
          }
          renderActivity();
          if (index === sequence.length - 1) {
            auditRunning = false;
            pendingPo.status = 'PENDING_APPROVAL';
            document.querySelectorAll('[data-action="run-audit"]').forEach(button => { button.classList.remove('is-loading'); button.disabled = false; });
            if (label) label.textContent = 'STANDBY';
            if (summary) summary.textContent = 'Draf PO baru menunggu review pemilik';
            updatePoState();
            if (activeAuditId && window.stokmateDb?.enabled) {
              window.stokmateDb.finishAuditRun(activeAuditId).catch(error => console.error('Supabase audit finish failed:', error));
              activeAuditId = null;
            }
            addTimeSaved(15); // misal 1x audit stok hemat 15 menit

            showToast('Pengecekan selesai', 'Draf belanja siap ditinjau di menu Pembelian Bahan Baku.');
          }
        }, 680 * (index + 1));
      });
    }

        // Simpan riwayat chat sementara di sesi ini
    let commandChatHistory = [
      {
        role: 'ai',
        text: 'Halo! Aku asisten operasional KULINARA. Coba tanya: "stok apa yang kritis?", "berapa total SKU?", atau suruh "jalankan audit".'
      }
    ];

    async function askCommandAi(message) {
      // TODO: Nanti kalau API sudah siap, tinggal aktifkan fetch() ke API kamu di sini.
      // Contoh:
      // const res = await fetch('/api/seller-chat', {
      //   method: 'POST',
      //   headers: { 'Content-Type': 'application/json' },
      //   body: JSON.stringify({ message, inventory })
      // });
      // const data = await res.json();
      // return data.reply;

      const lower = message.toLowerCase();

      if (lower.includes('audit') || lower.includes('cek stok')) {
        setTimeout(() => runAudit(), 400);
        return 'Siap! Aku sedang menjalankan audit stok sekarang. Pantau hasilnya di Live agent activity ya.';
      }

      if (lower.includes('kritis') || lower.includes('menipis') || lower.includes('habis') || lower.includes('restock')) {
        const lowItems = inventory
          .filter(item => item.status === 'critical' || item.status === 'warning')
          .sort((a, b) => (a.days ?? 999) - (b.days ?? 999));
        if (!lowItems.length) return 'Aman! Saat ini belum ada bahan baku yang kritis atau menipis.';
        return `Ada <strong>${lowItems.length} bahan</strong> yang perlu perhatian:<br>` +
          lowItems.slice(0, 5).map(i => `• <strong>${i.name}</strong>: ${i.stock} ${i.unit} (${coverageLabel(i)})`).join('<br>');
      }

      if (lower.includes('total') || lower.includes('sku') || lower.includes('inventaris') || lower.includes('stok')) {
        const good = inventory.filter(i => i.status === 'good').length;
        const warn = inventory.filter(i => i.status === 'warning').length;
        const crit = inventory.filter(i => i.status === 'critical').length;
        return `Saat ini tercatat <strong>${inventory.length} SKU</strong>:<br>• Aman: ${good}<br>• Menipis: ${warn}<br>• Kritis: ${crit}`;
      }

      if (lower.includes('belanja') || lower.includes('pengeluaran') || lower.includes('beli') || lower.includes('po')) {
        const nowMonth = todayIsoDate().slice(0, 7);
        const monthlySpend = purchaseHistory
          .filter(p => String(normalizeDateKey(p.date)).startsWith(nowMonth))
          .reduce((sum, p) => sum + Number(p.price || 0), 0);
        return `Total belanja bahan baku bulan ini: <strong>${formatCurrency(monthlySpend)}</strong> (${purchaseHistory.length} transaksi tercatat).`;
      }

      if (lower.includes('riwayat') || lower.includes('aktivitas') || lower.includes('log')) {
        const recent = activityLog.slice(0, 3);
        if (!recent.length) return 'Belum ada aktivitas yang tercatat.';
        return 'Aktivitas terbaru:<br>' + recent.map(a => `• <strong>${a.title}</strong> (${a.time})`).join('<br>');
      }

      return 'Aku belum terhubung ke API AI penuh, jadi sementara aku bisa bantu cek: <strong>"stok kritis"</strong>, <strong>"total SKU"</strong>, <strong>"belanja bulan ini"</strong>, <strong>"riwayat aktivitas"</strong>, atau perintah <strong>"jalankan audit"</strong>.';
    }

    function renderCommandChat() {
      const box = document.getElementById('commandChat');
      if (!box) return;
      box.innerHTML = commandChatHistory
        .map(msg => `<div class="chat-bubble ${msg.role}">${msg.role === 'user' ? String(msg.text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c])) : msg.text}</div>`)
        .join('');
      box.scrollTop = box.scrollHeight;
    }

    function openCommandPalette() {
      if (!window.stokmateSellerSession?.authenticated) {
        document.querySelector('[data-market-action="account"]')?.click();
        return;
      }

      showModal(`
        <div class="modal-card">
          <button class="modal-close" data-close-modal type="button" aria-label="Tutup">${icon('x', 14)}</button>
          <div class="modal-head">
            <div class="market-ai-head" style="border-bottom:0;padding-bottom:0">
              <span class="ai-orb">✦</span>
              <div>
                <span class="modal-eyebrow" style="display:block">Command Center</span>
                <h3 style="margin:2px 0 0;font-size:18px">KULINARA Assistant</h3>
                <span style="font-size:11px;color:var(--muted)">Mode lokal (siap disambung ke API)</span>
              </div>
            </div>
          </div>
          <div class="modal-body" style="padding-top:12px">
            <div class="chat-messages" id="commandChat" style="height:280px;max-height:50vh;overflow-y:auto;padding:4px 2px 14px"></div>
            <form class="chat-form" id="commandChatForm" style="margin-top:4px">
              <input id="commandChatInput" placeholder="Tanya stok kritis, total SKU, atau jalankan audit..." autocomplete="off" />
              <button type="submit">Kirim</button>
            </form>
          </div>
        </div>
      `);

      renderCommandChat();
      const input = document.getElementById('commandChatInput');
      input?.focus();

      document.getElementById('commandChatForm')?.addEventListener('submit', async (event) => {
        event.preventDefault();
        const text = input?.value.trim();
        if (!text) return;
        input.value = '';

        commandChatHistory.push({ role: 'user', text });
        renderCommandChat();

        const reply = await askCommandAi(text);
        commandChatHistory.push({ role: 'ai', text: reply });
        renderCommandChat();
      });
    }


    function openNotifications() {
      if (!window.stokmateSellerSession?.authenticated) {
        document.querySelector('[data-market-action="account"]')?.click();
        return;
      }
      const itemsHtml = activityLog.length
        ? activityLog.slice(0, 5).map(activityMarkup).join('')
        : '<p style="color:var(--muted);font-size:13px;padding:16px 0;text-align:center">Belum ada notifikasi baru saat ini.</p>';
      const inboxCount = activityLog.length ? `${Math.min(activityLog.length, 5)} baru` : 'Kosong';

      showModal(`<div class="modal-card"><button class="modal-close" data-close-modal type="button" aria-label="Tutup">${icon('x', 14)}</button><div class="modal-head"><span class="modal-eyebrow">Inbox · ${inboxCount}</span><h3>Notifikasi workspace</h3><p>Update yang perlu diketahui sebelum operasional dimulai.</p></div><div class="modal-body"><div class="activity-list" style="max-height:55vh;overflow-y:auto;margin:0">${itemsHtml}</div></div><div class="modal-actions"><button class="primary-btn" data-close-modal type="button">Tandai semua terbaca</button></div></div>`);
      hydrateIcons();
    }

    function switchView(view) {
      currentView = view;
      document.querySelectorAll('[data-view-panel]').forEach(panel => panel.classList.toggle('active', panel.dataset.viewPanel === view));
      document.querySelectorAll('.nav-link[data-view]').forEach(link => link.classList.toggle('active', link.dataset.view === view));
      const heading = document.getElementById('pageHeading');
      if (heading) heading.textContent = viewTitles[view] || viewTitles.overview;
      document.getElementById('contentScroll')?.scrollTo({ top: 0, behavior: 'smooth' });
      document.getElementById('sidebar')?.classList.remove('open');
    }

    function showToast(title, message) {
      const stack = document.getElementById('toastStack');
      const toast = document.createElement('div');
      toast.className = 'toast';
      toast.innerHTML = `<span class="toast-icon">${icon('check', 13)}</span><div class="toast-copy"><strong></strong><span></span></div>`;
      toast.querySelector('strong').textContent = title;
      toast.querySelector('span:not(.toast-icon)').textContent = message;
      stack.appendChild(toast);
      setTimeout(() => { toast.classList.add('removing'); setTimeout(() => toast.remove(), 250); }, 4200);
    }

    function bindTooltips(selector) {
      const tooltip = document.getElementById('chartTooltip');
      document.querySelectorAll(selector).forEach(element => {
        const show = event => {
          tooltip.querySelector('strong').textContent = element.dataset.tooltipLabel || '';
          tooltip.querySelector('span').textContent = element.dataset.tooltipValue || '';
          tooltip.classList.add('visible');
          move(event);
        };
        const move = event => {
          const x = event.clientX || element.getBoundingClientRect().left;
          const y = event.clientY || element.getBoundingClientRect().top;
          tooltip.style.left = `${Math.min(window.innerWidth - 210, Math.max(8, x))}px`;
          tooltip.style.top = `${Math.min(window.innerHeight - 65, Math.max(8, y))}px`;
        };
        const hide = () => tooltip.classList.remove('visible');
        element.addEventListener('mouseenter', show);
        element.addEventListener('mousemove', move);
        element.addEventListener('mouseleave', hide);
        element.addEventListener('focus', show);
        element.addEventListener('blur', hide);
      });
    }

    function exportCsv(filename, headers, rows) {
      const clean = value => String(value ?? '')
        .replace(/\u00a0/g, ' ')
        .replace(/·/g, '-')
        .replaceAll('"', '""');
      const csv = [headers, ...rows]
        .map(row => row.map(value => `"${clean(value)}"`).join(';'))
        .join('\r\n');
      const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
      logSellerActivity('Export CSV', `File ${filename} diunduh`, 'tool', 'download', 'stok');
      showToast('Export siap', `${filename} berhasil diunduh.`);
    }

    function exportInventory() {
      exportCsv('stokmate-inventory-demo.csv', ['SKU', 'Item', 'Kategori', 'Stok', 'Unit', 'Pemakaian per hari', 'Hari stok bertahan', 'Status'], inventory.map(item => [item.id, item.name, item.category, item.stock, item.unit, item.usage, item.days, statusMeta[item.status].label]));
    }

    function exportAudit() {
      exportCsv('stokmate-riwayat-aktivitas.csv', ['Tanggal', 'Waktu', 'Kategori', 'Aktivitas', 'Detail', 'Tipe'], activityLog.map(item => [item.date || todayIsoDate(), item.time, item.category || '-', item.title, item.detail, item.type]));
    }

    function hydrateAmbient() {
      const field = document.getElementById('sparkField');
      for (let i = 0; i < 24; i += 1) {
        const dot = document.createElement('span');
        dot.style.left = `${Math.random() * 100}%`;
        dot.style.top = `${Math.random() * 100}%`;
        dot.style.setProperty('--duration', `${5 + Math.random() * 8}s`);
        dot.style.setProperty('--delay', `${-Math.random() * 8}s`);
        field.appendChild(dot);
      }
    }

    document.addEventListener('click', event => {
      const viewButton = event.target.closest('.nav-link[data-view]');
      if (viewButton) {
        if (!window.stokmateSellerSession?.authenticated) {
          document.querySelector('[data-market-action="account"]')?.click();
          return;
        }
        switchView(viewButton.dataset.view);
      }
      const actionButton = event.target.closest('[data-action]');
      if (!actionButton) return;
      const action = actionButton.dataset.action;
      if (!window.stokmateSellerSession?.authenticated && action !== 'open-command') {
        document.querySelector('[data-market-action="account"]')?.click();
        return;
      }
      if (action === 'run-audit') runAudit();
      if (action === 'open-command') openCommandPalette();
      if (action === 'open-inventory') switchView('inventory');
      if (action === 'open-audit') switchView('audit');
      if (action === 'open-po') { switchView('procurement'); setTimeout(openApprovalModal, 120); }
      if (action === 'send-po') sendPo();
      if (action === 'reject-po') rejectPo();
      if (action === 'add-inventory') openAddInventoryModal();
      if (action === 'export-inventory') exportInventory();
      if (action === 'export-audit') exportAudit();
      if (action === 'clear-audit') { activityLog = []; saveLocalActivity(); renderActivity(); showToast('Riwayat dibersihkan', 'Aktivitas baru akan otomatis muncul kembali.'); }
    });

    document.getElementById('notificationButton').addEventListener('click', openNotifications);
    document.getElementById('mobileMenu').addEventListener('click', () => document.getElementById('sidebar').classList.toggle('open'));
    document.getElementById('closeSidebarBtn')?.addEventListener('click', () => {
      document.getElementById('sidebar')?.classList.remove('open');
    });
    document.getElementById('inventorySearch').addEventListener('input', renderInventoryRows);
    document.getElementById('statusFilter').addEventListener('change', renderInventoryRows);
    document.querySelectorAll('[data-period]').forEach(button => button.addEventListener('click', () => {
      document.querySelectorAll('[data-period]').forEach(item => item.classList.remove('active'));
      button.classList.add('active');
      logSellerActivity('Periode diubah', `Filter periode: ${button.textContent}`, 'thought', 'clock', 'stok');
      showToast('Periode diperbarui', `Dashboard menampilkan data ${button.textContent.toLowerCase()}.`);
    }));
    document.querySelectorAll('[data-branch]').forEach(button => button.addEventListener('click', () => {
      document.querySelectorAll('[data-branch]').forEach(item => item.classList.remove('active'));
      button.classList.add('active');
      logSellerActivity('Cabang diubah', `Filter aktif: ${button.textContent}`, 'thought', 'grid', 'stok');
      showToast('Cabang diperbarui', `Filter aktif: ${button.textContent}.`);
    }));
    document.querySelectorAll('[data-activity-filter]').forEach(button => button.addEventListener('click', () => {
      document.querySelectorAll('[data-activity-filter]').forEach(item => item.classList.remove('active'));
      button.classList.add('active');
      activityFilter = button.dataset.activityFilter;
      renderActivity();
    }));
    document.addEventListener('input', event => {
      if (event.target.id === 'auditDateFilter') {
        activityDateFilter = event.target.value;
        renderActivity();
      }
    });
    document.addEventListener('change', event => {
      if (event.target.id === 'auditDateFilter') {
        activityDateFilter = event.target.value;
        renderActivity();
      }
    });
    document.addEventListener('click', event => {
      if (event.target.closest('#resetAuditDateFilter')) {
        const input = document.getElementById('auditDateFilter');
        if (input) input.value = '';
        activityDateFilter = '';
        renderActivity();
      }
    });
    document.addEventListener('keydown', event => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); openCommandPalette(); }
      if (event.key === 'Escape') closeModal();
    });
    window.addEventListener('pointermove', event => {
      document.body.style.setProperty('--mx', `${event.clientX}px`);
      document.body.style.setProperty('--my', `${event.clientY}px`);
      const target = event.target.closest('[data-tilt]');
      document.querySelectorAll('[data-tilt]').forEach(card => {
        if (card !== target) card.style.transform = '';
      });
      if (target && window.matchMedia('(pointer:fine)').matches) {
        const rect = target.getBoundingClientRect();
        const rotateX = ((event.clientY - rect.top) / rect.height - .5) * -2.5;
        const rotateY = ((event.clientX - rect.left) / rect.width - .5) * 2.5;
        target.style.transform = `perspective(900px) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;
      }
    });

        hydrateIcons();
    hydrateAmbient();

    const initialLocalInventory = loadLocalInventory();
    if (initialLocalInventory) {
      inventory.splice(0, inventory.length, ...initialLocalInventory);
    }

    syncSellerLockState();
    renderStats();
    renderActivity();
    renderSpendChart();
    renderCriticalList();
    renderInventoryRows();
    renderPoItems();
    renderSuppliers();

    if (window.stokmateSellerSession.authenticated) hydrateFromSupabase();

    window.renderInventoryRows = renderInventoryRows;
    window.renderStats = renderStats;
    window.renderCriticalList = renderCriticalList;

    function showLoadingScreen(text = 'Memuat workspace...', duration = null) {
      let loader = document.getElementById('appLoadingScreen');
      if (!loader) {
        loader = document.createElement('div');
        loader.id = 'appLoadingScreen';
        loader.style.cssText = `
          position:fixed;inset:0;z-index:9999;
          display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;
          background:var(--bg, #f9f6f2);color:var(--text, #1f1b18);
          transition:opacity .35s ease, visibility .35s ease;
        `;
        loader.innerHTML = `
          <div style="width:42px;height:42px;border-radius:50%;border:3px solid rgba(169,54,50,.15);border-top-color:#a93632;animation:kulinaraSpin .8s linear infinite"></div>
          <strong style="font-size:15px;letter-spacing:.02em">KULINARA</strong>
          <span id="appLoadingText" style="font-size:12px;opacity:.65">${text}</span>
          <style>@keyframes kulinaraSpin{to{transform:rotate(360deg)}}</style>
        `;
        document.body.appendChild(loader);
      } else {
        const label = document.getElementById('appLoadingText');
        if (label) label.textContent = text;
        loader.style.display = 'flex';
        loader.style.opacity = '1';
        loader.style.visibility = 'visible';
      }

      if (duration) {
        setTimeout(() => hideLoadingScreen(), duration);
      }
    }

    function hideLoadingScreen() {
      const loader = document.getElementById('appLoadingScreen');
      if (!loader) return;
      loader.style.opacity = '0';
      loader.style.visibility = 'hidden';
      setTimeout(() => { loader.style.display = 'none'; }, 360);
    }

    window.showLoadingScreen = showLoadingScreen;
    window.hideLoadingScreen = hideLoadingScreen;
    showLoadingScreen('Menyiapkan dashboard...');

    function updateLiveDate() {
      const candidates = document.querySelectorAll('.welcome-copy *');
      const todayLabel = new Intl.DateTimeFormat('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      }).format(new Date()).toUpperCase();

      candidates.forEach(el => {
        if (el.children.length === 0 && /202\d/.test(el.textContent)) {
          el.textContent = todayLabel;
        }
      });
    }

    updateLiveDate();

    // === PEMBELIAN BAHAN BAKU ===
    const PURCHASE_STORAGE_KEY = 'kulinara_purchase_history_v1';
    let purchaseHistory = JSON.parse(localStorage.getItem(PURCHASE_STORAGE_KEY) || '[]');

    function syncInventoryDatalist() {
      const list = document.getElementById('inventoryNameList');
      if (!list) return;
      list.innerHTML = inventory.map(item => `<option value="${item.name}"></option>`).join('');
    }

    function normalizeDateKey(value) {
      if (!value) return '';
      const raw = String(value).trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
      const dmy = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
      if (dmy) {
        return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
      }
      const parsed = new Date(raw);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed.toISOString().split('T')[0];
      }
      return raw;
    }

    function renderPurchaseHistory() {
      const tbody = document.getElementById('purchaseHistoryBody');
      const summary = document.getElementById('purchaseSummaryText');
      const countLabel = document.getElementById('purchaseCountLabel');
      const filterInput = document.getElementById('purchaseDateFilter');
      if (!tbody) return;

      const filterDate = normalizeDateKey(filterInput?.value || '');
      const filtered = filterDate
        ? purchaseHistory.filter(item => normalizeDateKey(item.date) === filterDate)
        : purchaseHistory;

      const totalSpend = filtered.reduce((sum, item) => sum + Number(item.price || 0), 0);
      if (summary) {
        summary.textContent = filterDate
          ? `Total pengeluaran (${filterDate}): ${formatCurrency(totalSpend)}`
          : `Total pengeluaran tercatat: ${formatCurrency(totalSpend)}`;
      }
      if (countLabel) countLabel.textContent = `${filtered.length} TRANSAKSI`;

      if (!filtered.length) {
        tbody.innerHTML = filterDate
          ? `<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:24px">Tidak ada pembelian pada tanggal ${filterDate}.</td></tr>`
          : '<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:24px">Belum ada catatan pembelian bahan baku.</td></tr>';
        return;
      }

      tbody.innerHTML = filtered.map(row => `
        <tr>
          <td>${row.date}</td>
          <td><strong>${row.name}</strong></td>
          <td>${row.qty} ${row.unit}</td>
          <td>${row.store}</td>
          <td style="text-align:right;font-weight:600">${formatCurrency(row.price)}</td>
        </tr>
      `).join('');
    }

    document.addEventListener('input', event => {
      if (event.target.id === 'purchaseDateFilter') renderPurchaseHistory();
    });
    document.addEventListener('change', event => {
      if (event.target.id === 'purchaseDateFilter') renderPurchaseHistory();
    });
    document.addEventListener('click', event => {
      if (event.target.closest('#resetPurchaseDateFilter')) {
        const input = document.getElementById('purchaseDateFilter');
        if (input) input.value = '';
        renderPurchaseHistory();
      }
    });

    const TIME_SAVED_KEY = 'kulinara_time_saved_minutes_v1';
let timeSavedMinutes = Number(localStorage.getItem(TIME_SAVED_KEY) || 0);

function formatTimeSaved(totalMinutes) {
  if (totalMinutes <= 0) return '0 menit';
  const jam = Math.floor(totalMinutes / 60);
  const menit = totalMinutes % 60;
  if (jam === 0) return `${menit} menit`;
  if (menit === 0) return `${jam} jam`;
  return `${jam} jam ${menit} menit`;
}

function addTimeSaved(minutes) {
  timeSavedMinutes += minutes;
  localStorage.setItem(TIME_SAVED_KEY, String(timeSavedMinutes));
  const el = document.getElementById('statTimeSaved');
  if (el) el.textContent = formatTimeSaved(timeSavedMinutes);
}


    function renderOverviewMetrics() {
  // 1. Hitung total belanja bulan ini dari purchaseHistory
  const nowMonth = todayIsoDate().slice(0, 7); // YYYY-MM
  const monthlySpend = purchaseHistory
    .filter(p => String(normalizeDateKey(p.date)).startsWith(nowMonth))
    .reduce((sum, p) => sum + Number(p.price || 0), 0);

  const spendEl = document.getElementById('statMonthlySpend');
  if (spendEl) spendEl.textContent = formatCurrency(monthlySpend);

    // 2. Hitung kesehatan stok dari inventory cabang aktif
  const branchItems = inventory;

  const total = branchItems.length;
  const goodCount = branchItems.filter(i => i.status === 'good').length;
  const warnCount = branchItems.filter(i => i.status === 'warning').length;
  const critCount = branchItems.filter(i => i.status === 'critical').length;

  const pct = (n) => (total > 0 ? Math.round((n / total) * 100) : 0);
  const goodPct = pct(goodCount);

  const healthPercentEl = document.getElementById('healthPercent');
  if (healthPercentEl) healthPercentEl.textContent = `${goodPct}%`;

  const healthRingEl = document.getElementById('healthRing');
  if (healthRingEl) {
    healthRingEl.style.background = `conic-gradient(var(--mint) 0 ${goodPct}%, rgba(169,54,50,.12) ${goodPct}% 100%)`;
  }

  const meterMap = [
    { labelId: 'meterGoodLabel', fillId: 'meterGoodFill', count: goodCount, pct: goodPct },
    { labelId: 'meterWarnLabel', fillId: 'meterWarnFill', count: warnCount, pct: pct(warnCount) },
    { labelId: 'meterCritLabel', fillId: 'meterCritFill', count: critCount, pct: pct(critCount) }
  ];
  meterMap.forEach(({ labelId, fillId, count, pct: p }) => {
    const labelEl = document.getElementById(labelId);
    const fillEl = document.getElementById(fillId);
    if (labelEl) labelEl.textContent = `${count} SKU · ${p}%`;
    if (fillEl) fillEl.style.setProperty('--width', `${p}%`);
  });

  // 3. Update total pengeluaran di bawah grafik
  const totalSpendAll = purchaseHistory.reduce((sum, p) => sum + Number(p.price || 0), 0);
  const trendTotalEl = document.getElementById('trendTotalValue');
  if (trendTotalEl) trendTotalEl.textContent = formatCurrency(totalSpendAll);

  // 4. Update kalimat pembuka selamat datang
  const welcomeNote = document.querySelector('.welcome-copy p');
  if (welcomeNote) {
    if (total === 0) {
      welcomeNote.textContent = 'Belum ada bahan baku yang tercatat untuk toko ini. Tambahkan inventaris atau catat pembelian bahan baku.';
    } else {
      const attention = warnCount + critCount;
      welcomeNote.innerHTML = attention > 0
        ? `Ada <strong style="color:var(--text)">${attention} bahan perlu perhatian</strong> dari total ${total} SKU yang tercatat.`
        : `Semua ${total} bahan baku saat ini berada dalam level aman.`;
    }
    const timeSavedEl = document.getElementById('statTimeSaved');
if (timeSavedEl) timeSavedEl.textContent = formatTimeSaved(timeSavedMinutes);

  }
}


    function savePurchase(event) {
      event.preventDefault();
      const name = document.getElementById('purchaseName').value.trim();
      const qty = Number(document.getElementById('purchaseQty').value);
      const unit = document.getElementById('purchaseUnit').value.trim() || 'kg';
      const price = Number(document.getElementById('purchasePrice').value);
      const store = document.getElementById('purchaseStore').value.trim();
      const date = todayIsoDate();

      if (!name || qty <= 0) return;

      purchaseHistory.unshift({
        id: `BELI-${Date.now()}`,
        name,
        qty,
        unit,
        price,
        store,
        date
      });
      localStorage.setItem(PURCHASE_STORAGE_KEY, JSON.stringify(purchaseHistory));

      // Otomatis tambah stok di Inventaris
      const activeBranchId = window.stokmateActiveWarung?.id || 'pusat';
      const existing = inventory.find(item => item.name.toLowerCase() === name.toLowerCase());
      if (existing) {
        existing.stock = Number((Number(existing.stock) + qty).toFixed(2));
        existing.capacity = Math.max(existing.capacity, existing.stock);
        existing.days = existing.usage > 0 ? Number((existing.stock / existing.usage).toFixed(1)) : null;
        existing.status = calculateStatus(existing.days);
        existing.updated = 'Baru saja';
      } else {
        inventory.unshift({
          id: `SKU-${String(inventory.length + 1).padStart(3, '0')}`,
          branchId: activeBranchId,
          name,
          category: 'Bahan baku',
          emoji: '📦',
          stock: qty,
          capacity: Math.max(qty * 2, 20),
          unit,
          usage: 1,
          days: qty,
          status: calculateStatus(qty),
          trend: 0,
          updated: 'Baru saja'
        });
      }

      saveLocalInventory();
      renderPurchaseHistory();
      syncInventoryDatalist();
      renderStats();
      renderCriticalList();
      renderInventoryRows();
      renderOverviewMetrics();
      addTimeSaved(5); // catat pembelian & otomatis tambah stok hemat 5 menit
      logSellerActivity(
        'Pembelian bahan baku dicatat',
        `${name} · ${qty} ${unit} dari ${store} (${formatCurrency(price)})`,
        'success',
        'cart',
        'po'
      );
      showToast('Pembelian tersimpan', `Stok ${name} otomatis bertambah +${qty} ${unit}.`);
      event.target.reset();
    }


    document.getElementById('purchaseForm')?.addEventListener('submit', savePurchase);
    document.getElementById('openPurchaseBtn')?.addEventListener('click', () => {
      document.getElementById('purchaseName')?.focus();
    });
    document.addEventListener('click', event => {
      if (event.target.closest('[data-action="export-purchases"]')) {
        exportCsv(
          'riwayat-pembelian-bahan-baku.csv',
          ['Tanggal', 'Nama Bahan Baku', 'Jumlah', 'Satuan', 'Tempat Pembelian', 'Harga'],
          purchaseHistory.map(p => [p.date, p.name, p.qty, p.unit, p.store, p.price])
        );
      }
    });

    syncInventoryDatalist();
    renderPurchaseHistory();
    renderOverviewMetrics();

    document.addEventListener('click', event => {
      const sidebar = document.getElementById('sidebar');
      if (!sidebar || !sidebar.classList.contains('open')) return;

      const clickedInsideSidebar = event.target.closest('#sidebar');
      const clickedMenuButton = event.target.closest('#mobileMenu');

      if (!clickedInsideSidebar && !clickedMenuButton) {
        sidebar.classList.remove('open');
      }
    });

    // === HAPUS DROPDOWN "WARUNG / BELUM ADA WARUNG" DI FORM TAMBAH MENU ===
    function hideMenuWarungField() {
      document.querySelectorAll('label').forEach(label => {
        const text = (label.textContent || '').trim().toLowerCase();
        const hasSelect = label.querySelector('select');
        if (hasSelect && text.startsWith('warung')) {
          label.style.display = 'none';
          hasSelect.removeAttribute('required');
        }
      });
    }

    hideMenuWarungField();
    const warungObserver = new MutationObserver(hideMenuWarungField);
    warungObserver.observe(document.body, { childList: true, subtree: true });

    // === FITUR EDIT / UBAH MENU ===
    function openEditMenuModal(menu) {
      showModal(`
        <div class="modal-card wide">
          <button class="modal-close" data-close-modal type="button" aria-label="Tutup">${icon('x', 14)}</button>
          <div class="modal-head">
            <span class="modal-eyebrow">KELOLA MENU</span>
            <h3>Edit Menu</h3>
            <p>Ubah nama, harga, stok, kategori, foto, atau deskripsi menu.</p>
          </div>
          <form id="editMenuForm" class="modal-body po-form-grid">
            <input type="hidden" id="editMenuId" value="${menu.id || ''}" />

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
              <label class="form-label">Nama menu
                <input id="editMenuName" required value="${menu.name || ''}" placeholder="Contoh: Nasi Goreng Spesial" />
              </label>
              <label class="form-label">Harga (Rp)
                <input id="editMenuPrice" type="number" min="0" required value="${menu.price || 0}" />
              </label>
            </div>

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
              <label class="form-label">Stok tersedia
                <input id="editMenuStock" type="number" min="0" required value="${menu.stock ?? 0}" />
              </label>
              <label class="form-label">Kategori
                <input id="editMenuCategory" value="${menu.category || 'Makanan Utama'}" />
              </label>
            </div>

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
              <label class="form-label">Ganti Foto (Upload)
                <input id="editMenuPhotoFile" type="file" accept="image/*" />
              </label>
              <label class="form-label">Atau URL Foto
                <input id="editMenuPhotoUrl" type="url" value="${menu.image_url || menu.photo || ''}" placeholder="https://..." />
              </label>
            </div>

            <label class="form-label">Deskripsi
              <textarea id="editMenuDesc" rows="3" placeholder="Deskripsi menu">${menu.description || ''}</textarea>
            </label>

            <div class="modal-actions" style="padding:12px 0 0;border-top:0">
              <button class="secondary-btn" data-close-modal type="button">Batal</button>
              <button class="primary-btn" type="submit">
                <span class="btn-icon">${icon('check', 14)}</span>Simpan Perubahan
              </button>
            </div>
          </form>
        </div>
      `);

      document.getElementById('editMenuForm')?.addEventListener('submit', async (event) => {
        event.preventDefault();
        const fileInput = document.getElementById('editMenuPhotoFile');
        let photoUrl = document.getElementById('editMenuPhotoUrl').value.trim();

        if (fileInput?.files?.[0]) {
          photoUrl = await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.readAsDataURL(fileInput.files[0]);
          });
        }

        const updatedData = {
          id: document.getElementById('editMenuId').value,
          name: document.getElementById('editMenuName').value.trim(),
          price: Number(document.getElementById('editMenuPrice').value),
          stock: Number(document.getElementById('editMenuStock').value),
          category: document.getElementById('editMenuCategory').value.trim(),
          image_url: photoUrl,
          description: document.getElementById('editMenuDesc').value.trim()
        };

        if (typeof window.updateSellerMenu === 'function') {
          await window.updateSellerMenu(updatedData);
        } else if (window.stokmateDb?.updateMenu) {
          await window.stokmateDb.updateMenu(updatedData.id, updatedData);
        }

        await window.refreshSellerMarketplace?.();
        logSellerActivity('Menu diperbarui', `${updatedData.name} (${formatCurrency(updatedData.price)})`, 'success', 'check', 'menu');
        showToast('Menu diperbarui', `Perubahan pada "${updatedData.name}" berhasil disimpan.`);
        closeModal();
      });
    }
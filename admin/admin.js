(() => {
  'use strict';

  const demoImage = 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=700&q=80';
  const menuImage = 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=700&q=80';
  const state = {
    data: { warungs: [], menus: [], orders: [] },
    search: '',
    orderStatus: 'ALL',
    source: 'Demo sandbox',
    adminLoggedIn: false,
    adminProfile: null,
    toastTimer: null,
    lastFocused: null
  };

  const demoData = {
    warungs: [
      { id: 'warung-senja', name: 'Warung Senja', address: 'Tebet · Jakarta Selatan', verified: true, active: true, image_url: 'https://images.unsplash.com/photo-1552566626-52f8b828add9?auto=format&fit=crop&w=700&q=80', rating: 4.9, menu_count: 8 },
      { id: 'dapur-nusa', name: 'Dapur Nusa', address: 'Pancoran · Jakarta Selatan', verified: true, active: true, image_url: 'https://images.unsplash.com/photo-1515003197210-e0cd71810b5f?auto=format&fit=crop&w=700&q=80', rating: 4.8, menu_count: 6 },
      { id: 'kopi-titik-temu', name: 'Kopi Titik Temu', address: 'Cikini · Jakarta Pusat', verified: false, active: true, image_url: 'https://images.unsplash.com/photo-1445116572660-236099ec97a0?auto=format&fit=crop&w=700&q=80', rating: 4.7, menu_count: 5 },
      { id: 'mie-pojok-24', name: 'Mie Pojok 24', address: 'Menteng · Jakarta Pusat', verified: true, active: true, image_url: 'https://images.unsplash.com/photo-1552611052-33e04de081de?auto=format&fit=crop&w=700&q=80', rating: 4.8, menu_count: 7 }
    ],
    menus: [
      { id: 'nasi-goreng-kampung', name: 'Nasi Goreng Kampung', category: 'Nasi', price: 15000, stock_quantity: 18, active: true, available: true, image_url: 'https://images.unsplash.com/photo-1603133872878-684f208fb84b?auto=format&fit=crop&w=700&q=80', warungs: { name: 'Warung Senja' } },
      { id: 'ayam-geprek-matah', name: 'Ayam Geprek Sambal Matah', category: 'Ayam', price: 18000, stock_quantity: 12, active: true, available: true, image_url: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=700&q=80', warungs: { name: 'Warung Senja' } },
      { id: 'nasi-ayam-kremes', name: 'Nasi Ayam Kremes', category: 'Ayam', price: 20000, stock_quantity: 0, active: true, available: false, image_url: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=700&q=80', warungs: { name: 'Dapur Nusa' } },
      { id: 'kopi-susu-aren', name: 'Kopi Susu Aren', category: 'Minuman', price: 15000, stock_quantity: 24, active: true, available: true, image_url: 'https://images.unsplash.com/photo-1512568400610-62da28bc8a13?auto=format&fit=crop&w=700&q=80', warungs: { name: 'Kopi Titik Temu' } },
      { id: 'mie-ayam-pangsit', name: 'Mie Ayam Pangsit', category: 'Mie', price: 17000, stock_quantity: 9, active: true, available: true, image_url: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=700&q=80', warungs: { name: 'Mie Pojok 24' } },
      { id: 'matcha-latte-temu', name: 'Matcha Latte', category: 'Minuman', price: 18000, stock_quantity: 0, active: false, available: false, image_url: 'https://images.unsplash.com/photo-1515823064-d6e0c04616a7?auto=format&fit=crop&w=700&q=80', warungs: { name: 'Kopi Titik Temu' } }
    ],
    orders: [
      { id: 'order-1001', order_number: 'SM-809241', status: 'PAID', payment_status: 'PAID', total_amount: 33000, created_at: new Date(Date.now() - 18 * 60000).toISOString(), warungs: { name: 'Warung Senja' }, customer_name: 'Raka' },
      { id: 'order-1002', order_number: 'SM-809238', status: 'PROCESSING', payment_status: 'PAID', total_amount: 58000, created_at: new Date(Date.now() - 52 * 60000).toISOString(), warungs: { name: 'Dapur Nusa' }, customer_name: 'Nadia' },
      { id: 'order-1003', order_number: 'SM-809230', status: 'PENDING', payment_status: 'PENDING', total_amount: 22000, created_at: new Date(Date.now() - 90 * 60000).toISOString(), warungs: { name: 'Kopi Titik Temu' }, customer_name: 'Bima' },
      { id: 'order-1004', order_number: 'SM-809211', status: 'COMPLETED', payment_status: 'PAID', total_amount: 41000, created_at: new Date(Date.now() - 4 * 3600000).toISOString(), warungs: { name: 'Mie Pojok 24' }, customer_name: 'Sinta' },
      { id: 'order-1005', order_number: 'SM-809204', status: 'CANCELLED', payment_status: 'CANCELLED', total_amount: 18000, created_at: new Date(Date.now() - 7 * 3600000).toISOString(), warungs: { name: 'Warung Senja' }, customer_name: 'Doni' }
    ]
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const db = () => window.stokmateDb;

  function cloneDemo() {
    return JSON.parse(JSON.stringify(demoData));
  }

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[character]);
  }

  function money(value) {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value) || 0);
  }

  function dateTime(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '-';
    return new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(date);
  }

  function normalize(value) { return String(value || '').toLowerCase().trim(); }

  function statusMeta(status) {
    const value = String(status || '').toUpperCase();
    const map = {
      PENDING: { label: 'Menunggu bayar', className: 'promo' },
      PAID: { label: 'Sudah dibayar', className: '' },
      PROCESSING: { label: 'Diproses', className: '' },
      READY: { label: 'Siap diambil', className: '' },
      COMPLETED: { label: 'Selesai', className: '' },
      CANCELLED: { label: 'Dibatalkan', className: 'muted' }
    };
    return map[value] || { label: value || 'Unknown', className: 'muted' };
  }

  function filteredData() {
    const query = normalize(state.search);
    const match = (value) => !query || normalize(value).includes(query);
    const warungs = state.data.warungs.filter((warung) => match(`${warung.name} ${warung.address}`));
    const menus = state.data.menus.filter((menu) => match(`${menu.name} ${menu.category} ${menu.warungs?.name || ''}`));
    const orders = state.data.orders.filter((order) => {
      const textMatch = match(`${order.order_number} ${order.warungs?.name || ''} ${order.customer_name || ''}`);
      const statusMatch = state.orderStatus === 'ALL' || String(order.status || '').toUpperCase() === state.orderStatus;
      return textMatch && statusMatch;
    });
    return { warungs, menus, orders };
  }

  function syncLockState() {
    const secureArea = $('#adminSecureArea');
    if (!secureArea) return;
    const locked = !state.adminLoggedIn;
    secureArea.classList.toggle('is-locked', locked);
    secureArea.classList.toggle('is-unlocked', !locked);
    secureArea.setAttribute('aria-label', locked ? 'Data admin terkunci' : 'Data admin terbuka');
    const loginButton = $('#adminLogin');
    if (loginButton && state.adminLoggedIn) loginButton.innerHTML = '<span aria-hidden="true">✓</span> Admin aktif';
  }

  function render() {
    syncLockState();
    const filtered = filteredData();
    renderStats();
    renderWarungs(filtered.warungs);
    renderMenus(filtered.menus);
    renderOrders(filtered.orders);
    $('#warungCount').textContent = `${filtered.warungs.length} warung`;
    $('#menuCount').textContent = `${filtered.menus.length} menu`;
    $('#orderCountLabel').textContent = `${filtered.orders.length} order`;
    $('#dataSourceState').textContent = `${state.source} · ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`;
    $('#paymentGatewayState').textContent = state.source === 'Supabase' ? 'Gateway tersambung' : 'Gateway sandbox';
  }

  function renderStats() {
    const data = state.data;
    const paidOrders = data.orders.filter((order) => ['PAID', 'PROCESSING', 'READY', 'COMPLETED'].includes(String(order.status || '').toUpperCase()));
    const revenue = paidOrders.reduce((sum, order) => sum + Number(order.total_amount || 0), 0);
    const activeMenus = data.menus.filter((menu) => menu.active !== false && menu.available !== false).length;
    const pending = data.orders.filter((order) => String(order.status || '').toUpperCase() === 'PENDING').length;
    const stats = [
      { label: 'Warung aktif', value: data.warungs.filter((warung) => warung.active !== false).length, note: 'partner marketplace' },
      { label: 'Menu tersedia', value: activeMenus, note: `${data.menus.length} menu terdaftar` },
      { label: 'Pesanan hari ini', value: data.orders.length, note: pending ? `${pending} menunggu bayar` : 'semua terpantau' },
      { label: 'Pendapatan terverifikasi', value: money(revenue), note: 'dari status paid', accent: true }
    ];
    $('#adminStats').innerHTML = stats.map((stat) => `<article class="admin-stat${stat.accent ? ' admin-stat--accent' : ''}"><small>${esc(stat.label)}</small><strong>${esc(stat.value)}</strong><span>${esc(stat.note)} <span aria-hidden="true">↗</span></span></article>`).join('');
  }

  function renderWarungs(warungs) {
    const list = warungs.slice(0, 8);
    $('#warungList').innerHTML = list.length ? list.map((warung) => {
      const verified = Boolean(warung.verified);
      const active = warung.active !== false;
      return `<div class="admin-list-row"><img src="${esc(warung.image_url || demoImage)}" alt="" loading="lazy" onerror="this.src='${demoImage}'" /><div><strong>${esc(warung.name)}</strong><span>${esc(warung.address || 'Lokasi belum diisi')} · ${warung.menu_count || 0} menu · ★ ${Number(warung.rating || 0).toFixed(1)}</span></div><span class="admin-row-indicator${verified && active ? '' : ' admin-row-indicator--muted'}">${verified ? (active ? 'AKTIF' : 'NONAKTIF') : 'REVIEW'}</span><button class="admin-row-action" type="button" data-action="warung-detail" data-id="${esc(warung.id)}">Detail</button></div>`;
    }).join('') : '<div class="admin-list-empty">Tidak ada warung yang cocok dengan pencarian.</div>';
  }

  function renderMenus(menus) {
    const list = menus.slice(0, 10);
    $('#menuList').innerHTML = list.length ? list.map((menu) => {
      const live = menu.active !== false && menu.available !== false && Number(menu.stock_quantity || 0) > 0;
      const indicator = live ? 'LIVE' : (Number(menu.stock_quantity || 0) === 0 ? 'HABIS' : 'OFF');
      return `<div class="admin-list-row"><img src="${esc(menu.image_url || menuImage)}" alt="" loading="lazy" onerror="this.src='${menuImage}'" /><div><strong>${esc(menu.name)}</strong><span>${esc(menu.warungs?.name || 'Warung')} · ${esc(menu.category || 'Menu')} · ${money(menu.price)} · stok ${Number(menu.stock_quantity || 0)}</span></div><span class="admin-row-indicator${live ? '' : ' admin-row-indicator--muted'}">${indicator}</span><button class="admin-row-action" type="button" data-action="menu-detail" data-id="${esc(menu.id)}">Detail</button></div>`;
    }).join('') : '<div class="admin-list-empty">Tidak ada menu yang cocok dengan pencarian.</div>';
  }

  function renderOrders(orders) {
    const empty = $('#adminOrdersEmpty');
    empty.hidden = orders.length > 0;
    if (!orders.length) {
      $('#adminOrders').innerHTML = '';
      return;
    }
    const header = '<div class="admin-order-row"><span>Order</span><span>Warung / pelanggan</span><span>Status</span><span>Waktu</span><span>Total</span><span>Aksi</span></div>';
    const rows = orders.slice(0, 20).map((order) => {
      const meta = statusMeta(order.status);
      return `<div class="admin-order-row"><strong>${esc(order.order_number || order.id)}</strong><span>${esc(order.warungs?.name || '—')} · ${esc(order.customer_name || 'Pelanggan')}</span><span><em class="admin-order-status${meta.className ? ` admin-order-status--${meta.className}` : ''}">${esc(meta.label)}</em></span><span>${dateTime(order.created_at)}</span><strong class="admin-orders-total">${money(order.total_amount)}</strong><button class="admin-row-action" type="button" data-action="order-detail" data-id="${esc(order.id)}">Detail</button></div>`;
    }).join('');
    $('#adminOrders').innerHTML = header + rows;
  }

  async function load() {
    if (!state.adminLoggedIn) {
      state.source = 'Login diperlukan';
      render();
      showLoginModal();
      return;
    }
    try {
      if (db() && typeof db().loadAdminData === 'function') {
        const remoteData = await db().loadAdminData();
        state.data = { warungs: remoteData?.warungs || [], menus: remoteData?.menus || [], orders: remoteData?.orders || [] };
        state.source = 'Supabase';
      } else {
        state.data = cloneDemo();
        state.source = 'Demo sandbox';
      }
    } catch (error) {
      state.data = cloneDemo();
      state.source = 'Fallback sandbox';
      showToast(`Data live gagal dimuat: ${error.message}`);
    }
    render();
  }

  function openModal(content) {
    const modal = $('#adminModal');
    $('#adminModalContent').innerHTML = `<div class="admin-modal-content">${content}</div>`;
    state.lastFocused = document.activeElement;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    setTimeout(() => $('.admin-modal-close')?.focus(), 0);
  }

  function closeModal() {
    const modal = $('#adminModal');
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    $('#adminModalContent').innerHTML = '';
    document.body.style.overflow = '';
    if (state.lastFocused && typeof state.lastFocused.focus === 'function') state.lastFocused.focus();
  }

  function showLoginModal() {
    openModal(`<span class="portal-kicker">ADMIN ACCESS</span><h2 id="adminModalTitle">Login admin</h2><p>Gunakan akun Supabase dengan role admin saat backend sudah terhubung. Untuk preview, form ini berjalan dalam mode sandbox.</p><form class="admin-modal-form" id="adminLoginForm"><label for="adminEmail">Email admin<input id="adminEmail" name="email" type="email" required placeholder="admin@stokmate.id" /></label><label for="adminPassword">Password<input id="adminPassword" name="password" type="password" required placeholder="••••••••" /></label><button class="portal-primary" type="submit">Masuk ke console</button></form><p class="admin-modal-note"><strong>Catatan keamanan:</strong> kredensial produksi harus diverifikasi di backend dan tidak disimpan di browser.</p>`);
  }

  async function submitLogin(form) {
    const email = String(new FormData(form).get('email') || '').trim();
    const password = String(new FormData(form).get('password') || '').trim();
    if (!email || !password) return;
    try {
      if (db() && typeof db().signIn === 'function') {
        await db().signIn(email, password);
        const profile = typeof db().getProfile === 'function' ? await db().getProfile() : null;
        if (!profile || profile.role !== 'admin') {
          await db().signOut?.();
          throw new Error('Akun ini tidak memiliki role admin.');
        }
        state.adminProfile = { email, role: profile.role, displayName: profile.display_name || 'Administrator' };
      } else {
        state.adminProfile = { email, role: 'admin', displayName: 'Administrator' };
      }
      state.adminLoggedIn = true;
      closeModal();
      $('#adminLogin').innerHTML = '<span aria-hidden="true">✓</span> Admin aktif';
      showToast(db() && typeof db().signIn === 'function' ? 'Login admin berhasil.' : 'Mode demo admin aktif.');
      await load();
    } catch (error) {
      showToast(error.message || 'Login admin gagal.');
    }
  }

  function showAdminProfile() {
    const profile = state.adminProfile || { email: 'Admin sandbox', role: 'admin', displayName: 'Administrator' };
    openModal(`<span class="portal-kicker">ADMIN PROFILE</span><h2 id="adminModalTitle">${esc(profile.displayName || 'Administrator')}</h2><p class="admin-modal-note">Akun yang sedang membuka Admin Console.</p><div class="admin-detail-grid"><div><span>Email</span><strong>${esc(profile.email || '—')}</strong></div><div><span>Role</span><strong>${esc(profile.role || 'admin')}</strong></div><div><span>Status</span><strong>Aktif</strong></div></div><div class="modal-actions"><button class="portal-ghost" type="button" data-close-admin-modal="true">Tutup</button><button class="portal-primary" type="button" data-action="admin-logout">Keluar</button></div>`);
  }

  async function logoutAdmin() {
    try { await db()?.signOut?.(); } catch (error) { console.warn('Admin sign-out failed:', error); }
    state.adminLoggedIn = false;
    state.adminProfile = null;
    state.source = 'Login diperlukan';
    closeModal();
    render();
    showToast('Admin keluar', 'Login kembali diperlukan untuk membuka data admin.');
  }

  function showDetail(type, id) {
    if (type === 'warung') {
      const warung = state.data.warungs.find((item) => String(item.id) === String(id));
      if (!warung) return;
      openModal(`<span class="portal-kicker">PARTNER MARKETPLACE</span><h2 id="adminModalTitle">${esc(warung.name)}</h2><p>${esc(warung.address || 'Alamat belum diisi')} · ${warung.menu_count || 0} menu terdaftar.</p><div class="admin-detail-grid"><div><span>Status</span><strong>${warung.active === false ? 'Nonaktif' : 'Aktif'}</strong></div><div><span>Verifikasi</span><strong>${warung.verified ? 'Terverifikasi' : 'Perlu review'}</strong></div><div><span>Rating</span><strong>★ ${Number(warung.rating || 0).toFixed(1)}</strong></div></div><div class="modal-actions"><button class="portal-primary" type="button" data-close-admin-modal="true">Tutup detail</button></div>`);
    } else if (type === 'menu') {
      const menu = state.data.menus.find((item) => String(item.id) === String(id));
      if (!menu) return;
      openModal(`<span class="portal-kicker">MODERATION MENU</span><h2 id="adminModalTitle">${esc(menu.name)}</h2><p>${esc(menu.warungs?.name || 'Warung')} · ${esc(menu.category || 'Menu')}</p><div class="admin-detail-grid"><div><span>Harga</span><strong>${money(menu.price)}</strong></div><div><span>Stok</span><strong>${Number(menu.stock_quantity || 0)} porsi</strong></div><div><span>Visibilitas</span><strong>${menu.active !== false ? 'Aktif' : 'Nonaktif'}</strong></div><div><span>Ketersediaan</span><strong>${menu.available !== false ? 'Tersedia' : 'Habis'}</strong></div></div><div class="modal-actions"><button class="portal-primary" type="button" data-close-admin-modal="true">Tutup detail</button></div>`);
    } else {
      const order = state.data.orders.find((item) => String(item.id) === String(id));
      if (!order) return;
      const meta = statusMeta(order.status);
      openModal(`<span class="portal-kicker">TRANSACTION DETAIL</span><h2 id="adminModalTitle">${esc(order.order_number || order.id)}</h2><p>${esc(order.warungs?.name || 'Warung')} · ${esc(order.customer_name || 'Pelanggan')} · ${dateTime(order.created_at)}</p><div class="admin-detail-grid"><div><span>Status order</span><strong>${esc(meta.label)}</strong></div><div><span>Status pembayaran</span><strong>${esc(order.payment_status || order.status || '—')}</strong></div><div><span>Total</span><strong>${money(order.total_amount)}</strong></div></div><p class="admin-modal-note">Order hanya boleh diteruskan ke warung setelah status pembayaran diverifikasi oleh webhook payment gateway.</p><div class="modal-actions"><button class="portal-primary" type="button" data-close-admin-modal="true">Tutup detail</button></div>`);
    }
  }

  function showToast(message) {
    const toast = $('#portalToast');
    clearTimeout(state.toastTimer);
    toast.textContent = message;
    toast.classList.add('show');
    state.toastTimer = setTimeout(() => toast.classList.remove('show'), 3500);
  }

  function bindEvents() {
    $('#adminLogin').addEventListener('click', () => {
      if (state.adminLoggedIn) showAdminProfile();
      else showLoginModal();
    });
    $('#unlockAdmin')?.addEventListener('click', showLoginModal);
    $('#refreshAdmin').addEventListener('click', load);
    $('#refreshAdminHero').addEventListener('click', load);
    $('#adminSearch').addEventListener('input', (event) => { state.search = event.target.value; render(); });
    $('#orderStatusFilter').addEventListener('change', (event) => { state.orderStatus = event.target.value; render(); });
    document.addEventListener('click', (event) => {
      const closeTarget = event.target.closest('[data-close-admin-modal]');
      if (closeTarget) { closeModal(); return; }
      const action = event.target.closest('[data-action]');
      if (!action) return;
      if (action.dataset.action === 'admin-logout') { void logoutAdmin(); return; }
      if (action.dataset.action === 'warung-detail') showDetail('warung', action.dataset.id);
      if (action.dataset.action === 'menu-detail') showDetail('menu', action.dataset.id);
      if (action.dataset.action === 'order-detail') showDetail('order', action.dataset.id);
    });
    document.addEventListener('submit', (event) => {
      if (event.target.id === 'adminLoginForm') { event.preventDefault(); void submitLogin(event.target); }
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && $('#adminModal').classList.contains('is-open')) closeModal();
    });
  }

  document.addEventListener('DOMContentLoaded', async () => {
    state.data = cloneDemo();
    state.source = 'Login diperlukan';
    bindEvents();
    render();
    try {
      const session = await db()?.getSession?.();
      if (!session) return;
      const profile = await db()?.getProfile?.();
      if (profile?.role !== 'admin') return;
      state.adminLoggedIn = true;
      state.adminProfile = { email: session.user?.email || 'Admin', role: profile.role, displayName: profile.display_name || 'Administrator' };
      $('#adminLogin').innerHTML = '<span aria-hidden="true">✓</span> Admin aktif';
      await load();
    } catch (error) {
      console.warn('Admin session restore failed:', error);
    }
  });

  window.StokMateAdmin = { reload: load, getState: () => ({ ...state, data: { ...state.data } }) };
})();

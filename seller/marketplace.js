/* KULINARA marketplace and seller extension for the existing standalone shell. */
(() => {
  const db = () => window.stokmateDb;
  const state = {
    view: 'overview',
    mode: 'customer',
    items: [],
    cart: [],
    cartWarungId: null,
    orders: [],
    sellerOrders: [],
    location: null,
    query: '',
    category: '',
    maxPrice: '',
    discountOnly: false,
    selectedWarungId: null,
    sellerWarungs: [],
    locationWatchId: null,
    trackingWarungId: null,
    trackingActive: false,
    lastLocationError: '',
    ordersRefreshTimer: null
  };


  const fallbackItems = [
    { menu_id: 'demo-1', warung_id: 'demo-warmapin', warung_name: 'Warmapin Pusat', warung_slug: 'warmapin-pusat', warung_description: 'Masakan rumahan hangat dengan menu favorit anak kos.', address: 'Jl. Raya Dramaga No. 12, Bogor', latitude: -6.5587, longitude: 106.7352, category_name: 'Makanan Utama', menu_name: 'Nasi Goreng Kampung', menu_description: 'Nasi goreng gurih dengan telur dan acar.', image_url: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=600', price: 18000, stock_quantity: 30, discount_id: 'discount-1', discount_title: 'Diskon Menjelang Tutup', discount_type: 'PERCENTAGE', discount_value: 25, discounted_price: 13500, discount_ends_at: new Date(Date.now() + 21600000).toISOString(), discount_quantity_remaining: 10 },
    { menu_id: 'demo-2', warung_id: 'demo-warmapin', warung_name: 'Warmapin Pusat', warung_slug: 'warmapin-pusat', warung_description: 'Masakan rumahan hangat dengan menu favorit anak kos.', address: 'Jl. Raya Dramaga No. 12, Bogor', latitude: -6.5587, longitude: 106.7352, category_name: 'Makanan Utama', menu_name: 'Ayam Geprek', menu_description: 'Ayam crispy, sambal bawang, dan nasi hangat.', image_url: 'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?w=600', price: 20000, stock_quantity: 25, discounted_price: null },
    { menu_id: 'demo-3', warung_id: 'demo-sari', warung_name: 'Warung Nasi Ibu Sari', warung_slug: 'warung-nasi-ibu-sari', warung_description: 'Nasi campur, ayam geprek, dan lauk rumahan setiap hari.', address: 'Jl. Babakan Raya No. 8, Bogor', latitude: -6.5571, longitude: 106.7315, category_name: 'Makanan Utama', menu_name: 'Mie Goreng Jawa', menu_description: 'Mie goreng dengan sayur dan telur.', image_url: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=600', price: 15000, stock_quantity: 18, discount_id: 'discount-2', discount_title: 'Diskon Menjelang Tutup', discount_type: 'PERCENTAGE', discount_value: 25, discounted_price: 11250, discount_ends_at: new Date(Date.now() + 21600000).toISOString(), discount_quantity_remaining: 10 },
    { menu_id: 'demo-4', warung_id: 'demo-sari', warung_name: 'Warung Nasi Ibu Sari', warung_slug: 'warung-nasi-ibu-sari', warung_description: 'Nasi campur, ayam geprek, dan lauk rumahan setiap hari.', address: 'Jl. Babakan Raya No. 8, Bogor', latitude: -6.5571, longitude: 106.7315, category_name: 'Minuman', menu_name: 'Es Jeruk', menu_description: 'Jeruk peras segar tanpa pemanis berlebih.', image_url: 'https://images.unsplash.com/photo-1621263764928-df1444c5b8d9?w=600', price: 7000, stock_quantity: 30, discounted_price: null }
  ];

  const money = value => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value || 0)).replace('IDR', 'Rp');
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[char]));
  const activePrice = item => Number(item.discounted_price ?? item.price);
  const distance = (a, b) => {
    if (!a || !b || a.latitude == null || b.latitude == null) return null;
    const rad = n => n * Math.PI / 180;
    const x = rad(b.latitude - a.latitude);
    const y = rad(b.longitude - a.longitude);
    const h = Math.sin(x / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(y / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  };
  const distanceLabel = item => {
    const km = distance(state.location, item);
    return km == null ? 'Lokasi belum diaktifkan' : `${km.toFixed(1)} km dari kamu`;
  };

  function addNav(label, view, group = document.querySelector('.nav-group')) {
    if (!group || group.querySelector(`[data-view="${view}"]`)) return;
    const button = document.createElement('button');
    button.className = 'nav-link';
    button.dataset.view = view;
    button.type = 'button';
    button.innerHTML = `<span class="icon">${window.icon?.(view === 'marketplace' ? 'grid' : view.includes('orders') ? 'clipboard' : 'boxes', 16) || ''}</span><span>${label}</span>`;
    group.querySelector('.nav-list')?.appendChild(button);
  }

  function requestSellerLocation() {
    if (!navigator.geolocation) return Promise.reject(new Error('Browser ini tidak mendukung GPS. Gunakan perangkat dengan navigator.geolocation.'));
    return new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, error => {
        const message = error?.code === 1
          ? 'Izin lokasi ditolak. KELILING wajib mengizinkan lokasi perangkat saat signup.'
          : 'Lokasi perangkat tidak tersedia. Pastikan GPS aktif lalu coba lagi.';
        reject(new Error(message));
      }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
    });
  }

  async function autoStartSellerTracking() {
    const warung = state.sellerWarungs[0];
    if (warung?.seller_type === 'KELILING' && !state.trackingActive) await startLocationTracking();
  }

  function installAccountButton() {
    const actions = document.querySelector('.topbar-actions');
    if (!actions || actions.querySelector('[data-market-action="account"]')) return;
    const button = document.createElement('button');
    button.className = 'profile-button';
    button.type = 'button';
    button.dataset.marketAction = 'account';
    button.innerHTML = '<span class="profile-avatar">AI</span><span>Akun</span>';
    actions.appendChild(button);
  }

  function showAuth(mode = 'login') {
    const isRegister = mode === 'register';
    const title = isRegister ? 'Buat akun seller' : 'Masuk sebagai seller';
    const description = isRegister
      ? 'Daftarkan akun seller untuk mengelola workspace dan operasional warung.'
      : 'Masuk untuk membuka workspace seller dan data operasional.';
    const submitLabel = isRegister ? 'Buat akun' : 'Masuk';
    const switchLabel = isRegister ? 'Sudah punya akun? Masuk' : 'Belum punya akun? Daftar';
    const nameField = isRegister
      ? '<label>Nama tampilan<input id="authName" required placeholder="Nama kamu" /></label><label>Nama warung<input id="authWarungName" required placeholder="Contoh: Warung Makan Ipin" /></label><label>Jenis vendor<select id="authSellerType" required><option value="MENETAP">MENETAP (lokasi tetap)</option><option value="KELILING">KELILING (lokasi mobile)</option></select></label><div id="authLocationFields"><label>Alamat warung<input id="authAddress" placeholder="Alamat lengkap warung" /></label><div class="auth-coordinate-grid"><label>Latitude<input id="authLatitude" type="number" step="any" min="-90" max="90" placeholder="-6.2000000" /></label><label>Longitude<input id="authLongitude" type="number" step="any" min="-180" max="180" placeholder="106.8166667" /></label></div><small class="auth-help">MENETAP wajib mengisi alamat dan koordinat. KELILING akan meminta izin GPS perangkat saat signup, lalu tracking berjalan selama halaman/tab dan sistem operasi mengizinkannya.</small></div>'
      : '';
    const confirmField = isRegister
      ? '<label>Konfirmasi password<input id="authPasswordConfirm" required type="password" minlength="6" autocomplete="new-password" placeholder="Ulangi password" /></label>'
      : '';

    showModal(`<div class="modal-card auth-card"><button class="modal-close" data-close-modal type="button" aria-label="Tutup">×</button><div class="modal-head"><span class="modal-eyebrow">SELLER ACCOUNT</span><h3>${title}</h3><p>${description}</p></div><form id="authForm" class="market-form"><div class="auth-form-fields">${nameField}<label>Email<input id="authEmail" required type="email" autocomplete="email" placeholder="kamu@email.com" /></label><label>Password<input id="authPassword" required type="password" minlength="6" autocomplete="${isRegister ? 'new-password' : 'current-password'}" placeholder="Minimal 6 karakter" /></label>${confirmField}</div><button class="primary-btn" type="submit">${submitLabel}</button><button class="auth-switch" id="authSwitch" type="button">${switchLabel}</button></form></div>`);
    const sellerType = document.getElementById('authSellerType');
    const address = document.getElementById('authAddress');
    const latitude = document.getElementById('authLatitude');
    const longitude = document.getElementById('authLongitude');
    const syncLocationFields = () => {
      if (!sellerType) return;
      const fixed = sellerType.value === 'MENETAP';
      document.getElementById('authLocationFields')?.classList.toggle('is-mobile-location', !fixed);
      if (address) address.required = fixed;
      if (latitude) latitude.required = fixed;
      if (longitude) longitude.required = fixed;
    };
    sellerType?.addEventListener('change', syncLocationFields);
    syncLocationFields();
    const form = document.getElementById('authForm');
    const credentials = () => ({
      email: document.getElementById('authEmail').value.trim(),
      password: document.getElementById('authPassword').value
    });

    form?.addEventListener('submit', async event => {
      event.preventDefault();
      const submit = form.querySelector('button[type="submit"]');
      submit.disabled = true;
      try {
        const c = credentials();
        if (isRegister) {
          const confirmation = document.getElementById('authPasswordConfirm').value;
          if (c.password !== confirmation) throw new Error('Konfirmasi password belum sama.');
          const sellerTypeValue = document.getElementById('authSellerType').value;
          const addressValue = document.getElementById('authAddress').value.trim();
          const latitudeValue = document.getElementById('authLatitude').value.trim();
          const longitudeValue = document.getElementById('authLongitude').value.trim();
          let latitudeNumber = Number(latitudeValue);
          let longitudeNumber = Number(longitudeValue);
          if (sellerTypeValue === 'KELILING') {
            const position = await requestSellerLocation();
            latitudeNumber = Number(position.coords.latitude);
            longitudeNumber = Number(position.coords.longitude);
            if (!Number.isFinite(latitudeNumber) || latitudeNumber < -90 || latitudeNumber > 90 || !Number.isFinite(longitudeNumber) || longitudeNumber < -180 || longitudeNumber > 180) throw new Error('Koordinat GPS perangkat tidak valid.');
            document.getElementById('authLatitude').value = latitudeNumber.toFixed(7);
            document.getElementById('authLongitude').value = longitudeNumber.toFixed(7);
          }
          if (sellerTypeValue === 'MENETAP' && (!addressValue || !latitudeValue || !longitudeValue)) throw new Error('Vendor MENETAP wajib mengisi alamat, latitude, dan longitude.');
          if (sellerTypeValue !== 'KELILING' && latitudeValue && (!Number.isFinite(latitudeNumber) || latitudeNumber < -90 || latitudeNumber > 90)) throw new Error('Latitude harus berada di antara -90 dan 90.');
          if (sellerTypeValue !== 'KELILING' && longitudeValue && (!Number.isFinite(longitudeNumber) || longitudeNumber < -180 || longitudeNumber > 180)) throw new Error('Longitude harus berada di antara -180 dan 180.');
          const metadata = {
            display_name: document.getElementById('authName').value.trim(),
            role: 'seller',
            seller_type: sellerTypeValue,
            warung_name: document.getElementById('authWarungName').value.trim(),
            address: addressValue,
            latitude: sellerTypeValue === 'KELILING' || latitudeValue ? latitudeNumber : null,
            longitude: sellerTypeValue === 'KELILING' || longitudeValue ? longitudeNumber : null
          };
          const result = await db().signUp(c.email, c.password, metadata);
          if (result?.session) {
            const warung = await db().ensureSellerWarung?.(metadata);
            if (warung) state.sellerWarungs = [warung];
            await window.setSellerAuthenticated?.(true);
            await autoStartSellerTracking();
            closeModal();
          }
          toast('Akun seller dibuat', result?.session ? 'Data warung seller sudah terbuka.' : 'Cek email untuk konfirmasi akun sebelum masuk.');
        } else {
          await db().signIn(c.email, c.password);
          const warung = await db().ensureSellerWarung?.();
          if (warung) state.sellerWarungs = [warung];
          await window.setSellerAuthenticated?.(true);
          await loadSellerLocation();
          await autoStartSellerTracking();
          closeModal();
          window.showLoadingScreen?.('Masuk ke workspace...', 1200);
          toast('Berhasil masuk', 'Data seller sudah terbuka.');
        }
      } catch (error) {
        toast(isRegister ? 'Pendaftaran gagal' : 'Login gagal', error.message || 'Periksa email dan password.');
      } finally {
        submit.disabled = false;
      }
    });
    document.getElementById('authSwitch')?.addEventListener('click', () => showAuth(isRegister ? 'login' : 'register'));
  }

  function installViews() {
    const navGroups = document.querySelectorAll('.nav-group');
    addNav('Tambah & Kelola Menu', 'seller-menu', navGroups[0]);
    addNav('Pesanan Masuk', 'seller-orders', navGroups[0]);
    addNav('Lokasi warung', 'seller-location', navGroups[1]);

    const root = document.getElementById('contentScroll');
    if (!root) return;
    root.insertAdjacentHTML('beforeend', `
      <section class="view marketplace-view" data-view-panel="marketplace">
        <div class="marketplace-head"><div><span class="kicker">CUSTOMER MARKETPLACE</span><h2>Cari makan tanpa ribet.</h2><p>Temukan menu, diskon, dan warung terdekat yang benar-benar tersedia.</p></div><div class="marketplace-head-actions"><button class="secondary-btn" data-market-action="location">${window.icon?.('scan', 14) || ''}Gunakan lokasi</button><button class="primary-btn" data-market-action="cart">${window.icon?.('cart', 14) || ''}Keranjang <b id="marketCartCount">0</b></button></div></div>
        <div class="market-search-row"><div class="market-search"><span>${window.icon?.('search', 16) || ''}</span><input id="marketSearch" type="search" placeholder="Cari nasi goreng, ayam geprek, atau nama warung..." /></div><select id="marketCategory"><option value="">Semua kategori</option></select><select id="marketPrice"><option value="">Semua harga</option><option value="10000">Di bawah Rp10.000</option><option value="15000">Di bawah Rp15.000</option><option value="20000">Di bawah Rp20.000</option></select><label class="market-check"><input id="marketDiscount" type="checkbox" /> Sedang diskon</label></div>
        <div class="market-layout"><div><div class="market-section-head"><div><strong id="marketResultCount">0 menu</strong><span> tersedia untuk dipesan</span></div><span class="market-live"><i></i> DATA LIVE</span></div><div class="market-grid" id="marketGrid"></div></div><aside class="market-ai panel"><div class="market-ai-head"><span class="ai-orb">✦</span><div><strong>KULINARA</strong><span>Asisten pencarian makanan</span></div></div><div class="chat-messages" id="marketChat"><div class="chat-bubble ai">Mau makan apa? Coba tanya “cari makanan di bawah 15 ribu” atau “ada menu yang sedang diskon?”</div></div><form class="chat-form" id="marketChatForm"><input id="marketChatInput" placeholder="Tanya rekomendasi..." /><button type="submit">Kirim</button></form></aside></div>
      </section>
      <section class="view marketplace-view" data-view-panel="customer-orders"><div class="view-header"><div><h2>Pesanan saya</h2><p>Status pembayaran dan proses pesanan kamu.</p></div><button class="secondary-btn" data-market-action="marketplace">Kembali ke marketplace</button></div><div class="orders-list" id="customerOrders"></div></section>
      <section class="view marketplace-view" data-view-panel="seller-menu"><div class="view-header"><div><h2>Kelola menu & diskon</h2><p>Atur menu, stok sajian, dan diskon menjelang tutup.</p></div></div><div class="seller-manager-grid"><article class="panel seller-form-panel"><div class="panel-header"><div class="panel-title"><h3>Tambah menu</h3><p>Menu baru langsung muncul di marketplace setelah aktif.</p></div></div><form id="menuForm" class="market-form"><label>Warung<select id="menuWarung" required></select></label><label>Nama menu<input id="menuName" required placeholder="Contoh: Nasi Goreng Spesial" /></label><label>Harga<input id="menuPrice" required type="number" min="0" placeholder="18000" /></label><label>Stok tersedia<input id="menuStock" required type="number" min="0" placeholder="20" /></label><label>Kategori<input id="menuCategory" required placeholder="Makanan Utama" /></label><label>Foto menu<input id="menuImageFile" type="file" accept="image/*" /></label><label>Atau URL foto<input id="menuImage" type="url" placeholder="https://..." /></label><label class="wide-field">Deskripsi<textarea id="menuDescription" rows="3" placeholder="Deskripsi menu"></textarea></label><button class="primary-btn" type="submit">Simpan menu</button></form></article><article class="panel seller-form-panel"><div class="panel-header"><div class="panel-title"><h3>Diskon menjelang tutup</h3><p>Harga dan stok diskon akan divalidasi database.</p></div></div><form id="discountForm" class="market-form"><label>Menu<select id="discountMenu" required></select></label><label>Tipe diskon<select id="discountType"><option value="PERCENTAGE">Persentase</option><option value="FIXED">Potongan nominal</option></select></label><label>Nilai diskon<input id="discountValue" required type="number" min="1" /></label><label>Batas stok diskon<input id="discountQuantity" required type="number" min="1" value="10" /></label><label>Berakhir pada<input id="discountEnds" required type="datetime-local" /></label><button class="primary-btn" type="submit">Aktifkan diskon</button></form></article></div><div class="seller-menu-list" id="sellerMenuList"></div></section>
      <section class="view marketplace-view" data-view-panel="seller-orders"><div class="view-header"><div><h2>Pesanan masuk</h2><p>Pesanan hanya muncul untuk diproses setelah pembayaran terverifikasi.</p></div><button class="secondary-btn" data-market-action="refresh-orders">Refresh</button></div><div class="orders-list" id="sellerOrders"></div></section>
      <section class="view marketplace-view" data-view-panel="seller-location"><div class="view-header"><div><h2>Lokasi warung</h2><p>Vendor KELILING hanya membagikan GPS ketika tracking diaktifkan.</p></div><button class="secondary-btn" data-location-action="refresh">Refresh</button></div><div id="sellerLocationPanel" class="seller-location-panel panel"></div></section>`);
  }

  function switchView(view) {
    state.view = view;
    document.querySelectorAll('[data-view-panel]').forEach(panel => panel.classList.toggle('active', panel.dataset.viewPanel === view));
    document.querySelectorAll('.nav-link[data-view]').forEach(link => link.classList.toggle('active', link.dataset.view === view));
    const heading = document.getElementById('pageHeading');
    if (heading) heading.textContent = ({ marketplace: 'Customer Marketplace', 'customer-orders': 'Pesanan saya', 'seller-menu': 'Kelola menu & diskon', 'seller-orders': 'Pesanan masuk', 'seller-location': 'Lokasi warung' }[view] || 'Ringkasan operasional');
    document.getElementById('contentScroll')?.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function filteredItems() {
    const query = state.query.trim().toLowerCase();
    return state.items.filter(item => {
      const text = `${item.menu_name} ${item.warung_name} ${item.category_name || ''}`.toLowerCase();
      return (!query || text.includes(query)) && (!state.category || item.category_name === state.category) && (!state.maxPrice || activePrice(item) <= Number(state.maxPrice)) && (!state.discountOnly || item.discount_id);
    });
  }

  function renderCategories() {
    const select = document.getElementById('marketCategory');
    if (!select) return;
    const current = select.value;
    select.innerHTML = '<option value="">Semua kategori</option>' + [...new Set(state.items.map(item => item.category_name).filter(Boolean))].map(category => `<option>${escape(category)}</option>`).join('');
    select.value = current;
  }

  function renderMarketplace() {
    const items = filteredItems();
    const grid = document.getElementById('marketGrid');
    const count = document.getElementById('marketResultCount');
    if (!grid) return;
    if (count) count.textContent = `${items.length} menu`;
    grid.innerHTML = items.length ? items.map(item => `<article class="market-card"><div class="market-card-image"><img src="${escape(item.image_url || 'https://images.unsplash.com/photo-1547592180-85f173990554?w=600')}" alt="${escape(item.menu_name)}" loading="lazy" />${item.discount_id ? `<span class="discount-tag">${escape(item.discount_title || 'DISKON')} · ${escape(item.discount_value)}%</span>` : ''}</div><div class="market-card-body"><div class="market-card-meta"><span>${escape(item.category_name || 'Menu')}</span><span>${escape(distanceLabel(item))}</span></div><h3>${escape(item.menu_name)}</h3><p>${escape(item.menu_description || 'Menu tersedia di marketplace KULINARA.')}</p><div class="market-warung-status"><strong>${escape(sellerTypeLabel(item))}</strong><span>${item.seller_type === 'KELILING' ? (item.location_tracking_enabled && item.location_updated_at ? `GPS live · ${escape(new Date(item.location_updated_at).toLocaleTimeString('id-ID'))}` : 'GPS belum aktif') : 'Alamat tetap'}</span></div><div class="market-card-foot"><div>${item.discounted_price != null ? `<del>${money(item.price)}</del><strong class="discount-price">${money(item.discounted_price)}</strong>` : `<strong>${money(item.price)}</strong>`}<small>${escape(item.warung_name)} · <a href="${escape(mapsLink(item))}" target="_blank" rel="noreferrer">Google Maps ↗</a></small></div><button class="primary-btn compact" data-add-menu="${escape(item.menu_id)}">Tambah</button></div></div></article>`).join('') : '<div class="market-empty panel"><strong>Menu tidak ditemukan.</strong><span>Coba ubah kata kunci atau filter pencarian.</span></div>';
    grid.querySelectorAll('[data-add-menu]').forEach(button => button.addEventListener('click', () => addToCart(button.dataset.addMenu)));
  }

  function renderCart() {
    const count = document.getElementById('marketCartCount');
    if (count) count.textContent = state.cart.reduce((sum, item) => sum + item.quantity, 0);
  }

  function addToCart(menuId) {
    const item = state.items.find(entry => entry.menu_id === menuId);
    if (!item) return;
    if (state.cartWarungId && state.cartWarungId !== item.warung_id) {
      if (!confirm('Keranjang hanya dapat berisi menu dari satu warung. Kosongkan keranjang?')) return;
      state.cart = [];
    }
    state.cartWarungId = item.warung_id;
    const existing = state.cart.find(entry => entry.menu_id === menuId);
    if (existing) existing.quantity = Math.min(existing.quantity + 1, item.stock_quantity);
    else state.cart.push({ menu_id: item.menu_id, name: item.menu_name, quantity: 1, unit_price: item.price, discount_price: item.discounted_price, warung_id: item.warung_id });
    renderCart();
    toast('Ditambahkan ke keranjang', `${item.menu_name} · ${money(activePrice(item))}`);
  }

  function showCart() {
    if (!state.cart.length) return toast('Keranjang masih kosong', 'Pilih menu dari marketplace terlebih dahulu.');
    const total = state.cart.reduce((sum, item) => sum + (item.discount_price ?? item.unit_price) * item.quantity, 0);
    const content = `<div class="modal-card wide"><button class="modal-close" data-close-modal type="button">×</button><div class="modal-head"><span class="modal-eyebrow">CHECKOUT MARKETPLACE</span><h3>Ringkasan pesanan</h3><p>Pesanan dibuat sebagai PENDING_PAYMENT sampai gateway mengonfirmasi QRIS.</p></div><div class="checkout-items">${state.cart.map(item => `<div class="checkout-row"><span>${escape(item.name)} × ${item.quantity}</span><strong>${money((item.discount_price ?? item.unit_price) * item.quantity)}</strong></div>`).join('')}</div><div class="checkout-total"><span>Total</span><strong>${money(total)}</strong></div><form id="checkoutForm" class="market-form"><label>Nama pemesan<input id="checkoutName" required placeholder="Nama kamu" /></label><label>No. WhatsApp<input id="checkoutPhone" type="tel" placeholder="08..." /></label><label>Metode pengambilan<select id="checkoutMethod"><option value="PICKUP">Ambil di warung</option><option value="DELIVERY">Diantar</option></select></label><label>Catatan<textarea id="checkoutNotes" rows="2" placeholder="Catatan untuk warung"></textarea></label><button class="primary-btn" type="submit">Buat pesanan & tampilkan status QRIS</button></form></div>`;
    showModal(content);
    document.getElementById('checkoutForm')?.addEventListener('submit', async event => {
      event.preventDefault();
      const submit = event.currentTarget.querySelector('button[type="submit"]');
      submit.disabled = true;
      try {
        const result = await db()?.createMarketplaceOrder({ warungId: state.cartWarungId, customerName: document.getElementById('checkoutName').value, customerPhone: document.getElementById('checkoutPhone').value, pickupMethod: document.getElementById('checkoutMethod').value, notes: document.getElementById('checkoutNotes').value, items: state.cart.map(item => ({ menu_item_id: item.menu_id, quantity: item.quantity })) });
        closeModal();
        state.cart = [];
        state.cartWarungId = null;
        renderCart();
        toast('Pesanan dibuat', `Status ${result?.status || 'PENDING_PAYMENT'}. QRIS belum aktif karena gateway belum dikonfigurasi.`);
        await loadOrders();
      } catch (error) {
        submit.disabled = false;
        toast('Checkout gagal', error.message || 'Data menu mungkin sudah berubah.');
      }
    });
  }

  function showModal(content) {
    const root = document.getElementById('modalRoot');
    if (!root) return;
    root.innerHTML = `<div class="modal-backdrop" data-market-close></div><div class="modal-shell">${content}</div>`;
    root.classList.add('is-open');
    root.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');
    root.querySelectorAll('[data-close-modal],[data-market-close]').forEach(button => button.addEventListener('click', closeModal));
  }
  function closeModal() { const root = document.getElementById('modalRoot'); if (!root) return; root.classList.remove('is-open'); root.setAttribute('aria-hidden', 'true'); root.innerHTML = ''; document.body.classList.remove('modal-open'); }
  function toast(title, message) {
    if (!window.showToast) return console.info(title, message);
    window.showToast(title, message);

    const isError = /gagal|error|ditolak|salah|belum|habis/i.test(String(title || ''));
    if (isError) {
      requestAnimationFrame(() => {
        const items = document.querySelectorAll('.toast, [class*="toast"]');
        const last = items[items.length - 1];
        const svg = last?.querySelector('svg');
        if (svg) {
          svg.innerHTML = '<line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>';
        }
      });
    }
  }

  async function syncSellerProfileUi() {
    const user = await db()?.getCurrentUser?.();
    const warung = state.sellerWarungs[0];
    const warungName = warung?.name || user?.user_metadata?.warung_name || 'Warung Seller';
    const displayName = user?.user_metadata?.display_name || user?.email?.split('@')[0] || 'Seller';
    const initials = (text) => text.trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase() || 'S';

    const wsAvatar = document.querySelector('.workspace-avatar');
    const wsName = document.querySelector('.workspace-copy strong');
    const wsMeta = document.querySelector('.workspace-copy span');
    if (wsAvatar) wsAvatar.textContent = warungName.charAt(0).toUpperCase();
    if (wsName) wsName.textContent = warungName;
    if (wsMeta) wsMeta.textContent = `${state.sellerWarungs.length || 1} cabang · Operasional`;

    const profileAvatar = document.querySelector('.profile-avatar');
    if (profileAvatar) profileAvatar.textContent = initials(displayName);

    const greeting = document.querySelector('.welcome-copy h2');
    if (greeting) greeting.innerHTML = `Selamat pagi, ${escape(displayName)}<span style="color:var(--pink)">.</span>`;

    window.stokmateActiveWarung = warung || null;
    window.stokmateAllWarungs = state.sellerWarungs;

    const branchChip = document.querySelector('[data-branch="pusat"]');
    if (branchChip) branchChip.textContent = warungName;
  }

  function openWorkspaceSwitcher() {
    const listHtml = state.sellerWarungs.length
      ? state.sellerWarungs.map((w, idx) => `
          <button class="command-item ${idx === 0 ? 'is-active' : ''}" data-switch-warung="${escape(w.id)}" type="button" style="${idx === 0 ? 'border-color:var(--mint);background:rgba(169,54,50,.06)' : ''}">
            <span class="workspace-avatar" style="width:28px;height:28px;font-size:11px">${escape((w.name || 'W').charAt(0).toUpperCase())}</span>
            <div style="text-align:left;flex:1">
              <strong>${escape(w.name)}</strong>
              <span>${escape(w.seller_type || 'MENETAP')} · ${escape(w.address || 'Alamat belum diatur')}</span>
            </div>
            ${idx === 0 ? '<span style="color:var(--mint);font-size:10px;font-weight:700">Aktif</span>' : ''}
          </button>
        `).join('')
      : '<p style="color:var(--muted);font-size:11px;padding:8px 0">Belum ada cabang lain.</p>';

    showModal(`
      <div class="modal-card">
        <button class="modal-close" data-close-modal type="button" aria-label="Tutup">×</button>
        <div class="modal-head">
          <span class="modal-eyebrow">WORKSPACE & CABANG</span>
          <h3>Pilih atau tambah cabang</h3>
          <p>Ganti workspace aktif untuk mengelola menu, lokasi, dan operasional cabang lain.</p>
        </div>
        <div class="modal-body">
          <div class="command-list" style="margin-bottom:14px">${listHtml}</div>
          <div style="display:grid;gap:8px;padding-top:12px;border-top:1px solid var(--line)">
            <button class="primary-btn" id="btnAddBranch" type="button">+ Tambah cabang baru</button>
            <button class="secondary-btn" id="btnSwitchAccount" type="button">Ganti akun seller</button>
          </div>
        </div>
      </div>
    `);

    document.querySelectorAll('[data-switch-warung]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const targetId = btn.dataset.switchWarung;
        const picked = state.sellerWarungs.find(w => String(w.id) === String(targetId));
        if (!picked) return;
        state.sellerWarungs = [picked, ...state.sellerWarungs.filter(w => String(w.id) !== String(targetId))];
        await syncSellerProfileUi();
        renderSellerLocation();
        renderSellerForms();
        window.renderInventoryRows?.();
        window.renderStats?.();
        window.renderCriticalList?.();
        window.logSellerActivity?.('Cabang diganti', `Workspace aktif: ${picked.name}`, 'thought', 'grid', 'stok');
        closeModal();
        toast('Cabang diganti', `Workspace aktif sekarang: ${picked.name}`);
      });
    });

    document.getElementById('btnAddBranch')?.addEventListener('click', () => {
      openAddBranchModal();
    });

        document.getElementById('btnSwitchAccount')?.addEventListener('click', async () => {
      await db()?.signOut?.();
      state.sellerWarungs = [];
      state.sellerOrders = []; // <-- tambahkan ini
      state.orders = [];       // <-- tambahkan ini
      await window.setSellerAuthenticated?.(false);
      closeModal();
      showAuth('login');
    });
  }

    function openAddBranchModal() {
    showModal(`
      <div class="modal-card">
        <button class="modal-close" data-close-modal type="button" aria-label="Tutup">×</button>
        <div class="modal-head">
          <span class="modal-eyebrow">CABANG BARU</span>
          <h3>Tambah cabang warung</h3>
          <p>Cabang baru akan langsung masuk ke daftar switcher workspace.</p>
        </div>
        <form id="addBranchForm" class="market-form" style="padding:20px">
          <label class="wide-field">Nama cabang<input id="branchName" required placeholder="Contoh: Kopi tjan - Kemang" /></label>
          <label>Jenis vendor
            <select id="branchType">
              <option value="MENETAP">MENETAP</option>
              <option value="KELILING">KELILING</option>
            </select>
          </label>
          <label>Alamat<input id="branchAddress" required placeholder="Jl. Contoh No. 10" /></label>
          <button class="primary-btn" type="submit">Simpan cabang</button>
        </form>
      </div>
    `);

    document.getElementById('addBranchForm')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const name = document.getElementById('branchName').value.trim();
      const sellerType = document.getElementById('branchType').value;
      const address = document.getElementById('branchAddress').value.trim();

      let newBranch = {
        id: `local-${Date.now()}`,
        name,
        seller_type: sellerType,
        address,
        latitude: null,
        longitude: null
      };

      if (db()?.createBranch) {
        const { data, error } = await db().createBranch({
          name,
          seller_type: sellerType,
          address
        });
        if (!error && data) newBranch = data;
      }

      state.sellerWarungs = [newBranch, ...state.sellerWarungs];
      await syncSellerProfileUi();
      renderSellerLocation();
      renderSellerForms();
      window.logSellerActivity?.('Cabang baru ditambahkan', `${newBranch.name} (${newBranch.seller_type})`, 'success', 'grid', 'stok');
      closeModal();
      toast('Cabang ditambahkan', `${newBranch.name} aktif di workspace.`);
    });
  }

  async function loadMarketplace() {
    try {
      state.items = (await db()?.loadMarketplace({})) || fallbackItems;
    } catch (error) {
      console.warn('Marketplace fallback:', error);
      state.items = fallbackItems;
    }

    const activeWarung = state.sellerWarungs[0];
    if (activeWarung?.id && db()?.loadSellerMenus) {
      try {
        const directMenus = await db().loadSellerMenus(activeWarung.id);
        const existingIds = new Set(state.items.map(i => String(i.menu_id || i.id)));
        directMenus.forEach(m => {
          if (!existingIds.has(String(m.menu_id))) state.items.unshift(m);
        });
      } catch (err) {
        console.warn('Load seller menus failed:', err);
      }
    }

    renderCategories();
    renderMarketplace();
    renderSellerForms();
  }

  async function loadOrders() {
  try {
    state.orders = (await db()?.loadCustomerOrders()) || [];
    const rawSellerOrders = (await db()?.loadSellerOrders()) || [];
    const activeWarungId = state.sellerWarungs[0]?.id;
    state.sellerOrders = activeWarungId
      ? rawSellerOrders.filter(o => String(o.warung_id) === String(activeWarungId))
      : [];
  } catch (error) {
    console.warn('Order load:', error);
    state.sellerOrders = [];
  }
  renderOrders('customerOrders', state.orders, false);
  renderOrders('sellerOrders', state.sellerOrders, true);
}


    function renderOrders(targetId, orders, seller) {
    const target = document.getElementById(targetId);
    if (!target) return;

    const statusLabel = status => ({
      PENDING_PAYMENT: 'Menunggu diproses',
      PAID: 'Sudah dibayar',
      PROCESSING: 'Sedang diproses',
      READY: 'Siap diambil / diantar',
      COMPLETED: 'Selesai',
      CANCELLED: 'Dibatalkan'
    }[status] || status);

    target.innerHTML = orders.length ? orders.map(order => {
      const canSellerProcess = seller && (order.status === 'PENDING_PAYMENT' || order.status === 'PAID');
      const canSellerReady = seller && order.status === 'PROCESSING';
      const canSellerComplete = seller && (order.status === 'PROCESSING' || order.status === 'READY');
      const canCustomerCancel = !seller && (order.status === 'PENDING_PAYMENT' || order.status === 'PAID');
      const pickupText = order.pickup_method === 'DELIVERY' ? 'Diantar' : 'Ambil di warung';

      const review = Array.isArray(order.order_ratings) ? order.order_ratings[0] : order.order_ratings;
const reviewHtml = review ? `
  <div class="order-review" style="margin:10px 0 12px;padding:10px 12px;border-radius:10px;background:rgba(217,154,54,.08);border:1px solid rgba(217,154,54,.2);font-size:11px">
    <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px">
      <strong style="color:#986B16">Ulasan Pembeli</strong>
      <span style="color:#D99A36">${'★'.repeat(Number(review.stars || 0))}${'☆'.repeat(Math.max(0, 5 - Number(review.stars || 0)))}</span>
    </div>
    ${review.comment ? `<div style="color:var(--text)">"${escape(review.comment)}"</div>` : ''}
  </div>
` : '';


      return `<article class="order-card panel">
        <div class="order-card-head">
          <div>
            <span class="order-number">${escape(order.order_number || 'ORDER DEMO')}</span>
            <h3>${escape(order.warungs?.name || state.sellerWarungs[0]?.name || 'Warung')}</h3>
          </div>
          <span class="order-status order-${String(order.status).toLowerCase()}">${escape(statusLabel(order.status))}</span>
        </div>

        <div class="order-meta" style="display:grid;gap:4px;margin:10px 0 8px;font-size:11px;color:var(--muted)">
          <div><strong>Pemesan:</strong> ${escape(order.customer_name || '-')} ${order.customer_phone ? `· <strong>Telp:</strong> ${escape(order.customer_phone)}` : ''}</div>
          <div><strong>Pengambilan:</strong> ${escape(pickupText)}</div>
          ${order.notes ? `<div><strong>Catatan:</strong> ${escape(order.notes)}</div>` : ''}
        </div>

        <div class="order-items">${(order.order_items || []).map(item => `<span>${escape(item.item_name)} × ${item.quantity}</span>`).join('')}</div>
        ${reviewHtml}

        <div class="order-card-foot" style="flex-wrap:wrap;gap:8px">
          <strong>${money(order.total_amount)}</strong>
          <small>${new Date(order.created_at).toLocaleString('id-ID')}</small>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            ${canSellerProcess ? `<button class="primary-btn compact" data-order-status="PROCESSING" data-order-id="${order.id}">Proses pesanan</button>` : ''}
            ${canSellerReady ? `<button class="secondary-btn compact" data-order-status="READY" data-order-id="${order.id}">Siap diambil</button>` : ''}
            ${canSellerComplete ? `<button class="primary-btn compact" data-order-status="COMPLETED" data-order-id="${order.id}">Selesaikan</button>` : ''}
            ${canCustomerCancel ? `<button class="secondary-btn compact" style="color:var(--critical);border-color:rgba(220,60,61,.35)" data-order-status="CANCELLED" data-order-id="${order.id}">Batalkan</button>` : ''}
          </div>
        </div>
      </article>`;
    }).join('') : '<div class="market-empty panel"><strong>Belum ada pesanan.</strong><span>Pesanan yang masuk akan tampil di sini.</span></div>';

    target.querySelectorAll('[data-order-status]').forEach(button => button.addEventListener('click', async () => {
      const nextStatus = button.dataset.orderStatus;
      if (nextStatus === 'CANCELLED' && !confirm('Yakin ingin membatalkan pesanan ini?')) return;
      button.disabled = true;
      try {
        await db()?.updateOrderStatus(button.dataset.orderId, nextStatus);
        window.logSellerActivity?.('Status pesanan diperbarui', `Pesanan diubah menjadi ${statusLabel(nextStatus)}`, 'success', 'clipboard', 'order');
        await loadOrders();
        toast('Status diperbarui', statusLabel(nextStatus));
      } catch (error) {
        button.disabled = false;
        toast('Gagal memperbarui', error.message);
      }
    }));
  }



    function openEditMenuModal(item) {
    const id = item.menu_id || item.id;
    const stock = item.stock_quantity ?? item.stock ?? 0;
    const name = item.menu_name || item.name || '';
    const desc = item.menu_description || item.description || '';
    const isActive = item.active !== false;

    showModal(`
      <div class="modal-card">
        <button class="modal-close" data-close-modal type="button" aria-label="Tutup">×</button>
        <div class="modal-head">
          <span class="modal-eyebrow">EDIT MENU</span>
          <h3>${escape(name)}</h3>
          <p>Perbarui nama, harga, stok, foto, atau status menu.</p>
        </div>
        <form id="editMenuForm" class="market-form" style="padding:20px">
          <label class="wide-field">Nama menu<input id="editMenuName" required value="${escape(name)}" /></label>
          <label>Harga<input id="editMenuPrice" required type="number" min="0" value="${Number(item.price || 0)}" /></label>
          <label>Stok tersedia<input id="editMenuStock" required type="number" min="0" value="${Number(stock)}" /></label>
          <label class="wide-field">URL foto<input id="editMenuImage" type="url" value="${escape(item.image_url || '')}" placeholder="https://..." /></label>
          <label class="wide-field">Deskripsi<textarea id="editMenuDescription" rows="3">${escape(desc)}</textarea></label>
          <label class="market-check wide-field"><input id="editMenuActive" type="checkbox" ${isActive ? 'checked' : ''} /> Menu aktif di marketplace</label>
          <button class="primary-btn" type="submit">Simpan perubahan</button>
        </form>
      </div>
    `);

    document.getElementById('editMenuForm')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const btn = event.currentTarget.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        const newName = document.getElementById('editMenuName').value.trim();
        const newPrice = Number(document.getElementById('editMenuPrice').value);
        const newStock = Number(document.getElementById('editMenuStock').value);
        await db()?.updateMenuItem(id, {
          name: newName,
          price: newPrice,
          stock_quantity: newStock,
          image_url: document.getElementById('editMenuImage').value.trim() || null,
          description: document.getElementById('editMenuDescription').value.trim() || null,
          active: document.getElementById('editMenuActive').checked
        });
        window.logSellerActivity?.('Menu diperbarui', `${newName} · Rp ${newPrice}`, 'success', 'boxes', 'menu');
        closeModal();
        toast('Menu diperbarui', `${newName} berhasil disimpan.`);
        await loadMarketplace();
      } catch (error) {
        btn.disabled = false;
        toast('Gagal memperbarui menu', error.message || 'Coba lagi.');
      }
    });
  }

  function renderSellerForms() {
    const activeWarung = state.sellerWarungs[0];
    const myWarungIds = new Set(state.sellerWarungs.map(w => String(w.id)));
    const myItems = activeWarung
      ? state.items.filter(item => {
          const itemWarungId = String(item.warung_id || item.warungId || '');
          const sameId = myWarungIds.has(itemWarungId);
          const sameName = item.warung_name && activeWarung.name &&
            item.warung_name.toLowerCase() === activeWarung.name.toLowerCase();
          return sameId || sameName;
        })
      : [];

    const warungSelect = document.getElementById('menuWarung');
    const discountSelect = document.getElementById('discountMenu');

    if (warungSelect) {
      warungSelect.innerHTML = state.sellerWarungs.length
        ? state.sellerWarungs.map(w => `<option value="${escape(w.id)}">${escape(w.name)}</option>`).join('')
        : '<option value="">Belum ada warung</option>';
    }

    if (discountSelect) {
      discountSelect.innerHTML = myItems.length
        ? myItems.map(item => `<option value="${escape(item.menu_id || item.id)}">${escape(item.menu_name || item.name)} · ${escape(item.warung_name || activeWarung?.name || '')}</option>`).join('')
        : '<option value="">Belum ada menu</option>';
    }

    const list = document.getElementById('sellerMenuList');
    if (list) {
      list.innerHTML = myItems.length
        ? myItems.map(item => {
            const id = item.menu_id || item.id;
            const stock = item.stock_quantity ?? item.stock ?? 0;
            const name = item.menu_name || item.name || 'Menu';
            const warungName = item.warung_name || activeWarung?.name || '';
            const statusOk = stock > 0 && item.active !== false;
            return `<div class="seller-menu-row panel">
              <img src="${escape(item.image_url)}" alt="" />
              <div style="flex:1"><strong>${escape(name)}</strong><span>${escape(warungName)} · ${money(item.price)} · stok ${stock}</span></div>
              <div style="display:flex;align-items:center;gap:8px">
                <span class="status-pill status-${statusOk ? 'good' : 'critical'}"><i></i>${statusOk ? 'AKTIF' : (item.active === false ? 'NONAKTIF' : 'HABIS')}</span>
                <button class="secondary-btn compact" data-edit-menu="${escape(id)}" type="button">Edit</button>
              </div>
            </div>`;
          }).join('')
        : '<div class="market-empty panel"><strong>Belum ada menu di toko ini.</strong><span>Tambahkan menu pertama lewat form di atas.</span></div>';

      list.querySelectorAll('[data-edit-menu]').forEach(btn => {
        btn.addEventListener('click', () => {
          const picked = myItems.find(item => String(item.menu_id || item.id) === String(btn.dataset.editMenu));
          if (picked) openEditMenuModal(picked);
        });
      });
    }
  }

  function hasCoordinates(item) {
    return Number.isFinite(Number(item?.latitude)) && Number.isFinite(Number(item?.longitude));
  }

  function mapsLink(item) {
    return hasCoordinates(item) ? `https://maps.google.com/?q=${item.latitude},${item.longitude}` : `https://maps.google.com/?q=${encodeURIComponent(item?.address || item?.warung_name || '')}`;
  }

  function sellerTypeLabel(item) {
    return item.seller_type === 'KELILING' ? 'KELILING · mobile' : 'MENETAP · fixed';
  }

  function renderSellerLocation() {
    const panel = document.getElementById('sellerLocationPanel');
    if (!panel) return;
    const warung = state.sellerWarungs[0];
    if (!warung) {
      panel.innerHTML = '<div class="market-empty"><strong>Data warung belum tersedia.</strong><span>Daftar atau masuk kembali untuk menyiapkan profil warung seller.</span></div>';
      return;
    }
    const mobile = warung.seller_type === 'KELILING';
    const active = mobile && state.trackingActive && state.trackingWarungId === warung.id;
    const status = mobile ? (active ? 'GPS tracking aktif' : (warung.location_tracking_enabled ? 'GPS aktif di sesi lain' : 'GPS tracking berhenti')) : 'Lokasi tetap tersimpan';
    const coordinate = hasCoordinates(warung) ? `${Number(warung.latitude).toFixed(7)}, ${Number(warung.longitude).toFixed(7)}` : 'Belum ada koordinat';
    panel.innerHTML = `
      <div class="seller-location-head">
        <div>
          <span class="modal-eyebrow">${escape(sellerTypeLabel(warung))}</span>
          <h3>${escape(warung.name)}</h3>
          <p>${escape(warung.address || 'Alamat belum tersedia')}</p>
        </div>
        <span class="location-status ${active ? 'is-active' : ''}"><i></i>${status}</span>
      </div>
      <div class="seller-location-details">
        <div><span>Koordinat terakhir</span><strong>${escape(coordinate)}</strong></div>
        <div><span>Pembaruan terakhir</span><strong>${warung.location_updated_at ? new Date(warung.location_updated_at).toLocaleString('id-ID') : 'Belum ada'}</strong></div>
      </div>
            <div class="seller-location-actions">
        ${mobile
          ? (active
              ? `<button class="primary-btn location-stop-btn" data-location-action="stop" type="button">Stop tracking GPS</button>
                 <button class="secondary-btn" data-location-action="ping" type="button">Update Posisi Sekarang</button>`
              : `<button class="primary-btn" data-location-action="start" type="button">Mulai tracking GPS</button>`)
          : '<span class="location-help">Vendor MENETAP menggunakan alamat dan koordinat saat signup.</span>'
        }
        ${hasCoordinates(warung)
          ? `<a class="secondary-btn" href="${escape(mapsLink(warung))}" target="_blank" rel="noreferrer">Buka Google Maps ↗</a>
             <button class="secondary-btn" data-location-action="copy" type="button">Salin Link Maps</button>
             <a class="secondary-btn" href="https://wa.me/?text=${encodeURIComponent(`Halo! ${warung.name} lagi keliling sekarang. Cek lokasi live kami di: ${mapsLink(warung)}`)}" target="_blank" rel="noreferrer">Share ke WhatsApp</a>`
          : ''
        }
      </div>

      ${mobile ? '<p class="location-help">Browser akan meminta izin lokasi. Koordinat hanya dikirim ke Supabase dari callback watchPosition saat tracking aktif. GPS tetap aktif hanya selama halaman/tab dan sistem operasi mengizinkannya.</p>' : ''}

      <hr style="border:0;border-top:1px solid var(--line);margin:24px 0" />

      <div class="seller-qris-section">
        <span class="modal-eyebrow">PEMBAYARAN QRIS</span>
        <h3 style="margin:6px 0 4px">QRIS Warung</h3>
        <p style="margin:0 0 14px;color:var(--muted);font-size:11px">Upload gambar QRIS milik warung ini. Gambar ini akan langsung ditampilkan ke customer saat checkout.</p>
        <div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start">
          ${warung.qris_image_url
            ? `<div style="padding:10px;border:1px solid var(--line);border-radius:14px;background:#fff"><img src="${escape(warung.qris_image_url)}" alt="QRIS ${escape(warung.name)}" style="width:160px;height:160px;object-fit:contain;display:block" /></div>`
            : `<div style="width:180px;height:180px;display:grid;place-items:center;border:1px dashed var(--line-strong);border-radius:14px;color:var(--muted);font-size:11px;text-align:center;padding:12px">Belum ada QRIS yang diupload</div>`
          }
          <form id="qrisUploadForm" class="market-form" style="padding:0;grid-template-columns:1fr;flex:1;min-width:220px">
            <label>Pilih foto QRIS (PNG/JPG)<input id="qrisFileInput" type="file" accept="image/*" required /></label>
            <button class="primary-btn" type="submit" style="width:fit-content">Simpan QRIS</button>
          </form>
        </div>
      </div>
    `;

    panel.querySelector('#qrisUploadForm')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const file = panel.querySelector('#qrisFileInput')?.files?.[0];
      const btn = event.currentTarget.querySelector('button[type="submit"]');
      if (!file) return;
      btn.disabled = true;
      btn.textContent = 'Mengupload...';
      try {
        const updated = await db()?.uploadWarungQris(warung.id, file);
        if (updated) {
          state.sellerWarungs = state.sellerWarungs.map(item => item.id === updated.id ? updated : item);
        }
        window.logSellerActivity?.('QRIS diperbarui', `QRIS untuk ${warung.name} berhasil diupload`, 'success', 'check', 'stok');
        toast('QRIS tersimpan', 'Gambar QRIS warung siap digunakan saat customer checkout.');
        renderSellerLocation();
      } catch (error) {
        btn.disabled = false;
        btn.textContent = 'Simpan QRIS';
        toast('Gagal upload QRIS', error.message || 'Pastikan bucket qris-images sudah dibuat.');
      }
    });
  }

  async function loadSellerLocation() {
    if (!db()?.enabled || !window.stokmateSellerSession?.authenticated) return;
    try {
      state.sellerWarungs = await db().loadSellerWarungs();
      renderSellerLocation();
      renderSellerForms();
      await syncSellerProfileUi();
    } catch (error) {
      console.warn('Seller location load failed:', error);
      toast('Lokasi belum tersedia', error.message || 'Periksa policy warungs di Supabase.');
    }
  }

  async function stopLocationTracking(showMessage = true) {
    if (state.locationWatchId != null && navigator.geolocation) navigator.geolocation.clearWatch(state.locationWatchId);
    state.locationWatchId = null;
    state.trackingActive = false;
    const warungId = state.trackingWarungId;
    state.trackingWarungId = null;
    if (warungId && db()?.enabled) {
      try {
        const updated = await db().updateSellerLocation({ warungId, enabled: false });
        state.sellerWarungs = state.sellerWarungs.map(item => item.id === updated.id ? updated : item);
      } catch (error) {
        console.warn('Stopping GPS tracking failed:', error);
        toast('Tracking berhenti di browser', error.message || 'Status Supabase belum berubah.');
      }
    }
    renderSellerLocation();
    if (showMessage) toast('GPS tracking dihentikan', 'Lokasi baru tidak lagi dikirim ke Supabase.');
  }

  async function startLocationTracking() {
    const warung = state.sellerWarungs[0];
    if (!warung || warung.seller_type !== 'KELILING') return;
    if (!navigator.geolocation) return toast('GPS tidak tersedia', 'Browser ini tidak mendukung navigator.geolocation.');
    if (state.trackingActive) return;
    state.trackingActive = true;
    state.trackingWarungId = warung.id;
    renderSellerLocation();
    try {
      await db().updateSellerLocation({ warungId: warung.id, enabled: true, latitude: warung.latitude, longitude: warung.longitude });
    } catch (error) {
      state.trackingActive = false;
      state.trackingWarungId = null;
      renderSellerLocation();
      return toast('Tracking gagal dimulai', error.message || 'Warung belum dapat diperbarui.');
    }
    state.locationWatchId = navigator.geolocation.watchPosition(async position => {
      if (!state.trackingActive || state.trackingWarungId !== warung.id) return;
      try {
        const updated = await db().updateSellerLocation({ warungId: warung.id, enabled: true, latitude: position.coords.latitude, longitude: position.coords.longitude });
        if (state.trackingActive && state.trackingWarungId === warung.id) {
          state.sellerWarungs = state.sellerWarungs.map(item => item.id === updated.id ? updated : item);
          renderSellerLocation();
        }
      } catch (error) {
        console.warn('GPS publish failed:', error);
        toast('Lokasi belum terkirim', error.message || 'Periksa koneksi Supabase.');
      }
    }, async error => {
      console.warn('GPS watch failed:', error);
      await stopLocationTracking(false);
      toast('GPS tracking berhenti', 'Izin lokasi gagal atau perangkat tidak mengirim lokasi.');
        }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 });
    toast('GPS tracking aktif', 'Lokasi saat ini akan diperbarui selama tracking berjalan.');
  }

    async function pingCurrentLocation() {
    const warung = state.sellerWarungs[0];
    if (!warung) return;
    try {
      const pos = await requestSellerLocation();
      const updated = await db().updateSellerLocation({
        warungId: warung.id,
        enabled: true,
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude
      });
      state.sellerWarungs = state.sellerWarungs.map(item => item.id === updated.id ? updated : item);
      renderSellerLocation();
      toast('Posisi diperbarui', 'Koordinat terbaru sudah dikirim ke map customer.');
    } catch (error) {
      toast('Gagal update lokasi', error.message || 'Pastikan izin GPS aktif.');
    }
  }

  function handleLocationAction(action) {
  if (action === 'start') void startLocationTracking();
  else if (action === 'stop') void stopLocationTracking();
  else if (action === 'refresh') void loadSellerLocation();
}

  function handleChat(message) {
    const lower = message.toLowerCase();
    const maxMatch = lower.match(/(?:di bawah|dibawah|kurang dari)\s*(?:rp\s*)?(\d+)/);
    const budget = maxMatch ? Number(maxMatch[1]) * (maxMatch[1].length < 4 ? 1000 : 1) : null;
    const discount = lower.includes('diskon');
    const near = lower.includes('dekat') || lower.includes('sekitar') || lower.includes('jarak');
    let results = state.items.filter(item => (!budget || activePrice(item) <= budget) && (!discount || item.discount_id));
    if (near && state.location) results = results.sort((a, b) => (distance(state.location, a) || 999) - (distance(state.location, b) || 999));
    const answer = results.slice(0, 3).map(item => `${item.menu_name} di ${item.warung_name} — ${money(activePrice(item))}${item.discount_id ? ' (diskon)' : ''}, ${distanceLabel(item)}`).join('<br>');
    document.getElementById('marketChat')?.insertAdjacentHTML('beforeend', `<div class="chat-bubble user">${escape(message)}</div><div class="chat-bubble ai">${answer || 'Belum ada menu yang cocok dari data marketplace saat ini.'}</div>`);
  }

  function setup() {
    installViews();
    installAccountButton();
    document.addEventListener('click', event => {
      const workspaceCard = event.target.closest('.workspace');
      if (workspaceCard && window.stokmateSellerSession?.authenticated) {
        openWorkspaceSwitcher();
        return;
      }
      const nav = event.target.closest('.nav-link[data-view]');
      if (nav && ['marketplace', 'customer-orders', 'seller-menu', 'seller-orders', 'seller-location'].includes(nav.dataset.view)) {
        event.preventDefault();
        switchView(nav.dataset.view);
        if (nav.dataset.view === 'customer-orders' || nav.dataset.view === 'seller-orders') loadOrders();
        if (nav.dataset.view === 'seller-location') loadSellerLocation();
      }
      const locationAction = event.target.closest('[data-location-action]')?.dataset.locationAction;
      if (locationAction) { handleLocationAction(locationAction); return; }
      const action = event.target.closest('[data-market-action]')?.dataset.marketAction;
      if (!action) return;
      if (action === 'marketplace') switchView('marketplace');
      if (action === 'cart') showCart();
      if (action === 'refresh-orders') loadOrders();
      if (action === 'location') {
        if (!navigator.geolocation) return toast('Lokasi tidak tersedia', 'Browser ini tidak mendukung geolocation.');
        navigator.geolocation.getCurrentPosition(position => { state.location = { latitude: position.coords.latitude, longitude: position.coords.longitude }; renderMarketplace(); toast('Lokasi aktif', 'Rekomendasi sekarang menampilkan jarak terverifikasi dari perangkat kamu.'); }, () => toast('Izin lokasi ditolak', 'Marketplace tetap bisa dipakai tanpa filter jarak.'));
      }
      if (action === 'account') {
        if (window.stokmateSellerSession?.authenticated) showSellerProfile();
        else showAuth();
      }

      async function showSellerProfile() {
        const user = await db()?.getCurrentUser?.();
        const warung = state.sellerWarungs[0];
        const warungName = warung?.name || user?.user_metadata?.warung_name || 'Warung Seller';
        const displayName = user?.user_metadata?.display_name || user?.email?.split('@')[0] || 'Seller';
        const email = user?.email || '-';
        const sellerType = warung?.seller_type || user?.user_metadata?.seller_type || 'MENETAP';

        showModal(`
          <div class="modal-card auth-card">
            <button class="modal-close" data-close-modal type="button" aria-label="Tutup">×</button>
            <div class="modal-head">
              <span class="modal-eyebrow">PROFIL SELLER</span>
              <h3>${escape(warungName)}</h3>
              <p>${escape(displayName)} · ${escape(email)}</p>
            </div>
            <div class="market-form" style="margin-top:16px">
              <div class="detail-stat" style="margin-bottom:8px">
                <span>Jenis vendor</span>
                <strong>${escape(sellerType)}</strong>
              </div>
              <div class="detail-stat" style="margin-bottom:12px">
                <span>Alamat</span>
                <strong>${escape(warung?.address || 'Belum diatur')}</strong>
              </div>
              <button class="secondary-btn" id="openLocationFromProfile" type="button">Atur lokasi warung</button>
              <button class="primary-btn" id="sellerLogoutBtn" type="button" style="background:var(--critical)">Keluar (Logout)</button>
            </div>
          </div>
        `);

        document.getElementById('openLocationFromProfile')?.addEventListener('click', () => {
          closeModal();
          switchView('seller-location');
          loadSellerLocation();
        });

          document.getElementById('sellerLogoutBtn')?.addEventListener('click', async () => {
          try {
            await db()?.signOut?.();
            state.sellerWarungs = [];
            state.sellerOrders = []; // <-- tambahkan ini
            state.orders = [];       // <-- tambahkan ini
            await window.setSellerAuthenticated?.(false);
            closeModal();
            toast('Berhasil keluar', 'Kamu sudah logout dari akun seller.');
          } catch (error) {
            toast('Logout gagal', error.message || 'Coba lagi.');
          }
        });

      }
    });
        document.getElementById('marketSearch')?.addEventListener('input', event => { state.query = event.target.value; renderMarketplace(); });
    document.getElementById('marketCategory')?.addEventListener('change', event => { state.category = event.target.value; renderMarketplace(); });
    document.getElementById('marketPrice')?.addEventListener('change', event => { state.maxPrice = event.target.value; renderMarketplace(); });
    document.getElementById('marketDiscount')?.addEventListener('change', event => { state.discountOnly = event.target.checked; renderMarketplace(); });
    document.getElementById('marketChatForm')?.addEventListener('submit', event => { event.preventDefault(); const input = document.getElementById('marketChatInput'); if (input.value.trim()) { handleChat(input.value.trim()); input.value = ''; } });

    document.getElementById('menuForm')?.addEventListener('submit', async event => {
      event.preventDefault();
      try {
        const activeWarungId = state.sellerWarungs[0]?.id || window.stokmateActiveWarung?.id || document.getElementById('menuWarung').value;
        if (!activeWarungId) {
          throw new Error('Data warung belum siap. Coba refresh halaman.');
        }
        const menuName = document.getElementById('menuName').value;
        const menuPrice = document.getElementById('menuPrice').value;

        const baseSlug = menuName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        const uniqueSlug = `${baseSlug}-${Date.now().toString().slice(-4)}`;

        await db()?.createMenuItem({
          warungId: activeWarungId,
          name: menuName,
          slug: uniqueSlug,
          price: Number(menuPrice),
          stockQuantity: Number(document.getElementById('menuStock').value),
          categoryId: null,
          categoryName: document.getElementById('menuCategory').value,
          imageUrl: document.getElementById('menuImage').value,
          imageFile: document.getElementById('menuImageFile').files[0] || null,
          description: document.getElementById('menuDescription').value
        });

        window.logSellerActivity?.('Menu baru ditambahkan', `${menuName} · Rp ${menuPrice}`, 'success', 'boxes', 'menu');
        toast('Menu tersimpan', 'Menu baru akan tampil setelah data marketplace dimuat ulang.');
        event.target.reset();
        await loadMarketplace();
      } catch (error) { toast('Gagal menyimpan menu', error.message); }
    });

    document.getElementById('discountForm')?.addEventListener('submit', async event => {
      event.preventDefault();
      try {
        const type = document.getElementById('discountType').value;
        const value = Number(document.getElementById('discountValue').value);
        await db()?.createMenuDiscount({ menuItemId: document.getElementById('discountMenu').value, type, value, quantityLimit: Number(document.getElementById('discountQuantity').value), endsAt: new Date(document.getElementById('discountEnds').value).toISOString() });
        window.logSellerActivity?.('Diskon diaktifkan', `Diskon ${value} (${type}) aktif`, 'warning', 'spark', 'menu');
        toast('Diskon aktif', 'Diskon akan berakhir otomatis saat waktu atau kuotanya habis.');
        event.target.reset();
        await loadMarketplace();
      } catch (error) { toast('Gagal membuat diskon', error.message); }
    });

    window.refreshSellerMarketplace = async () => {
      await loadSellerLocation();
      await loadMarketplace();
      await loadOrders();
      if (!state.ordersRefreshTimer) {
        state.ordersRefreshTimer = window.setInterval(() => {
          if (window.stokmateSellerSession?.authenticated) {
            void loadOrders();
          }
        }, 5000);
      }
    };

    (async () => {
      try {
        const session = await db()?.getSession?.();
        if (session) {
          await db()?.ensureSellerWarung?.();
          await window.setSellerAuthenticated?.(true);
          await loadSellerLocation();
          await autoStartSellerTracking();
        }
      } catch (error) {
        console.warn('Seller session check failed:', error);
      } finally {
        window.hideLoadingScreen?.();
      }
    })();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();

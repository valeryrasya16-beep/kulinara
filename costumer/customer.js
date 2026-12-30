/* KULINARA customer marketplace — frontend + sandbox QRIS flow. */
(() => {
  'use strict';

  const config = window.STOKMATE_CONFIG || {};
  const storageKeys = config.storageKeys || {
    cart: 'stokmate.customer.cart.v1',
    orders: 'stokmate.customer.orders.v1',
    account: 'stokmate.customer.account.v1',
    location: 'stokmate.customer.location.v1'
  };
  const imageFallback = 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=900&q=80';

  let shops = [];
    let allMenus = [];
  const state = {
    cart: loadJson(storageKeys.cart, []),
    orders: loadJson(storageKeys.orders, []),
    ratings: loadJson('stokmate.customer.ratings.v1', {}),
    remoteRatings: [], // <-- tambahkan baris ini
    account: loadJson(storageKeys.account, {}),
    authUser: null,
    location: loadJson(storageKeys.location, null),
    favorites: new Set(),
    orderTab: 'all',
    filters: { query: '', category: '', location: '', maxPrice: '', maxDistance: '', discount: false },
    toastTimer: null,
    lastFocused: null,
    marketplaceSource: 'demo',
    marketplaceRefreshTimer: null,
    ordersRefreshTimer: null,
    marketplaceLoading: false,
    selectedMapShopId: null,
    mapUsesUserLocation: false
  };

  const elements = {};

  let leafletMap = null;
  let leafletMarkers = new Map();
  let userLocationMarker = null;
  let warungsRealtimeChannel = null;

  function $(selector, root = document) { return root.querySelector(selector); }
  function $$(selector, root = document) { return Array.from(root.querySelectorAll(selector)); }

  function loadJson(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch (error) {
      return fallback;
    }
  }

  function saveJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (error) { /* localStorage may be unavailable in private mode */ }
  }

  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[character]);
  }

  function escapeAttr(value) { return escapeHTML(value); }
  function money(value) { return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value) || 0); }
  function unitPrice(menu) { return Number(menu.salePrice || menu.price); }
  function hasDiscount(menu) { return Number(menu.salePrice) > 0 && Number(menu.salePrice) < Number(menu.price); }
  function discountPercent(menu) { return hasDiscount(menu) ? Math.round((1 - (menu.salePrice / menu.price)) * 100) : 0; }
  function shopFor(menu) { return shops.find((shop) => shop.id === menu.shopId); }
  function menuFor(id) { return allMenus.find((menu) => menu.id === id); }
  function shopById(id) { return shops.find((shop) => shop.id === id); }
  function formatDate(value, withTime = true) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '-';
    return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}) }).format(date);
  }
  function formatDistance(distanceValue) { return Number.isFinite(Number(distanceValue)) ? `${Number(distanceValue).toLocaleString('id-ID', { maximumFractionDigits: 1 })} km` : 'Jarak belum tersedia'; }
  function hasCoordinates(shop) { return Number.isFinite(Number(shop?.latitude)) && Number.isFinite(Number(shop?.longitude)); }
  function distance(a, b) {
    const toRad = (deg) => (Number(deg) * Math.PI) / 180;
    const lat1 = toRad(a?.latitude);
    const lon1 = toRad(a?.longitude);
    const lat2 = toRad(b?.latitude);
    const lon2 = toRad(b?.longitude);
    if (![lat1, lon1, lat2, lon2].every(Number.isFinite)) return Number.POSITIVE_INFINITY;

    const R = 6371;
    const dLat = lat2 - lat1;
    const dLon = lon2 - lon1;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function mapsLink(shop) {
    return hasCoordinates(shop) ? `https://maps.google.com/?q=${shop.latitude},${shop.longitude}` : `https://maps.google.com/?q=${encodeURIComponent(shop?.address || shop?.name || '')}`;
  }
  function mapsEmbedLink(shop) {
    const query = hasCoordinates(shop) ? `${shop.latitude},${shop.longitude}` : (shop?.address || shop?.name || 'Indonesia');
    return `https://www.google.com/maps?q=${encodeURIComponent(query)}&z=16&output=embed`;
  }
  function shopTypeLabel(shop) { return shop?.sellerType === 'KELILING' ? 'KELILING · mobile' : 'MENETAP · fixed'; }
  function shopDistance(shop) { return state.location && hasCoordinates(shop) ? distance(state.location, shop) : Number(shop?.distance); }
  function shopLiveLabel(shop) {
    if (shop?.sellerType !== 'KELILING') return 'Lokasi tetap';
    return shop.locationTrackingEnabled && shop.locationUpdatedAt ? `GPS live · ${formatDate(shop.locationUpdatedAt)}` : 'GPS belum aktif';
  }
  function normalize(value) { return String(value || '').trim().toLowerCase(); }
  function getStatusMeta(order) {
    if (order.status === 'cancelled') return { label: 'Dibatalkan', className: 'cancelled' };
    if (order.status === 'completed') return { label: 'Selesai', className: 'completed' };
    if (order.status === 'ready') return { label: 'Siap diambil', className: 'processing' };
    if (order.status === 'received') return { label: 'Pesanan diterima', className: 'processing' };
    if (order.paymentStatus !== 'paid' || order.status === 'waiting_payment') return { label: 'Menunggu pembayaran', className: 'pending' };
    return { label: 'Sedang diproses', className: 'processing' };
  }

    function init() {
    cacheElements();
    bindEvents();
    updateAccountLabel();
    updateLocationLabel();
    void hydrateMarketplace();
    subscribeWarungsRealtime();
    void restoreCustomerSession();
  }


  function cacheElements() {
    elements.modal = $('#portalModal');
    elements.modalContent = $('#modalContent');
    elements.toast = $('#portalToast');
    elements.cartCount = $('#cartCount');
    elements.accountLabel = $('#accountLabel');
    elements.locationLabel = $('#locationLabel');
    elements.searchInput = $('#searchInput');
    elements.heroSearch = $('#heroSearch');
    elements.categoryFilter = $('#categoryFilter');
    elements.locationFilter = $('#locationFilter');
    elements.priceFilter = $('#priceFilter');
    elements.distanceFilter = $('#distanceFilter');
    elements.discountFilter = $('#discountFilter');
    elements.filterSummary = $('#filterSummary');
    elements.searchResults = $('#searchResults');
    elements.searchResultsGrid = $('#searchResultsGrid');
    elements.emptySearchState = $('#emptySearchState');
    elements.ordersList = $('#ordersList');
    elements.ordersEmpty = $('#ordersEmpty');
  }

  function bindEvents() {
    document.addEventListener('click', handleClick);
    document.addEventListener('input', handleInput);
    document.addEventListener('change', handleChange);
    document.addEventListener('submit', handleSubmit);
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && elements.modal.classList.contains('is-open')) closeModal();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        void hydrateMarketplace();
        if (state.authUser?.id) void syncOrdersFromSupabase();
      }
    });
  }

  function renderCategoryOptions() {
    const categories = [...new Set(allMenus.map((menu) => menu.category))].sort((a, b) => a.localeCompare(b, 'id'));
    elements.categoryFilter.innerHTML = '<option value="">Semua kategori</option>' + categories.map((category) => `<option value="${escapeAttr(category)}">${escapeHTML(category)}</option>`).join('');
    elements.categoryFilter.value = state.filters.category || '';
  }

  function renderAll() {
    renderHomeSections();
    renderCustomerMap();
    renderFilteredResults();
    renderOrders();
    updateCartCount();
  }

  function renderHomeSections() {
    const available = allMenus.filter((menu) => menu.available);
    const recommendedShops = [...shops]
      .filter((shop) => shop.isOpen)
      .sort((a, b) => shopDistance(a) - shopDistance(b))
      .slice(0, 3);
    const nearby = shops.filter((shop) => shop.isOpen).sort((a, b) => shopDistance(a) - shopDistance(b));
    const cheapest = [...available].sort((a, b) => unitPrice(a) - unitPrice(b)).slice(0, 4);
    const discounts = available.filter(hasDiscount).sort((a, b) => (discountPercent(b) - discountPercent(a)) || (unitPrice(a) - unitPrice(b))).slice(0, 4);
    const popular = available.filter((menu) => menu.popular).sort((a, b) => (b.rating - a.rating) || (b.reviewCount - a.reviewCount)).slice(0, 4);

    $('#recommendedGrid').innerHTML = recommendedShops.map(shopCard).join('');
    $('#nearbyGrid').innerHTML = nearby.map(shopCard).join('');
    $('#cheapestGrid').innerHTML = cheapest.map((menu) => menuCard(menu)).join('');
    $('#discountGrid').innerHTML = discounts.map((menu) => menuCard(menu, { discountCard: true })).join('');
    $('#popularGrid').innerHTML = popular.map((menu) => menuCard(menu)).join('');
    $('#resultCount').textContent = `${shops.length} warung · ${available.length} menu tersedia`;
  }

  function initLeafletMap() {
  const container = $('#liveLeafletMap');
  if (!container || typeof L === 'undefined' || leafletMap) return leafletMap;
  leafletMap = L.map(container).setView([-6.2, 106.816666], 13);
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
    attribution: 'Tiles &copy; Esri',
    maxZoom: 19
  }).addTo(leafletMap);
  leafletMap.on('dragstart zoomstart', () => { leafletMap._userMoved = true; });
  return leafletMap;
}



  function renderCustomerMap() {
    const list = $('#customerMapList');
    if (!list || !shops.length) return;
    const selected = shopById(state.selectedMapShopId) || shops[0];
    state.selectedMapShopId = selected.id;

    const mapShops = [...shops].sort((a, b) => shopDistance(a) - shopDistance(b));
    list.innerHTML = mapShops.map((shop) => `<button class="customer-map-item${shop.id === selected.id && !state.mapUsesUserLocation ? ' is-active' : ''}" type="button" data-map-shop="${escapeAttr(shop.id)}"><strong>${escapeHTML(shop.name)}</strong><span>${escapeHTML(shop.area)} · ${escapeHTML(shop.address)}</span><small>${escapeHTML(shopTypeLabel(shop))} · ${escapeHTML(shopLiveLabel(shop))}${state.location && hasCoordinates(shop) ? ` · ${escapeHTML(formatDistance(shopDistance(shop)))}` : ''}</small></button>`).join('');

    const map = initLeafletMap();
    if (!map) return;

    const activeIds = new Set();
    mapShops.forEach((shop) => {
      if (!hasCoordinates(shop)) return;
      activeIds.add(shop.id);
      const latlng = [Number(shop.latitude), Number(shop.longitude)];
      const isLiveKeliling = shop.sellerType === 'KELILING' && shop.locationTrackingEnabled;
      const popupHtml = `<strong>${escapeHTML(shop.name)}</strong><br>${escapeHTML(shopLiveLabel(shop))}<br><a href="${escapeAttr(mapsLink(shop))}" target="_blank" rel="noreferrer">Buka Google Maps ↗</a>`;

      if (leafletMarkers.has(shop.id)) {
        leafletMarkers.get(shop.id).setLatLng(latlng).setPopupContent(popupHtml);
      } else {
        const marker = L.circleMarker(latlng, {
          radius: isLiveKeliling ? 10 : 8,
          fillColor: isLiveKeliling ? '#2E7D32' : '#A93632',
          color: '#fff',
          weight: 2,
          opacity: 1,
          fillOpacity: 0.95
        }).addTo(map).bindPopup(popupHtml);
        marker.on('click', () => selectMapShop(shop.id));
        leafletMarkers.set(shop.id, marker);
      }
    });

    for (const [id, marker] of leafletMarkers.entries()) {
      if (!activeIds.has(id)) {
        map.removeLayer(marker);
        leafletMarkers.delete(id);
      }
    }

    if (hasCoordinates(state.location)) {
      const userLatLng = [Number(state.location.latitude), Number(state.location.longitude)];
      if (userLocationMarker) userLocationMarker.setLatLng(userLatLng);
      else {
        userLocationMarker = L.circleMarker(userLatLng, {
          radius: 8,
          fillColor: '#1a73e8',
          color: '#fff',
          weight: 2,
          opacity: 1,
          fillOpacity: 1
        }).addTo(map).bindPopup('Lokasi kamu');
      }
      if (state.mapUsesUserLocation) map.setView(userLatLng, 15);
    } else if (hasCoordinates(selected) && !leafletMap._userMoved) {
      map.setView([Number(selected.latitude), Number(selected.longitude)], 15);
    }
  }

  function selectMapShop(shopId) {
    const shop = shopById(shopId);
    if (!shop) return;
    state.selectedMapShopId = shopId;
    state.mapUsesUserLocation = false;
    renderCustomerMap();
    if (leafletMap && hasCoordinates(shop)) {
      leafletMap.flyTo([Number(shop.latitude), Number(shop.longitude)], 16);
      leafletMarkers.get(shopId)?.openPopup();
    }
  }

  function subscribeWarungsRealtime() {
    const remote = window.stokmateSupabase;
    if (!remote?.enabled || !remote.client || warungsRealtimeChannel) return;
    warungsRealtimeChannel = remote.client
      .channel('public:warungs-live-location')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'warungs' }, (payload) => {
        const row = payload.new;
        if (!row?.id) return;
        const shop = shops.find((item) => item.id === String(row.id));
        if (!shop) return;
        shop.locationTrackingEnabled = Boolean(row.location_tracking_enabled);
        shop.locationUpdatedAt = row.location_updated_at || null;
        if (shop.sellerType === 'KELILING' && !shop.locationTrackingEnabled) {
          shop.latitude = null;
          shop.longitude = null;
        } else {
          shop.latitude = row.latitude;
          shop.longitude = row.longitude;
        }
        renderCustomerMap();
      })
      .subscribe();
  }

  function menuCard(menu, options = {}) {
    const shop = shopFor(menu);
    const discounted = hasDiscount(menu);
    const cardClass = options.discountCard ? ' discount-card' : '';
    const badge = discounted ? `<span class="menu-badge">-${discountPercent(menu)}%</span>` : (options.featured ? '<span class="menu-badge menu-badge--green">Pilihan AI</span>' : '');
    const dist = shop && Number.isFinite(shopDistance(shop)) ? `<span class="menu-distance">⌖ ${formatDistance(shopDistance(shop))}</span>` : '';
    const price = discounted
      ? `<span class="price-current">${money(menu.salePrice)}</span><span class="price-normal">${money(menu.price)}</span>`
      : `<span class="price-only">${money(menu.price)}</span>`;
    const stockNote = !menu.available ? `<div class="menu-stock-note">${escapeHTML(menu.stockLabel || 'Stok sedang kosong')}</div>` : '';
    return `<article class="menu-card${cardClass}" data-menu-id="${escapeAttr(menu.id)}">
      <div class="menu-card-image-wrap" data-action="open-menu" data-menu-id="${escapeAttr(menu.id)}">
        ${badge}
        <img class="menu-card-image" src="${escapeAttr(menu.image || imageFallback)}" alt="${escapeAttr(menu.name)}" loading="lazy" onerror="this.src='${imageFallback}'" />
        ${dist}
      </div>
      <div class="menu-card-content">
        <h3 class="menu-card-title" data-action="open-menu" data-menu-id="${escapeAttr(menu.id)}">${escapeHTML(menu.name)}</h3>
        <span class="menu-card-shop">${escapeHTML(shop ? shop.name : '')} · ${escapeHTML(menu.category)}</span>
        <div class="menu-card-stats">
          <span class="menu-rating">★ ${Number(menu.rating).toFixed(1)}</span>
          <span class="menu-review-count">${menu.reviewCount} ulasan</span>
        </div>
        ${stockNote}
        <div class="menu-card-meta">
          <div class="menu-price">${price}</div>
          <button class="menu-add" type="button" data-action="add-to-cart" data-menu-id="${escapeAttr(menu.id)}" aria-label="Tambah ${escapeAttr(menu.name)} ke keranjang" ${menu.available ? '' : 'disabled'}>+</button>
        </div>
      </div>
    </article>`;
  }

  function shopCard(shop) {
    const menuCount = shop.menus.filter((menu) => menu.available).length;
    const live = shopLiveLabel(shop);
    return `<article class="shop-card" data-shop-id="${escapeAttr(shop.id)}">
      <div class="shop-cover" data-action="open-shop" data-shop-id="${escapeAttr(shop.id)}">
        <span class="shop-status${shop.isOpen ? '' : ' shop-status--closed'}">${shop.isOpen ? '● Buka sekarang' : 'Tutup'}</span>
        <img src="${escapeAttr(shop.image || imageFallback)}" alt="Foto ${escapeAttr(shop.name)}" loading="lazy" onerror="this.src='${imageFallback}'" />
        <span class="shop-distance">⌖ ${formatDistance(shopDistance(shop))}</span>
      </div>
      <div class="shop-content">
        <h3>${escapeHTML(shop.name)}</h3>
        <span class="shop-area">${escapeHTML(shop.area)} · ${escapeHTML(shop.hours)}</span>
        <div class="shop-live-status"><strong>${escapeHTML(shopTypeLabel(shop))}</strong><span>${escapeHTML(live)}</span></div>
        <div class="shop-meta"><span><strong>★ ${Number(shop.rating).toFixed(1)}</strong> (${shop.reviewCount})</span><span class="shop-menu-count">${menuCount} menu aktif</span></div>
        <div class="shop-card-actions"><a class="shop-map-link" href="${escapeAttr(mapsLink(shop))}" target="_blank" rel="noreferrer">Google Maps ↗</a><button class="shop-open-link" type="button" data-action="open-shop" data-shop-id="${escapeAttr(shop.id)}">Lihat warung →</button></div>
      </div>
    </article>`;
  }

  function getFilteredMenus() {
    const query = normalize(state.filters.query);
    const category = normalize(state.filters.category);
    const location = normalize(state.filters.location);
    const maxPrice = Number(state.filters.maxPrice || 0);
    const maxDistance = Number(state.filters.maxDistance || 0);
    const filtered = allMenus.filter((menu) => {
      const shop = shopFor(menu);
      const searchable = normalize([menu.name, menu.category, menu.description, shop?.name, shop?.area, shop?.address].join(' '));
      if (query && !searchable.includes(query)) return false;
      if (category && normalize(menu.category) !== category) return false;
      if (location && !normalize(`${shop?.area} ${shop?.address} ${shop?.name}`).includes(location)) return false;
      if (maxPrice && unitPrice(menu) > maxPrice) return false;
      if (maxDistance && Number(shopDistance(shop) || 999) > maxDistance) return false;
      if (state.filters.discount && !hasDiscount(menu)) return false;
      return true;
    });

    return filtered.sort((a, b) => {
      if (query) {
        const aStarts = normalize(a.name).startsWith(query) ? 1 : 0;
        const bStarts = normalize(b.name).startsWith(query) ? 1 : 0;
        if (aStarts !== bStarts) return bStarts - aStarts;
      }
      return Number(b.popular) - Number(a.popular) || b.rating - a.rating;
    });
  }

  function hasActiveFilters() {
    return Boolean(state.filters.query || state.filters.category || state.filters.location || state.filters.maxPrice || state.filters.maxDistance || state.filters.discount);
  }

  function renderFilteredResults() {
    const active = hasActiveFilters();
    elements.searchResults.hidden = !active;
    if (!active) {
      elements.filterSummary.textContent = '';
      return;
    }
    const filteredMenus = getFilteredMenus();

    elements.searchResultsGrid.innerHTML = filteredMenus.map((menu) => menuCard(menu)).join('');
    elements.emptySearchState.hidden = filteredMenus.length > 0;
    const summaryParts = [];
    if (state.filters.query) summaryParts.push(`“${escapeHTML(state.filters.query)}”`);
    if (state.filters.category) summaryParts.push(escapeHTML(state.filters.category));
    if (state.filters.location) summaryParts.push(`area ${escapeHTML(state.filters.location)}`);
    if (state.filters.maxPrice) summaryParts.push(`maks. ${money(state.filters.maxPrice)}`);
    if (state.filters.maxDistance) summaryParts.push(`maks. ${state.filters.maxDistance} km`);
    if (state.filters.discount) summaryParts.push('diskon aktif');
    elements.filterSummary.innerHTML = `Menampilkan <strong>${filteredMenus.length} menu</strong>${summaryParts.length ? ` untuk ${summaryParts.join(' · ')}` : ''}.`;
  }

  function updateFilterControls() {
    elements.searchInput.value = state.filters.query;
    elements.heroSearch.value = state.filters.query;
    elements.categoryFilter.value = state.filters.category;
    elements.locationFilter.value = state.filters.location;
    elements.priceFilter.value = state.filters.maxPrice;
    elements.distanceFilter.value = state.filters.maxDistance;
    elements.discountFilter.checked = state.filters.discount;
  }

  function resetFilters() {
    state.filters = { query: '', category: '', location: '', maxPrice: '', maxDistance: '', discount: false };
    updateFilterControls();
    renderFilteredResults();
    document.querySelector('#marketplace').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function setFilter(key, value) {
    state.filters[key] = value;
    updateFilterControls();
    renderFilteredResults();
  }

  function updateCartCount() {
    const count = state.cart.reduce((total, item) => total + Number(item.qty || 0), 0);
    elements.cartCount.textContent = count;
  }

  function addToCart(menuId) {
    const menu = menuFor(menuId);
    if (!menu || !menu.available) {
      showToast('Menu ini sedang tidak tersedia.');
      return;
    }
    const existing = state.cart.find((item) => item.menuId === menuId);
    if (existing) existing.qty += 1;
    else state.cart.push({ menuId, qty: 1 });
    saveJson(storageKeys.cart, state.cart);
    updateCartCount();
    showToast(`${menu.name} ditambahkan ke keranjang.`);
  }

  function changeCartQuantity(menuId, delta) {
    const item = state.cart.find((entry) => entry.menuId === menuId);
    if (!item) return;
    item.qty += delta;
    if (item.qty <= 0) state.cart = state.cart.filter((entry) => entry.menuId !== menuId);
    saveJson(storageKeys.cart, state.cart);
    updateCartCount();
    openCartModal();
  }

  function removeFromCart(menuId) {
    state.cart = state.cart.filter((entry) => entry.menuId !== menuId);
    saveJson(storageKeys.cart, state.cart);
    updateCartCount();
    openCartModal();
  }

  function cartDetails() {
    return state.cart.map((entry) => {
      const menu = menuFor(entry.menuId);
      return menu ? { ...menu, qty: Math.max(1, Number(entry.qty || 1)), shop: shopFor(menu) } : null;
    }).filter(Boolean);
  }

  function calculateTotals(method = 'pickup') {
    const items = cartDetails();
    const subtotal = items.reduce((total, item) => total + unitPrice(item) * item.qty, 0);
    const serviceFee = items.length ? 1000 : 0;
    const deliveryFee = method === 'delivery' && items.length ? 7000 : 0;
    return { subtotal, serviceFee, deliveryFee, total: subtotal + serviceFee + deliveryFee };
  }

  function openCartModal() {
    const items = cartDetails();
    if (!items.length) {
      openModal(`<span class="modal-kicker">KERANJANG</span><h2 id="modalTitle">Keranjangmu masih kosong</h2><p class="modal-subtitle">Pilih menu favorit dari warung sekitar, lalu tambahkan ke sini.</p><div class="empty-state" style="margin-top:20px"><div class="empty-state-icon">▱</div><h3>Belum ada makanan</h3><p>Menu yang kamu pilih akan tersimpan di keranjang.</p><button class="portal-primary" type="button" data-close-modal="true">Mulai cari makanan</button></div>`);
      return;
    }
    const totals = calculateTotals('pickup');
    const rows = items.map((item) => `<div class="cart-row">
      <img src="${escapeAttr(item.image || imageFallback)}" alt="${escapeAttr(item.name)}" />
      <div class="cart-row-main"><strong>${escapeHTML(item.name)}</strong><small>${escapeHTML(item.shop?.name || '')}</small><span class="cart-row-price">${money(unitPrice(item))}</span><div class="quantity-control"><button type="button" data-action="cart-decrement" data-menu-id="${escapeAttr(item.id)}" aria-label="Kurangi jumlah">−</button><span>${item.qty}</span><button type="button" data-action="cart-increment" data-menu-id="${escapeAttr(item.id)}" aria-label="Tambah jumlah">+</button></div></div>
      <button class="cart-remove" type="button" data-action="remove-cart" data-menu-id="${escapeAttr(item.id)}" aria-label="Hapus ${escapeAttr(item.name)}">×</button>
    </div>`).join('');
    openModal(`<span class="modal-kicker">RINGKASAN PILIHAN</span><h2 id="modalTitle">Keranjang belanja</h2><p class="modal-subtitle">Pastikan menu, jumlah, dan warungnya sudah sesuai.</p><div class="cart-list">${rows}</div><div class="summary-box"><div class="summary-row"><span>Subtotal</span><strong>${money(totals.subtotal)}</strong></div><div class="summary-row"><span>Biaya layanan</span><strong>${money(totals.serviceFee)}</strong></div><div class="summary-row"><span>Pengambilan</span><strong>Diatur saat checkout</strong></div><div class="summary-row summary-row--total"><span>Perkiraan total</span><strong>${money(totals.total)}</strong></div></div><div class="modal-actions"><button class="portal-ghost" type="button" data-close-modal="true">Lanjut belanja</button><button class="portal-primary" type="button" data-action="checkout">Lanjut checkout <span aria-hidden="true">→</span></button></div>`);
  }

  function openCheckoutModal() {
    if (!cartDetails().length) return openCartModal();
    const totals = calculateTotals('pickup');
    const items = cartDetails();
    const itemRows = items.map((item) => `<div class="checkout-item"><img src="${escapeAttr(item.image || imageFallback)}" alt="${escapeAttr(item.name)}" /><div><strong>${item.qty}× ${escapeHTML(item.name)}</strong><span>${escapeHTML(item.shop?.name || '')}</span></div><span class="checkout-item-price">${money(unitPrice(item) * item.qty)}</span></div>`).join('');
    const account = state.account || {};
    openModal(`<span class="modal-kicker">CHECKOUT</span><h2 id="modalTitle">Selesaikan pesanan</h2><p class="modal-subtitle">Isi informasi di bawah. Setelah pesanan dibuat, kamu akan mendapatkan QRIS sesuai nominal final.</p><div class="checkout-items">${itemRows}</div><form id="checkoutForm" novalidate><div class="form-grid"><div class="form-field"><label for="customerName">Nama pemesan</label><input id="customerName" name="customerName" value="${escapeAttr(account.name || '')}" placeholder="Nama lengkap" required /></div><div class="form-field"><label for="customerPhone">Nomor WhatsApp</label><input id="customerPhone" name="customerPhone" value="${escapeAttr(account.phone || '')}" placeholder="08xxxxxxxxxx" inputmode="tel" required /></div><div class="form-field form-field--full"><span>Metode pengambilan</span><div class="pickup-options"><label class="pickup-option"><input type="radio" name="pickupMethod" value="pickup" checked /><span class="pickup-option-body"><strong>Ambil di warung</strong><small>Siap sesuai estimasi dari warung</small></span></label><label class="pickup-option"><input type="radio" name="pickupMethod" value="delivery" /><span class="pickup-option-body"><strong>Antar ke alamat</strong><small>Tambahan biaya antar Rp7.000</small></span></label></div></div><div class="form-field form-field--full" id="deliveryAddressField" hidden><label for="deliveryAddress">Alamat pengantaran</label><textarea id="deliveryAddress" name="deliveryAddress" placeholder="Nama jalan, nomor rumah, patokan"></textarea></div><div class="form-field form-field--full"><label for="orderNote">Catatan untuk warung (opsional)</label><textarea id="orderNote" name="orderNote" placeholder="Contoh: sambal dipisah, tanpa bawang..."></textarea></div></div><div class="summary-box"><div class="summary-row"><span>Subtotal</span><strong data-summary="subtotal">${money(totals.subtotal)}</strong></div><div class="summary-row"><span>Biaya layanan</span><strong data-summary="service">${money(totals.serviceFee)}</strong></div><div class="summary-row"><span>Biaya antar</span><strong data-summary="delivery">${money(totals.deliveryFee)}</strong></div><div class="summary-row summary-row--total"><span>Total pembayaran</span><strong data-summary="total">${money(totals.total)}</strong></div></div><p id="checkoutError" class="form-error" hidden></p><div class="modal-actions"><button class="portal-ghost" type="button" data-action="open-cart">Kembali ke keranjang</button><button class="portal-primary" type="submit">Buat pesanan &amp; tampilkan QRIS <span aria-hidden="true">→</span></button></div></form>`);
  }

  function updateCheckoutTotals() {
    const form = $('#checkoutForm');
    if (!form) return;
    const method = form.elements.pickupMethod?.value || 'pickup';
    const totals = calculateTotals(method);
    const deliveryField = $('#deliveryAddressField');
    if (deliveryField) deliveryField.hidden = method !== 'delivery';
    const summary = (key) => $(`[data-summary="${key}"]`);
    if (summary('subtotal')) summary('subtotal').textContent = money(totals.subtotal);
    if (summary('service')) summary('service').textContent = money(totals.serviceFee);
    if (summary('delivery')) summary('delivery').textContent = money(totals.deliveryFee);
    if (summary('total')) summary('total').textContent = money(totals.total);
  }

  function createOrder(form) {
    const formData = new FormData(form);
    const method = String(formData.get('pickupMethod') || 'pickup');
    const name = String(formData.get('customerName') || '').trim();
    const phone = String(formData.get('customerPhone') || '').trim();
    const address = String(formData.get('deliveryAddress') || '').trim();
    const error = $('#checkoutError');
    if (!name || !phone || (method === 'delivery' && !address)) {
      error.textContent = method === 'delivery' ? 'Lengkapi nama, nomor WhatsApp, dan alamat pengantaran.' : 'Lengkapi nama dan nomor WhatsApp terlebih dahulu.';
      error.hidden = false;
      return;
    }
    const details = cartDetails();
    if (!details.length) return openCartModal();
    const totals = calculateTotals(method);
    const createdAt = new Date().toISOString();
    const order = {
      id: `ord_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      code: `SM-${String(Date.now()).slice(-6)}`,
      createdAt,
      customer: { name, phone, address, note: String(formData.get('orderNote') || '').trim() },
      pickupMethod: method,
      items: details.map((item) => ({ id: item.id, name: item.name, shopName: item.shop?.name || '', image: item.image, qty: item.qty, unitPrice: unitPrice(item) })),
      subtotal: totals.subtotal,
      serviceFee: totals.serviceFee,
      deliveryFee: totals.deliveryFee,
      total: totals.total,
      status: 'waiting_payment',
      paymentStatus: 'pending',
      payment: null
    };
    state.orders.unshift(order);
    state.cart = [];
    saveJson(storageKeys.orders, state.orders);
    saveJson(storageKeys.cart, state.cart);
    updateCartCount();
    renderOrders();
    closeModal();
    showToast('Pesanan dibuat. Menyiapkan QRIS sesuai total pembayaran...');
    void prepareQrisPayment(order.id);
  }

  async function prepareQrisPayment(orderId) {
    const order = state.orders.find((entry) => entry.id === orderId);
    if (!order) return;
    try {
      let payment;
      if ((config.payment?.mode || 'sandbox') === 'sandbox') {
        const firstItem = menuFor(order.items?.[0]?.id);
        const shop = firstItem ? shopFor(firstItem) : null;
        let qrImageUrl = shop?.qrisImageUrl || null;

        if (!qrImageUrl && shop?.id && window.stokmateSupabase?.enabled) {
          const { data } = await window.stokmateSupabase.client
            .from('warungs')
            .select('qris_image_url')
            .eq('id', shop.id)
            .maybeSingle();
          if (data?.qris_image_url) qrImageUrl = data.qris_image_url;
        }

        payment = {
          provider: qrImageUrl ? 'QRIS Warung' : (config.payment?.provider || 'QRIS Sandbox'),
          reference: `QRIS-${String(Date.now()).slice(-8)}`,
          amount: order.total,
          qrisPayload: buildSandboxQrisPayload(order),
          qrImageUrl,
          status: 'pending',
          expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
          sandbox: !qrImageUrl
        };
      } else {
        const endpoint = config.payment?.createEndpoint;
        if (!endpoint) throw new Error('Endpoint pembayaran belum dikonfigurasi.');
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderId: order.id, orderCode: order.code, amount: order.total, items: order.items, customer: order.customer, pickupMethod: order.pickupMethod })
        });
        if (!response.ok) throw new Error('Payment gateway tidak dapat membuat transaksi.');
        payment = await response.json();
        payment.amount = order.total;
        payment.status = payment.status || 'pending';
      }
      updateOrder(orderId, (current) => ({ ...current, payment }));
      openPaymentModal(orderId);
    } catch (error) {
      updateOrder(orderId, (current) => ({ ...current, paymentError: error.message }));
      openPaymentModal(orderId);
    }
  }

  function buildSandboxQrisPayload(order) {
    return `KULINARA|SANDBOX|${order.code}|${order.total}|${order.id}`;
  }

  function openPaymentModal(orderId) {
    const order = state.orders.find((entry) => entry.id === orderId);
    if (!order) return;
    const paid = order.paymentStatus === 'paid';
    const payment = order.payment;
    const expired = payment && payment.expiresAt && new Date(payment.expiresAt).getTime() < Date.now() && !paid;
    if (paid) {
      openModal(`<div class="payment-modal"><div class="payment-success"><div class="payment-success-icon">✓</div><h2 id="modalTitle">Pembayaran berhasil</h2><p>Transaksi <strong>${escapeHTML(order.code)}</strong> sudah diverifikasi oleh payment gateway. Pesanan diteruskan ke dashboard warung.</p><div class="payment-amount">${money(order.total)}</div></div><div class="modal-actions"><button class="portal-ghost" type="button" data-action="open-order" data-order-id="${escapeAttr(order.id)}">Lihat detail pesanan</button><button class="portal-primary" type="button" data-close-modal="true">Selesai</button></div></div>`);
      return;
    }
    if (!payment) {
      openModal(`<div class="payment-modal"><span class="modal-kicker">PEMBAYARAN</span><h2 id="modalTitle">Menyiapkan QRIS</h2><p class="modal-subtitle">${escapeHTML(order.paymentError || 'Sistem sedang menghubungi payment gateway...')}</p><div class="payment-demo-note">Status pesanan tetap aman sebagai <strong>menunggu pembayaran</strong>. Coba buka kembali atau periksa konfigurasi gateway.</div><div class="modal-actions"><button class="portal-primary" type="button" data-action="retry-payment" data-order-id="${escapeAttr(order.id)}">Coba lagi</button></div></div>`);
      return;
    }
    const isDemo = (config.payment?.mode || 'sandbox') === 'sandbox';
    const statusText = expired ? 'QRIS kedaluwarsa' : 'Menunggu pembayaran';
    const qrVisual = expired
      ? '<div class="empty-state" style="padding:25px 12px"><div class="empty-state-icon">⌛</div><h3>Waktu pembayaran habis</h3><p>Buat QRIS baru untuk melanjutkan pembayaran.</p></div>'
      : renderQrVisual(payment);
    const demoNote = isDemo
      ? `<div class="payment-demo-note"><strong>Mode demo (QRIS statis).</strong> Scan QRIS warung di atas, lalu klik tombol <strong>Saya sudah bayar</strong> untuk melanjutkan proses pesanan.</div>`
      : `<div class="payment-demo-note">Selesaikan pembayaran di aplikasi e-wallet atau mobile banking. Status akan berubah setelah webhook resmi payment gateway terverifikasi.</div>`;
    const action = expired
      ? `<button class="portal-primary" type="button" data-action="retry-payment" data-order-id="${escapeAttr(order.id)}">Buat QRIS baru</button>`
      : (isDemo ? `<button class="portal-primary" type="button" data-action="simulate-payment" data-order-id="${escapeAttr(order.id)}">Saya sudah bayar <span aria-hidden="true">→</span></button>` : '');
    openModal(`<div class="payment-modal"><span class="modal-kicker">QRIS STATIS</span><h2 id="modalTitle">Bayar pesanan ${escapeHTML(order.code)}</h2><div class="payment-status-card">${statusText}</div>${qrVisual}<div class="qris-label"><span>QR</span> QRIS STATIS</div><div class="payment-amount">${money(order.total)}</div><div class="payment-expiry">Berlaku sampai ${payment.expiresAt ? formatDate(payment.expiresAt) : '15 menit setelah dibuat'}</div>${demoNote}<div class="modal-actions">${action}<button class="portal-ghost" type="button" data-action="open-order" data-order-id="${escapeAttr(order.id)}">Lihat pesanan</button></div></div>`);
  }

  function renderQrVisual(payment) {
    if (payment.qrImageUrl) return `<div class="qris-wrap"><img src="${escapeAttr(payment.qrImageUrl)}" alt="QRIS pembayaran" /></div>`;
    return `<div class="qris-wrap">${generateQrSvg(`${payment.qrisPayload || payment.reference}|${payment.amount || ''}`)}</div>`;
  }

  function generateQrSvg(value) {
    const size = 29;
    const quiet = 2;
    const module = 6;
    const total = (size + quiet * 2) * module;
    const matrix = Array.from({ length: size }, () => Array(size).fill(false));
    const reserved = Array.from({ length: size }, () => Array(size).fill(false));
    const setFinder = (originX, originY) => {
      for (let y = -1; y <= 7; y += 1) {
        for (let x = -1; x <= 7; x += 1) {
          const px = originX + x;
          const py = originY + y;
          if (px < 0 || py < 0 || px >= size || py >= size) continue;
          reserved[py][px] = true;
          matrix[py][px] = x >= 0 && x <= 6 && y >= 0 && y <= 6 && (x === 0 || x === 6 || y === 0 || y === 6 || (x >= 2 && x <= 4 && y >= 2 && y <= 4));
        }
      }
    };
    setFinder(0, 0); setFinder(size - 7, 0); setFinder(0, size - 7);
    let hash = 2166136261;
    for (const character of String(value)) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619) >>> 0;
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        if (reserved[y][x]) continue;
        hash = (Math.imul(hash, 1664525) + 1013904223) >>> 0;
        matrix[y][x] = ((hash >>> 28) & 1) === 1;
      }
    }
    const cells = [];
    for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) if (matrix[y][x]) cells.push(`<rect x="${(x + quiet) * module}" y="${(y + quiet) * module}" width="${module}" height="${module}" />`);
    return `<svg viewBox="0 0 ${total} ${total}" role="img" aria-label="Kode QR sandbox" xmlns="http://www.w3.org/2000/svg"><rect width="${total}" height="${total}" fill="#fff" />${cells.join('')}</svg>`;
  }

  function updateOrder(orderId, updater) {
    const index = state.orders.findIndex((entry) => entry.id === orderId);
    if (index < 0) return null;
    state.orders[index] = updater({ ...state.orders[index] });
    saveJson(storageKeys.orders, state.orders);
    renderOrders();
    return state.orders[index];
  }

      async function simulateGatewayWebhook(orderId) {
    const order = state.orders.find((entry) => entry.id === orderId);
    if (!order || order.paymentStatus === 'paid') return;
    if ((config.payment?.mode || 'sandbox') !== 'sandbox') return;
    if (!order.payment || (order.payment.expiresAt && new Date(order.payment.expiresAt).getTime() < Date.now())) {
      showToast('QRIS sudah kedaluwarsa. Buat QRIS baru terlebih dahulu.');
      openPaymentModal(orderId);
      return;
    }
    const webhookEvent = {
      event: 'payment.paid',
      orderId: order.id,
      reference: order.payment?.reference,
      amount: order.total,
      status: 'PAID',
      receivedAt: new Date().toISOString()
    };
    if (webhookEvent.status !== 'PAID' || webhookEvent.amount !== order.total || webhookEvent.reference !== order.payment?.reference) {
      showToast('Webhook sandbox tidak lolos verifikasi nominal/reference.');
      return;
    }

    // Update status lokal dulu supaya langsung jadi "Pesanan diterima" & tidak dobel saat sync
    updateOrder(orderId, (current) => ({
      ...current,
      paymentStatus: 'paid',
      status: 'received',
      payment: { ...current.payment, status: 'paid', providerStatus: 'PAID', paidAt: webhookEvent.receivedAt, webhookVerified: true }
    }));

    const remote = window.stokmateSupabase;
    if (remote?.enabled && remote.client) {
      try {
        const firstMenu = menuFor(order.items?.[0]?.id);
        const shop = firstMenu ? shopFor(firstMenu) : null;
        if (shop?.id) {
          const { data: created, error } = await remote.client.rpc('create_marketplace_order', {
            p_warung_id: shop.id,
            p_customer_id: state.authUser?.id || null,
            p_customer_name: order.customer?.name || 'Pelanggan',
            p_customer_phone: order.customer?.phone || null,
            p_pickup_method: (order.pickupMethod || 'pickup').toUpperCase(),
            p_notes: order.customer?.note || null,
            p_items: (order.items || []).map((item) => ({
              menu_item_id: item.id,
              quantity: item.qty
            }))
          });
          if (error) throw error;

          if (created?.id) {
            // Simpan remoteOrderId segera supaya tidak dobel saat syncOrdersFromSupabase()
            updateOrder(orderId, (current) => ({
              ...current,
              remoteOrderId: created.id,
              warungId: shop.id
            }));
            await remote.client.from('orders').update({ status: 'PAID' }).eq('id', created.id);
          }
        }
      } catch (err) {
        console.warn('Gagal mengirim pesanan ke Supabase:', err);
        showToast('Pembayaran lokal berhasil, tapi gagal sinkron ke seller.');
      }
    }

    showToast('Webhook payment gateway terverifikasi. Pesanan diteruskan ke warung.');
    openPaymentModal(orderId);
  }


    async function syncOrdersFromSupabase() {
    const remote = window.stokmateSupabase;
    if (!remote?.enabled || !remote.client || !state.authUser?.id) {
      renderOrders();
      return;
    }
    try {
      const { data, error } = await remote.client
        .from('orders')
        .select('id, warung_id, order_number, status, pickup_method, customer_name, customer_phone, notes, subtotal, delivery_fee, total_amount, created_at')
        .eq('customer_id', state.authUser.id)
        .order('created_at', { ascending: false });

      if (error) {
        console.warn('Error fetch orders:', error);
        renderOrders();
        return;
      }

      const statusMap = {
        PENDING_PAYMENT: 'waiting_payment',
        PAID: 'received',
        PROCESSING: 'processing',
        READY: 'ready',
        COMPLETED: 'completed',
        CANCELLED: 'cancelled'
      };

      const remoteRows = Array.isArray(data) ? data : [];
      const matchedIds = new Set();

      const updatedLocal = state.orders.map((order) => {
        const match = remoteRows.find((row) => row.id === order.remoteOrderId);
        if (!match) return order;
        matchedIds.add(match.id);
        const mapped = statusMap[String(match.status || '').toUpperCase()] || 'processing';
        return {
          ...order,
          warungId: match.warung_id || order.warungId || null,
          status: mapped,
          paymentStatus: match.status === 'PENDING_PAYMENT' ? order.paymentStatus : 'paid'
        };
      });

      const missingRemote = remoteRows
        .filter((row) => !matchedIds.has(row.id))
        .map((row) => {
          const mapped = statusMap[String(row.status || '').toUpperCase()] || 'processing';
          return {
            id: `remote_${row.id}`,
            remoteOrderId: row.id,
            warungId: row.warung_id,
            code: row.order_number || row.id,
            createdAt: row.created_at,
            customer: {
              name: row.customer_name || 'Pelanggan',
              phone: row.customer_phone || '-',
              address: '',
              note: row.notes || ''
            },
            pickupMethod: String(row.pickup_method || 'PICKUP').toLowerCase(),
            items: [{ id: row.id, name: 'Pesanan Marketplace', shopName: 'KULINARA Marketplace', image: imageFallback, qty: 1, unitPrice: Number(row.subtotal || row.total_amount || 0) }],
            subtotal: Number(row.subtotal || 0),
            serviceFee: Math.max(0, Number(row.total_amount || 0) - Number(row.subtotal || 0) - Number(row.delivery_fee || 0)),
            deliveryFee: Number(row.delivery_fee || 0),
            total: Number(row.total_amount || 0),
            status: mapped,
            paymentStatus: row.status === 'PENDING_PAYMENT' ? 'pending' : 'paid',
            payment: null
          };
        });

      state.orders = [...updatedLocal, ...missingRemote].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      saveJson(storageKeys.orders, state.orders);
    } catch (err) {
      console.warn('Gagal sinkronisasi status pesanan:', err);
    }
    renderOrders();
  }


  function renderOrders() {
    const allOrders = Array.isArray(state.orders) ? state.orders : [];
    const orders = allOrders.filter((order) => {
      if (state.orderTab === 'all') return true;
      if (state.orderTab === 'received') return order.status === 'received';
      if (state.orderTab === 'processing') return order.status === 'processing';
      return order.status === state.orderTab;
    });

    elements.ordersList.innerHTML = orders.map(orderCard).join('');
    elements.ordersEmpty.hidden = orders.length > 0;
    $$('.order-tab').forEach((tab) => {
      const active = tab.dataset.orderTab === state.orderTab;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });
  }

  function orderCard(order) {
    const meta = getStatusMeta(order);
    const items = Array.isArray(order.items) ? order.items : [];
    const firstNames = items.slice(0, 2).map((item) => `${item.qty}× ${item.name}`).join(', ');
    const more = items.length > 2 ? ` +${items.length - 2} lainnya` : '';
    const thumbs = items.slice(0, 3).map((item) => `<img src="${escapeAttr(item.image || imageFallback)}" alt="" onerror="this.src='${imageFallback}'" />`).join('');
    const paymentAction = order.status === 'waiting_payment' && order.paymentStatus !== 'paid' ? `<button class="order-action order-action--primary" type="button" data-action="pay-order" data-order-id="${escapeAttr(order.id)}">Bayar sekarang</button>` : '';
    const canRate = order.paymentStatus === 'paid' && order.status === 'completed';
    const hasRated = Boolean(state.ratings?.[order.id]);
    const ratingAction = canRate ? `<button class="order-action${hasRated ? '' : ' order-action--primary'}" type="button" data-action="rate-order" data-order-id="${escapeAttr(order.id)}">${hasRated ? `★ ${state.ratings[order.id].stars}/5` : 'Beri rating'}</button>` : '';
    return `<article class="order-card"><div class="order-card-head"><div><strong class="order-code">${escapeHTML(order.code || order.id)}</strong><span class="order-date">${formatDate(order.createdAt)}</span></div><span class="status-badge status-badge--${meta.className}">${meta.label}</span></div><div class="order-card-body"><div class="order-thumb-stack">${thumbs}</div><div class="order-card-items"><strong>${escapeHTML(firstNames)}${escapeHTML(more)}</strong><span>${escapeHTML(items[0]?.shopName || 'KULINARA Marketplace')} · ${order.pickupMethod === 'delivery' ? 'Antar ke alamat' : 'Ambil di warung'}</span></div></div><div class="order-card-bottom"><div><span class="order-total-label">Total pembayaran</span><strong class="order-total">${money(order.total)}</strong></div><div class="order-actions">${paymentAction}${ratingAction}<button class="order-action" type="button" data-action="open-order" data-order-id="${escapeAttr(order.id)}">Detail</button></div></div></article>`;
  }


  function openOrderDetail(orderId) {
    const order = state.orders.find((entry) => entry.id === orderId);
    if (!order) return;
    const meta = getStatusMeta(order);
    const paymentLabel = order.paymentStatus === 'paid' ? 'Sudah dibayar · terverifikasi gateway' : 'Menunggu pembayaran';
    const itemRows = (order.items || []).map((item) => `<div class="detail-order-item"><img src="${escapeAttr(item.image || imageFallback)}" alt="${escapeAttr(item.name)}" /><div><strong>${item.qty}× ${escapeHTML(item.name)}</strong><small>${escapeHTML(item.shopName || '')}</small></div><strong>${money(item.unitPrice * item.qty)}</strong></div>`).join('');
    const action = order.status === 'waiting_payment' && order.paymentStatus !== 'paid' ? `<button class="portal-primary" type="button" data-action="pay-order" data-order-id="${escapeAttr(order.id)}">Lanjut bayar QRIS</button>` : '';
    openModal(`<span class="modal-kicker">DETAIL TRANSAKSI</span><h2 id="modalTitle">${escapeHTML(order.code || order.id)}</h2><p class="modal-subtitle">Dibuat ${formatDate(order.createdAt)}</p><div class="shop-info-row" style="margin-top:17px"><span class="status-badge status-badge--${meta.className}">${meta.label}</span><span class="shop-info-chip">${order.pickupMethod === 'delivery' ? '▣ Antar ke alamat' : '▣ Ambil di warung'}</span></div><div class="modal-section-heading"><h3>Item pesanan</h3><span>${order.items?.length || 0} menu</span></div><div class="detail-order-items">${itemRows}</div><div class="detail-list"><div class="detail-list-row"><span>Status pembayaran</span><strong>${paymentLabel}</strong></div><div class="detail-list-row"><span>Nama pemesan</span><strong>${escapeHTML(order.customer?.name || '-')}</strong></div><div class="detail-list-row"><span>Kontak</span><strong>${escapeHTML(order.customer?.phone || '-')}</strong></div>${order.pickupMethod === 'delivery' ? `<div class="detail-list-row"><span>Alamat antar</span><strong>${escapeHTML(order.customer?.address || '-')}</strong></div>` : ''}${order.customer?.note ? `<div class="detail-list-row"><span>Catatan</span><strong>${escapeHTML(order.customer.note)}</strong></div>` : ''}<div class="detail-list-row"><span>Subtotal</span><strong>${money(order.subtotal)}</strong></div><div class="detail-list-row"><span>Biaya layanan &amp; antar</span><strong>${money((order.serviceFee || 0) + (order.deliveryFee || 0))}</strong></div><div class="detail-list-row"><span>Total</span><strong>${money(order.total)}</strong></div></div><div class="modal-actions">${action}<button class="portal-ghost" type="button" data-close-modal="true">Tutup</button></div>`);
  }

    function openRatingModal(orderId) {
    const order = state.orders.find((entry) => entry.id === orderId);
    if (!order) return;
    const existing = state.ratings[orderId] || { stars: 5, comment: '' };
    const starsHtml = [1, 2, 3, 4, 5].map((n) => `
      <label class="rating-star-option">
        <input type="radio" name="stars" value="${n}" ${Number(existing.stars) === n ? 'checked' : ''} />
        <span>★</span>
      </label>
    `).join('');

    openModal(`
      <span class="modal-kicker">PENILAIAN PESANAN</span>
      <h2 id="modalTitle">Beri rating untuk ${escapeHTML(order.code || order.id)}</h2>
      <p class="modal-subtitle">Bagaimana rasa dan pelayanan dari pesanan ini?</p>
      <form id="ratingForm" data-order-id="${escapeAttr(orderId)}">
        <div class="rating-stars-picker" role="radiogroup" aria-label="Pilih rating bintang">
          ${starsHtml}
        </div>
        <div class="form-field form-field--full" style="margin-top:14px">
          <label for="ratingComment">Ulasan (opsional)</label>
          <textarea id="ratingComment" name="comment" placeholder="Contoh: Enak banget, porsi pas dan cepat!">${escapeHTML(existing.comment || '')}</textarea>
        </div>
        <div class="modal-actions">
          <button class="portal-ghost" type="button" data-close-modal="true">Batal</button>
          <button class="portal-primary" type="submit">Kirim rating</button>
        </div>
      </form>
    `);
  }

      async function submitRating(form) {
    const orderId = form.dataset.orderId;
    const data = new FormData(form);
    const stars = Number(data.get('stars') || 5);
    const comment = String(data.get('comment') || '').trim();
    const order = state.orders.find((entry) => entry.id === orderId);
    if (!order) return;

    const firstMenu = menuFor(order.items?.[0]?.id);
    const warungId = order.warungId || firstMenu?.shopId || null;

    state.ratings[orderId] = { stars, comment, warungId, createdAt: new Date().toISOString() };
    saveJson('stokmate.customer.ratings.v1', state.ratings);

    const remote = window.stokmateSupabase;
    if (remote?.enabled && remote.client && warungId) {
      const { error } = await remote.client
        .from('order_ratings')
        .upsert(
          {
            order_id: String(order.remoteOrderId || order.id),
            warung_id: String(warungId),
            customer_id: state.authUser?.id || null,
            stars,
            comment
          },
          { onConflict: 'order_id' }
        );
      if (error) console.warn('Gagal simpan rating ke Supabase:', error);
    }

    await hydrateMarketplace();
    closeModal();
    renderAll();
    showToast(`Terima kasih! Rating ${stars}/5 berhasil disimpan.`);
  }


  function openShopModal(shopId) {
    const shop = shopById(shopId);
    if (!shop) return;
    const menuRows = shop.menus.map((menu) => `<div class="shop-menu-row"><img class="shop-menu-row-image" src="${escapeAttr(menu.image || imageFallback)}" alt="${escapeAttr(menu.name)}" /><div class="shop-menu-row-main"><strong>${escapeHTML(menu.name)}</strong><p>${escapeHTML(menu.description)}</p><span class="shop-menu-row-price">${money(unitPrice(menu))}${hasDiscount(menu) ? ` <del>${money(menu.price)}</del>` : ''}</span></div><button class="menu-add" type="button" data-action="add-to-cart" data-menu-id="${escapeAttr(menu.id)}" aria-label="Tambah ${escapeAttr(menu.name)}" ${menu.available ? '' : 'disabled'}>+</button></div>`).join('');
    openModal(`<div class="shop-modal-cover"><img src="${escapeAttr(shop.image || imageFallback)}" alt="Foto ${escapeAttr(shop.name)}" /><div class="shop-modal-cover-content"><h2 id="modalTitle">${escapeHTML(shop.name)}</h2><p>${escapeHTML(shop.description)}</p></div></div><div class="shop-info-row"><span class="shop-info-chip"><strong>★ ${Number(shop.rating).toFixed(1)}</strong> ${shop.reviewCount} ulasan</span><span class="shop-info-chip">⌖ ${formatDistance(shopDistance(shop))} · ${escapeHTML(shop.area)}</span><span class="shop-info-chip">${escapeHTML(shopTypeLabel(shop))}</span><span class="shop-info-chip">${escapeHTML(shopLiveLabel(shop))}</span><span class="shop-info-chip">◷ ${escapeHTML(shop.hours)}</span></div><p class="modal-subtitle">${escapeHTML(shop.address)}</p><div class="shop-map-frame"><iframe src="${escapeAttr(mapsEmbedLink(shop))}" title="Peta lokasi ${escapeAttr(shop.name)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe></div><div class="modal-actions" style="margin-top:13px"><a class="portal-ghost" href="${escapeAttr(mapsLink(shop))}" target="_blank" rel="noreferrer">Buka Google Maps ↗</a></div><div class="modal-section-heading"><h3>Daftar menu</h3><span>${shop.menus.filter((menu) => menu.available).length} tersedia</span></div><div class="shop-menu-list">${menuRows}</div>`);
  }

  function openMenuModal(menuId) {
    const menu = menuFor(menuId);
    const shop = menu && shopFor(menu);
    if (!menu || !shop) return;
    const discounted = hasDiscount(menu);
    const price = discounted ? `<strong>${money(menu.salePrice)}</strong><del>${money(menu.price)}</del>` : `<strong>${money(menu.price)}</strong>`;
    openModal(`<span class="modal-kicker">DETAIL MENU · ${escapeHTML(menu.category)}</span><div class="menu-detail-grid"><img class="menu-detail-image" src="${escapeAttr(menu.image || imageFallback)}" alt="${escapeAttr(menu.name)}" /><div class="menu-detail-copy"><h2 id="modalTitle">${escapeHTML(menu.name)}</h2><button class="text-link" type="button" data-action="open-shop" data-shop-id="${escapeAttr(shop.id)}">${escapeHTML(shop.name)} · ${escapeHTML(shop.area)} →</button><p class="menu-detail-description">${escapeHTML(menu.description)}</p><div class="menu-detail-price">${price}</div><span class="stock-state${menu.available ? '' : ' stock-state--out'}">${menu.available ? 'Tersedia hari ini' : escapeHTML(menu.stockLabel || 'Stok sedang habis')}</span></div></div><div class="shop-info-row" style="margin-top:20px"><span class="shop-info-chip">★ ${Number(menu.rating).toFixed(1)} (${menu.reviewCount})</span><span class="shop-info-chip">◷ ${escapeHTML(menu.prepTime || '15–20 menit')}</span><span class="shop-info-chip">${escapeHTML(menu.category)}</span></div><div class="modal-actions"><button class="portal-ghost" type="button" data-action="open-shop" data-shop-id="${escapeAttr(shop.id)}">Lihat warung</button><button class="portal-primary" type="button" data-action="add-to-cart" data-menu-id="${escapeAttr(menu.id)}" ${menu.available ? '' : 'disabled'}>${menu.available ? 'Tambah ke keranjang' : 'Stok habis'}</button></div>`);
  }

  function authAdapter() {
    return window.stokmateSupabase;
  }

  function authDisplayName(user = state.authUser) {
    return user?.user_metadata?.display_name || user?.user_metadata?.name || state.account?.name || user?.email?.split('@')[0] || 'Pelanggan';
  }

  async function restoreCustomerSession() {
    const adapter = authAdapter();
    if (!adapter?.enabled || !adapter.client) return;
    try {
      const { data } = await adapter.client.auth.getSession();
      state.authUser = data?.session?.user || null;
      if (state.authUser) {
        const metadata = state.authUser.user_metadata || {};
        state.account = { ...state.account, name: metadata.display_name || metadata.name || state.account.name || authDisplayName(), phone: metadata.phone || state.account.phone || '' };
        saveJson(storageKeys.account, state.account);
        void syncOrdersFromSupabase();
      }
      if (!state.ordersRefreshTimer) {
        state.ordersRefreshTimer = window.setInterval(() => {
          if (state.authUser?.id) void syncOrdersFromSupabase();
        }, 5000);
      }
      updateAccountLabel();
      adapter.client.auth.onAuthStateChange((_event, session) => {
        state.authUser = session?.user || null;
        updateAccountLabel();
        if (state.authUser) void syncOrdersFromSupabase();
      });
    } catch (error) {
      console.warn('Customer auth session restore failed:', error);
    }
  }

  function openAccountModal() {
    if (state.authUser) {
      const account = state.account || {};
      openModal(`<span class="modal-kicker">AKUN PELANGGAN</span><h2 id="modalTitle">${escapeHTML(authDisplayName())}</h2><p class="modal-subtitle">Kelola data checkout dan sesi akun kamu.</p><form id="accountForm"><div class="form-grid"><div class="form-field form-field--full"><label for="accountName">Nama lengkap</label><input id="accountName" name="name" value="${escapeAttr(account.name || '')}" placeholder="Nama kamu" required /></div><div class="form-field form-field--full"><label for="accountPhone">Nomor WhatsApp</label><input id="accountPhone" name="phone" value="${escapeAttr(account.phone || '')}" placeholder="08xxxxxxxxxx" inputmode="tel" required /></div></div><div class="modal-actions"><button class="portal-ghost" type="button" data-close-modal="true">Batal</button><button class="portal-primary" type="submit">Simpan data</button></div></form><div class="modal-actions"><button class="portal-ghost" type="button" data-auth-action="logout">Keluar dari akun</button></div>`);
      return;
    }
    openAuthModal('login');
  }

  function openAuthModal(mode = 'login') {
    const register = mode === 'register';
    const title = register ? 'Buat akun pelanggan' : 'Masuk ke akun pelanggan';
    const subtitle = register ? 'Daftar untuk menyimpan data checkout dan riwayat pesanan.' : 'Masuk untuk mengelola data checkout dan pesanan kamu.';
    const submitLabel = register ? 'Daftar' : 'Masuk';
    const fields = register ? `<div class="form-field form-field--full"><label for="authName">Nama lengkap</label><input id="authName" name="name" placeholder="Nama kamu" autocomplete="name" required /></div><div class="form-field form-field--full"><label for="authPhone">Nomor WhatsApp</label><input id="authPhone" name="phone" placeholder="08xxxxxxxxxx" inputmode="tel" autocomplete="tel" required /></div>` : '';
    openModal(`<span class="modal-kicker">AKUN PELANGGAN</span><h2 id="modalTitle">${title}</h2><p class="modal-subtitle">${subtitle}</p><div class="auth-mode-switch" role="tablist" aria-label="Mode akun"><button type="button" class="auth-mode-button${!register ? ' is-active' : ''}" data-auth-mode="login">Masuk</button><button type="button" class="auth-mode-button${register ? ' is-active' : ''}" data-auth-mode="register">Daftar</button></div><form id="authForm" data-auth-mode="${register ? 'register' : 'login'}"><div class="form-grid">${fields}<div class="form-field form-field--full"><label for="authEmail">Email</label><input id="authEmail" name="email" type="email" placeholder="kamu@email.com" autocomplete="email" required /></div><div class="form-field form-field--full"><label for="authPassword">Password</label><input id="authPassword" name="password" type="password" minlength="6" placeholder="Minimal 6 karakter" autocomplete="${register ? 'new-password' : 'current-password'}" required /></div>${register ? '<div class="form-field form-field--full"><label for="authPasswordConfirm">Konfirmasi password</label><input id="authPasswordConfirm" name="passwordConfirm" type="password" minlength="6" placeholder="Ulangi password" autocomplete="new-password" required /></div>' : ''}</div><p id="authError" class="form-error" hidden></p><div class="modal-actions"><button class="portal-primary" type="submit">${submitLabel}</button></div></form><p class="auth-switch-hint">${register ? 'Sudah punya akun?' : 'Belum punya akun?'} <button type="button" data-auth-mode="${register ? 'login' : 'register'}">${register ? 'Masuk' : 'Daftar sekarang'}</button></p>`);
  }

  async function submitAuth(form) {
    const mode = form.dataset.authMode || 'login';
    const data = new FormData(form);
    const email = String(data.get('email') || '').trim();
    const password = String(data.get('password') || '');
    const errorElement = $('#authError');
    const submit = form.querySelector('button[type="submit"]');
    if (mode === 'register' && password !== String(data.get('passwordConfirm') || '')) {
      if (errorElement) { errorElement.textContent = 'Konfirmasi password belum sama.'; errorElement.hidden = false; }
      return;
    }
    submit.disabled = true;
    if (errorElement) errorElement.hidden = true;
    try {
      const adapter = authAdapter();
      const name = String(data.get('name') || '').trim();
      const phone = String(data.get('phone') || '').trim();
      if (adapter?.enabled && adapter.client) {
        const result = mode === 'register'
          ? await adapter.client.auth.signUp({ email, password, options: { data: { display_name: name, role: 'customer', phone } } })
          : await adapter.client.auth.signInWithPassword({ email, password });
        if (result.error) throw result.error;
        state.authUser = result.data?.user || result.data?.session?.user || null;
        state.account = {
          ...state.account,
          ...(mode === 'register' ? { name, phone } : {}),
          name: state.authUser?.user_metadata?.display_name || name || state.account.name || state.authUser?.email?.split('@')[0] || 'Pelanggan'
        };
        saveJson(storageKeys.account, state.account);
        updateAccountLabel();
        if (state.authUser) void syncOrdersFromSupabase();
        closeModal();
        showToast(mode === 'register' && !result.data?.session ? 'Pendaftaran berhasil.' : mode === 'register' ? 'Akun pelanggan berhasil dibuat.' : 'Berhasil masuk.');
        if (mode === 'register' && !result.data?.session) showToast('Cek email untuk konfirmasi akun sebelum masuk.');
      } else {
        if (mode === 'login' && (!state.account.email || state.account.email !== email)) throw new Error('Akun demo belum terdaftar. Pilih Daftar terlebih dahulu.');
        state.account = { ...state.account, ...(mode === 'register' ? { name, phone, email } : {}) };
        state.authUser = { email, user_metadata: { display_name: state.account.name } };
        saveJson(storageKeys.account, state.account);
        updateAccountLabel();
        closeModal();
        showToast(mode === 'register' ? 'Akun demo berhasil dibuat.' : 'Berhasil masuk ke akun demo.');
      }
    } catch (error) {
      if (errorElement) { errorElement.textContent = error.message || 'Proses akun gagal.'; errorElement.hidden = false; }
      else showToast(error.message || 'Proses akun gagal.');
    } finally {
      submit.disabled = false;
    }
  }

  async function logoutCustomer() {
    try {
      const adapter = authAdapter();
      if (adapter?.enabled && adapter.client) await adapter.client.auth.signOut();
    } catch (error) {
      console.warn('Customer sign-out failed:', error);
    }
    state.authUser = null;
    updateAccountLabel();
    closeModal();
    showToast('Kamu sudah keluar dari akun.');
  }

  function saveAccount(form) {
    const data = new FormData(form);
    const name = String(data.get('name') || '').trim();
    const phone = String(data.get('phone') || '').trim();
    if (!name || !phone) return;
    state.account = { ...state.account, name, phone };
    saveJson(storageKeys.account, state.account);
    updateAccountLabel();
    closeModal();
    showToast('Data pelanggan tersimpan.');
  }

  function updateAccountLabel() {
    elements.accountLabel.textContent = state.authUser ? authDisplayName().split(' ')[0] : 'Masuk / Daftar';
  }

  function mapRemoteMarketplaceRows(rows) {
    const byWarung = new Map();
    (rows || []).forEach((row) => {
      const id = String(row.warung_id);
      if (!byWarung.has(id)) {
        const address = row.address || 'Alamat belum tersedia';
        byWarung.set(id, {
          id,
          name: row.warung_name || 'Warung',
          description: row.warung_description || 'Warung lokal di marketplace KULINARA.',
          address,
          area: address.split(',').slice(-1)[0]?.trim() || address,
          distance: Number.POSITIVE_INFINITY,
          rating: 0,
          reviewCount: 0,
          hours: `${row.opening_time || '—'}–${row.closing_time || '—'}`,
          isOpen: true,
          image: row.warung_image_url || imageFallback,
          tags: [],
          sellerType: row.seller_type === 'KELILING' ? 'KELILING' : 'MENETAP',
          locationTrackingEnabled: Boolean(row.location_tracking_enabled),
          locationUpdatedAt: row.location_updated_at || null,
          latitude: row.seller_type === 'KELILING' && !row.location_tracking_enabled ? null : row.latitude,
          longitude: row.seller_type === 'KELILING' && !row.location_tracking_enabled ? null : row.longitude,
          qrisImageUrl: row.qris_image_url || null,
          menus: []
        });
      }
      const shop = byWarung.get(id);
      shop.menus.push({
        id: String(row.menu_id),
        name: row.menu_name || 'Menu',
        category: row.category_name || 'Menu',
        description: row.menu_description || 'Menu tersedia di marketplace KULINARA.',
        price: Number(row.price || 0),
        salePrice: row.discounted_price == null ? null : Number(row.discounted_price),
        rating: 0,
        reviewCount: 0,
        popular: false,
        recommended: shop.menus.length < 2,
        available: Boolean(row.available && row.active && Number(row.stock_quantity || 0) > 0),
        stockLabel: Number(row.stock_quantity || 0) > 0 ? `${row.stock_quantity} stok tersedia` : 'Stok sedang kosong',
        prepTime: '15–20 menit',
        image: row.image_url || imageFallback
      });
    });
    return [...byWarung.values()];
  }

    async function hydrateMarketplace() {
    const remote = window.stokmateSupabase;
    if (!remote?.enabled || !remote.client || state.marketplaceLoading) return;
    state.marketplaceLoading = true;
    try {
      const { data, error } = await remote.client.from('marketplace_menu').select('*').order('warung_name').order('menu_name');
      if (error) throw error;
      shops = mapRemoteMarketplaceRows(data || []);
      allMenus = shops.flatMap((shop) => shop.menus.map((menu) => ({ ...menu, shopId: shop.id })));
      await syncRatingsFromSupabase(); // <-- tambahkan baris ini
      applySavedRatings();
      state.marketplaceSource = 'supabase';
      renderCategoryOptions();
      renderAll();
    } catch (error) {
      console.warn('Supabase marketplace load failed:', error);
      state.marketplaceSource = 'demo';
      showToast('Data live belum dapat dimuat; menampilkan data contoh.');
    } finally {
      state.marketplaceLoading = false;
      if (!state.marketplaceRefreshTimer) {
        state.marketplaceRefreshTimer = window.setInterval(() => { void hydrateMarketplace(); }, 5000);
      }
    }
  }


        async function syncRatingsFromSupabase() {
    const remote = window.stokmateSupabase;
    if (!remote?.enabled || !remote.client) return;
    try {
      const { data, error } = await remote.client
        .from('order_ratings')
        .select('order_id, warung_id, stars, comment, created_at');
      if (error) throw error;
      state.remoteRatings = Array.isArray(data) ? data : [];
    } catch (err) {
      console.warn('Gagal memuat rating dari Supabase:', err);
      state.remoteRatings = [];
    }
  }

  function applySavedRatings() {
    const rows = Array.isArray(state.remoteRatings) ? state.remoteRatings : [];
    const byWarung = new Map();

    rows.forEach((row) => {
      const warungId = String(row.warung_id || '');
      const stars = Number(row.stars || 0);
      if (!warungId || !stars) return;
      const current = byWarung.get(warungId) || { total: 0, count: 0 };
      current.total += stars;
      current.count += 1;
      byWarung.set(warungId, current);
    });

    shops.forEach((shop) => {
      const stats = byWarung.get(String(shop.id));
      if (stats && stats.count > 0) {
        shop.reviewCount = stats.count;
        shop.rating = Number((stats.total / stats.count).toFixed(1));
      } else {
        shop.reviewCount = 0;
        shop.rating = 0;
      }
    });
  }


  function requestLocation(focusMap = false) {
    if (!navigator.geolocation) {
      openLocationInfoModal('Browser ini belum mendukung lokasi otomatis. Kamu tetap bisa mengetik area warung di filter.');
      return;
    }

    const hasCachedLocation = hasCoordinates(state.location);
    if (hasCachedLocation && focusMap) {
      state.mapUsesUserLocation = true;
      updateLocationLabel();
      renderAll();
      document.querySelector('#maps')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    const applyLocation = (position) => {
      state.location = { latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy: position.coords.accuracy, updatedAt: new Date().toISOString() };
      state.mapUsesUserLocation = focusMap;
      saveJson(storageKeys.location, state.location);
      updateLocationLabel();
      renderAll();
      if (focusMap) document.querySelector('#maps')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      showToast(`Lokasi aktif. Akurasi sekitar ±${Math.round(position.coords.accuracy || 0)} meter.`);
    };

    showToast(hasCachedLocation ? 'Memperbarui lokasi perangkat...' : 'Meminta izin lokasi dari browser...');
    navigator.geolocation.getCurrentPosition(
      applyLocation,
      (positionError) => {
        const reason = positionError?.code === 1
          ? 'Izin lokasi ditolak untuk alamat tunnel ini.'
          : positionError?.code === 2
            ? 'Perangkat/browser tidak berhasil menentukan lokasi.'
            : 'GPS terlalu lama merespons.';
        openLocationInfoModal(`${reason} Aktifkan layanan lokasi pada perangkat dan izinkan lokasi untuk browser/domain ini. Lokasi lama tidak dianggap sebagai lokasi terbaru.`);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  function openLocationInfoModal(message) {
    openModal(`<span class="modal-kicker">LOKASI WARUNG</span><h2 id="modalTitle">Temukan warung terdekat</h2><p class="modal-subtitle">${escapeHTML(message)}</p><div class="payment-demo-note" style="margin-top:18px">Lokasi perangkat hanya dipakai untuk menghitung jarak di marketplace. Warung KELILING menampilkan koordinat terbaru hanya saat seller mengaktifkan GPS tracking.</div><div class="modal-actions"><button class="portal-primary" type="button" data-action="request-location">Coba gunakan lokasi</button><button class="portal-ghost" type="button" data-close-modal="true">Nanti saja</button></div>`);
  }

  function updateLocationLabel() {
    elements.locationLabel.textContent = state.location ? 'Lokasi aktif' : 'Gunakan lokasi';
  }

  function appendChatMessage(text, type) {
    const message = document.createElement('p');
    message.className = type === 'user' ? 'chat-user' : 'chat-ai';
    message.textContent = text;
    $('#chatLog').appendChild(message);
    $('#chatLog').scrollTop = $('#chatLog').scrollHeight;
  }

  function answerChat(prompt) {
    const query = normalize(prompt);
    if (!query) return;
    appendChatMessage(prompt, 'user');
    let answer = 'Aku menemukan beberapa pilihan. Coba gunakan filter di atas untuk mempersempit hasilnya.';
    if (query.includes('diskon') || query.includes('promo')) {
      state.filters = { ...state.filters, query: '', discount: true };
      answer = 'Siap! Aku tampilkan menu yang sedang diskon dan masih tersedia.';
    } else if (query.includes('murah') || query.includes('hemat') || query.includes('15 ribu') || query.includes('15000')) {
      state.filters = { ...state.filters, query: '', maxPrice: '15000' };
      answer = 'Ini pilihan yang harganya maksimal Rp15 ribu. Tahu Walik Senja dan Kopi Susu Aren termasuk favorit.';
    } else if (query.includes('dekat') || query.includes('sekitar')) {
      state.filters = { ...state.filters, query: '', maxDistance: '3' };
      answer = 'Aku batasi ke warung dengan jarak maksimal 3 km dari area demo kamu.';
    } else {
      const category = [...new Set(allMenus.map((menu) => menu.category))].find((item) => query.includes(normalize(item)));
      state.filters = { ...state.filters, query: category ? '' : prompt, category: category || '' };
      answer = category ? `Aku tampilkan kategori ${category}.` : `Aku cari menu atau warung yang cocok dengan “${prompt}”.`;
    }
    updateFilterControls();
    renderFilteredResults();
    setTimeout(() => appendChatMessage(answer, 'ai'), 180);
  }

  function showToast(message) {
    clearTimeout(state.toastTimer);
    elements.toast.textContent = message;
    elements.toast.classList.remove('toast-show');
    void elements.toast.offsetWidth;
    elements.toast.classList.add('toast-show');
    state.toastTimer = setTimeout(() => elements.toast.classList.remove('toast-show'), 3800);
  }

  function openModal(content) {
    state.lastFocused = document.activeElement;
    elements.modalContent.innerHTML = content;
    elements.modal.classList.add('is-open');
    elements.modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    setTimeout(() => $('.modal-close')?.focus(), 0);
  }

  function closeModal() {
    elements.modal.classList.remove('is-open');
    elements.modal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    elements.modalContent.innerHTML = '';
    if (state.lastFocused && typeof state.lastFocused.focus === 'function') state.lastFocused.focus();
  }

  function handleClick(event) {
    const closeTarget = event.target.closest('[data-close-modal]');
    if (closeTarget) { closeModal(); return; }
        const authModeButton = event.target.closest('button[data-auth-mode]');
    if (authModeButton) { openAuthModal(authModeButton.dataset.authMode || 'login'); return; }
    const authAction = event.target.closest('[data-auth-action]');
    if (authAction?.dataset.authAction === 'logout') { void logoutCustomer(); return; }

    const mapShop = event.target.closest('[data-map-shop]');
    if (mapShop) { selectMapShop(mapShop.dataset.mapShop); return; }

    const suggestion = event.target.closest('[data-search-suggestion]');
    if (suggestion) {
      const value = suggestion.dataset.searchSuggestion || '';
      if (value === 'diskon') state.filters = { ...state.filters, query: '', discount: true };
      else if (value === 'minuman') state.filters = { ...state.filters, query: '', category: 'Minuman' };
      else state.filters = { ...state.filters, query: value };
      updateFilterControls();
      renderFilteredResults();
      document.querySelector('#searchResults')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    const prompt = event.target.closest('[data-chat-prompt]');
    if (prompt) { answerChat(prompt.dataset.chatPrompt || ''); return; }

    const scrollTarget = event.target.closest('[data-scroll-to]');
    if (scrollTarget) { document.getElementById(scrollTarget.dataset.scrollTo)?.scrollIntoView({ behavior: 'smooth' }); return; }

    const filterDistance = event.target.closest('[data-filter-distance]');
    if (filterDistance) { setFilter('maxDistance', filterDistance.dataset.filterDistance); document.querySelector('#searchResults')?.scrollIntoView({ behavior: 'smooth' }); return; }
    const filterPrice = event.target.closest('[data-filter-price]');
    if (filterPrice) { setFilter('maxPrice', filterPrice.dataset.filterPrice); document.querySelector('#searchResults')?.scrollIntoView({ behavior: 'smooth' }); return; }

    const action = event.target.closest('[data-action]');
    if (!action) return;
    const type = action.dataset.action;
    const id = action.dataset.menuId || action.dataset.shopId || action.dataset.orderId;
    if (type === 'open-menu') openMenuModal(action.dataset.menuId);
    else if (type === 'open-shop') openShopModal(action.dataset.shopId);
    else if (type === 'add-to-cart') addToCart(action.dataset.menuId);
    else if (type === 'favorite') {
      if (state.favorites.has(action.dataset.menuId)) state.favorites.delete(action.dataset.menuId); else state.favorites.add(action.dataset.menuId);
      action.textContent = state.favorites.has(action.dataset.menuId) ? '♥' : '♡';
    } else if (type === 'open-cart') openCartModal();
    else if (type === 'checkout') openCheckoutModal();
    else if (type === 'cart-increment') changeCartQuantity(action.dataset.menuId, 1);
    else if (type === 'cart-decrement') changeCartQuantity(action.dataset.menuId, -1);
    else if (type === 'remove-cart') removeFromCart(action.dataset.menuId);
    else if (type === 'simulate-payment') simulateGatewayWebhook(id);
    else if (type === 'retry-payment') void prepareQrisPayment(id);
    else if (type === 'open-order' || type === 'pay-order') {
      if (type === 'pay-order') {
        const order = state.orders.find((entry) => entry.id === id);
        if (order?.payment) openPaymentModal(id); else void prepareQrisPayment(id);
      } else openOrderDetail(id);
    } else if (type === 'cancel-order') cancelOrder(id);
    else if (type === 'rate-order') openRatingModal(id);
    else if (type === 'reset-filters') resetFilters();
    else if (type === 'request-location') { closeModal(); requestLocation(); }
  }


  function cancelOrder(orderId) {
    const order = state.orders.find((entry) => entry.id === orderId);
    if (!order || order.status !== 'waiting_payment') return;
    if (!window.confirm(`Batalkan pesanan ${order.code}?`)) return;
    updateOrder(orderId, (current) => ({ ...current, status: 'cancelled', paymentStatus: 'cancelled' }));
    closeModal();
    showToast('Pesanan dibatalkan.');
  }

  function handleInput(event) {
    const { id, value } = event.target;
    if (id === 'searchInput' || id === 'heroSearch') {
      state.filters.query = value;
      updateFilterControls();
      renderFilteredResults();
    } else if (id === 'locationFilter') {
      state.filters.location = value;
      renderFilteredResults();
    }
  }

  function handleChange(event) {
    const { id, value } = event.target;
    if (id === 'categoryFilter') state.filters.category = value;
    else if (id === 'priceFilter') state.filters.maxPrice = value;
    else if (id === 'distanceFilter') state.filters.maxDistance = value;
    else if (id === 'discountFilter') state.filters.discount = event.target.checked;
    else if (event.target.name === 'pickupMethod') updateCheckoutTotals();
    else return;
    renderFilteredResults();
  }

  function handleSubmit(event) {
    if (event.target.id === 'heroSearchForm') {
      event.preventDefault();
      state.filters.query = elements.heroSearch.value.trim();
      updateFilterControls();
      renderFilteredResults();
      document.querySelector('#searchResults')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (event.target.id === 'chatForm') {
      event.preventDefault();
      const input = $('#chatInput');
      const prompt = input.value.trim();
      if (prompt) { input.value = ''; answerChat(prompt); }
    } else if (event.target.id === 'checkoutForm') {
      event.preventDefault();
      createOrder(event.target);
    } else if (event.target.id === 'authForm') {
      event.preventDefault();
      void submitAuth(event.target);
    } else if (event.target.id === 'accountForm') {
      event.preventDefault();
      saveAccount(event.target);
    } else if (event.target.id === 'ratingForm') {
      event.preventDefault();
      submitRating(event.target);
    }
  }

  document.addEventListener('click', (event) => {
    if (event.target.closest('#cartButton')) openCartModal();
    if (event.target.closest('#accountButton')) openAccountModal();
    if (event.target.closest('#locationButton')) requestLocation();
    if (event.target.closest('#mapLocationButton')) requestLocation(true);
    if (event.target.closest('#mapMyLocationButton')) requestLocation(true);
    if (event.target.closest('#refreshOrders')) { void syncOrdersFromSupabase(); showToast('Riwayat pesanan diperbarui.'); }
    if (event.target.closest('#clearSearchResults')) resetFilters();
    const tab = event.target.closest('[data-order-tab]');
    if (tab) { state.orderTab = tab.dataset.orderTab; renderOrders(); }
    if (event.target.closest('#resetFilters')) resetFilters();
  });

  window.useCustomerLocation = () => requestLocation(true);

  window.StokMateCustomer = {
    applyVerifiedPayment(orderId, gatewayData = {}) {
      const order = state.orders.find((entry) => entry.id === orderId);
      if (!order || gatewayData.status !== 'PAID' || Number(gatewayData.amount) !== Number(order.total)) return false;
      updateOrder(orderId, (current) => ({ ...current, paymentStatus: 'paid', status: 'received', payment: { ...current.payment, ...gatewayData, webhookVerified: true } }));
      return true;
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

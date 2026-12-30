/* Supabase adapter for the standalone demo. It stays inactive until config.js is filled. */
(() => {
  const config = window.STOKMATE_CONFIG || {};
  const hasConfig = Boolean(config.supabaseUrl && config.supabaseAnonKey && window.supabase?.createClient);
  const client = hasConfig ? window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey) : null;

  async function loadInventory() {
    if (!client) return null;
    const warungs = await loadSellerWarungs();
    const activeWarung = warungs[0];
    // Kalau seller bukan cabang Warmapin, jangan tampilkan data Warmapin
    if (!activeWarung || !config.branchId) return [];

    let query = client.from('inventory_dashboard').select('*').order('name');
    if (config.branchId) query = query.eq('branch_id', config.branchId);
    const { data, error } = await query;
    if (error) throw error;
    return (data || []).map(row => ({
      id: row.sku,
      name: row.name,
      category: row.category,
      emoji: row.emoji || '📦',
      stock: Number(row.stock_on_hand || 0),
      capacity: Number(row.capacity || 1),
      unit: row.unit,
      usage: Number(row.average_daily_usage || 0),
      days: row.days_of_stock == null ? null : Number(row.days_of_stock),
      status: row.status.toLowerCase() === 'insufficient_data' ? 'insufficient' : row.status.toLowerCase(),
      trend: 0,
      updated: row.last_movement_at ? new Date(row.last_movement_at).toLocaleString('id-ID') : 'belum ada'
    }));
  }

  async function loadSupplierQuotes() {
    if (!client) return null;
    const [{ data: suppliers, error: suppliersError }, { data: quotes, error: quotesError }] = await Promise.all([
      client.from('suppliers').select('id,code,name,short_name,rating,active').eq('active', true),
      client.from('supplier_quotes').select('supplier_id,total_amount,available,eta_text,note').eq('available', true)
    ]);
    if (suppliersError) throw suppliersError;
    if (quotesError) throw quotesError;
    const colors = { BERKAH: 'var(--blue)', SEGAR: 'var(--orange)', LANGGANAN: 'var(--aqua)' };
    const initials = { BERKAH: 'AB', SEGAR: 'PP', LANGGANAN: 'TL' };
    return (quotes || []).map(quote => {
      const supplier = (suppliers || []).find(item => item.id === quote.supplier_id);
      if (!supplier) return null;
      return {
        id: supplier.code.toLowerCase(),
        initials: initials[supplier.code] || supplier.code.slice(0, 2),
        name: supplier.name,
        short: supplier.short_name || 'Supplier',
        color: colors[supplier.code] || 'var(--mint)',
        total: Number(quote.total_amount || 0),
        eta: quote.eta_text || 'Jadwal belum tersedia',
        rating: String(supplier.rating || '—').replace('.', ','),
        note: quote.note || 'Penawaran tersedia'
      };
    }).filter(Boolean);
  }

  async function loadMarketplace(filters = {}) {
    if (!client) return [];
    let query = client.from('marketplace_menu').select('*').order('warung_name').order('menu_name');
    if (filters.category) query = query.eq('category_name', filters.category);
    if (filters.warungId) query = query.eq('warung_id', filters.warungId);
    if (filters.maxPrice) query = query.lte('price', filters.maxPrice);
    const { data, error } = await query;
    if (error) throw error;
    return (data || []).filter(item => !filters.query || `${item.warung_name} ${item.menu_name} ${item.category_name || ''}`.toLowerCase().includes(filters.query.toLowerCase()));
  }

  async function loadSellerMenus(warungId) {
    if (!client || !warungId) return [];
    const { data, error } = await client
      .from('menu_items')
      .select('*, warungs(name), menu_categories(name)')
      .eq('warung_id', warungId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []).map(row => ({
      menu_id: row.id,
      id: row.id,
      warung_id: row.warung_id,
      warung_name: row.warungs?.name || '',
      category_name: row.menu_categories?.name || 'Makanan Utama',
      menu_name: row.name,
      name: row.name,
      menu_description: row.description || '',
      description: row.description || '',
      image_url: row.image_url || '',
      price: Number(row.price || 0),
      stock_quantity: Number(row.stock_quantity || 0),
      stock: Number(row.stock_quantity || 0),
      active: row.active
    }));
  }

  function normalizeCoordinate(value, min, max) {
    const number = Number(value);
    return Number.isFinite(number) && number >= min && number <= max ? number : null;
  }

  function sellerSlug(name, userId) {
    const base = String(name || 'warung').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'warung';
    return `${base}-${String(userId || '').replace(/-/g, '').slice(0, 8)}`;
  }

  async function ensureSellerWarung(metadata = {}) {
    if (!client) return null;
    const user = await getCurrentUser();
    if (!user) return null;
    const existingResult = await client.from('warungs').select('*').eq('owner_id', user.id).order('created_at', { ascending: true }).limit(1).maybeSingle();
    if (existingResult.error) throw existingResult.error;
    if (existingResult.data) return existingResult.data;

    const sellerMetadata = { ...(user.user_metadata || {}), ...metadata };
    const sellerType = sellerMetadata.seller_type === 'KELILING' ? 'KELILING' : 'MENETAP';
    const warungName = String(sellerMetadata.warung_name || sellerMetadata.display_name || user.email?.split('@')[0] || 'Warung Seller').trim();
    const latitude = normalizeCoordinate(sellerMetadata.latitude, -90, 90);
    const longitude = normalizeCoordinate(sellerMetadata.longitude, -180, 180);
    const address = String(sellerMetadata.address || '').trim() || (sellerType === 'KELILING' ? 'Lokasi bergerak — aktifkan GPS dari dashboard seller.' : 'Alamat belum diisi');
    const { data, error } = await client.from('warungs').insert({
      owner_id: user.id,
      name: warungName,
      slug: sellerSlug(warungName, user.id),
      description: null,
      address,
      latitude,
      longitude,
      seller_type: sellerType,
      location_tracking_enabled: false,
      location_updated_at: null,
      verified: true,
      active: true
    }).select('*').single();
    if (error) throw error;
    return data;
  }

  async function loadSellerWarungs() {
    if (!client) return [];
    const user = await getCurrentUser();
    if (!user) return [];
    const { data, error } = await client.from('warungs').select('*').eq('owner_id', user.id).order('created_at', { ascending: true });
    if (error) throw error;
    return data || [];
  }

  async function updateSellerLocation({ warungId, enabled, latitude, longitude }) {
    if (!client) return null;
    const user = await getCurrentUser();
    if (!user || !warungId) throw new Error('Sesi seller tidak ditemukan.');
    const patch = { location_tracking_enabled: Boolean(enabled) };
    if (enabled && (latitude != null || longitude != null)) {
      const lat = normalizeCoordinate(latitude, -90, 90);
      const lon = normalizeCoordinate(longitude, -180, 180);
      if (lat == null || lon == null) throw new Error('Koordinat GPS tidak valid.');
      patch.latitude = lat;
      patch.longitude = lon;
      patch.location_updated_at = new Date().toISOString();
    }
    const { data, error } = await client.from('warungs').update(patch).eq('id', warungId).eq('owner_id', user.id).select('*').single();
    if (error) throw error;
    return data;
  }

  async function createMarketplaceOrder(order) {
    if (!client) return null;
    const { data: userData } = await client.auth.getUser();
    const { data, error } = await client.rpc('create_marketplace_order', {
      p_warung_id: order.warungId,
      p_customer_id: userData?.user?.id || null,
      p_customer_name: order.customerName,
      p_customer_phone: order.customerPhone || null,
      p_pickup_method: order.pickupMethod || 'PICKUP',
      p_notes: order.notes || null,
      p_items: order.items
    });
    if (error) throw error;
    return data;
  }

  async function loadCustomerOrders() {
    if (!client) return [];
    const { data: userData } = await client.auth.getUser();
    let query = client.from('orders').select('*,warungs(name,address),order_items(*),payments(*)').order('created_at', { ascending: false });
    if (userData?.user?.id) query = query.eq('customer_id', userData.user.id);
    else return [];
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }

  async function getCurrentUser() {
    if (!client) return null;
    const { data, error } = await client.auth.getUser();
    if (error && error.name !== 'AuthSessionMissingError') throw error;
    return data?.user || null;
  }

  async function getProfile() {
    const user = await getCurrentUser();
    if (!user) return null;
    const { data, error } = await client.from('profiles').select('*').eq('id', user.id).maybeSingle();
    if (error) throw error;
    return data;
  }

  async function loadSellerOrders() {
  if (!client) return [];
  const warungs = await loadSellerWarungs();
  const warungIds = warungs.map(w => w.id);
  if (!warungIds.length) return [];

  // 1. Ambil pesanan dulu (dijamin selalu aman & muncul)
  const { data: orders, error } = await client
    .from('orders')
    .select('*,warungs(name),order_items(*),payments(*)')
    .in('warung_id', warungIds)
    .order('created_at', { ascending: false });
  if (error) throw error;
  if (!orders?.length) return [];

  // 2. Ambil rating secara terpisah (kalau gagal/kosong, pesanan tetap tampil)
  try {
    const orderIds = orders.map(o => o.id);
    const { data: ratings } = await client
      .from('order_ratings')
      .select('*')
      .in('order_id', orderIds);

    if (ratings?.length) {
      const ratingMap = new Map(ratings.map(r => [String(r.order_id), r]));
      return orders.map(o => ({
        ...o,
        order_ratings: ratingMap.get(String(o.id)) || null
      }));
    }
  } catch (err) {
    console.warn('Gagal memuat rating:', err);
  }

  return orders;
}


  async function updateOrderStatus(orderId, status) {
    if (!client) return null;
    const { data: current, error: currentError } = await client.from('orders').select('status').eq('id', orderId).single();
    if (currentError) throw currentError;
    const { data, error } = await client.from('orders').update({ status, updated_at: new Date().toISOString() }).eq('id', orderId).eq('status', current.status).select().single();
    if (error) throw error;
    await client.from('transaction_history').insert({ order_id: orderId, from_status: current.status, to_status: status, note: 'Status diperbarui pemilik warung' });
    return data;
  }

  async function uploadMenuImage(file) {
    if (!client || !file) return null;
    const safeName = file.name.toLowerCase().replace(/[^a-z0-9.]+/g, '-');
    const path = `${crypto.randomUUID()}-${safeName}`;
    const { error } = await client.storage.from('menu-images').upload(path, file, { upsert: false, contentType: file.type || 'image/jpeg' });
    if (error) throw error;
    return client.storage.from('menu-images').getPublicUrl(path).data.publicUrl;
  }

    async function uploadWarungQris(warungId, file) {
    if (!client || !warungId || !file) throw new Error('File QRIS tidak valid.');
    const user = await getCurrentUser();
    if (!user) throw new Error('Sesi seller tidak ditemukan.');

    const ext = file.name.split('.').pop() || 'png';
    const path = `${warungId}/qris-${Date.now()}.${ext}`;
    const { error: uploadError } = await client.storage
      .from('qris-images')
      .upload(path, file, { upsert: true, contentType: file.type || 'image/png' });
    if (uploadError) throw uploadError;

    const publicUrl = client.storage.from('qris-images').getPublicUrl(path).data.publicUrl;

    const { data, error: dbError } = await client
      .from('warungs')
      .update({ qris_image_url: publicUrl })
      .eq('id', warungId)
      .eq('owner_id', user.id)
      .select('*')
      .single();
    if (dbError) throw dbError;
    return data;
  }

  async function createMenuItem(menu) {
    if (!client) return null;
    const uploadedImageUrl = menu.imageFile ? await uploadMenuImage(menu.imageFile) : null;
    let categoryId = menu.categoryId || null;
    if (!categoryId && menu.categoryName) {
      const categoryResult = await client.from('menu_categories').select('id').eq('warung_id', menu.warungId).eq('name', menu.categoryName).maybeSingle();
      if (categoryResult.error) throw categoryResult.error;
      categoryId = categoryResult.data?.id || null;
      if (!categoryId) {
        const createdCategory = await client.from('menu_categories').insert({ warung_id: menu.warungId, name: menu.categoryName }).select('id').single();
        if (createdCategory.error) throw createdCategory.error;
        categoryId = createdCategory.data.id;
      }
    }
    const { data, error } = await client.from('menu_items').insert({
      warung_id: menu.warungId,
      category_id: categoryId,
      name: menu.name,
      slug: menu.slug,
      description: menu.description || null,
      image_url: uploadedImageUrl || menu.imageUrl || null,
      price: menu.price,
      stock_quantity: menu.stockQuantity || 0,
      available: menu.available !== false,
      active: true
    }).select().single();
    if (error) throw error;
    return data;
  }

  async function updateMenuItem(id, patch) {
    if (!client) return null;
    const { data, error } = await client.from('menu_items').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id).select().single();
    if (error) throw error;
    return data;
  }

  async function createMenuDiscount(discount) {
    if (!client) return null;
    const { data, error } = await client.from('discounts').insert({
      menu_item_id: discount.menuItemId,
      title: discount.title || 'Diskon Menjelang Tutup',
      discount_type: discount.type,
      discount_value: discount.value,
      starts_at: discount.startsAt || new Date().toISOString(),
      ends_at: discount.endsAt,
      quantity_limit: discount.quantityLimit,
      quantity_remaining: discount.quantityLimit,
      active: true
    }).select().single();
    if (error) throw error;
    return data;
  }

  async function loadAdminData() {
    if (!client) return { warungs: [], menus: [], orders: [] };
    const [warungsResult, menusResult, ordersResult] = await Promise.all([
      client.from('warungs').select('*').order('created_at', { ascending: false }),
      client.from('menu_items').select('*,warungs(name),menu_categories(name)').order('created_at', { ascending: false }),
      client.from('orders').select('*,warungs(name),order_items(*),payments(*)').order('created_at', { ascending: false }).limit(30)
    ]);
    if (warungsResult.error) throw warungsResult.error;
    if (menusResult.error) throw menusResult.error;
    if (ordersResult.error) throw ordersResult.error;
    return { warungs: warungsResult.data || [], menus: menusResult.data || [], orders: ordersResult.data || [] };
  }

  async function getSession() {
    if (!client) return null;
    const { data } = await client.auth.getSession();
    return data.session || null;
  }

  async function signIn(email, password) {
    if (!client) throw new Error('Supabase belum dikonfigurasi');
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  }

  async function signUp(email, password, metadata = {}) {
    if (!client) throw new Error('Supabase belum dikonfigurasi');
    const { data, error } = await client.auth.signUp({ email, password, options: { data: metadata } });
    if (error) throw error;
    return data;
  }

  async function signOut() {
    if (!client) return;
    const { error } = await client.auth.signOut();
    if (error) throw error;
  }

  async function createAuditRun(intent = 'Audit stok sebelum peak hour siang') {
    if (!client) return null;
    const { data, error } = await client.from('audit_runs').insert({
      branch_id: config.branchId || null,
      intent,
      status: 'RUNNING'
    }).select('id').single();
    if (error) throw error;
    return data.id;
  }

  async function appendAuditEvent(runId, event) {
    if (!client || !runId) return;
    const { error } = await client.from('audit_events').insert({
      audit_run_id: runId,
      event_type: event.type || 'tool',
      tool_name: event.title,
      title: event.title,
      detail: event.detail,
      payload: event
    });
    if (error) throw error;
  }

  async function finishAuditRun(runId, status = 'SUCCEEDED') {
    if (!client || !runId) return;
    const { error } = await client.from('audit_runs').update({ status, finished_at: new Date().toISOString() }).eq('id', runId);
    if (error) throw error;
  }

  async function createPurchaseOrder(po) {
    if (!client) return null;
    const supplierCodeByDemoId = { berkah: 'BERKAH', segar: 'SEGAR', langganan: 'LANGGANAN' };
    const supplierCode = supplierCodeByDemoId[po.supplierId] || po.supplierId;
    let supplierId = null;
    if (supplierCode) {
      const supplierResult = await client.from('suppliers').select('id').eq('code', supplierCode).maybeSingle();
      if (supplierResult.error) throw supplierResult.error;
      supplierId = supplierResult.data?.id || null;
    }
    const { data, error } = await client.from('purchase_orders').insert({
      branch_id: config.branchId || null,
      supplier_id: supplierId,
      status: 'PENDING_APPROVAL',
      note: po.note || null,
      total_amount: po.total || 0
    }).select('id').single();
    if (error) throw error;
    if (po.items?.length) {
      const names = po.items.map(item => item.name);
      const ingredientsResult = await client.from('ingredients').select('id,name').in('name', names);
      if (ingredientsResult.error) throw ingredientsResult.error;
      const ingredientByName = new Map((ingredientsResult.data || []).map(item => [item.name, item.id]));
      const rows = po.items.filter(item => ingredientByName.has(item.name)).map(item => ({
        purchase_order_id: data.id,
        ingredient_id: ingredientByName.get(item.name),
        quantity: Number(item.quantity || 0),
        unit_price: Number(item.price || 0) / Math.max(Number(item.quantity || 1), 1)
      }));
      if (rows.length) {
        const itemsResult = await client.from('purchase_order_items').insert(rows);
        if (itemsResult.error) throw itemsResult.error;
      }
    }
    return data.id;
  }

  async function transitionPurchaseOrder(id, status) {
    if (!client || !id) return;
    const patch = { status, updated_at: new Date().toISOString() };
    if (status === 'APPROVED') patch.approved_at = new Date().toISOString();
    if (status === 'SENT') patch.sent_at = new Date().toISOString();
    const { error } = await client.from('purchase_orders').update(patch).eq('id', id).eq('status', status === 'APPROVED' ? 'PENDING_APPROVAL' : 'APPROVED');
    if (error) throw error;
  }

  window.stokmateDb = {
    enabled: Boolean(client),
    loadInventory,
    loadSupplierQuotes,
    loadMarketplace,
    loadSellerMenus,
    ensureSellerWarung,
    loadSellerWarungs,
    updateSellerLocation,
    createMarketplaceOrder,
    loadCustomerOrders,
    loadSellerOrders,
    updateOrderStatus,
    createMenuItem,
    uploadMenuImage,
    updateMenuItem,
    createMenuDiscount,
    loadAdminData,
    getSession,
    getCurrentUser,
    getProfile,
    signIn,
    signUp,
    signOut,
    createAuditRun,
    appendAuditEvent,
    finishAuditRun,
    createPurchaseOrder,
    transitionPurchaseOrder,
    uploadWarungQris
  };
})();


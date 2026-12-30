-- StokMate AI · complete setup for a fresh Supabase project
-- Run this file once in Supabase SQL Editor.

-- StokMate AI · one-click Supabase setup
-- Jalankan seluruh isi file ini di Supabase SQL Editor.

-- StokMate AI · Supabase MVP schema
-- Jalankan di Supabase SQL Editor.
-- Policy demo di bagian bawah sengaja membuka akses anon untuk live demo tanpa login.
-- Sebelum production, ganti policy tersebut dengan Supabase Auth + branch membership.

create extension if not exists pgcrypto;

drop view if exists public.inventory_dashboard;

create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.ingredients (
  id uuid primary key default gen_random_uuid(),
  sku text unique not null,
  name text not null,
  category text not null,
  emoji text,
  unit text not null,
  capacity numeric not null default 1 check (capacity > 0),
  pack_size numeric not null default 1 check (pack_size > 0),
  minimum_order_quantity numeric not null default 0 check (minimum_order_quantity >= 0),
  lead_time_days numeric not null default 1 check (lead_time_days >= 0),
  safety_buffer_days numeric not null default 1 check (safety_buffer_days >= 0),
  review_period_days numeric not null default 2 check (review_period_days >= 0),
  shelf_life_days numeric,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid references public.branches(id) on delete cascade,
  ingredient_id uuid not null references public.ingredients(id) on delete cascade,
  movement_type text not null check (movement_type in ('OPENING_BALANCE', 'PURCHASE', 'USAGE', 'WASTE', 'ADJUSTMENT', 'RETURN')),
  quantity numeric not null check (quantity <> 0),
  reason text,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.daily_usage (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid references public.branches(id) on delete cascade,
  ingredient_id uuid not null references public.ingredients(id) on delete cascade,
  usage_date date not null,
  quantity numeric not null check (quantity >= 0),
  created_at timestamptz not null default now(),
  unique (branch_id, ingredient_id, usage_date)
);

create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  short_name text,
  rating numeric(2,1),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.supplier_quotes (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid unique not null references public.suppliers(id) on delete cascade,
  total_amount numeric not null check (total_amount >= 0),
  available boolean not null default true,
  eta_text text,
  note text,
  updated_at timestamptz not null default now()
);

create table if not exists public.supplier_offers (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  ingredient_id uuid not null references public.ingredients(id) on delete cascade,
  unit_price numeric not null check (unit_price >= 0),
  available_quantity numeric not null default 0 check (available_quantity >= 0),
  minimum_order_quantity numeric not null default 0 check (minimum_order_quantity >= 0),
  pack_size numeric not null default 1 check (pack_size > 0),
  lead_time_days numeric not null default 1 check (lead_time_days >= 0),
  eta_text text,
  updated_at timestamptz not null default now(),
  unique (supplier_id, ingredient_id)
);

create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  po_number text unique not null default ('PO-' || to_char(now(), 'YYYYMMDDHH24MISS')),
  branch_id uuid references public.branches(id) on delete set null,
  supplier_id uuid references public.suppliers(id) on delete set null,
  status text not null default 'DRAFT' check (status in ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'SENT', 'SEND_FAILED')),
  note text,
  total_amount numeric not null default 0 check (total_amount >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  approved_at timestamptz,
  sent_at timestamptz
);

create table if not exists public.purchase_order_items (
  id uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null references public.purchase_orders(id) on delete cascade,
  ingredient_id uuid not null references public.ingredients(id),
  quantity numeric not null check (quantity > 0),
  unit_price numeric not null check (unit_price >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.audit_runs (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid references public.branches(id) on delete set null,
  intent text not null,
  status text not null default 'RUNNING' check (status in ('RUNNING', 'SUCCEEDED', 'FAILED')),
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create table if not exists public.audit_events (
  id uuid primary key default gen_random_uuid(),
  audit_run_id uuid references public.audit_runs(id) on delete cascade,
  event_type text not null,
  tool_name text,
  title text not null,
  detail text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Stock movement quantity memakai tanda: masuk positif, pemakaian/waste negatif.
create or replace view public.inventory_dashboard as
with stock as (
  select
    branch_id,
    ingredient_id,
    coalesce(sum(quantity), 0) as stock_on_hand,
    max(occurred_at) as last_movement_at
  from public.stock_movements
  group by branch_id, ingredient_id
), usage_window as (
  select
    branch_id,
    ingredient_id,
    avg(quantity) filter (where usage_date >= current_date - 6) as average_daily_usage
  from public.daily_usage
  group by branch_id, ingredient_id
)
select
  b.id as branch_id,
  b.name as branch_name,
  i.id as ingredient_id,
  i.sku,
  i.name,
  i.category,
  i.emoji,
  i.unit,
  i.capacity,
  coalesce(s.stock_on_hand, 0) as stock_on_hand,
  coalesce(u.average_daily_usage, 0) as average_daily_usage,
  case
    when coalesce(u.average_daily_usage, 0) > 0
      then round(coalesce(s.stock_on_hand, 0) / u.average_daily_usage, 2)
    else null
  end as days_of_stock,
  case
    when coalesce(u.average_daily_usage, 0) = 0 then 'INSUFFICIENT_DATA'
    when coalesce(s.stock_on_hand, 0) <= u.average_daily_usage * (i.lead_time_days + i.safety_buffer_days) then 'CRITICAL'
    when coalesce(s.stock_on_hand, 0) <= u.average_daily_usage * (i.lead_time_days + i.review_period_days + i.safety_buffer_days) then 'WARNING'
    else 'GOOD'
  end as status,
  s.last_movement_at
from public.branches b
cross join public.ingredients i
left join stock s on s.branch_id = b.id and s.ingredient_id = i.id
left join usage_window u on u.branch_id = b.id and u.ingredient_id = i.id
where i.active = true;

-- Seed minimal untuk demo. Tambahkan stock movement dan daily usage dari dashboard/SQL.
insert into public.branches (slug, name)
values ('pusat', 'Warmapin Pusat')
on conflict (slug) do nothing;

insert into public.suppliers (code, name, short_name, rating)
values
  ('BERKAH', 'Agen Sembako Berkah', 'Agen Grosir', 4.9),
  ('SEGAR', 'Pemasok Pasar Pagi', 'Bahan Segar', 4.7),
  ('LANGGANAN', 'Toko Langganan Ipin', 'Partner Lokal', 5.0)
on conflict (code) do nothing;

-- RLS demo: cukup untuk frontend anon saat lomba.
-- Ganti dengan policy berbasis auth.uid() sebelum aplikasi dipakai sungguhan.
do $$
declare
  table_name text;
begin
  foreach table_name in array array['branches','ingredients','stock_movements','daily_usage','suppliers','supplier_quotes','supplier_offers','purchase_orders','purchase_order_items','audit_runs','audit_events'] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('drop policy if exists "demo anon access" on public.%I', table_name);
    execute format('create policy "demo anon access" on public.%I for all to anon using (true) with check (true)', table_name);
  end loop;
end $$;

-- StokMate AI · demo seed data
-- Jalankan setelah schema.sql.

insert into public.supplier_quotes (supplier_id, total_amount, available, eta_text, note)
select s.id, v.total_amount, true, v.eta_text, v.note
from public.suppliers s
join (values
  ('BERKAH', 1150000::numeric, 'Besok · 07:00–09:00', 'Termurah & stok lengkap'),
  ('SEGAR', 1228000::numeric, 'Hari ini · 16:00–18:00', 'Tercepat untuk bahan segar'),
  ('LANGGANAN', 1287000::numeric, 'Besok · 10:00–12:00', 'Fleksibel edit kuantitas')
) as v(code, total_amount, eta_text, note) on v.code = s.code
on conflict (supplier_id) do update set total_amount = excluded.total_amount, available = excluded.available, eta_text = excluded.eta_text, note = excluded.note, updated_at = now();

delete from public.stock_movements
where reason = 'Seed demo Warmapin'
  and branch_id = (select id from public.branches where slug = 'pusat');

insert into public.ingredients (sku, name, category, emoji, unit, capacity, pack_size, minimum_order_quantity, lead_time_days, safety_buffer_days, review_period_days)
values
  ('SKU-001', 'Beras Premium', 'Sembako', '🍚', 'kg', 100, 5, 5, 1, 1, 2),
  ('SKU-002', 'Ayam Potong', 'Protein segar', '🍗', 'kg', 45, 1, 1, 1, 1, 2),
  ('SKU-003', 'Telur Ayam', 'Protein', '🥚', 'kg', 45, 1, 1, 1, 1, 2),
  ('SKU-004', 'Minyak Goreng', 'Sembako', '🫗', 'liter', 48, 2, 2, 1, 1, 2),
  ('SKU-005', 'Kecap Manis', 'Bumbu', '🧴', 'botol', 40, 1, 1, 1, 1, 2),
  ('SKU-006', 'Saus Sambal', 'Bumbu', '🌶️', 'botol', 36, 1, 1, 1, 1, 2),
  ('SKU-007', 'Bawang Merah', 'Bumbu segar', '🧅', 'kg', 28, 1, 1, 1, 1, 2),
  ('SKU-008', 'Bawang Putih', 'Bumbu segar', '🧄', 'kg', 24, 1, 1, 1, 1, 2),
  ('SKU-009', 'Cabai Rawit', 'Bumbu segar', '🌶️', 'kg', 18, 1, 1, 1, 1, 2),
  ('SKU-010', 'Bumbu Dapur Dasar', 'Bumbu', '🧂', 'paket', 24, 1, 1, 1, 1, 2),
  ('SKU-011', 'Gula Pasir', 'Sembako', '🍬', 'kg', 30, 5, 5, 1, 1, 2),
  ('SKU-012', 'Teh Celup', 'Minuman', '🍵', 'box', 20, 1, 1, 1, 1, 2),
  ('SKU-013', 'Air Galon', 'Operasional', '💧', 'galon', 20, 1, 1, 1, 1, 2),
  ('SKU-014', 'Gas LPG 3 kg', 'Operasional', '🟢', 'tabung', 12, 1, 1, 1, 1, 2),
  ('SKU-015', 'Mie Instan', 'Sembako', '🍜', 'dus', 50, 1, 1, 1, 1, 2),
  ('SKU-016', 'Daun Bawang', 'Sayur segar', '🌿', 'ikat', 12, 1, 1, 1, 1, 2),
  ('SKU-017', 'Tomat', 'Sayur segar', '🍅', 'kg', 18, 1, 1, 1, 1, 2),
  ('SKU-018', 'Garam Halus', 'Bumbu', '🧂', 'paket', 20, 1, 1, 1, 1, 2)
on conflict (sku) do update set name = excluded.name, category = excluded.category, emoji = excluded.emoji, unit = excluded.unit, capacity = excluded.capacity;

insert into public.stock_movements (branch_id, ingredient_id, movement_type, quantity, reason, occurred_at)
select b.id, i.id, 'OPENING_BALANCE', v.stock, 'Seed demo Warmapin', now()
from public.branches b
cross join (values
  ('SKU-001', 42), ('SKU-002', 8), ('SKU-003', 18), ('SKU-004', 26), ('SKU-005', 31), ('SKU-006', 24),
  ('SKU-007', 12), ('SKU-008', 9), ('SKU-009', 4), ('SKU-010', 16), ('SKU-011', 19), ('SKU-012', 16),
  ('SKU-013', 11), ('SKU-014', 7), ('SKU-015', 35), ('SKU-016', 6), ('SKU-017', 9), ('SKU-018', 13)
) as v(sku, stock)
join public.ingredients i on i.sku = v.sku
where b.slug = 'pusat';

insert into public.daily_usage (branch_id, ingredient_id, usage_date, quantity)
select b.id, i.id, current_date - 1, v.usage
from public.branches b
cross join (values
  ('SKU-001', 9.2), ('SKU-002', 4.2), ('SKU-003', 3.1), ('SKU-004', 3.8), ('SKU-005', 1.1), ('SKU-006', 1.7),
  ('SKU-007', 1.5), ('SKU-008', 1.1), ('SKU-009', 1.8), ('SKU-010', 0.6), ('SKU-011', 1.3), ('SKU-012', 0.4),
  ('SKU-013', 1.6), ('SKU-014', 0.5), ('SKU-015', 1.6), ('SKU-016', 0.7), ('SKU-017', 1.2), ('SKU-018', 0.3)
) as v(sku, usage)
join public.ingredients i on i.sku = v.sku
where b.slug = 'pusat'
on conflict (branch_id, ingredient_id, usage_date) do update set quantity = excluded.quantity;

-- StokMate AI · migration 003 marketplace
-- Jalankan setelah setup.sql dan migration-002-supplier-quotes.sql.
-- Supabase PostgreSQL dipakai sebagai satu database untuk seller, customer, dan admin.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'customer' check (role in ('customer', 'seller', 'admin')),
  display_name text,
  phone text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user_profile() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, role, display_name, phone)
  values (new.id, coalesce(new.raw_user_meta_data->>'role', 'customer'), new.raw_user_meta_data->>'display_name', new.raw_user_meta_data->>'phone')
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile after insert on auth.users for each row execute procedure public.handle_new_user_profile();

create table if not exists public.warungs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete set null,
  name text not null,
  slug text unique not null,
  description text,
  address text not null,
  latitude numeric(10,7),
  longitude numeric(10,7),
  phone text,
  opening_time time,
  closing_time time,
  image_url text,
  verified boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.menu_categories (
  id uuid primary key default gen_random_uuid(),
  warung_id uuid references public.warungs(id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (warung_id, name)
);

create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  warung_id uuid not null references public.warungs(id) on delete cascade,
  category_id uuid references public.menu_categories(id) on delete set null,
  name text not null,
  slug text not null,
  description text,
  image_url text,
  price numeric not null check (price >= 0),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  available boolean not null default true,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (warung_id, slug)
);

create table if not exists public.discounts (
  id uuid primary key default gen_random_uuid(),
  menu_item_id uuid not null references public.menu_items(id) on delete cascade,
  title text not null default 'Diskon Menjelang Tutup',
  discount_type text not null check (discount_type in ('PERCENTAGE', 'FIXED')),
  discount_value numeric not null check (discount_value > 0),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  quantity_limit integer not null check (quantity_limit > 0),
  quantity_remaining integer not null check (quantity_remaining >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (quantity_remaining <= quantity_limit)
);

create table if not exists public.menu_recipes (
  id uuid primary key default gen_random_uuid(),
  menu_item_id uuid not null references public.menu_items(id) on delete cascade,
  ingredient_id uuid not null references public.ingredients(id) on delete cascade,
  quantity_per_menu numeric not null check (quantity_per_menu > 0),
  unique (menu_item_id, ingredient_id)
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text unique not null default ('ORD-' || to_char(now(), 'YYYYMMDDHH24MISSMS')),
  customer_id uuid references auth.users(id) on delete set null,
  warung_id uuid not null references public.warungs(id) on delete restrict,
  status text not null default 'PENDING_PAYMENT' check (status in ('PENDING_PAYMENT', 'PAID', 'PROCESSING', 'READY', 'COMPLETED', 'CANCELLED', 'EXPIRED')),
  pickup_method text not null default 'PICKUP' check (pickup_method in ('PICKUP', 'DELIVERY')),
  customer_name text not null,
  customer_phone text,
  notes text,
  subtotal numeric not null default 0 check (subtotal >= 0),
  delivery_fee numeric not null default 0 check (delivery_fee >= 0),
  total_amount numeric not null default 0 check (total_amount >= 0),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  menu_item_id uuid not null references public.menu_items(id) on delete restrict,
  item_name text not null,
  quantity integer not null check (quantity > 0),
  unit_price numeric not null check (unit_price >= 0),
  discount_price numeric,
  line_total numeric not null check (line_total >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid unique not null references public.orders(id) on delete cascade,
  provider text not null default 'QRIS_PENDING',
  provider_transaction_id text unique,
  status text not null default 'PENDING_PAYMENT' check (status in ('PENDING_PAYMENT', 'PAID', 'EXPIRED', 'FAILED', 'REFUNDED')),
  amount numeric not null check (amount >= 0),
  qr_payload text,
  paid_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payment_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  provider_event_id text not null,
  payment_id uuid references public.payments(id) on delete set null,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (provider, provider_event_id)
);

create table if not exists public.transaction_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  from_status text,
  to_status text not null,
  actor_id uuid references auth.users(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  customer_id uuid references auth.users(id) on delete set null,
  warung_id uuid not null references public.warungs(id) on delete cascade,
  menu_item_id uuid references public.menu_items(id) on delete set null,
  rating integer not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now(),
  unique (order_id, menu_item_id)
);

create index if not exists idx_menu_items_warung_active on public.menu_items(warung_id, active, available);
create index if not exists idx_discounts_active_window on public.discounts(menu_item_id, active, starts_at, ends_at);
create index if not exists idx_orders_warung_status on public.orders(warung_id, status, created_at desc);
create index if not exists idx_orders_customer on public.orders(customer_id, created_at desc);

create or replace view public.marketplace_menu as
select
  m.id as menu_id,
  m.warung_id,
  w.name as warung_name,
  w.slug as warung_slug,
  w.description as warung_description,
  w.address,
  w.latitude,
  w.longitude,
  w.opening_time,
  w.closing_time,
  w.image_url as warung_image_url,
  c.name as category_name,
  m.name as menu_name,
  m.description as menu_description,
  m.image_url,
  m.price,
  m.stock_quantity,
  m.available,
  m.active,
  d.id as discount_id,
  d.title as discount_title,
  d.discount_type,
  d.discount_value,
  case when d.id is null then null
       when d.discount_type = 'PERCENTAGE' then greatest(0, m.price - (m.price * d.discount_value / 100))
       else greatest(0, m.price - d.discount_value)
  end as discounted_price,
  d.ends_at as discount_ends_at,
  d.quantity_remaining as discount_quantity_remaining
from public.menu_items m
join public.warungs w on w.id = m.warung_id and w.active = true and w.verified = true
left join public.menu_categories c on c.id = m.category_id
left join lateral (
  select x.* from public.discounts x
  where x.menu_item_id = m.id and x.active = true
    and x.starts_at <= now() and x.ends_at > now() and x.quantity_remaining > 0
  order by x.ends_at asc limit 1
) d on true
where m.active = true and m.available = true and m.stock_quantity > 0;

create or replace function public.create_marketplace_order(
  p_warung_id uuid,
  p_customer_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_pickup_method text,
  p_notes text,
  p_items jsonb
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_order_id uuid;
  v_item jsonb;
  v_menu public.menu_items%rowtype;
  v_discount public.discounts%rowtype;
  v_unit numeric;
  v_line numeric;
  v_subtotal numeric := 0;
  v_quantity integer;
  v_order_status text := 'PENDING_PAYMENT';
begin
  if jsonb_array_length(p_items) = 0 then raise exception 'Keranjang kosong'; end if;
  insert into public.orders(customer_id, warung_id, customer_name, customer_phone, pickup_method, notes, status)
  values (p_customer_id, p_warung_id, p_customer_name, p_customer_phone, p_pickup_method, p_notes, v_order_status)
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    select * into v_menu from public.menu_items where id = (v_item->>'menu_item_id')::uuid and warung_id = p_warung_id and active and available for update;
    if not found then raise exception 'Menu tidak tersedia'; end if;
    v_quantity := greatest(1, (v_item->>'quantity')::integer);
    if v_quantity > v_menu.stock_quantity then raise exception 'Stok menu % tidak cukup', v_menu.name; end if;
    select * into v_discount from public.discounts where menu_item_id = v_menu.id and active and starts_at <= now() and ends_at > now() and quantity_remaining >= v_quantity order by ends_at limit 1 for update;
    v_unit := v_menu.price;
    if found then
      if v_discount.discount_type = 'PERCENTAGE' then v_unit := greatest(0, v_menu.price - v_menu.price * v_discount.discount_value / 100); else v_unit := greatest(0, v_menu.price - v_discount.discount_value); end if;
      update public.discounts set quantity_remaining = quantity_remaining - v_quantity where id = v_discount.id;
    end if;
    v_line := v_unit * v_quantity;
    v_subtotal := v_subtotal + v_line;
    insert into public.order_items(order_id, menu_item_id, item_name, quantity, unit_price, discount_price, line_total)
    values (v_order_id, v_menu.id, v_menu.name, v_quantity, v_menu.price, case when v_unit < v_menu.price then v_unit else null end, v_line);
    update public.menu_items set stock_quantity = stock_quantity - v_quantity, updated_at = now() where id = v_menu.id;
  end loop;
  update public.orders set subtotal = v_subtotal, total_amount = v_subtotal, updated_at = now() where id = v_order_id;
  insert into public.payments(order_id, amount, expires_at) values (v_order_id, v_subtotal, now() + interval '30 minutes');
  insert into public.transaction_history(order_id, to_status, actor_id, note) values (v_order_id, 'PENDING_PAYMENT', p_customer_id, 'Order dibuat; menunggu verifikasi QRIS');
  return jsonb_build_object('order_id', v_order_id, 'status', v_order_status, 'total_amount', v_subtotal);
exception when others then
  raise;
end;
$$;

create or replace function public.record_verified_payment(p_provider text, p_event_id text, p_provider_transaction_id text, p_order_number text, p_amount numeric, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_payment public.payments%rowtype; v_order public.orders%rowtype;
begin
  if exists(select 1 from public.payment_events where provider = p_provider and provider_event_id = p_event_id) then return jsonb_build_object('ok', true, 'duplicate', true); end if;
  select p.* into v_payment from public.payments p join public.orders o on o.id = p.order_id where o.order_number = p_order_number and p.amount = p_amount for update;
  if not found then raise exception 'Payment tidak ditemukan atau nominal tidak cocok'; end if;
  insert into public.payment_events(provider, provider_event_id, payment_id, event_type, payload) values (p_provider, p_event_id, v_payment.id, 'PAID', p_payload);
  update public.payments set status = 'PAID', provider = p_provider, provider_transaction_id = p_provider_transaction_id, paid_at = now(), updated_at = now() where id = v_payment.id;
  update public.orders set status = 'PAID', paid_at = now(), updated_at = now() where id = v_payment.order_id and status = 'PENDING_PAYMENT';
  insert into public.transaction_history(order_id, from_status, to_status, note) values (v_payment.order_id, 'PENDING_PAYMENT', 'PAID', 'Pembayaran diverifikasi gateway');
  return jsonb_build_object('ok', true, 'order_id', v_payment.order_id);
end;
$$;

-- Storage untuk foto menu. Service key tetap wajib disimpan di server/Edge Function.
insert into storage.buckets (id, name, public) values ('menu-images', 'menu-images', true) on conflict (id) do update set public = true;
drop policy if exists "public read menu images" on storage.objects;
drop policy if exists "demo upload menu images" on storage.objects;
create policy "public read menu images" on storage.objects for select to anon, authenticated using (bucket_id = 'menu-images');
create policy "demo upload menu images" on storage.objects for insert to anon, authenticated with check (bucket_id = 'menu-images');

-- Marketplace publik untuk demo; order/payment tetap dapat ditingkatkan dengan Auth sebelum production.
alter table public.profiles enable row level security;
drop policy if exists "profile own read" on public.profiles;
create policy "profile own read" on public.profiles for select to authenticated using (id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['warungs','menu_categories','menu_items','discounts','menu_recipes','orders','order_items','payments','payment_events','transaction_history','reviews'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "marketplace demo access" on public.%I', t);
  end loop;
end $$;

drop policy if exists "marketplace public read warungs" on public.warungs;
drop policy if exists "marketplace public read categories" on public.menu_categories;
drop policy if exists "marketplace public read menus" on public.menu_items;
drop policy if exists "marketplace public read discounts" on public.discounts;
drop policy if exists "marketplace public read reviews" on public.reviews;
drop policy if exists "marketplace demo insert orders" on public.orders;
drop policy if exists "marketplace demo insert order items" on public.order_items;
drop policy if exists "marketplace demo insert payments" on public.payments;
drop policy if exists "marketplace demo read own orders" on public.orders;
drop policy if exists "marketplace demo read order items" on public.order_items;
drop policy if exists "marketplace demo read payments" on public.payments;
drop policy if exists "marketplace demo insert reviews" on public.reviews;
drop policy if exists "demo seller menu write" on public.menu_items;
drop policy if exists "demo seller discount write" on public.discounts;
drop policy if exists "demo seller category write" on public.menu_categories;

create policy "marketplace public read warungs" on public.warungs for select to anon, authenticated using (active = true and verified = true);
create policy "marketplace public read categories" on public.menu_categories for select to anon, authenticated using (true);
create policy "marketplace public read menus" on public.menu_items for select to anon, authenticated using (active = true and available = true);
create policy "marketplace public read discounts" on public.discounts for select to anon, authenticated using (active = true and starts_at <= now() and ends_at > now() and quantity_remaining > 0);
create policy "marketplace public read reviews" on public.reviews for select to anon, authenticated using (true);
create policy "marketplace demo insert orders" on public.orders for insert to anon, authenticated with check (true);
create policy "marketplace demo insert order items" on public.order_items for insert to anon, authenticated with check (true);
create policy "marketplace demo insert payments" on public.payments for insert to anon, authenticated with check (true);
create policy "marketplace demo read own orders" on public.orders for select to anon, authenticated using (true);
create policy "marketplace demo read order items" on public.order_items for select to anon, authenticated using (true);
create policy "marketplace demo read payments" on public.payments for select to anon, authenticated using (true);
create policy "marketplace demo insert reviews" on public.reviews for insert to anon, authenticated with check (true);
create policy "demo seller menu write" on public.menu_items for all to anon, authenticated using (true) with check (true);
create policy "demo seller discount write" on public.discounts for all to anon, authenticated using (true) with check (true);
create policy "demo seller category write" on public.menu_categories for all to anon, authenticated using (true) with check (true);

grant select on public.marketplace_menu to anon, authenticated;
grant execute on function public.create_marketplace_order(uuid, uuid, text, text, text, text, jsonb) to anon, authenticated;
grant execute on function public.record_verified_payment(text, text, text, text, numeric, jsonb) to service_role;

-- Seed marketplace demo.
insert into public.warungs (name, slug, description, address, latitude, longitude, opening_time, closing_time, image_url, verified, active)
values
 ('Warmapin Pusat', 'warmapin-pusat', 'Masakan rumahan hangat dengan menu favorit anak kos.', 'Jl. Raya Dramaga No. 12, Bogor', -6.5587000, 106.7352000, '08:00', '21:00', 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=900', true, true),
 ('Warung Nasi Ibu Sari', 'warung-nasi-ibu-sari', 'Nasi campur, ayam geprek, dan lauk rumahan setiap hari.', 'Jl. Babakan Raya No. 8, Bogor', -6.5571000, 106.7315000, '07:00', '20:30', 'https://images.unsplash.com/photo-1515003197210-e0cd71810b5f?w=900', true, true)
on conflict (slug) do update set description = excluded.description, address = excluded.address, latitude = excluded.latitude, longitude = excluded.longitude, opening_time = excluded.opening_time, closing_time = excluded.closing_time, image_url = excluded.image_url, verified = true, active = true;

insert into public.menu_categories (warung_id, name, sort_order)
select w.id, v.name, v.sort_order from public.warungs w cross join (values ('Makanan Utama',1),('Minuman',2),('Paket Hemat',3)) v(name,sort_order) where w.slug in ('warmapin-pusat','warung-nasi-ibu-sari') on conflict (warung_id,name) do nothing;

insert into public.menu_items (warung_id, category_id, name, slug, description, image_url, price, stock_quantity, available, active)
select w.id, c.id, v.name, v.slug, v.description, v.image_url, v.price, v.stock, true, true
from (values
 ('warmapin-pusat','Makanan Utama','Nasi Goreng Kampung','nasi-goreng-kampung','Nasi goreng gurih dengan telur dan acar.','https://images.unsplash.com/photo-1512058564366-18510be2db19?w=600',18000,30),
 ('warmapin-pusat','Makanan Utama','Ayam Geprek','ayam-geprek','Ayam crispy, sambal bawang, dan nasi hangat.','https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?w=600',20000,25),
 ('warmapin-pusat','Paket Hemat','Paket Anak Kos','paket-anak-kos','Nasi, telur, tempe, dan es teh.','https://images.unsplash.com/photo-1547592180-85f173990554?w=600',15000,20),
 ('warmapin-pusat','Minuman','Es Teh Manis','es-teh-manis','Teh manis dingin segar.','https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=600',5000,50),
 ('warung-nasi-ibu-sari','Makanan Utama','Nasi Ayam Serundeng','nasi-ayam-serundeng','Ayam serundeng dengan sambal dan lalapan.','https://images.unsplash.com/photo-1601050690597-df0568f70950?w=600',17000,25),
 ('warung-nasi-ibu-sari','Makanan Utama','Mie Goreng Jawa','mie-goreng-jawa','Mie goreng dengan sayur dan telur.','https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=600',15000,18),
 ('warung-nasi-ibu-sari','Minuman','Es Jeruk','es-jeruk','Jeruk peras segar tanpa pemanis berlebih.','https://images.unsplash.com/photo-1621263764928-df1444c5b8d9?w=600',7000,30)
) v(warung_slug,category,name,slug,description,image_url,price,stock)
join public.warungs w on w.slug=v.warung_slug
join public.menu_categories c on c.warung_id=w.id and c.name=v.category;

insert into public.discounts(menu_item_id, title, discount_type, discount_value, starts_at, ends_at, quantity_limit, quantity_remaining, active)
select m.id, 'Diskon Menjelang Tutup', 'PERCENTAGE', 25, now(), now() + interval '6 hours', 10, 10, true from public.menu_items m where m.slug in ('nasi-goreng-kampung','mie-goreng-jawa') on conflict do nothing;

-- Demo seed is safe to rerun: remove duplicated opening rows first in seed.sql.

-- StokMate AI
-- Marketplace Customer + Admin backend
-- Jalankan setelah schema.sql, seed.sql, dan migration-002-supplier-quotes.sql.
-- File ini memakai project Supabase Seller yang sama.
-- Tidak membuat project/database baru dan tidak menghapus tabel Seller.

create extension if not exists pgcrypto;

-- ============================================================
-- 1. AKUN DAN ROLE
-- ============================================================

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'customer' check (role in ('customer', 'seller', 'admin')),
  display_name text,
  phone text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Role customer/seller boleh dipilih saat onboarding.
-- Role admin tidak pernah diterima dari browser dan harus ditetapkan manual.
create or replace function public.handle_new_user_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, role, display_name, phone)
  values (
    new.id,
    case when new.raw_user_meta_data ->> 'role' = 'seller' then 'seller' else 'customer' end,
    new.raw_user_meta_data ->> 'display_name',
    new.raw_user_meta_data ->> 'phone'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
after insert on auth.users
for each row execute procedure public.handle_new_user_profile();

-- ============================================================
-- 2. WARUNG DAN MENU CUSTOMER
-- ============================================================

create table if not exists public.warungs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete set null,
  branch_id uuid references public.branches(id) on delete set null,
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

alter table public.warungs
  add column if not exists branch_id uuid references public.branches(id) on delete set null;

create index if not exists idx_warungs_owner on public.warungs(owner_id);
create index if not exists idx_warungs_branch on public.warungs(branch_id);

create table if not exists public.menu_categories (
  id uuid primary key default gen_random_uuid(),
  warung_id uuid not null references public.warungs(id) on delete cascade,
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

create index if not exists idx_menu_items_marketplace
  on public.menu_items(warung_id, active, available, stock_quantity);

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

create index if not exists idx_discounts_active_window
  on public.discounts(menu_item_id, active, starts_at, ends_at);

-- Menghubungkan menu marketplace ke bahan inventory Seller.
create table if not exists public.menu_recipes (
  id uuid primary key default gen_random_uuid(),
  menu_item_id uuid not null references public.menu_items(id) on delete cascade,
  ingredient_id uuid not null references public.ingredients(id) on delete cascade,
  quantity_per_menu numeric not null check (quantity_per_menu > 0),
  unique (menu_item_id, ingredient_id)
);

-- ============================================================
-- 3. ORDER, PAYMENT, DAN AUDIT CUSTOMER
-- ============================================================

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text unique not null default ('ORD-' || to_char(now(), 'YYYYMMDDHH24MISSMS')),
  customer_id uuid references auth.users(id) on delete set null,
  warung_id uuid not null references public.warungs(id) on delete restrict,
  status text not null default 'PENDING_PAYMENT'
    check (status in ('PENDING_PAYMENT', 'PAID', 'PROCESSING', 'READY', 'COMPLETED', 'CANCELLED', 'EXPIRED')),
  pickup_method text not null default 'PICKUP'
    check (pickup_method in ('PICKUP', 'DELIVERY')),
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

create index if not exists idx_orders_customer_created
  on public.orders(customer_id, created_at desc);
create index if not exists idx_orders_warung_status
  on public.orders(warung_id, status, created_at desc);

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
  status text not null default 'PENDING_PAYMENT'
    check (status in ('PENDING_PAYMENT', 'PAID', 'EXPIRED', 'FAILED', 'REFUNDED')),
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

-- ============================================================
-- 4. VIEW MARKETPLACE UNTUK CUSTOMER
-- ============================================================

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
  case
    when d.id is null then null
    when d.discount_type = 'PERCENTAGE'
      then greatest(0, m.price - (m.price * d.discount_value / 100))
    else greatest(0, m.price - d.discount_value)
  end as discounted_price,
  d.ends_at as discount_ends_at,
  d.quantity_remaining as discount_quantity_remaining
from public.menu_items m
join public.warungs w
  on w.id = m.warung_id
 and w.active = true
 and w.verified = true
left join public.menu_categories c on c.id = m.category_id
left join lateral (
  select x.*
  from public.discounts x
  where x.menu_item_id = m.id
    and x.active = true
    and x.starts_at <= now()
    and x.ends_at > now()
    and x.quantity_remaining > 0
  order by x.ends_at asc
  limit 1
) d on true
where m.active = true
  and m.available = true
  and m.stock_quantity > 0;

grant select on public.marketplace_menu to anon, authenticated;

-- ============================================================
-- 5. RPC CHECKOUT CUSTOMER
-- ============================================================

create or replace function public.create_marketplace_order(
  p_warung_id uuid,
  p_customer_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_pickup_method text,
  p_notes text,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_id uuid;
  v_item jsonb;
  v_menu public.menu_items%rowtype;
  v_discount public.discounts%rowtype;
  v_unit numeric;
  v_line numeric;
  v_subtotal numeric := 0;
  v_quantity integer;
  v_customer_id uuid := auth.uid();
  v_order_status text := 'PENDING_PAYMENT';
  v_delivery_fee numeric := 0;
  v_service_fee numeric := 1000;
begin
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then
    raise exception 'Keranjang kosong';
  end if;

  if upper(p_pickup_method) not in ('PICKUP', 'DELIVERY') then
    raise exception 'Metode pengambilan tidak valid';
  end if;

  if upper(p_pickup_method) = 'DELIVERY' then
    v_delivery_fee := 7000;
  end if;

  insert into public.orders (
    customer_id,
    warung_id,
    customer_name,
    customer_phone,
    pickup_method,
    notes,
    status,
    delivery_fee
  )
  values (
    v_customer_id,
    p_warung_id,
    p_customer_name,
    p_customer_phone,
    upper(p_pickup_method),
    p_notes,
    v_order_status,
    v_delivery_fee
  )
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    select * into v_menu
    from public.menu_items
    where id = (v_item ->> 'menu_item_id')::uuid
      and warung_id = p_warung_id
      and active = true
      and available = true
    for update;

    if not found then
      raise exception 'Menu tidak tersedia';
    end if;

    v_quantity := greatest(1, (v_item ->> 'quantity')::integer);

    if v_quantity > v_menu.stock_quantity then
      raise exception 'Stok menu % tidak cukup', v_menu.name;
    end if;

    select * into v_discount
    from public.discounts
    where menu_item_id = v_menu.id
      and active = true
      and starts_at <= now()
      and ends_at > now()
      and quantity_remaining >= v_quantity
    order by ends_at
    limit 1
    for update;

    v_unit := v_menu.price;

    if found then
      if v_discount.discount_type = 'PERCENTAGE' then
        v_unit := greatest(0, v_menu.price - (v_menu.price * v_discount.discount_value / 100));
      else
        v_unit := greatest(0, v_menu.price - v_discount.discount_value);
      end if;

      update public.discounts
      set quantity_remaining = quantity_remaining - v_quantity
      where id = v_discount.id;
    end if;

    v_line := v_unit * v_quantity;
    v_subtotal := v_subtotal + v_line;

    insert into public.order_items (
      order_id,
      menu_item_id,
      item_name,
      quantity,
      unit_price,
      discount_price,
      line_total
    )
    values (
      v_order_id,
      v_menu.id,
      v_menu.name,
      v_quantity,
      v_menu.price,
      case when v_unit < v_menu.price then v_unit else null end,
      v_line
    );

    update public.menu_items
    set stock_quantity = stock_quantity - v_quantity,
        updated_at = now()
    where id = v_menu.id;
  end loop;

  update public.orders
  set subtotal = v_subtotal,
      total_amount = v_subtotal + v_service_fee + v_delivery_fee,
      updated_at = now()
  where id = v_order_id;

  insert into public.payments (order_id, amount, expires_at)
  select id, total_amount, now() + interval '30 minutes'
  from public.orders
  where id = v_order_id;

  insert into public.transaction_history (
    order_id,
    to_status,
    actor_id,
    note
  )
  values (
    v_order_id,
    'PENDING_PAYMENT',
    v_customer_id,
    'Order dibuat; menunggu verifikasi QRIS'
  );

  return (
    select jsonb_build_object(
      'order_id', id,
      'order_number', order_number,
      'status', status,
      'subtotal', subtotal,
      'delivery_fee', delivery_fee,
      'total_amount', total_amount
    )
    from public.orders
    where id = v_order_id
  );
end;
$$;

grant execute on function public.create_marketplace_order(uuid, uuid, text, text, text, text, jsonb)
to anon, authenticated;

-- ============================================================
-- 6. RPC WEBHOOK PAYMENT
-- Dipanggil hanya oleh Edge Function/service_role.
-- Browser customer tidak diberi grant untuk function ini.
-- ============================================================

create or replace function public.record_verified_payment(
  p_provider text,
  p_event_id text,
  p_provider_transaction_id text,
  p_order_number text,
  p_amount numeric,
  p_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.payments%rowtype;
  v_order public.orders%rowtype;
begin
  if exists (
    select 1
    from public.payment_events
    where provider = p_provider
      and provider_event_id = p_event_id
  ) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;

  select p.* into v_payment
  from public.payments p
  join public.orders o on o.id = p.order_id
  where o.order_number = p_order_number
    and p.amount = p_amount
  for update;

  if not found then
    raise exception 'Payment tidak ditemukan atau nominal tidak cocok';
  end if;

  insert into public.payment_events (
    provider,
    provider_event_id,
    payment_id,
    event_type,
    payload
  )
  values (
    p_provider,
    p_event_id,
    v_payment.id,
    'PAID',
    coalesce(p_payload, '{}'::jsonb)
  );

  update public.payments
  set status = 'PAID',
      provider = p_provider,
      provider_transaction_id = p_provider_transaction_id,
      paid_at = now(),
      updated_at = now()
  where id = v_payment.id;

  update public.orders
  set status = 'PAID',
      paid_at = now(),
      updated_at = now()
  where id = v_payment.order_id
    and status = 'PENDING_PAYMENT'
  returning * into v_order;

  insert into public.transaction_history (
    order_id,
    from_status,
    to_status,
    note
  )
  values (
    v_payment.order_id,
    'PENDING_PAYMENT',
    'PAID',
    'Pembayaran diverifikasi payment gateway'
  );

  return jsonb_build_object('ok', true, 'order_id', v_payment.order_id);
end;
$$;

revoke all on function public.record_verified_payment(text, text, text, text, numeric, jsonb)
from anon, authenticated;
grant execute on function public.record_verified_payment(text, text, text, text, numeric, jsonb)
to service_role;

-- ============================================================
-- 7. STORAGE FOTO MENU
-- ============================================================

insert into storage.buckets (id, name, public)
values ('menu-images', 'menu-images', true)
on conflict (id) do update set public = true;

drop policy if exists "public read menu images" on storage.objects;
create policy "public read menu images"
on storage.objects for select
to anon, authenticated
using (bucket_id = 'menu-images');

-- Upload dibuka untuk demo. Sebelum production, batasi ke seller pemilik warung.
drop policy if exists "demo upload menu images" on storage.objects;
create policy "demo upload menu images"
on storage.objects for insert
to authenticated
with check (bucket_id = 'menu-images');

-- ============================================================
-- 8. RLS CUSTOMER, SELLER, ADMIN
-- ============================================================

create or replace function public.has_role(required_role text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = required_role
  );
$$;

revoke all on function public.has_role(text) from public;
grant execute on function public.has_role(text) to anon, authenticated;

alter table public.profiles enable row level security;
alter table public.warungs enable row level security;
alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.discounts enable row level security;
alter table public.menu_recipes enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payments enable row level security;
alter table public.payment_events enable row level security;
alter table public.transaction_history enable row level security;
alter table public.reviews enable row level security;

-- Profiles
drop policy if exists "profile own read" on public.profiles;
create policy "profile own read"
on public.profiles for select
to authenticated
using (id = auth.uid() or public.has_role('admin'));

drop policy if exists "profile own update" on public.profiles;
create policy "profile own update"
on public.profiles for update
to authenticated
using (id = auth.uid() or public.has_role('admin'))
with check (id = auth.uid() or public.has_role('admin'));

-- Warung publik hanya yang aktif dan terverifikasi.
drop policy if exists "public read active verified warungs" on public.warungs;
create policy "public read active verified warungs"
on public.warungs for select
to anon, authenticated
using (active = true and verified = true);

drop policy if exists "seller own warung" on public.warungs;
create policy "seller own warung"
on public.warungs for all
to authenticated
using (owner_id = auth.uid() or public.has_role('admin'))
with check (owner_id = auth.uid() or public.has_role('admin'));

-- Kategori publik untuk marketplace.
drop policy if exists "public read menu categories" on public.menu_categories;
create policy "public read menu categories"
on public.menu_categories for select
to anon, authenticated
using (true);

drop policy if exists "seller manage menu categories" on public.menu_categories;
create policy "seller manage menu categories"
on public.menu_categories for all
to authenticated
using (
  public.has_role('admin')
  or exists (select 1 from public.warungs w where w.id = warung_id and w.owner_id = auth.uid())
)
with check (
  public.has_role('admin')
  or exists (select 1 from public.warungs w where w.id = warung_id and w.owner_id = auth.uid())
);

-- Menu publik hanya yang aktif/tersedia.
drop policy if exists "public read active menu" on public.menu_items;
create policy "public read active menu"
on public.menu_items for select
to anon, authenticated
using (active = true and available = true);

drop policy if exists "seller manage own menu" on public.menu_items;
create policy "seller manage own menu"
on public.menu_items for all
to authenticated
using (
  public.has_role('admin')
  or exists (select 1 from public.warungs w where w.id = warung_id and w.owner_id = auth.uid())
)
with check (
  public.has_role('admin')
  or exists (select 1 from public.warungs w where w.id = warung_id and w.owner_id = auth.uid())
);

-- Diskon publik hanya selama aktif dan belum expired.
drop policy if exists "public read active discounts" on public.discounts;
create policy "public read active discounts"
on public.discounts for select
to anon, authenticated
using (active = true and starts_at <= now() and ends_at > now() and quantity_remaining > 0);

drop policy if exists "seller manage own discounts" on public.discounts;
create policy "seller manage own discounts"
on public.discounts for all
to authenticated
using (
  public.has_role('admin')
  or exists (
    select 1 from public.menu_items m
    join public.warungs w on w.id = m.warung_id
    where m.id = menu_item_id and w.owner_id = auth.uid()
  )
)
with check (
  public.has_role('admin')
  or exists (
    select 1 from public.menu_items m
    join public.warungs w on w.id = m.warung_id
    where m.id = menu_item_id and w.owner_id = auth.uid()
  )
);

-- Customer hanya melihat order sendiri. Seller hanya melihat order warung sendiri.
drop policy if exists "customer read own orders" on public.orders;
create policy "customer read own orders"
on public.orders for select
to authenticated
using (customer_id = auth.uid() or public.has_role('admin'));

drop policy if exists "seller read own warung orders" on public.orders;
create policy "seller read own warung orders"
on public.orders for select
to authenticated
using (
  public.has_role('admin')
  or exists (select 1 from public.warungs w where w.id = warung_id and w.owner_id = auth.uid())
);

drop policy if exists "seller update own warung orders" on public.orders;
create policy "seller update own warung orders"
on public.orders for update
to authenticated
using (
  public.has_role('admin')
  or exists (select 1 from public.warungs w where w.id = warung_id and w.owner_id = auth.uid())
)
with check (
  public.has_role('admin')
  or exists (select 1 from public.warungs w where w.id = warung_id and w.owner_id = auth.uid())
);

-- Detail order/payment/history mengikuti hak akses order.
drop policy if exists "read related order items" on public.order_items;
create policy "read related order items"
on public.order_items for select
to authenticated
using (
  exists (
    select 1 from public.orders o
    where o.id = order_id
      and (
        o.customer_id = auth.uid()
        or public.has_role('admin')
        or exists (select 1 from public.warungs w where w.id = o.warung_id and w.owner_id = auth.uid())
      )
  )
);

drop policy if exists "read related payments" on public.payments;
create policy "read related payments"
on public.payments for select
to authenticated
using (
  exists (
    select 1 from public.orders o
    where o.id = order_id
      and (
        o.customer_id = auth.uid()
        or public.has_role('admin')
        or exists (select 1 from public.warungs w where w.id = o.warung_id and w.owner_id = auth.uid())
      )
  )
);

drop policy if exists "read related transaction history" on public.transaction_history;
create policy "read related transaction history"
on public.transaction_history for select
to authenticated
using (
  exists (
    select 1 from public.orders o
    where o.id = order_id
      and (
        o.customer_id = auth.uid()
        or public.has_role('admin')
        or exists (select 1 from public.warungs w where w.id = o.warung_id and w.owner_id = auth.uid())
      )
  )
);

drop policy if exists "seller append transaction history" on public.transaction_history;
create policy "seller append transaction history"
on public.transaction_history for insert
to authenticated
with check (
  public.has_role('admin')
  or exists (
    select 1 from public.orders o
    join public.warungs w on w.id = o.warung_id
    where o.id = order_id and w.owner_id = auth.uid()
  )
);

-- Review publik dapat dibaca; insert dibatasi ke customer yang memiliki order selesai.
drop policy if exists "public read reviews" on public.reviews;
create policy "public read reviews"
on public.reviews for select
to anon, authenticated
using (true);

drop policy if exists "customer create completed review" on public.reviews;
create policy "customer create completed review"
on public.reviews for insert
to authenticated
with check (
  customer_id = auth.uid()
  and exists (
    select 1 from public.orders o
    where o.id = order_id
      and o.customer_id = auth.uid()
      and o.status = 'COMPLETED'
  )
);

-- ============================================================
-- 9. SEED DEMO MARKETPLACE
-- ============================================================

insert into public.warungs (
  name, slug, description, address, latitude, longitude,
  opening_time, closing_time, image_url, verified, active, branch_id
)
values (
  'Warmapin Pusat',
  'warmapin-pusat',
  'Masakan rumahan hangat dengan menu favorit anak kos.',
  'Jl. Raya Dramaga No. 12, Bogor',
  -6.5587000,
  106.7352000,
  '08:00',
  '21:00',
  'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=900',
  true,
  true,
  'eb49db3d-1c88-4a82-9282-45a00bf0a02c'
)
on conflict (slug) do update set
  description = excluded.description,
  address = excluded.address,
  latitude = excluded.latitude,
  longitude = excluded.longitude,
  opening_time = excluded.opening_time,
  closing_time = excluded.closing_time,
  image_url = excluded.image_url,
  verified = true,
  active = true,
  branch_id = excluded.branch_id;

insert into public.menu_categories (warung_id, name, sort_order)
select w.id, x.name, x.sort_order
from public.warungs w
cross join (values
  ('Makanan Utama', 1),
  ('Minuman', 2),
  ('Paket Hemat', 3)
) x(name, sort_order)
where w.slug = 'warmapin-pusat'
on conflict (warung_id, name) do nothing;

insert into public.menu_items (
  warung_id, category_id, name, slug, description,
  image_url, price, stock_quantity, available, active
)
select
  w.id,
  c.id,
  x.name,
  x.slug,
  x.description,
  x.image_url,
  x.price,
  x.stock_quantity,
  true,
  true
from public.warungs w
join (values
  ('Makanan Utama', 'Nasi Goreng Kampung', 'nasi-goreng-kampung', 'Nasi goreng gurih dengan telur dan acar.', 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=600', 18000::numeric, 30),
  ('Makanan Utama', 'Ayam Geprek', 'ayam-geprek', 'Ayam crispy, sambal bawang, dan nasi hangat.', 'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?w=600', 20000::numeric, 25),
  ('Paket Hemat', 'Paket Anak Kos', 'paket-anak-kos', 'Nasi, telur, tempe, dan es teh.', 'https://images.unsplash.com/photo-1547592180-85f173990554?w=600', 15000::numeric, 20),
  ('Minuman', 'Es Teh Manis', 'es-teh-manis', 'Teh manis dingin segar.', 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=600', 5000::numeric, 50)
) x(category_name, name, slug, description, image_url, price, stock_quantity) on true
join public.menu_categories c on c.warung_id = w.id and c.name = x.category_name
where w.slug = 'warmapin-pusat'
on conflict (warung_id, slug) do update set
  category_id = excluded.category_id,
  description = excluded.description,
  image_url = excluded.image_url,
  price = excluded.price,
  active = true;

insert into public.discounts (
  menu_item_id, title, discount_type, discount_value,
  starts_at, ends_at, quantity_limit, quantity_remaining, active
)
select
  m.id,
  'Diskon Menjelang Tutup',
  'PERCENTAGE',
  25,
  now(),
  now() + interval '6 hours',
  10,
  10,
  true
from public.menu_items m
where m.slug = 'nasi-goreng-kampung'
  and not exists (
    select 1 from public.discounts d
    where d.menu_item_id = m.id
      and d.active = true
      and d.ends_at > now()
  );

-- ============================================================
-- 10. CONTOH PENETAPAN ROLE ADMIN/SELLER
-- Jalankan setelah user membuat akun dan mengetahui UUID-nya.
-- Jangan isi otomatis dari metadata browser.
-- ============================================================
-- update public.profiles set role = 'admin' where id = 'UUID_USER_ADMIN';
-- update public.profiles set role = 'seller' where id = 'UUID_USER_SELLER';
-- update public.warungs set owner_id = 'UUID_USER_SELLER' where slug = 'warmapin-pusat';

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
  v_customer_id uuid := auth.uid();
begin
  if jsonb_array_length(p_items) = 0 then raise exception 'Keranjang kosong'; end if;
  insert into public.orders(customer_id, warung_id, customer_name, customer_phone, pickup_method, notes, status)
  values (v_customer_id, p_warung_id, p_customer_name, p_customer_phone, p_pickup_method, p_notes, v_order_status)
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
  update public.orders set subtotal = v_subtotal, delivery_fee = case when upper(p_pickup_method) = 'DELIVERY' then 7000 else 0 end, total_amount = v_subtotal + 1000 + case when upper(p_pickup_method) = 'DELIVERY' then 7000 else 0 end, updated_at = now() where id = v_order_id;
  insert into public.payments(order_id, amount, expires_at) select v_order_id, total_amount, now() + interval '30 minutes' from public.orders where id = v_order_id;
  insert into public.transaction_history(order_id, to_status, actor_id, note) values (v_order_id, 'PENDING_PAYMENT', v_customer_id, 'Order dibuat; menunggu verifikasi QRIS');
  return (select jsonb_build_object('order_id', id, 'order_number', order_number, 'status', status, 'subtotal', subtotal, 'delivery_fee', delivery_fee, 'total_amount', total_amount) from public.orders where id = v_order_id);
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
join public.menu_categories c on c.warung_id=w.id and c.name=v.category
on conflict (warung_id, slug) do update set
  category_id = excluded.category_id,
  name = excluded.name,
  description = excluded.description,
  image_url = excluded.image_url,
  price = excluded.price,
  stock_quantity = excluded.stock_quantity,
  available = excluded.available,
  active = excluded.active,
  updated_at = now();

insert into public.discounts(menu_item_id, title, discount_type, discount_value, starts_at, ends_at, quantity_limit, quantity_remaining, active)
select m.id, 'Diskon Menjelang Tutup', 'PERCENTAGE', 25, now(), now() + interval '6 hours', 10, 10, true from public.menu_items m where m.slug in ('nasi-goreng-kampung','mie-goreng-jawa') on conflict do nothing;

-- Demo seed is safe to rerun: remove duplicated opening rows first in seed.sql.

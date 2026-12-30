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

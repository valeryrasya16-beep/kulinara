-- StokMate AI · seller location modes
-- Run after migration-003-marketplace.sql or migration-003-customer-admin.sql.
-- MENETAP uses a saved address/coordinate. KELILING only publishes GPS while tracking is active.

alter table public.warungs
  add column if not exists seller_type text;

alter table public.warungs
  add column if not exists location_tracking_enabled boolean not null default false;

alter table public.warungs
  add column if not exists location_updated_at timestamptz;

update public.warungs
set seller_type = 'MENETAP'
where seller_type is null;

alter table public.warungs
  alter column seller_type set default 'MENETAP',
  alter column seller_type set not null;

do $$
begin
  alter table public.warungs
    add constraint warungs_seller_type_check
    check (seller_type in ('MENETAP', 'KELILING'));
exception
  when duplicate_object then null;
end $$;

create index if not exists idx_warungs_location_tracking
  on public.warungs (seller_type, location_tracking_enabled, location_updated_at desc);

alter table public.warungs enable row level security;

drop policy if exists "public read active verified warungs" on public.warungs;
create policy "public read active verified warungs"
on public.warungs for select
to anon, authenticated
using (active = true and verified = true);

drop policy if exists "seller manage own warung location" on public.warungs;
create policy "seller manage own warung location"
on public.warungs for all
to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

create or replace view public.marketplace_menu as
select
  m.id as menu_id,
  m.warung_id,
  w.name as warung_name,
  w.slug as warung_slug,
  w.description as warung_description,
  w.address,
  case
    when w.seller_type = 'KELILING' and not w.location_tracking_enabled then null::numeric(10,7)
    else w.latitude
  end::numeric(10,7) as latitude,
  case
    when w.seller_type = 'KELILING' and not w.location_tracking_enabled then null::numeric(10,7)
    else w.longitude
  end::numeric(10,7) as longitude,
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
  d.quantity_remaining as discount_quantity_remaining,
  w.seller_type,
  w.location_tracking_enabled,
  w.location_updated_at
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

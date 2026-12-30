-- StokMate AI · migration 002
-- Jalankan jika schema.sql lama sudah pernah dijalankan.

create table if not exists public.supplier_quotes (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid unique not null references public.suppliers(id) on delete cascade,
  total_amount numeric not null check (total_amount >= 0),
  available boolean not null default true,
  eta_text text,
  note text,
  updated_at timestamptz not null default now()
);

alter table public.supplier_quotes enable row level security;
drop policy if exists "demo anon access" on public.supplier_quotes;
create policy "demo anon access" on public.supplier_quotes for all to anon using (true) with check (true);

insert into public.supplier_quotes (supplier_id, total_amount, available, eta_text, note)
select s.id, v.total_amount, true, v.eta_text, v.note
from public.suppliers s
join (values
  ('BERKAH', 1150000::numeric, 'Besok · 07:00–09:00', 'Termurah & stok lengkap'),
  ('SEGAR', 1228000::numeric, 'Hari ini · 16:00–18:00', 'Tercepat untuk bahan segar'),
  ('LANGGANAN', 1287000::numeric, 'Besok · 10:00–12:00', 'Fleksibel edit kuantitas')
) as v(code, total_amount, eta_text, note) on v.code = s.code
on conflict (supplier_id) do update set
  total_amount = excluded.total_amount,
  available = excluded.available,
  eta_text = excluded.eta_text,
  note = excluded.note,
  updated_at = now();

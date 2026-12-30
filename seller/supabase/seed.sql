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

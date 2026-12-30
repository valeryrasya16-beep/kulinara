# StokMate AI · Supabase setup

Project memakai **satu Supabase PostgreSQL** untuk Seller Dashboard, Customer Marketplace, admin, inventory, procurement, order, dan payment state. Brief awal menyebut MySQL, tetapi Supabase bukan MySQL; migrasi ini mempertahankan project Supabase yang sudah aktif.

## Untuk project yang sudah ada

Jalankan satu kali di Supabase SQL Editor:

```text
migration-003-marketplace.sql
```

Migration ini menambah:

- profiles + role customer/seller/admin
- warungs dan koordinat lokasi
- kategori dan menu
- diskon menjelang tutup dengan waktu dan kuota
- resep menu ke bahan baku
- orders dan order_items
- payments + payment_events
- transaction_history
- reviews
- marketplace view
- RPC create order dengan validasi stok/diskon di database
- RPC verified payment untuk webhook gateway
- Storage bucket `menu-images`
- seed dua warung dan menu demo

## Untuk project baru dari nol

Jalankan berurutan:

```text
setup.sql
migration-002-supplier-quotes.sql
migration-003-marketplace.sql
```

## Frontend

Isi `config.js` memakai URL dan publishable key Supabase. Jangan masukkan `service_role`/secret key ke browser.

Jalankan dari folder website:

```bash
python3 -m http.server 8080
```

Buka `http://localhost:8080/index%20(1).html`.

## Pembayaran QRIS

Belum ada gateway sandbox yang dipilih, jadi checkout membuat order dengan status `PENDING_PAYMENT`. Order tidak boleh dianggap dibayar dan seller tidak boleh memprosesnya sebelum status berubah menjadi `PAID` dari webhook gateway.

Kerangka webhook ada di:

```text
functions/qris-webhook/index.ts
```

Saat sudah memilih Midtrans/Xendit:

1. Buat akun sandbox.
2. Simpan `SUPABASE_SERVICE_ROLE_KEY` dan secret webhook sebagai Edge Function secrets.
3. Sesuaikan mapping payload provider.
4. Deploy function.
5. Daftarkan URL function sebagai webhook di gateway.
6. Uji event duplicate, nominal salah, signature salah, dan pembayaran sukses.

Jangan pernah menerima screenshot transfer atau tombol “sudah bayar” dari browser sebagai bukti pembayaran.

## Catatan demo

Policy marketplace pada migration masih membuka akses demo agar halaman publik dan checkout tanpa login dapat diuji. Sebelum production, perketat RLS berdasarkan `auth.uid()`, owner warung, customer order, dan role admin.

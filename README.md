# EspressoFlow - Coffee Shop POS & Management System

EspressoFlow adalah aplikasi management system dan Kasir (POS) modern berbasis web yang dirancang khusus untuk operasional coffee shop skala UMKM hingga menengah. Dibuat menggunakan Next.js 15, Supabase, TailwindCSS, dan Zustand.

---

## 🚀 Fitur Utama

1. **Owner Dashboard**: Analisis bisnis modern menampilkan Omzet Hari Ini, Omzet Bulanan, Keterisian Meja, Grafik Pendapatan Mingguan, dan Menu Terlaris.
2. **Point of Sale (POS)**: Layanan kasir cepat dengan pencarian barang, filter kategori, penambahan catatan item, diskon persentase, pajak 10%, integrasi meja, dan cetak struk thermal (`window.print()`).
3. **Pindai Barcode**: Input POS mendukung pemindaian barcode fisik menggunakan barcode scanner (dilengkapi dengan suara beep audio synthesizer).
4. **Kitchen Display System (KDS)**: Antrean pesanan dapur realtime menggunakan Supabase Realtime dengan indikator visual status pesanan (`Baru`, `Dimasak`, `Siap Disajikan`, `Selesai`). Dilengkapi notifikasi suara lonceng otomatis setiap kali ada pesanan baru.
5. **QR Ordering System**: Setiap meja memiliki QR khusus `/order/[table_id]` yang memungkinkan pelanggan memesan menu langsung dari meja tanpa perlu login. Pesanan langsung masuk antrean dapur.
6. **Manajemen Produk & Kategori**: CRUD menu lengkap dengan integrasi unggah gambar ke Supabase Storage (dilengkapi link fallback visual).
7. **Laporan & Ekspor**: Log biaya pengeluaran harian, bulanan, laporan Laba Rugi bersih, serta tombol ekspor data ke Excel (.xlsx) dan PDF (.pdf).
8. **User & Role Management**: Owner dapat mendaftarkan, mengedit, dan menonaktifkan akun karyawan (Kasir & Dapur) menggunakan integrasi API Server Admin.

---

## 🛠️ Tech Stack

- **Frontend**: Next.js 15 (App Router), TypeScript, TailwindCSS v4, Zustand (State Store), Lucide Icons, React Hook Form, Zod.
- **Charts**: Recharts.
- **Database & Realtime**: Supabase (PostgreSQL, Row-Level Security, Realtime Replication, Storage).
- **Ekspor**: jsPDF, jspdf-autotable, SheetJS (XLSX).

---

## ⚙️ Persiapan & Instalasi Lokal

### 1. Kloning & Install Dependensi
Buka terminal pada direktori proyek dan jalankan:
```bash
npm install
```

### 2. Konfigurasi Environment Variables
Buat file baru `.env.local` pada direktori root proyek dan isi dengan kredensial Supabase Anda:
```env
NEXT_PUBLIC_SUPABASE_URL=https://id-proyek-anda.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=anon-key-publik-anda
SUPABASE_SERVICE_ROLE_KEY=service-role-key-rahasia-anda
```
> **Catatan**: `SUPABASE_SERVICE_ROLE_KEY` hanya diakses pada server-side API untuk mendaftarkan akun karyawan baru. Jangan pernah membocorkannya ke client-side.

### 3. Setup Database Supabase
Salin seluruh kode SQL dari file [supabase/schema.sql](file:///d:/project-jhon-real/supabase/schema.sql) dan jalankan di **SQL Editor** pada Dashboard Supabase Anda.

Script SQL ini akan otomatis membuat:
- Tabel data (`profiles`, `categories`, `products`, `tables`, `orders`, `order_items`, `expenses`).
- Kebijakan Row-Level Security (RLS) untuk perlindungan data.
- Trigger Postgres untuk sinkronisasi otomatis akun pendaftaran Auth ke tabel `profiles`.
- Reaktivitas Realtime untuk antrean KDS dapur.
- Data awal (seed data) kategori menu dan daftar meja.

### 4. Jalankan Server Lokal
```bash
npm run dev
```
Buka browser di [http://localhost:3000](http://localhost:3000).

---

## 🔑 Akun & Kredensial Demo

Setelah Anda melakukan pendaftaran akun (Signup) pertama di Supabase Auth atau mendaftarkan user melalui User Management, profil akan memiliki salah satu peran berikut:
1. **Owner**: Akses ke seluruh sistem (Dashboard, POS, Dapur, Manajemen Produk, Laporan Keuangan, User Management).
2. **Cashier**: Akses POS, Checkout, Cetak Struk, dan KDS Dapur.
3. **Kitchen**: Hanya memiliki akses ke KDS Dapur (Order Queue) untuk mengubah status masakan.

---

## ☁️ Panduan Deploy ke Vercel

1. Buat repositori baru di GitHub/GitLab dan push kode Anda.
2. Hubungkan akun Vercel Anda ke repositori tersebut.
3. Pada halaman **Environment Variables** di Vercel, tambahkan ketiga kunci berikut:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
4. Klik **Deploy**. Proyek Anda siap digunakan di lingkungan produksi!

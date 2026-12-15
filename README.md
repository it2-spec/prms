# VELTO — Procurement & Receiving Management System

Aplikasi web terintegrasi untuk mengelola siklus **Purchase Request (PR) → Purchase Order (PO) → Supplier Delivery → Warehouse Receiving (QR Code) → Stock Control** dengan autentikasi JWT serta dukungan **2FA (Authenticator TOTP)**.

Dokumen ini berisi panduan lengkap untuk meng-clone repository dan menjalankan aplikasi di PC lain dari awal hingga siap digunakan.

---

## 1. Prasyarat (Prerequisites)

Pastikan software berikut sudah terpasang di PC target:

- **Git** (`git --version`)
- **Node.js v20+** dan **npm** (`node -v` / `npm -v`)
- **PostgreSQL 14+** (lokal di PC atau database cloud seperti Supabase)

---

## 2. Clone Repository

Buka terminal (PowerShell, Command Prompt, atau Terminal macOS/Linux) lalu jalankan:

```bash
git clone -b develop https://github.com/it2-spec/prms.git
cd prms
```

---

## 3. Install Dependencies

```bash
npm install
```

> Script `postinstall` di `package.json` otomatis menjalankan `prisma generate`, namun jika perlu bisa dijalankan ulang secara manual nanti.

---

## 4. Konfigurasi Environment Variables (`.env`)

Salin file `.env.example` menjadi `.env`:

**Windows (PowerShell):**
```powershell
Copy-Item .env.example .env
```

**macOS / Linux / Git Bash:**
```bash
cp .env.example .env
```

Buka file `.env` dan sesuaikan nilainya, terutama koneksi database PostgreSQL lokal (atau Supabase) dan `AUTH_SECRET`:

```env
# PostgreSQL Lokal (sesuaikan user, password, port, dan nama database)
DATABASE_URL="postgresql://postgres:password_anda@localhost:5432/prms_dev"
DIRECT_URL="postgresql://postgres:password_anda@localhost:5432/prms_dev"

# Secret acak untuk enkripsi session JWT & MFA TOTP (wajib diganti di produksi)
AUTH_SECRET="ganti-dengan-string-acak-minimal-32-karakter"

# Base URL aplikasi
NEXT_PUBLIC_BASE_URL="http://localhost:3000"

# Opsional: Web Push Notification (VAPID)
NEXT_PUBLIC_VAPID_PUBLIC_KEY=""
VAPID_PRIVATE_KEY=""
VAPID_SUBJECT="mailto:admin@velto.local"

# Opsional: API Key integrasi eksternal
PRMS_EXTERNAL_API_KEY=""
```

---

## 5. Setup Database PostgreSQL & Prisma

1. **Buat database kosong** terlebih dahulu di PostgreSQL (misal bernama `prms_dev`):
   ```sql
   CREATE DATABASE prms_dev;
   ```
2. **Push skema tabel ke database & generate Prisma Client**:
   ```bash
   npm run db:push
   npx prisma generate
   ```
3. **(Opsional) Isi data awal (seed)** — membuat role, sample item, supplier, warehouse, dan akun default:
   ```bash
   npm run db:seed
   ```
   Akun bawaan hasil seed (password seluruhnya `admin123`):
   - `purchasing` (Purchasing)
   - `warehouse` / `warehouse2` (Warehouse)
   - `supplier` / `supplier2` (Supplier)

---

## 6. Menjalankan Aplikasi

### Opsi A — Mode Development HTTP (Paling Praktis untuk Lokal)

Gunakan perintah ini jika belum menyiapkan sertifikat SSL lokal:

```bash
npm run dev:http
```

Buka browser dan akses: **`http://localhost:3000`**

### Opsi B — Mode Development HTTPS (Disarankan jika Mengetes Kamera Scanner QR di HP/LAN)

`npm run dev` membutuhkan sertifikat SSL di folder `./certificates/`:
- `./certificates/localhost.pem`
- `./certificates/localhost-key.pem`

Jika sertifikat sudah tersedia (misalnya dibuat dengan `mkcert`), jalankan:

```bash
npm run dev
```

Akses melalui `https://localhost:3000` (atau IP LAN sesuai `allowedDevOrigins` di `next.config.ts`).

### Opsi C — Mode Production Build (Untuk Server / Staging)

```bash
npm run build
npm run start
```

---

## 7. Daftar Script Penting (`package.json`)

| Perintah | Fungsi |
| --- | --- |
| `npm run dev:http` | Menjalankan server development HTTP di port `3000` |
| `npm run dev` | Menjalankan server development HTTPS (butuh `./certificates/*.pem`) |
| `npm run build` | Generate Prisma Client dan build production Next.js |
| `npm run start` | Menjalankan hasil production build |
| `npm run db:push` | Sinkronisasi `prisma/schema.prisma` ke database PostgreSQL |
| `npm run db:seed` | Mengisi role, master data sampel, dan user awal |
| `npx tsc --noEmit` | Cek error TypeScript tanpa membuat build |

---

## 8. Troubleshooting Umum

1. **`npm run dev` gagal karena file di `./certificates/` tidak ditemukan**
   - Jalankan `npm run dev:http` saja, atau buat sertifikat lokal menggunakan `mkcert` ke folder `certificates/localhost.pem` dan `certificates/localhost-key.pem`.
2. **Error `Cannot find module '@/generated/prisma'` atau tipe Prisma belum terbaca**
   - Jalankan `npx prisma generate`.
3. **Kode Authenticator 2FA selalu dianggap salah**
   - Pastikan jam sistem pada PC / server dan HP Anda tersinkronisasi otomatis (NTP), karena TOTP menggunakan jendela waktu 30 detik.
4. **Tampilan terlihat tidak berubah setelah `git pull` atau rebuild**
   - Lakukan hard refresh browser (`Ctrl + Shift + R`) atau bersihkan cache/Service Worker di DevTools (`Application -> Storage -> Clear site data`).

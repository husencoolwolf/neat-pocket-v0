# 💰 Finance App — Blueprint & Spesifikasi Lengkap

> Dokumen ini adalah panduan pengembangan lengkap untuk AntiGravity.
> Baca seluruh dokumen sebelum mulai menulis kode apapun.

---

## 1. Overview Aplikasi

Aplikasi pencatatan keuangan personal dengan fitur tabungan berbasis "pocket", integrasi WhatsApp Bot untuk input cepat, dan AI (Gemini) untuk membaca foto struk/receipt.

**Target user:** Satu user per akun, data private per-user. Setiap user bisa register dan login sendiri.

---

## 2. Tech Stack

| Layer | Teknologi |
|---|---|
| Frontend | SvelteKit + TailwindCSS |
| Backend | Hono.js (Node.js) |
| Database | MongoDB Atlas (Free Tier) |
| WhatsApp Bot | @whiskeysockets/baileys (library, bukan Docker) |
| AI Receipt | Google Gemini API (gemini-1.5-flash, free tier) |
| Harga Aset | yahoo-finance2 (npm) — untuk saham & crypto |
| Harga Emas IDR | Logam Mulia API (REST, gratis) — untuk emas Indonesia |
| Deployment | Self-host (satu server, semua service jalan bersamaan) |
| Process Manager | PM2 *(menjaga server & web tetap jalan di background, auto-restart jika crash, dan otomatis hidup lagi setelah server reboot)* |
| Reverse Proxy | Nginx |

### Monorepo Structure

```
finance-app/
├── apps/
│   ├── web/                  ← SvelteKit frontend
│   │   ├── src/
│   │   │   ├── routes/
│   │   │   ├── lib/
│   │   │   │   ├── components/
│   │   │   │   ├── stores/
│   │   │   │   └── api.ts     ← fetch wrapper ke backend
│   │   │   └── app.html
│   │   ├── package.json
│   │   └── svelte.config.js
│   │
│   └── server/               ← Hono.js API + WA Bot
│       ├── src/
│       │   ├── index.ts       ← entry point
│       │   ├── routes/        ← API routes
│       │   ├── models/        ← Mongoose models
│       │   ├── services/      ← business logic
│       │   ├── whatsapp/      ← Baileys bot handler
│       │   └── lib/           ← utils, gemini, yahoo-finance
│       └── package.json
│
├── package.json               ← pnpm workspace root
└── pnpm-workspace.yaml
```

---

## 3. Database Schema (MongoDB / Mongoose)

### 3.1 Collection: `users`

```typescript
{
  _id: ObjectId,
  name: string,
  email: string,
  passwordHash: string,           // bcrypt
  phone: string | null,           // nomor WA, opsional (untuk bot)
  waVerified: boolean,            // apakah nomor WA sudah diverifikasi
  createdAt: Date,
  updatedAt: Date
}
```

### 3.2 Collection: `transactions`

```typescript
{
  _id: ObjectId,
  userId: ObjectId,               // ref: users
  type: 'income' | 'expense' | 'saving',
  amount: number,                 // dalam IDR
  category: string,               // e.g. "Makan", "Transport", "Gaji"
  note: string,
  date: Date,
  source: 'web' | 'whatsapp' | 'receipt',
  receiptImageUrl: string | null, // URL gambar struk jika ada
  pocketId: ObjectId | null,      // ref: pockets — hanya diisi jika type === 'saving'
  createdAt: Date
}
```

### 3.3 Collection: `pockets`

```typescript
{
  _id: ObjectId,
  userId: ObjectId,               // ref: users
  name: string,                   // e.g. "Liburan Bali", "Dana Nikah", "Self Reward"
  description: string | null,
  icon: string | null,            // emoji atau icon name
  color: string | null,           // hex color untuk UI
  kind: 'cash' | 'gold' | 'stock' | 'crypto',
  targetAmount: number | null,    // target saldo (opsional)
  currentBalance: number,         // total saldo saat ini (di-update setiap ada transaksi)

  // Khusus kind: gold / stock / crypto
  assetTicker: string | null,     // e.g. "GC=F", "BBCA.JK", "BTC-USD"
  totalUnits: number | null,      // total unit aset yang dimiliki (gram emas, lot saham, dll)
  lastPricePerUnit: number | null,// harga terakhir per unit (di-update oleh cron)
  lastPriceUpdatedAt: Date | null,

  createdAt: Date,
  updatedAt: Date
}
```

### 3.4 Collection: `pocket_entries`

Setiap kali user menabung ke pocket, entry ini dibuat (terpisah dari transactions untuk tracking detail aset).

```typescript
{
  _id: ObjectId,
  pocketId: ObjectId,             // ref: pockets
  userId: ObjectId,
  transactionId: ObjectId,        // ref: transactions
  amountIdr: number,              // jumlah uang yang ditabung
  units: number | null,           // unit aset yang dibeli (gram, lot, dll) — null jika cash
  pricePerUnitAtTime: number | null, // harga per unit saat transaksi
  note: string | null,
  date: Date
}
```

### 3.5 Collection: `wa_sessions`

Menyimpan state pending konfirmasi dari WhatsApp (receipt atau transaksi yang belum dikonfirmasi).

```typescript
{
  _id: ObjectId,
  userId: ObjectId,
  phone: string,
  state: 'pending_confirm' | 'pending_pocket_select',
  pendingData: object,            // data transaksi hasil parse Gemini / text
  expiresAt: Date,                // TTL 10 menit
  createdAt: Date
}
```

---

## 4. API Routes (Hono.js)

Semua route diawali `/api`. Auth menggunakan JWT (Bearer token).

### Auth

```
POST   /api/auth/register         Body: { name, email, password }
POST   /api/auth/login            Body: { email, password }
POST   /api/auth/refresh          Body: { refreshToken }
POST   /api/auth/link-whatsapp    Body: { phone } → kirim OTP ke WA
POST   /api/auth/verify-whatsapp  Body: { phone, otp }
```

### Transactions

```
GET    /api/transactions          Query: { page, limit, type, category, startDate, endDate }
POST   /api/transactions          Body: { type, amount, category, note, date, pocketId? }
GET    /api/transactions/:id
PUT    /api/transactions/:id
DELETE /api/transactions/:id
GET    /api/transactions/summary  Query: { month, year } → ringkasan income/expense/saving
```

### Pockets (Tabungan)

```
GET    /api/pockets               → list semua pocket milik user
POST   /api/pockets               Body: { name, description, icon, color, kind, targetAmount, assetTicker? }
GET    /api/pockets/:id           → detail pocket + entries
PUT    /api/pockets/:id
DELETE /api/pockets/:id
GET    /api/pockets/:id/entries   → history topup pocket ini
POST   /api/pockets/:id/topup     Body: { amountIdr, units?, note, date }
GET    /api/pockets/summary       → total semua pocket, nilai aset realtime
```

### Receipt (AI Parsing)

```
POST   /api/receipt/parse         Body: FormData { image: File } → return extracted data (belum disimpan)
POST   /api/receipt/confirm       Body: { extractedData, pocketId? } → simpan ke DB
```

### Asset Prices

```
GET    /api/assets/price/:ticker  → ambil harga realtime dari Yahoo Finance
GET    /api/assets/search         Query: { q } → search ticker
```

---

## 5. Fitur WhatsApp Bot

### Setup

- Menggunakan `@whiskeysockets/baileys`
- Sesi WA disimpan di folder lokal (`./wa-session/`)
- Bot hanya merespons pesan dari nomor yang sudah terdaftar dan diverifikasi di akun

### Format Perintah WA

```
# Catat pengeluaran
catat 50000 makan siang
catat 150000 bensin
catat 200000 belanja #kebutuhan

# Catat pemasukan
masuk 5000000 gaji
masuk 200000 transfer dari adik

# Catat tabungan ke pocket
tabung 500000 liburan        ← bot akan tanya pilih pocket jika ada beberapa
tabung 500000 #liburan-bali  ← langsung ke pocket bernama "liburan bali"

# Kirim foto struk
[kirim foto] → bot auto-detect gambar, proses Gemini, kirim hasil untuk dikonfirmasi

# Cek saldo & info
.saldo          → total balance keseluruhan
.pocket         → list semua pocket + saldo masing-masing
.bulan          → ringkasan bulan ini
.minggu         → ringkasan 7 hari terakhir
.help           → list semua perintah
```

### Flow Konfirmasi Receipt via WA

```
User kirim foto
  → Server terima gambar
  → Kirim ke Gemini API untuk ekstrak data
  → Bot balas: "Saya baca struk ini:
                🏪 Alfamart - 12 Jun 2025
                💰 Total: Rp 87.500
                📂 Kategori: Belanja
                
                Ketik SIMPAN untuk menyimpan, atau BATAL untuk membatalkan."
  → User reply "SIMPAN"
  → Data tersimpan ke transactions
  → Bot konfirmasi: "✅ Tersimpan! Pengeluaran Rp 87.500 di Alfamart."
```

### Flow Konfirmasi Tabungan Tanpa Pocket Spesifik

```
User: "tabung 500000"
  → Bot: "Mau nabung ke pocket mana?
          1. 🏖️ Liburan Bali (Rp 2.300.000)
          2. 💍 Dana Nikah (Rp 15.000.000)
          3. 🎁 Self Reward (Rp 450.000)
          4. 🚨 Dana Darurat (Rp 8.000.000)
          Balas dengan nomor pilihan."
  → User: "2"
  → Bot: "✅ Rp 500.000 berhasil ditabung ke Dana Nikah!"
```

---

## 6. Fitur AI Receipt (Gemini)

### Model
Gunakan `gemini-1.5-flash` (tersedia di free tier Google AI Studio).

### Prompt Template untuk Parsing Receipt

```
Kamu adalah asisten pencatatan keuangan. Analisis gambar struk/receipt/bukti transfer ini dan ekstrak informasi berikut dalam format JSON.

Kembalikan HANYA JSON tanpa penjelasan tambahan:
{
  "merchant": "nama toko/merchant (string)",
  "amount": angka_total_dalam_rupiah (number, tanpa titik/koma),
  "date": "YYYY-MM-DD",
  "category": "kategori yang paling sesuai dari: Makan, Belanja, Transport, Kesehatan, Hiburan, Tagihan, Transfer, Lainnya",
  "items": ["item1", "item2"] // opsional, jika terlihat di struk
  "confidence": 0.0-1.0 // seberapa yakin kamu dengan hasil ekstraksi
}

Jika gambar bukan struk/receipt/bukti transfer, kembalikan: { "error": "bukan struk" }
```

### Error Handling
- Jika `confidence < 0.7`, tambahkan flag `needsReview: true` di response
- Jika Gemini gagal atau timeout, kembalikan error yang jelas ke user/bot
- Simpan URL gambar asli di field `receiptImageUrl` pada transaksi (upload ke local storage atau Cloudinary free tier)

---

## 7. Harga Aset Realtime

Dua sumber data digunakan tergantung jenis aset:

### 7.1 Harga Emas — Logam Mulia API

Sumber: `https://logam-mulia-api.iamutaki.workers.dev` (gratis, tanpa API key)

API ini melakukan scraping dari berbagai sumber emas Indonesia seperti Antam, Pegadaian, Galeri24, Treasury, dan lainnya.

**Endpoint yang dipakai:**
```
GET https://logam-mulia-api.iamutaki.workers.dev/api/prices/antam
GET https://logam-mulia-api.iamutaki.workers.dev/api/prices/pegadaian
GET https://logam-mulia-api.iamutaki.workers.dev/api/prices/galeri24
```

**Format response:**
```json
{
  "success": true,
  "data": [
    {
      "source": "antam",
      "material": "gold",
      "materialType": "Antam",
      "weight": 1,
      "weightUnit": "gr",
      "sellPrice": 1950000,
      "buybackPrice": 1880000,
      "currency": "IDR",
      "recordedDate": "2026-06-11"
    }
  ]
}
```

**Cara pakai di aplikasi:**
- Pocket dengan `kind: 'gold'` akan fetch harga dari endpoint ini
- Field `assetTicker` pada pocket diisi nama source, contoh: `"antam"`, `"pegadaian"`
- `lastPricePerUnit` diisi dari `data[0].sellPrice` (per gram)
- `currentBalance = totalUnits (gram) × lastPricePerUnit`

### 7.2 Harga Saham & Crypto — yahoo-finance2

Library: `yahoo-finance2` (npm, tanpa API key)

| Aset | Contoh Ticker |
|---|---|
| Saham IDX | `BBCA.JK`, `TLKM.JK`, `ANTM.JK` |
| Crypto | `BTC-USD`, `ETH-USD` |
| Saham US | `AAPL`, `MSFT` |

### 7.3 Cron Job Update Harga

- Jalankan setiap hari jam 08:00 WIB
- Update `lastPricePerUnit` dan `lastPriceUpdatedAt` untuk semua pocket dengan kind `gold`, `stock`, atau `crypto`
- Recalculate `currentBalance` berdasarkan `totalUnits × lastPricePerUnit`
- Gunakan `node-cron`

```typescript
cron.schedule('0 8 * * *', async () => {
  // Pocket emas → fetch dari logam-mulia-api
  await updateGoldPrices();
  // Pocket saham/crypto → fetch dari yahoo-finance2
  await updateStockCryptoPrices();
}, { timezone: 'Asia/Jakarta' });
```

> **Catatan:** Logam Mulia API sudah punya cache harian internal, jadi aman di-hit berkali-kali tanpa khawatir rate limit.

---

## 8. Authentication

### Metode
JWT (Access Token + Refresh Token)

| Token | Durasi |
|---|---|
| Access Token | 15 menit |
| Refresh Token | 30 hari |

### Flow Register
1. User isi form (name, email, password)
2. Password di-hash dengan `bcrypt` (salt rounds: 12)
3. Simpan ke DB, return access + refresh token

### Flow Login
1. Cek email + password
2. Return access + refresh token

### Flow Link WhatsApp (Opsional)
1. User input nomor WA di settings
2. Server generate OTP 6 digit, kirim via Baileys ke nomor tersebut
3. User masukkan OTP di web
4. Jika valid, set `waVerified: true`, simpan nomor

### Middleware Auth (Hono)
Semua route `/api/*` kecuali `/api/auth/*` wajib ada header:
```
Authorization: Bearer <access_token>
```

---

## 9. Frontend Pages (SvelteKit)

### Routes

```
/                     → redirect ke /dashboard jika login, /login jika tidak
/login                → halaman login
/register             → halaman register
/dashboard            → overview: balance, grafik, transaksi terbaru
/transactions         → list transaksi + filter + tambah manual
/transactions/new     → form tambah transaksi
/pockets              → list semua pocket + nilai total
/pockets/new          → form buat pocket baru
/pockets/[id]         → detail pocket: chart progress, history entry
/receipt              → upload foto struk (web)
/settings             → profil, link WA, ganti password
```

### Komponen Utama

- `BalanceCard` — total saldo keseluruhan
- `PocketCard` — card per pocket dengan progress bar ke target
- `TransactionList` — list transaksi dengan filter
- `AssetValueBadge` — badge harga aset realtime
- `ReceiptUploader` — drag & drop upload foto struk
- `MonthlyChart` — bar chart income vs expense per bulan
- `PocketBreakdown` — pie chart distribusi pocket

---

## 10. Environment Variables

### Server (`apps/server/.env`)

```env
PORT=3001
NODE_ENV=production

# Database
MONGODB_URI=mongodb+srv://user:pass@cluster.mongodb.net/financeapp

# JWT
JWT_SECRET=your-super-secret-key-here
JWT_REFRESH_SECRET=your-refresh-secret-key-here

# Gemini AI
GEMINI_API_KEY=your-gemini-api-key

# WhatsApp
WA_SESSION_PATH=./wa-session

# File Upload (pilih salah satu)
UPLOAD_STORAGE=local          # 'local' atau 'cloudinary'
UPLOAD_LOCAL_PATH=./uploads
CLOUDINARY_CLOUD_NAME=        # jika pakai cloudinary
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
```

### Web (`apps/web/.env`)

```env
PUBLIC_API_URL=http://localhost:3001        # dev
# PUBLIC_API_URL=https://finance-api.domain.com  # production
```

---

## 11. Deployment (Self-Host + Cloudflare)

### Arsitektur

```
User Browser
    ↓ HTTPS
Cloudflare (SSL termination + CDN + DDoS protection)
    ↓ HTTP (Cloudflare → VPS, traffic internal)
Nginx di VPS (reverse proxy)
    ↓
┌─────────────────────────────┐
│  port 3000 → SvelteKit      │
│  port 3001 → Hono.js API    │
└─────────────────────────────┘
```

### Prasyarat Server
- Ubuntu 22.04+
- Node.js 20+
- pnpm
- PM2 (`npm install -g pm2`)
- Nginx

### Step 1 — Cloudflare DNS Setup

Di dashboard Cloudflare, tambahkan dua A record yang mengarah ke IP VPS kamu:

| Type | Name | Content | Proxy |
|---|---|---|---|
| A | `finance` | `<IP_VPS>` | ✅ Proxied (orange cloud) |
| A | `finance-api` | `<IP_VPS>` | ✅ Proxied (orange cloud) |

Hasilnya:
- `finance.domain.com` → frontend SvelteKit
- `finance-api.domain.com` → backend Hono.js

> Pastikan status **Proxied (orange cloud)**, bukan DNS only. Ini yang mengaktifkan SSL dan proteksi Cloudflare.

### Step 2 — Cloudflare SSL Setting

Di dashboard Cloudflare → **SSL/TLS** → set mode ke **"Full"** (bukan Full Strict).

- HTTPS otomatis aktif untuk kedua subdomain
- Tidak perlu setup Certbot sama sekali

### Step 3 — PM2 Config (`ecosystem.config.js`)

```javascript
module.exports = {
  apps: [
    {
      name: 'finance-server',
      cwd: './apps/server',
      script: 'dist/index.js',
      env_production: {
        NODE_ENV: 'production',
        PORT: 3001
      }
    },
    {
      name: 'finance-web',
      cwd: './apps/web',
      script: 'build/index.js',  // SvelteKit node adapter
      env_production: {
        NODE_ENV: 'production',
        PORT: 3000
      }
    }
  ]
}
```

### Step 4 — Nginx Config

Nginx di sini tugasnya hanya **reverse proxy lokal** — meneruskan traffic dari port 80 ke aplikasi yang berjalan. SSL sudah ditangani Cloudflare.

```nginx
# Frontend — finance.domain.com
server {
    listen 80;
    server_name finance.domain.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}

# Backend API — finance-api.domain.com
server {
    listen 80;
    server_name finance-api.domain.com;

    # Untuk upload foto receipt
    client_max_body_size 10M;

    location / {
        proxy_pass http://localhost:3001;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

### Step 5 — Jalankan

```bash
# Build semua
pnpm run build

# Start dengan PM2
pm2 start ecosystem.config.js --env production

# Aktifkan PM2 saat server boot
pm2 startup
pm2 save

# Reload Nginx
sudo nginx -t && sudo systemctl reload nginx
```

### Update Aplikasi (Deploy Ulang)

```bash
git pull
pnpm install
pnpm run build
pm2 reload all
```

---

## 12. Urutan Development (Phase)

### Phase 1 — Foundation
- [ ] Setup monorepo (pnpm workspace)
- [ ] Setup MongoDB Atlas + koneksi Mongoose
- [ ] Buat semua Mongoose models (users, transactions, pockets, pocket_entries, wa_sessions)
- [ ] Hono.js server + middleware auth (JWT)
- [ ] API: register, login, refresh token
- [ ] SvelteKit setup + TailwindCSS
- [ ] Halaman login & register

### Phase 2 — Core Finance
- [ ] API CRUD transactions
- [ ] API summary (ringkasan per bulan)
- [ ] Frontend: dashboard, list transaksi, form tambah transaksi
- [ ] Halaman pockets (CRUD pocket)

### Phase 3 — Pocket & Aset
- [ ] API CRUD pockets + topup endpoint
- [ ] Integrasi yahoo-finance2
- [ ] Cron job update harga aset harian
- [ ] Frontend: halaman detail pocket, progress bar, chart
- [ ] PocketCard dengan harga aset realtime

### Phase 4 — WhatsApp Bot
- [ ] Setup Baileys, simpan sesi lokal
- [ ] Link nomor WA via OTP dari web
- [ ] Parser perintah teks (catat, masuk, tabung, .saldo, dll)
- [ ] Flow konfirmasi tabungan (pilih pocket via angka)
- [ ] Flow receipt via WA (kirim gambar → Gemini → konfirmasi → simpan)

### Phase 5 — AI Receipt Web
- [ ] Endpoint `/api/receipt/parse` (Gemini)
- [ ] Komponen ReceiptUploader di SvelteKit
- [ ] Review & konfirmasi hasil parse di web UI
- [ ] Simpan gambar struk (local atau Cloudinary)

### Phase 6 — Polish
- [ ] Grafik bulanan (Chart.js atau Recharts via CDN)
- [ ] Export laporan (CSV sederhana cukup)
- [ ] Notifikasi WA otomatis: rekap mingguan setiap Senin 08:00
- [ ] Dark mode (opsional)
- [ ] PWA support untuk mobile (opsional)

---

## 13. Catatan Penting untuk Developer

1. **Baileys session** harus persistent di disk. Jangan hapus folder `./wa-session/` saat redeploy. Gunakan volume mount atau pastikan folder tidak ter-overwrite.

2. **MongoDB Atlas free tier** limit 512MB. Untuk receipt, simpan gambar di filesystem lokal atau Cloudinary, jangan di MongoDB.

3. **Gemini free tier** limit 15 RPM (request per minute) dan 1500 RPD (per hari) untuk `gemini-1.5-flash`. Cukup untuk personal use.

4. **Logam Mulia API** (`logam-mulia-api.iamutaki.workers.dev`) adalah public API gratis tanpa API key. Data bersumber dari Antam, Pegadaian, Galeri24, dll. API ini punya cache harian, jadi aman di-hit berkali-kali. Gunakan field `sellPrice` untuk valuasi aset emas user.

5. **WA session** bisa expire jika nomor logout dari WA atau terlalu lama tidak aktif. Sediakan endpoint admin untuk re-scan QR code.

6. **Security**: Pastikan folder `./uploads/` dan `./wa-session/` tidak bisa diakses publik via Nginx. Tambahkan rule `deny all` untuk path tersebut.

7. **pocketId null** di transactions berarti transaksi biasa (income/expense). Hanya transaksi `type: 'saving'` yang boleh punya `pocketId`.

---

## 14. Dependencies Lengkap

### `apps/server/package.json`

```json
{
  "dependencies": {
    "hono": "^4.x",
    "@hono/node-server": "^1.x",
    "mongoose": "^8.x",
    "bcrypt": "^5.x",
    "jsonwebtoken": "^9.x",
    "@whiskeysockets/baileys": "latest",
    "@google/generative-ai": "^0.x",
    "yahoo-finance2": "^2.x",
    "node-cron": "^3.x",
    "multer": "^1.x",
    "dotenv": "^16.x"
  },
  "devDependencies": {
    "typescript": "^5.x",
    "@types/node": "^20.x",
    "@types/bcrypt": "^5.x",
    "@types/jsonwebtoken": "^9.x",
    "tsx": "^4.x"
  }
}
```

### `apps/web/package.json`

```json
{
  "dependencies": {
    "@sveltejs/kit": "^2.x",
    "svelte": "^4.x",
    "tailwindcss": "^3.x",
    "chart.js": "^4.x",
    "svelte-sonner": "^0.x",
    "lucide-svelte": "^0.x"
  }
}
```

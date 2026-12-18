# Flaekis SIA — Sistem Akuntansi Maid Caffe (Flakies Kediri)

Aplikasi web lokal: kasir maid cafe, penggajian karyawan, dan buku besar/laporan.
Backend **Bun** (`bun:sqlite`, HTTP bawaan) + frontend **Svelte 5 + Vite**.
Dokumentasi desain (palette, tombol, layout) dan alur lengkap semua modul ada di
**[`DOKUMENTASI_SISTEM.md`](./DOKUMENTASI_SISTEM.md)** — baca itu dulu sebelum mengutak-atik UI.

## Cakupan (BAB V)

| Siklus | Status |
|---|---|
| B. Pendapatan | ✅ Kasir: menu, meja privasi, maid, pesanan, pembayaran |
| C. Pengeluaran | ❌ Tidak diimplementasikan |
| D. Produksi | ❌ Tidak diimplementasikan (di luar cakupan kafe jasa) |
| E. Penggajian / SDM | ✅ Karyawan, perubahan data, kehadiran, hitung gaji, jurnal, pengendalian |
| F. Buku Besar & Pelaporan | ✅ Jurnal umum, buku besar, neraca saldo |

## Fitur

**Pendapatan (kasir).** Master menu (+foto), meja privasi, maid, dan layanan privat.
Menambah maid otomatis membuat satu meja privat (2 kursi) bernama "Meja <nomor> · <nama maid>";
keduanya dibuat dalam satu transaksi.
Pesanan reguler mengalir `MENUNGGU → DIBAYAR`. Layanan maid privat **dibayar di awal**:
`DITUGASKAN → DIBAYAR → DILAYANI → SELESAI` (`DIBATALKAN` hanya sebelum dibayar).
Pembayaran oleh kasir/admin menerbitkan nomor faktur/kwitansi dan memposting jurnal
pendapatan sebelum maid melayani; konfirmasi maid masuk baru bisa setelah pesanan
lunas. Pemisahan tugas: kasir membuat pesanan dan membayar, maid mengonfirmasi
kehadiran dan menyelesaikan layanan.

**Penggajian.** Data induk karyawan; perubahan hanya lewat permintaan yang
diputuskan manajer SDM (status nonaktif wajib tanggal keluar). Periode gaji
`DRAFT → APPROVED → PAID`: input kehadiran/lembur, hitung gaji (prorata, lembur
1,5×/2×, THR prorata, BPJS, PPh 21 TER/Pasal 17 + YTD), hasil basi ditandai,
perhitungan ulang membuat versi baru. Sebelum bayar: verifikasi penerima dan
rekonsiliasi gaji–akuntansi–bank. Approve memposting jurnal akrual, bayar
memposting jurnal pembayaran. Dokumen per periode dapat diunggah (terkunci
setelah `PAID`) dan daftar gaji dapat diexport ke Excel.

**Buku besar.** 9 akun seed (kas, pendapatan menu/maid, utang gaji/BPJS/PPh 21/
potongan, beban gaji), periode akuntansi, dan jurnal debit–kredit seimbang dari
semua siklus. Laporan: jurnal umum, buku besar per akun, neraca saldo.
Seluruh aktivitas tercatat di audit trail.

## Arsitektur

```
Peramban ──HTTP──> server Bun (server/app.ts)
                       ├── API auth, revenue, payroll, reports, company/accounts/periods
                       ├── bun:sqlite (database/flaekis.sqlite)
                       └── aset SPA (internal/web/dist)
```

Server hanya bind `127.0.0.1`; port dari `.env` (`PORT`, kosong = bebas).

## Menjalankan

Prasyarat: **Bun** 1.4+. Selesai — tidak perlu Node, XAMPP, atau database terpisah.

```bash
bun install
bun run dev     # backend (bun --watch) + Vite HMR; buka alamat yang dicetak terminal
bun run build   # build frontend ke internal/web/dist
bun start       # produksi: server + buka peramban (tambah -no-browser untuk tanpa buka)
```

## Testing & skrip

```bash
bun run test         # 91 test server + 18 test UI
bun run typecheck    # tsc --noEmit
bun run build
```

| Skrip | Fungsi |
|---|---|
| `dev` / `dev:frontend` / `dev:server` | Pengembangan penuh / Vite saja / backend saja (`bun --watch`) |
| `build` | Build frontend produksi |
| `start` | Jalankan aplikasi web |
| `db:init` / `db:clean` | Inisialisasi DB / hapus data transaksi payroll & revenue (master data dipertahankan) |

## Konfigurasi (`.env`, dimuat otomatis oleh Bun)

| Variabel | Keterangan |
|---|---|
| `PORT`, `VITE_PORT` | Port server/Vite; kosong = dipilih OS |
| `DATABASE_FILE` | Lokasi SQLite; bawaan `database/flaekis.sqlite` |
| `COMPANY_NAME`, `OPERATOR_NAME` | Nama perusahaan & operator audit |
| `CLIENT_ORIGIN`, `STATIC_DIR`, `MENU_PHOTO_DIR` | CORS lintas asal; folder aset build; folder foto menu |

## REST API ringkas

- **Umum:** `GET /api/health`, `GET/PUT /api/company`, `GET /api/accounts`, `GET/POST /api/periods`
- **Auth:** `POST /api/auth/login|logout`, `GET /api/auth/me`
- **Revenue:** `GET/POST/PUT /api/revenue/menu-items`, `POST /api/revenue/menu-photos`,
  `GET/POST /api/revenue/privacy-tables`, `GET/POST /api/revenue/maids`, `GET /api/revenue/services`,
  `GET/POST /api/revenue/orders`, `GET /api/revenue/orders/:id`,
  `POST /api/revenue/orders/:id/assign-maid|confirm-maid|complete-service|pay|cancel`
- **Payroll:** `GET/POST /api/payroll/employees` (PUT/DELETE ditolak),
  `GET/POST /api/payroll/change-requests`, `POST /api/payroll/change-requests/:id/decide`,
  `GET /api/payroll/parameters`, `GET/POST/DELETE /api/payroll/periods`,
  `GET .../periods/:id/lines|export`, `PUT .../periods/:id/inputs/:employeeId`,
  `POST .../periods/:id/run|approve|pay`, `GET/POST/DELETE .../periods/:id/documents`,
  `GET/POST/DELETE /api/payroll/documents/:id/file`, `GET/POST .../periods/:id/controls`,
  `GET /api/payroll/journals`
- **Reports:** `GET /api/reports/general-journal|general-ledger|trial-balance`

Endpoint modul yang tidak diimplementasikan (expenditure, production) mengembalikan 404.

## Catatan

Delapan akun demo (`admin@`, `kasir@`, `maid@`, `akuntansi@`, `sdm@`, `penggajian@`,
`keuangan@`, `manajer-sdm@` — semuanya `@flaekis.local`) memakai sandi bersama
`flaekis2026`. Kewenangan diperiksa dari sesi login di server. Aplikasi hanya
berjalan lokal di peramban; tidak ada installer atau biner mandiri.

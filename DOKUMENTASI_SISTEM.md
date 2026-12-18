# Flaekis SIA — Dokumentasi Desain & Alur Sistem

Dokumen ini adalah **satu pintu masuk** untuk AI/manusia memahami aplikasi tanpa membaca semua kode.
Sumber kebenaran tetap kode; bila ada perbedaan, kode yang menang — lalu perbarui dokumen ini.

| Topik | File sumber |
|---|---|
| Warna, radius, shadow, tombol, pill, layout | `src/styles/*.css` (diimpor `src/styles.css`; token `:root` di `base.css`, `.button` di `controls.css`) |
| Komponen tombol | `src/lib/ui/Button.svelte` |
| Navigasi & modul di UI | `src/lib/views.js` |
| Peran login | `server/auth.ts` (`DEMO_USERS`) |
| Siklus pendapatan (kasir) | `server/routes/revenue.ts` |
| Siklus penggajian | `server/routes/payroll.ts` (komposisi) + `payroll-shared/-employees/-periods/-documents.ts`, `server/payroll-domain.ts` |
| Akun & laporan | `server/db.ts` (`SEED_ACCOUNTS`), `server/routes/reports.ts` |
| Tabel database | `server/schema.ts` |
| Konfigurasi | `server/config.ts`, `.env` |

---

## 1. Ringkasan & cakupan

Flaekis SIA adalah aplikasi web lokal (peramban) untuk demo kafe maid **Flakies Kediri**:
kasir pesanan maid, penggajian karyawan, dan buku besar/laporan. Data di SQLite lokal.

Cakupan terhadap BAB V *Siklus Utama dalam Sistem Informasi Akuntansi*:

| Bab | Isi | Status |
|---|---|---|
| B | Siklus Pendapatan | ✅ Ada — kasir: menu, meja privasi, maid, pesanan, pembayaran |
| C | Siklus Pengeluaran | ❌ **Tidak diimplementasikan** (dinyatakan eksplisit agar tidak dikira ada) |
| D | Siklus Produksi | ❌ Tidak diimplementasikan (di luar cakupan kafe jasa ini) |
| E | Sistem Penggajian / SDM | ✅ Ada — karyawan, perubahan data, periode gaji, jurnal, pengendalian |
| F | Buku Besar & Pelaporan | ✅ Ada — jurnal umum, buku besar, neraca saldo |

## 2. Arsitektur & stack

```
Peramban ──HTTP──> Server Bun (server/app.ts, Bun.serve, 127.0.0.1)
                      ├── API: /api/auth, /api/revenue, /api/payroll, /api/reports, /api/company|accounts|periods
                      ├── bun:sqlite ── database/flaekis.sqlite
                      └── SPA hasil build ── internal/web/dist (fallback index.html)
Frontend: Svelte 5 + Vite, JavaScript di src/ (server TypeScript)
```

| Library | Versi | Peran |
|---|---|---|
| `vite` + `@sveltejs/vite-plugin-svelte` | 8.4.4 / 7.3.3 | Dev server (HMR, proxy `/api`) & build SPA |
| `svelte` | 5.61.1 | UI (runes: `$state`, `$props`) |
| `typescript` | 7.0.2 | Tipe server & kontrak `shared/types.ts` |
| `vitest` + `jsdom` | 5.1.2 / 31.3.0 | Test UI |
| `write-excel-file` (satu-satunya dependensi produksi, entry `/node`) | 4.1.17 | Export Excel daftar gaji — hanya di server; pengganti SheetJS/`xlsx` yang tak lagi terawat di npm |

Keputusan sadar (ponytail): tidak ada framework HTTP/ORM/State lib. Router sendiri
(`server/http/router.ts`), SQL mentah `bun:sqlite`, ikon berupa data path lucide
yang di-vendor di `src/lib/icons.js` (pakai via `src/lib/Icon.svelte`, prop `name`).
Tailwind **dihapus**: tidak ada class utility yang dipakai; reset minimal ada di
bagian atas `src/styles.css`. Styling sepenuhnya class semantik + variabel CSS.

## 3. Design tokens (dari `:root` di `src/styles.css`)

### 3.1 Palette permukaan & teks

| Variabel | Nilai | Pakai |
|---|---|---|
| `--canvas` | `#000000` | Latar aplikasi |
| `--surface` | `#121212` | Kartu/panel |
| `--surface-2` | `#1a1a1a` | Input, tombol secondary |
| `--surface-3` | `#262626` | Tombol default, chip nonaktif |
| `--ink` | `#f5f5f5` | Teks utama |
| `--ink-2` | `#d4d4d4` | Teks sekunder terang |
| `--ink-3` | `#a8a8a8` | Teks redup, ikon |
| `--ink-4` | `#737373` | Teks paling redup |
| `--line` / `--line-strong` | `#262626` / `#363636` | Border halus / border kontrol |

### 3.2 Brand & aksi

Tema gelap ala Instagram: gradien pink-orange-ungu untuk aksen merek, biru untuk aksi utama.

| Variabel | Nilai | Pakai |
|---|---|---|
| `--brand-50` → `--brand-700` | `#1d1524` → `#46234a` → `#e1306c` (500) → `#f9a8d4` (700) | Skala brand pink; inti di 500 `#e1306c`, 600 `#d62976` |
| `--gold` | `#feda75` | Ujung gradien |
| `--ig-gradient` | `linear-gradient(45deg,#feda75,#fa7e1e 26%,#d62976 54%,#962fbf 78%,#4f5bd5)` | Ring avatar brand, aksen langkah alur |
| `--action-a` / `--action-b` | `#0095f6` / `#1877f2` | Gradien tombol **primary** (atas→bawah) |
| `--action-ink` | `#ffffff` | Teks di atas tombol primary |
| `--ring` | `0 0 0 3px rgba(0,149,246,.38)` | Cincin fokus `:focus-visible` |

### 3.3 Semantik akuntansi & status

| Variabel | Nilai | Pakai |
|---|---|---|
| `--debit` / `--debit-soft` / `--debit-line` | `#4ade80` / `#0f2418` / `#1f4d33` | Angka/baris debit, status berhasil |
| `--credit` / `--credit-soft` / `--credit-line` | `#60a5fa` / `#101c2e` / `#1e3a5f` | Angka/baris kredit |
| `--good` | `#4ade80` | Status baik (sama dengan debit) |
| `--danger` / `--danger-ink` / `--danger-soft` / `--danger-line` | `#f87171` / `#fca5a5` / `#2a1315` / `#4c1d24` | Error, tombol danger |
| `--warn` / `--warn-soft` / `--warn-line` | `#fbbf24` / `#2a2110` / `#4d3a12` | Peringatan, status menunggu |

### 3.4 Bentuk, bayangan, gerak, tipografi

| Token | Nilai | Catatan |
|---|---|---|
| Radius `--r-xs/sm/md/lg/xl/pill` | 6 / 8 / 12 / 16 / 20 / 999px | Tombol 9px (small 8px), kartu umumnya 12–16px |
| Shadow `--sh-1` … `--sh-5` | Hitam transparan .35–.7 | Makin besar = elevasi makin tinggi; modal memakai yang besar |
| Gerak `--t-fast` / `--t` / `--t-slow` | 120 / 180 / 320ms `cubic-bezier(.22,.68,.3,1)` | Transisi tombol memakai `--t-fast` |
| Font | Sistem: `-apple-system, 'Segoe UI', Roboto, Helvetica, Arial` | 14px dasar, line-height 1.5; judul 700 |
| `--sidebar-w` | 264px | Lebar sidebar desktop |
| Breakpoint | 1180 / 1040 / 900 / 640 / 420px, `prefers-reduced-motion`, `@media print` | Print dipakai slip gaji & struk |

## 4. Komponen UI

### 4.1 Button — `src/lib/ui/Button.svelte`

Satu-satunya tombol standar. Prop: `variant`, `small`, `type`, `disabled`, sisanya diteruskan ke `<button>` (`onclick`, `form`, dll).

| Variant | Class | Tampilan | Kapan dipakai |
|---|---|---|---|
| `primary` (default) | `.button.primary` | Gradien biru `#0095f6→#1877f2`, teks putih; hover `brightness(1.08)` | Aksi utama: simpan, submit, bayar |
| `secondary` | `.button.secondary` | `--surface-2` + border `--line-strong`; hover `--surface-3` + teks putih | Aksi pendamping/batal di dalam modal |
| `ghost` | `.button.ghost` | Transparan; hover `--surface-2` | Aksi tenang, navigasi dalam kartu |
| `danger` | `.button.danger` | `--danger-soft` + border/teks danger | Aksi destruktif (tersedia sebagai variant) |
| kecil | `.button.small` | min-height 32px, font 11.5px, radius 8px, ikon 13px | Aksi di baris tabel/kartu |

Dasar `.button`: `inline-flex`, gap 7px, min-height 38px, padding `0 14px`, radius 9px,
font 12.5px/700, ikon 15px; `:active` turun 1px; `:disabled` opacity .45 + `not-allowed`.
Feedback tekan murni CSS: `:active` pada `.button` (turun 1px) dan `.order-card`
(skala 0.985). Animasi masuk modal juga CSS (`pop` pada `.modal`, `fade` pada
backdrop) — keduanya otomatis mati oleh blok global `prefers-reduced-motion`.
`animate:flip` bawaan Svelte **tidak** dipakai di kartu pesanan: `OrderCard`
bukan anak langsung `{#each}`, dan Svelte melarang `animate:` di posisi itu.
Jangan buat `<button class="button ...">` manual di view baru — pakai komponen ini.

Kontrol lain (class di `styles.css`, bukan komponen): `.input` (38px, `--surface-2`),
`.chip` (filter; `.active` = putih solid teks hitam), `.icon-button` (32×32 untuk ikon tunggal).

### 4.2 Status pill — `.status-pill.is-*`

| Class | Warna teks/latar | Status pesanan revenue |
|---|---|---|
| `is-wait` | Kuning `#fcd34d` / `#2a2110` | `MENUNGGU` |
| `is-assigned` | Biru muda `#7dd3fc` / `#101c2e` | `DITUGASKAN` |
| `is-served` | Fuchsia `#f0abfc` / `#24122b` | `DILAYANI` |
| `is-done` | Hijau `#86efac` / `--debit-soft` | `SELESAI` |
| `is-paid` | Hijau solid `#86efac`, teks gelap `#052e16` | `DIBAYAR` |
| `is-cancel` | Abu `--ink-3` / `--surface-3` | `DIBATALKAN` |

Helper kecil bersama: `CycleEmpty` (keadaan kosong), `CycleMetric` (angka ringkasan),
`CycleStatus`, `JournalList`, `Modal` (`src/lib/ui/Modal.svelte`: backdrop, panel, tombol tutup),
`ErrorNotice`, `PageLoading`.

### 4.3 Kerangka halaman

`AppShell` = sidebar kiri 264px (sticky) + konten. Sidebar berisi avatar brand
dengan ring `--ig-gradient`, lalu navigasi 3 modul dari `src/lib/views.js`:

| Modul (`MODULES`) | Views |
|---|---|
| `revenue` — Siklus Pendapatan | `kasir`, `pesanan`, `meja`, `menu` |
| `payroll` — Penggajian / SDM | `summary`, `employees`, `periods`, `payroll`, `journal`, `controls` |
| `ledger` — Buku Besar & Laporan | `journal`, `ledger`, `trial` |

Alur masuk: `App.svelte` memeriksa `GET /api/auth/me` → belum login tampil `LoginView`,
sudah login tampil `Workspace` (memuat `AppShell`). Form panjang memakai `Modal`.

## 5. Peran & autentikasi

Login email + sandi, sesi cookie HttpOnly (`flaekis_session`, TTL 8 jam).
Peran **selalu** dari sesi, tidak pernah dari body request.

| Email demo | Peran | Tugas inti |
|---|---|---|
| `admin@flaekis.local` | `ADMIN` | Semua (termasuk master data) |
| `kasir@flaekis.local` | `KASIR` | Buat pesanan, tugaskan maid, terima pembayaran, batalkan |
| `maid@flaekis.local` | `MAID` | Konfirmasi kehadiran & selesaikan layanan |
| `akuntansi@flaekis.local` | `AKUNTANSI` | Baca laporan & jurnal |
| `sdm@flaekis.local` | `SDM` | Usulkan perubahan data karyawan |
| `penggajian@flaekis.local` | `PENGGAJIAN` | Input kehadiran, hitung & setujui gaji |
| `keuangan@flaekis.local` | `KEUANGAN` | Bayar gaji setelah pengendalian OK |
| `manajer-sdm@flaekis.local` | `SDM_MANAGER` | Putuskan permintaan perubahan karyawan |

Sandi semua akun demo: `flaekis2026` (mode lokal saja).

## 6. Alur sistem

### 6.1 Alur umum

```
Login (POST /api/auth/login) ──> sesi cookie ──> GET /api/auth/me di setiap muat halaman
Setiap aksi tulis ──> validasi peran di server ──> tabel domain + audit_logs
Posting jurnal ──> journal_entries + journal_lines (debit = kredit) ──> laporan (bagian F)
```

### 6.2 Siklus Pendapatan — kasir maid cafe (`server/routes/revenue.ts`)

Master data: menu & foto (`/menu-items`, `/menu-photos`), meja privasi
(`/privacy-tables`), maid (`/maids`), layanan privat (`/services`).
Menu/table/maid bawaan di-seed `server/db.ts` bila tabel kosong.

Alur pesanan (status di `revenue_orders.status`):

```
Reguler : POST /orders ──> MENUNGGU ──pay──> DIBAYAR (selesai)
Privat  : POST /orders ──> DITUGASKAN ──pay (bayar di awal)──> DIBAYAR
          ──confirm-maid──> DILAYANI ──complete-service──> SELESAI
          (DIBATALKAN hanya dari MENUNGGU/DITUGASKAN sebelum dibayar)
```

| Langkah | Endpoint | Peran | Efek penting |
|---|---|---|---|
| Buat pesanan | `POST /api/revenue/orders` | ADMIN, KASIR | Reguler: `MENUNGGU`. Privat (wajib paket + meja + maid): `DITUGASKAN`, meja terikat, maid `DITUGASKAN` |
| Tugaskan maid | `POST .../orders/:id/assign-maid` | ADMIN, KASIR | Untuk pesanan privat lama tanpa maid; status `DITUGASKAN` |
| Bayar di awal | `POST .../orders/:id/pay` | ADMIN, KASIR | Reguler dari `MENUNGGU`; privat dari `DITUGASKAN`. Status `DIBAYAR`, nomor faktur/kwitansi terbit, **jurnal pendapatan terposting** |
| Maid datang | `POST .../orders/:id/confirm-maid` | ADMIN, KASIR, MAID | Hanya setelah lunas (`DIBAYAR`); status `DILAYANI`, `service_started_at` terisi |
| Selesai layanan | `POST .../orders/:id/complete-service` | ADMIN, KASIR, MAID | Status `SELESAI`, meja & maid dilepas. Tanpa jurnal baru (sudah lunas di awal) |
| Batalkan | `POST .../orders/:id/cancel` | ADMIN, KASIR | Hanya dari `MENUNGGU`/`DITUGASKAN`; maid & meja otomatis dilepas |

Master data: `POST /api/revenue/maids` (ADMIN) otomatis membuat satu meja privat
berkapasitas 2 kursi dalam transaksi yang sama — kode `P<n>` berikutnya dan nama
`Meja <n> · <nama maid>`. Meja juga bisa ditambah sendiri lewat `POST /api/revenue/privacy-tables`.

Guard bayar: pesanan privat wajib `DITUGASKAN` (maid sudah dipilih) dan belum
lunas; `confirm-maid` menolak pesanan yang belum dibayar. Pesanan privat berstatus
`DIBAYAR` tetap memegang meja & maid sampai `SELESAI`. Pembayaran ganda ditolak.

### 6.3 Sistem Penggajian / SDM (`server/routes/payroll.ts`)

```
Karyawan ──(SDM)──> change-request PENDING ──(SDM_MANAGER putuskan)──> data karyawan berubah
Periode: DRAFT ──input kehadiran──> run (hitung) ──controls OK──> approve ──> APPROVED ──pay──> PAID
             ▲ input berubah setelah run = hasil ditandai basi (stale)        │
             └────────────── run ulang membuat versi run baru ────────────────┘
```

| Langkah | Endpoint | Catatan |
|---|---|---|
| Data karyawan | `GET/POST /api/payroll/employees` | Perubahan **tidak** lewat PUT langsung; `PUT/DELETE` ditolak — pakai change-request |
| Minta perubahan | `POST /api/payroll/change-requests`, `POST .../:id/decide` | Menjadi `INACTIVE` wajib punya `exit_date` (dari kandidat/applied) |
| Periode & input | `POST /api/payroll/periods`, `PUT .../periods/:id/inputs/:employeeId` | Hanya saat `DRAFT`; kehadiran, keterlambatan, prorata masa kerja |
| Hitung gaji | `POST .../periods/:id/run` | Gaji pokok, tunjangan, potongan absen, THR prorata, BPJS, PPh 21 TER/Pasal 17 + YTD; run ulang = versi baru, riwayat tidak dihapus |
| Pengendalian | `GET/POST .../periods/:id/controls` | Verifikasi daftar penerima + rekonsiliasi gaji–akuntansi–bank |
| Setujui | `POST .../periods/:id/approve` | Validasi hasil run terbaru → `APPROVED` + **jurnal akrual** |
| Bayar | `POST .../periods/:id/pay` | Syarat kedua kontrol OK → `PAID` + **jurnal pembayaran** |
| Dokumen | `GET/POST .../periods/:id/documents`, `DELETE .../documents/:id`, `.../documents/:id/file` | Status `DRAFT`/`VERIFIED`; terkunci setelah `PAID` |
| Export | `GET .../periods/:id/export` | Excel: Daftar Gaji, Rekap, Jurnal (library `write-excel-file`) |

Jurnal hanya memakai akun seed yang relevan: `5200` Beban Gaji & Upah,
`2110` Utang Gaji, `2130` Utang BPJS, `2140` Utang PPh 21, `2150` Utang Potongan Lain,
lawan `1110` Kas di Bank / `1120` Kas di Tangan saat pembayaran.

### 6.4 Buku Besar & Pelaporan (`server/routes/reports.ts`)

Jurnal dari semua siklus bermuara ke `journal_entries` + `journal_lines`
(sumber tercatat, mis. `REVENUE` saat pesanan dibayar, `PAYROLL` saat approve/pay).

| Endpoint | Isi |
|---|---|
| `GET /api/reports/general-journal` | Jurnal umum (semua entri, terurut) |
| `GET /api/reports/general-ledger` | Buku besar per akun |
| `GET /api/reports/trial-balance` | Neraca saldo (total debit = kredit) |

Di UI modul ini tampil sebagai `LedgerView` (tab Jurnal Umum, Buku Besar, Neraca Saldo).
Data pendukung bersama: `GET/PUT /api/company`, `GET /api/accounts`,
`GET/POST /api/periods` (periode akuntansi untuk posting).

Bagan akun seed (9 akun, `server/db.ts`): `1110` Kas di Bank, `1120` Kas di Tangan,
`4100` Pendapatan Menu & Minuman, `4110` Pendapatan Layanan Maid Privat,
`2110` Utang Gaji, `2130` Utang BPJS, `2140` Utang PPh 21, `2150` Utang Potongan Lain,
`5200` Beban Gaji & Upah.

### 6.5 Endpoint yang TIDAK ada

`/api/expenditure/*`, `/api/production/*`, impor/ekspor umum, musik: **404**.
Jangan menambahkannya ke dokumen ini sebelum benar-benar dibuat di kode.

## 7. Database (22 tabel, `server/schema.ts`)

| Kelompok | Tabel |
|---|---|
| Bersama | `schema_migrations`, `companies`, `users`, `accounts`, `accounting_periods`, `journal_entries`, `journal_lines`, `audit_logs` |
| Revenue | `revenue_menu_items`, `revenue_privacy_tables`, `revenue_maids`, `revenue_private_services`, `revenue_orders`, `revenue_order_items`, `revenue_order_events` |
| Payroll | `payroll_employees`, `payroll_periods`, `payroll_inputs`, `payroll_runs`, `payroll_change_requests`, `payroll_documents`, `payroll_control_checks` |

## 8. Konfigurasi & menjalankan

Variabel `.env` (dimuat otomatis oleh Bun — tidak ada parser `.env` sendiri):

| Variabel | Arti |
|---|---|
| `PORT` | Port server; kosong = bebas (dipilih OS) |
| `VITE_PORT` | Port Vite saat dev; kosong = bebas |
| `DATABASE_FILE` | Lokasi SQLite; bawaan `database/flaekis.sqlite` |
| `COMPANY_NAME` | Nama perusahaan (bawaan `Flakies Kediri`) |
| `OPERATOR_NAME`, `CLIENT_ORIGIN`, `STATIC_DIR`, `MENU_PHOTO_DIR` | Operator audit; CORS lintas origin; folder aset build; folder foto menu unggahan |

```bash
bun install
bun run dev        # backend bun --watch + Vite (HMR); alamat dicetak terminal
bun run build      # build frontend ke internal/web/dist
bun start          # server produksi + buka peramban (-no-browser untuk tanpa buka)
bun run test       # 91 test server + 18 test UI
bun run typecheck  # tsc --noEmit
```

## 9. Batasan yang disadari

- Siklus **Pengeluaran (C)** dan **Produksi (D)** tidak ada — lihat §1.
- Mode lokal satu mesin: sandi demo bersama, bind `127.0.0.1`, tanpa HTTPS.
- Export Excel memakai `write-excel-file` (SheetJS/`xlsx` berhenti di npm sejak 0.18.5).
  Batasan: library ini tidak mendukung merge sel — baris judul export tidak di-merge,
  teksnya meluber ke sel kosong di kanan (tampilan sama di Excel).
- `src/styles.css` kini hanya `@import` (isi di `src/styles/`). `payroll.ts` tinggal
  komposisi 13 baris; rute payroll terpecah shared/employees/periods/documents.
  Dua view (`RevenueCycleView` 968, `PayrollCycleView` 892 baris) tetap monolit
  stateful multi-view — pecah lagi hanya bila disentuh untuk fitur baru.
- Animasi sengaja CSS murni: Motion pernah dipasang (+31 KB gzip) lalu dicabut karena
  efek yang sama sudah dicapai `:active` + animasi `pop`/`fade` bawaan stylesheet.

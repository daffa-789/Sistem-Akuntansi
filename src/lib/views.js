// Registri navigasi Flaekis SIA — tiga modul aktif:
// 1. Siklus Pendapatan (kasir, pesanan & layanan maid, meja & maid, menu)
// 2. Penggajian / SDM (karyawan, periode & absensi, daftar gaji, jurnal, pengendalian)
// 3. Buku Besar & Laporan (jurnal umum, buku besar, neraca saldo)

export const REVENUE_VIEWS = [
  ['kasir', 'Kasir', 'ShoppingBag'],
  ['pesanan', 'Pesanan & Layanan', 'ClipboardList'],
  ['meja', 'Meja & Maid', 'Armchair'],
  ['menu', 'Menu & Foto', 'UtensilsCrossed']
]

export const PAYROLL_VIEWS = [
  ['summary', 'Ringkasan', 'BookOpen'],
  ['employees', 'Data karyawan', 'Users'],
  ['periods', 'Periode & absensi', 'CalendarDays'],
  ['payroll', 'Daftar gaji', 'WalletCards'],
  ['journal', 'Jurnal', 'FileText'],
  ['controls', 'Pengendalian', 'ShieldCheck']
]

export const LEDGER_VIEWS = [
  ['journal', 'Jurnal Umum', 'BookOpen'],
  ['ledger', 'Buku Besar', 'FileText'],
  ['trial', 'Neraca Saldo', 'Calculator']
]

export const MODULES = {
  revenue: { title: 'Siklus Pendapatan', icon: 'ShoppingBag', views: REVENUE_VIEWS },
  payroll: { title: 'Penggajian / SDM', icon: 'Users', views: PAYROLL_VIEWS },
  ledger: { title: 'Buku Besar & Laporan', icon: 'Landmark', views: LEDGER_VIEWS }
}

export const NAV_MODULES = ['revenue', 'payroll', 'ledger']

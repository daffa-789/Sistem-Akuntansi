// Registri navigasi: daftar bagian tiap siklus (dulu diekspor dari tiap view JSX).
// Susunan mengikuti BAB V.pptx — penggajian (bagian E), pendapatan (B), pengeluaran (C).

export const PAYROLL_VIEWS = [
  ['summary', 'Ringkasan', 'BookOpen'],
  ['employees', 'Data karyawan', 'Users'],
  ['periods', 'Periode & absensi', 'CalendarDays'],
  ['payroll', 'Daftar gaji', 'WalletCards'],
  ['documents', 'Dokumen', 'FolderOpen'],
  ['journal', 'Jurnal', 'FileText'],
  ['controls', 'Pengendalian', 'ShieldCheck']
]

export const REVENUE_VIEWS = [
  ['summary', 'Ringkasan', 'BookOpen'],
  ['master', 'Menu & Pelanggan', 'UtensilsCrossed'],
  ['orders', 'Pesanan', 'ClipboardList'],
  ['invoices', 'Faktur & Piutang', 'FileText'],
  ['receipts', 'Kas Masuk', 'Banknote'],
  ['journal', 'Jurnal', 'Landmark'],
  ['controls', 'Pengendalian', 'ShieldCheck']
]

export const EXPENDITURE_VIEWS = [
  ['summary', 'Ringkasan', 'BookOpen'],
  ['suppliers', 'Pemasok', 'Truck'],
  ['requests', 'Permintaan & PO', 'ClipboardList'],
  ['receipts', 'Penerimaan Barang', 'PackageCheck'],
  ['bills', 'Utang & Pembayaran', 'Banknote'],
  ['journal', 'Jurnal', 'Landmark'],
  ['controls', 'Pengendalian', 'ShieldCheck']
]

export const MODULES = {
  payroll: { title: 'Penggajian / SDM', icon: 'Users', views: PAYROLL_VIEWS },
  revenue: { title: 'Siklus Pendapatan', icon: 'ShoppingBag', views: REVENUE_VIEWS },
  expenditure: { title: 'Siklus Pengeluaran', icon: 'ShoppingCart', views: EXPENDITURE_VIEWS }
}

export const NAV_MODULES = ['payroll', 'revenue', 'expenditure']

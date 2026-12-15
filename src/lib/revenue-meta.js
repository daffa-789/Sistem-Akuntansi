// Label & konstanta tampilan siklus pendapatan (kasir), dipindah dari RevenueCycleView.
export const CATEGORY_LABEL = { SALTBREAD: 'Saltbread', MINUMAN: 'Minuman' }
export const ORDER_TYPE_LABEL = { DINE_IN: 'Makan di tempat', TAKE_AWAY: 'Bawa pulang' }
export const PAYMENT_LABEL = { TUNAI: 'Tunai', QRIS: 'QRIS', DEBIT: 'Kartu debit' }
export const MAID_STATUS_META = {
  SIAP: { label: 'Siap', tone: 'done' },
  DITUGASKAN: { label: 'Ditugaskan', tone: 'assigned' },
  DILAYANI: { label: 'Sedang melayani', tone: 'served' }
}
// Data lama/API tanpa kolom status dianggap siap agar pilihan maid tetap aman.
export const maidStatus = (maid) => String(maid?.status || 'SIAP')
export const STATUS_META = {
  MENUNGGU: { label: 'Menunggu', tone: 'wait' },
  DITUGASKAN: { label: 'Maid ditugaskan', tone: 'assigned' },
  DILAYANI: { label: 'Sedang dilayani', tone: 'served' },
  SELESAI: { label: 'Layanan selesai', tone: 'done' },
  DIBAYAR: { label: 'Dibayar', tone: 'paid' },
  DIBATALKAN: { label: 'Dibatalkan', tone: 'cancel' }
}
export const EVENT_LABEL = {
  DIBUAT: 'Pesanan dibuat',
  MAID_DITUGASKAN: 'Maid ditugaskan',
  MAID_MASUK: 'Maid masuk melayani',
  LAYANAN_SELESAI: 'Layanan selesai',
  DIBAYAR: 'Pembayaran & faktur',
  DIBATALKAN: 'Pesanan dibatalkan'
}
export const ORDER_FILTERS = [
  ['SEMUA', 'Semua'],
  ['MENUNGGU', 'Menunggu'],
  ['DITUGASKAN', 'Maid ditugaskan'],
  ['DILAYANI', 'Sedang dilayani'],
  ['SELESAI', 'Layanan selesai'],
  ['DIBAYAR', 'Dibayar'],
  ['DIBATALKAN', 'Dibatalkan']
]

export function timeText(value) {
  if (!value) return '—'
  return String(value).slice(11, 16)
}

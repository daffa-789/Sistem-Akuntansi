// Formatter bersama (dulu disalin di ketiga view) — deduplikasi hasil migrasi Svelte.

const rupiah = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0
})

export const money = (value) => rupiah.format(Number(value || 0))

export function todayISO() {
  const now = new Date()
  return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0')
}

/** "November 2026" — untuk label bulan (revenue/expenditure). */
export function monthLabel(period) {
  const date = new Date(String(period || '') + '-15T12:00:00')
  return Number.isNaN(date.getTime())
    ? period || '—'
    : new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(date)
}

/** "November 2026" — nama lama periodLabel di modul penggajian. */
export const periodLabel = monthLabel

/** "20 Nov 2026" — tanggal singkat id-ID. */
export function dateText(value) {
  if (!value) return '—'
  const date = new Date(String(value).slice(0, 10) + 'T12:00:00')
  return Number.isNaN(date.getTime())
    ? String(value)
    : new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}

export function numberId(value) {
  return new Intl.NumberFormat('id-ID').format(value)
}

const SATUAN = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas']

/** "empat juta empat ratus ribu rupiah" — untuk slip gaji. */
export function terbilang(value) {
  const words = (n) => {
    if (n < 12) return SATUAN[n]
    if (n < 20) return words(n - 10) + ' belas'
    if (n < 100) return words(Math.floor(n / 10)) + ' puluh ' + words(n % 10)
    if (n < 200) return 'seratus ' + words(n - 100)
    if (n < 1000) return words(Math.floor(n / 100)) + ' ratus ' + words(n % 100)
    if (n < 2000) return 'seribu ' + words(n - 1000)
    if (n < 1e6) return words(Math.floor(n / 1000)) + ' ribu ' + words(n % 1000)
    if (n < 1e9) return words(Math.floor(n / 1e6)) + ' juta ' + words(n % 1e6)
    if (n < 1e12) return words(Math.floor(n / 1e9)) + ' miliar ' + words(n % 1e9)
    return words(Math.floor(n / 1e12)) + ' triliun ' + words(n % 1e12)
  }
  const n = Math.floor(Math.abs(Number(value) || 0))
  if (!n) return 'nol rupiah'
  return words(n).replace(/\s+/g, ' ').trim() + ' rupiah'
}

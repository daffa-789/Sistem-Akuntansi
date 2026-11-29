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

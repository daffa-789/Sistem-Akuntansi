// Konstanta tampilan siklus penggajian (dipindah dari PayrollCycleView).
import { tick } from 'svelte'
import { numberId, todayISO } from './format.js'
import { request } from '../api.js'
// Daftar tab PAYROLL_VIEWS tetap di views.js (dipakai sidebar & test).
export const NUMERIC_FIELDS = ['basic_salary', 'fixed_allowance']
export const NULLABLE_FIELDS = ['exit_date', 'bank_name', 'bank_account']

export const CHANGE_FIELDS = [
  ...NUMERIC_FIELDS, 'name', 'department',
  'employment_type', 'join_date', ...NULLABLE_FIELDS, 'status'
]
export const FIELD_LABELS = {
  employee_code: 'Kode karyawan', name: 'Nama', department: 'Bagian', position: 'Jabatan',
  employment_type: 'Jenis kontrak', status: 'Status', join_date: 'Tanggal masuk',
  exit_date: 'Tanggal keluar', bank_name: 'Bank',
  bank_account: 'Nomor rekening', basic_salary: 'Gaji pokok', fixed_allowance: 'Tunjangan tetap'
}

// Slide 27: lima aktivitas sistem penggajian.
export const ACTIVITY_STEPS = [
  ['Pengelolaan data karyawan', 'Bagian SDM mencatat identitas, jabatan, status kepegawaian, gaji, dan perubahan data yang telah disetujui.', 'SDM'],
  ['Pencatatan kehadiran dan jam kerja', 'Perusahaan mengumpulkan kehadiran, keterlambatan, dan jam kerja melalui daftar hadir atau sistem elektronik.', 'PENCATATAN WAKTU'],
  ['Perhitungan gaji', 'Bagian penggajian menghitung gaji bruto, tunjangan, potongan, dan gaji bersih yang diterima karyawan.', 'PENGGAJIAN'],
  ['Pembayaran gaji', 'Perusahaan membayarkan gaji melalui transfer bank atau metode pembayaran lain yang sah.', 'KEUANGAN'],
  ['Pencatatan akuntansi', 'Bagian akuntansi mencatat beban gaji, utang terkait penggajian, dan pembayaran gaji sesuai kondisi transaksi.', 'AKUNTANSI']
]

// Slide 26: tujuan sistem penggajian.
export const PAYROLL_GOALS = [
  'Gaji dibayarkan sesuai hak karyawan dan tepat waktu.',
  'Gaji, tunjangan, dan potongan dihitung secara akurat.',
  'Menghindari pembayaran kepada karyawan fiktif atau yang sudah tidak bekerja.',
  'Menjaga kerahasiaan data karyawan.',
  'Menyediakan informasi biaya tenaga kerja untuk manajemen dan laporan keuangan.'
]

// Slide 30: pengendalian internal.
export const CONTROL_DUTIES = [
  ['SDM', 'Mengelola data induk karyawan dan mengajukan perubahan data/gaji.'],
  ['Pencatatan waktu', 'Mencatat kehadiran dan keterlambatan.'],
  ['Penggajian', 'Menghitung gaji kotor, potongan, dan gaji bersih.'],
  ['Pembayaran', 'Memverifikasi penerima, membayar, dan merekonsiliasi dengan bank.']
]

// Maid adalah pelayan khas kafe; staf lain mengisi kasir, barista, dapur, dan manajemen.
export const DEPARTMENTS = ['Maid', 'Kasir', 'Barista', 'Dapur', 'Manajemen']
export const BANK_OPTIONS = ['BRI', 'BNI', 'Mandiri', 'BCA', 'CIMB Niaga', 'Permata', 'Danamon', 'BTN', 'Bank Syariah Indonesia', 'Lainnya']


export function codeAbbr(value) {
  const letters = String(value || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3)
  return letters.length >= 2 ? letters.padEnd(3, 'X') : 'UMU'
}

export async function groupDigits(event, apply) {
  const input = event.currentTarget
  const before = String(input.value || '')
  const caret = input.selectionStart ?? before.length
  // Titik di input adalah pemisah ribuan; koma yang dipakai sebagai desimal.
  const raw = before.replace(/\./g, '').replace(/[^\d,]/g, '').replace(',', '.')
  const [whole, ...fraction] = raw.split('.')
  const digits = whole.replace(/\D/g, '')
  const decimals = fraction.length ? fraction.join('').replace(/\D/g, '').slice(0, 2) : ''
  const value = digits ? `${digits}${decimals ? `.${decimals}` : ''}` : (decimals ? `0.${decimals}` : '')
  const formatted = digits
    ? `${numberId(Number(digits))}${decimals ? `,${decimals}` : ''}`
    : value
  input.value = formatted
  // Kembalikan kursor setelah digit yang sama sebelum diformat, agar mengetik
  // angka berikutnya tidak menimpa titik ribuan.
  const digitsBefore = before.slice(0, caret).replace(/\D/g, '').length
  let position = 0
  let seen = 0
  while (position < formatted.length && seen < digitsBefore) {
    if (/\d/.test(formatted[position])) seen += 1
    position += 1
  }
  apply(value)
  // Svelte menulis ulang value dari state setelah ini; pasang kursor sesudahnya.
  await tick()
  input.setSelectionRange(position, position)
}

export function lastDayOf(period) {
  const [year, month] = String(period).split('-').map(Number)
  if (!year || !month) return todayISO()
  const day = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return `${period}-${String(day).padStart(2, '0')}`
}

export function activeDaysOf(period, employee) {
  if (!period || !employee?.join_date) return 0
  const periodStart = `${period}-01`
  const periodEnd = lastDayOf(period)
  const start = employee.join_date > periodStart ? employee.join_date : periodStart
  const end = employee.exit_date && employee.exit_date < periodEnd ? employee.exit_date : periodEnd
  if (start > end) return 0
  return Math.floor((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000) + 1
}

export function emptyEmployee() {
  return {
    employee_code: '',
    name: '',
    department: 'Maid',
    position: '',
    employment_type: 'PKWTT',
    status: 'ACTIVE',
    join_date: todayISO(),
    exit_date: '',
    bank_name: '',
    bank_account: '',
    basic_salary: 0,
    fixed_allowance: 0,
    reason: '',
    original: null
  }
}

export function employeeToDraft(employee) {
  return {
    ...emptyEmployee(),
    ...employee,
    original: { ...employee },
    reason: '',
    exit_date: employee.exit_date || '',
    bank_name: employee.bank_name || '',
    bank_account: employee.bank_account || ''
  }
}

export function comparable(field, value) {
  if (NULLABLE_FIELDS.includes(field)) return String(value || '')
  if (NUMERIC_FIELDS.includes(field)) return Number(value || 0)
  return String(value ?? '')
}

export function inputToDraft(input) {
  return {
    absent_days: input?.absent_days ?? 0,
    late_minutes: input?.late_minutes ?? 0,
    thr_amount: input?.thr_amount ?? 0,
    other_allowance: input?.other_allowance ?? 0,
    other_deduction: input?.other_deduction ?? 0,
    notes: input?.notes || ''
  }
}

export function readCalculation(raw) {
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export async function fetchPayrollJournals() {
  const response = await request('/api/payroll/journals')
  return Array.isArray(response?.journals) ? response.journals : []
}

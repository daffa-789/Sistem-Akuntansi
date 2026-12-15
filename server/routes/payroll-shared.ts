// Helper bersama siklus penggajian: konstanta & fungsi murni (atas) plus
// helper berbasis db/state yang dibungkus createPayrollHelpers. File rute
// (payroll-employees/-periods/-documents) memakainya lewat destructure.
import fs from 'node:fs'
import path from 'node:path'
import { AppError } from '../errors'
import { localTimestamp } from '../lib/format'
import { assertBalanced, type AmountedLine } from '../domain'
import { calculatePayroll, type TaxMode } from '../payroll-domain'
import { dataDirFor, strField, type AppState, type Ctx } from '../http/router'

export type AnyRow = Record<string, any>
export type Handler = (ctx: Ctx) => Response | Promise<Response>

export const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
export const rupiahText = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0
})
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024
export const DOCUMENT_MIME: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.csv': 'text/csv',
  '.txt': 'text/plain'
}

export function isValidDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function daysInMonth(period: string): number {
  const [year, month] = period.split('-').map(Number)
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

export function dayCount(start: string, end: string): number {
  return Math.floor((Date.parse(`${end}T00:00:00.000Z`) - Date.parse(`${start}T00:00:00.000Z`)) / 86_400_000) + 1
}

// Slide 28 BAB V: delapan dokumen siklus penggajian.
export const PAYROLL_DOCUMENT_TYPES = [
  ['EMPLOYEE_MASTER', 'Data induk karyawan', 'Identitas, jabatan, status kepegawaian, gaji, dan data rekening.'],
  ['ATTENDANCE', 'Daftar hadir / catatan waktu kerja', 'Kehadiran, keterlambatan, dan jam kerja.'],
  ['APPOINTMENT_DECREE', 'SK pengangkatan & perubahan gaji', 'Surat keputusan pengangkatan dan persetujuan perubahan gaji.'],
  ['PAYROLL_REGISTER', 'Daftar gaji', 'Rekap gaji kotor, potongan, dan gaji bersih per periode.'],
  ['PAYSLIP', 'Slip gaji', 'Rincian pendapatan dan potongan tiap karyawan.'],
  ['TRANSFER_PROOF', 'Bukti transfer gaji', 'Bukti pembayaran melalui bank atau metode pembayaran sah lainnya.'],
  ['TAX_ADMIN', 'Dokumen pajak & manfaat karyawan', 'NPWP, PTKP, dan administrasi iuran/manfaat karyawan.'],
  ['PAYROLL_JOURNAL', 'Jurnal penggajian', 'Jurnal akrual beban gaji dan jurnal pembayaran gaji.']
] as const

// Slide 30: perubahan data karyawan dan gaji harus mendapat persetujuan.
export const CHANGE_FIELDS = new Set([
  'employee_code', 'name', 'department', 'position', 'employment_type', 'status', 'join_date',
  'exit_date', 'bank_name', 'bank_account', 'basic_salary', 'fixed_allowance'
])
export const NUMERIC_CHANGE_FIELDS = new Set(['basic_salary', 'fixed_allowance'])
export const NULLABLE_CHANGE_FIELDS = new Set(['exit_date', 'bank_name', 'bank_account'])
export const PAYEE_CONTROL_FIELDS = new Set([
  'employee_code', 'name', 'status', 'join_date', 'exit_date', 'bank_name', 'bank_account'
])
export const APPROVED_PERIOD_LOCKED_FIELDS = new Set([
  'status', 'join_date', 'exit_date', 'basic_salary', 'fixed_allowance'
])

export function changeValue(field: string, raw: unknown): unknown {
  if (NUMERIC_CHANGE_FIELDS.has(field)) {
    const value = Number(raw)
    if (!Number.isFinite(value)) throw AppError.badRequest(`Nilai ${field} harus berupa angka.`)
    return value
  }
  const value = String(raw ?? '').trim()
  if (NULLABLE_CHANGE_FIELDS.has(field) && value === '') return null
  if (field === 'employee_code') return value.toUpperCase()
  return value
}

export function numField(body: Record<string, unknown>, key: string, fallback = 0): number {
  const raw = body[key]
  if (raw === undefined || raw === null || raw === '') return fallback
  const value = Number(raw)
  if (!Number.isFinite(value)) throw AppError.badRequest(`Kolom ${key} harus berupa angka.`)
  return value
}

export function lastDayOf(period: string): string {
  const [year, month] = period.split('-').map(Number)
  const day = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return `${period}-${String(day).padStart(2, '0')}`
}

export function createPayrollHelpers(state: AppState) {
  const db = state.db.connection
  const companyId = state.config.companyId

  /** Peran dan identitas berasal dari sesi login, bukan dari body request. */
  function actorOf(ctx: Ctx) {
    if (!ctx.user) throw new AppError(401, 'Silakan masuk terlebih dahulu.')
    return ctx.user
  }

  function assertMaster(ctx: Ctx, message: string): void {
    if (!['ADMIN', 'KASIR'].includes(actorOf(ctx).role)) throw AppError.badRequest(message)
  }

  function audit(ctx: Ctx, entityType: string, entityId: number | null, action: string, details: unknown): void {
    state.db.audit(companyId, actorOf(ctx).id, entityType, entityId, action, details)
  }

  function accountId(code: string): number {
    const row = db
      .query('SELECT id FROM accounts WHERE company_id = ? AND code = ?')
      .get(companyId, code) as { id: number } | null
    if (!row) throw AppError.badRequest(`Akun ${code} belum tersedia dalam bagan akun.`)
    return row.id
  }

  function documentOf(id: number): AnyRow {
    const row = db
      .query('SELECT * FROM payroll_documents WHERE id = ? AND company_id = ?')
      .get(id, companyId) as AnyRow | null
    if (!row) throw AppError.notFound('Dokumen tidak ditemukan.')
    return row
  }

  function documentDir(periodId: number): string {
    return path.join(dataDirFor(state), 'payroll-files', String(companyId), String(periodId))
  }

  function storedDocumentPath(row: AnyRow): string {
    const name = String(row.file_name || '')
    if (!/^[a-f0-9-]{36}\.[a-z0-9]+$/.test(name)) {
      throw AppError.badRequest('Nama berkas dokumen tidak valid.')
    }
    return path.join(documentDir(Number(row.period_id)), name)
  }

  function removeStoredFile(row: AnyRow): void {
    if (!row.file_name) return
    try {
      fs.unlinkSync(storedDocumentPath(row))
    } catch {
      /* berkas sudah tidak ada */
    }
  }

  function fileInfo(row: AnyRow): Record<string, unknown> {
    return {
      file_name: row.file_name || null,
      file_original: row.file_original || null,
      file_size: Number(row.file_size || 0),
      mime_type: row.mime_type || null,
      uploaded_at: row.uploaded_at || null
    }
  }

  function nextVoucher(period: string): string {
    const prefix = `PAY-${period}-`
    const last = db
      .query(
        'SELECT voucher_no FROM journal_entries WHERE company_id = ? AND voucher_no LIKE ? ORDER BY id DESC LIMIT 1'
      )
      .get(companyId, `${prefix}%`) as { voucher_no: string } | null
    let sequence = 1
    if (last) {
      const parsed = Number(last.voucher_no.slice(prefix.length))
      if (Number.isInteger(parsed)) sequence = parsed + 1
    }
    return `${prefix}${String(sequence).padStart(3, '0')}`
  }

  function postJournal(
    ctx: Ctx,
    period: string,
    entryDate: string,
    description: string,
    lines: AmountedLine[]
  ): number {
    if (!DATE_RE.test(entryDate)) throw AppError.badRequest('Tanggal jurnal penggajian tidak valid.')
    const balanced = assertBalanced(lines)
    const accountingPeriod = db
      .query(
        `SELECT id, status FROM accounting_periods
         WHERE company_id = ? AND ? BETWEEN start_date AND end_date LIMIT 1`
      )
      .get(companyId, entryDate) as { id: number; status: string } | null
    if (!accountingPeriod) throw AppError.badRequest('Tanggal jurnal belum memiliki periode akuntansi.')
    if (accountingPeriod.status !== 'OPEN') throw AppError.badRequest('Periode akuntansi telah ditutup.')

    const voucherNo = nextVoucher(period)
    const info = db.run(
      `INSERT INTO journal_entries (company_id, period_id, voucher_no, entry_date, description, source, status, created_by, posted_by, posted_at)
       VALUES (?, ?, ?, ?, ?, 'PAYROLL', 'POSTED', ?, ?, ?)`,
      [companyId, accountingPeriod.id, voucherNo, entryDate, description, actorOf(ctx).id, actorOf(ctx).id, localTimestamp()]
    )
    const entryId = Number(info.lastInsertRowid)
    balanced.forEach((line, index) => {
      db.run(
        'INSERT INTO journal_lines (journal_entry_id, account_id, line_no, memo, debit, credit) VALUES (?, ?, ?, ?, ?, ?)',
        [entryId, line.account_id, index + 1, line.memo, line.debit, line.credit]
      )
    })
    audit(ctx, 'JOURNAL_ENTRY', entryId, 'POSTED', { source: 'PAYROLL', voucherNo })
    return entryId
  }

  function periodOf(id: number): AnyRow {
    const row = db
      .query('SELECT * FROM payroll_periods WHERE id = ? AND company_id = ?')
      .get(id, companyId) as AnyRow | null
    if (!row) throw AppError.notFound('Periode penggajian tidak ditemukan.')
    return row
  }

  function employeeOf(id: number): AnyRow {
    const row = db
      .query('SELECT * FROM payroll_employees WHERE id = ? AND company_id = ?')
      .get(id, companyId) as AnyRow | null
    if (!row) throw AppError.notFound('Karyawan tidak ditemukan.')
    return row
  }

  function assertChangeNotLocked(employeeId: number, field: string): void {
    if (!APPROVED_PERIOD_LOCKED_FIELDS.has(field)) return
    const approved = db
      .query(
        `SELECT p.period FROM payroll_periods p
         WHERE p.company_id = ? AND p.status = 'APPROVED'
           AND EXISTS (
             SELECT 1 FROM payroll_runs r WHERE r.period_id = p.id AND r.employee_id = ?
           )
         ORDER BY p.period DESC LIMIT 1`
      )
      .get(companyId, employeeId) as { period: string } | null
    if (approved) {
      throw AppError.badRequest(
        `Perubahan ${field} terkunci karena periode ${approved.period} sudah disetujui dan belum dibayar.`
      )
    }
  }

  function activeEmployeesOf(period: AnyRow): AnyRow[] {
    const start = `${period.period}-01`
    const end = lastDayOf(period.period)
    return db
      .query(
        `SELECT * FROM payroll_employees
         WHERE company_id = ? AND join_date <= ?
           AND (exit_date IS NULL OR exit_date >= ?)
           AND (status = 'ACTIVE' OR (status = 'INACTIVE' AND exit_date >= ?))
         ORDER BY employee_code`
      )
      .all(companyId, end, start, start) as AnyRow[]
  }

  function latestRuns(periodId: number, employeeIds?: Set<number>): AnyRow[] {
    const runs = db
      .query(
        `SELECT r.* FROM payroll_runs r
         WHERE r.company_id = ? AND r.period_id = ?
           AND r.version = (
             SELECT MAX(previous.version) FROM payroll_runs previous
             WHERE previous.period_id = r.period_id AND previous.employee_id = r.employee_id
           )
         ORDER BY r.employee_id`
      )
      .all(companyId, periodId) as AnyRow[]
    return employeeIds ? runs.filter((run) => employeeIds.has(Number(run.employee_id))) : runs
  }

  function periodTotals(periodId: number): AnyRow {
    const employees = activeEmployeesOf(periodOf(periodId))
    const employeeIds = new Set(employees.map((employee) => Number(employee.id)))
    const runs = latestRuns(periodId, employeeIds)
    return runs.reduce(
      (totals, run) => ({
        employees: totals.employees + 1,
        net: totals.net + Number(run.net_pay || 0),
        employer_cost: totals.employer_cost + Number(run.employer_cost || 0)
      }),
      { employees: 0, net: 0, employer_cost: 0 }
    )
  }

  function accruedNetTotal(period: AnyRow): number {
    if (!period.accrual_journal_id) return 0
    const row = db
      .query(
        `SELECT COALESCE(SUM(l.credit), 0) AS total
         FROM journal_lines l
         JOIN accounts a ON a.id = l.account_id
         WHERE l.journal_entry_id = ? AND a.code = '2110'`
      )
      .get(period.accrual_journal_id) as { total: number }
    return Number(row.total)
  }

  function ytdOf(employeeId: number, period: string): { gross: number; tax: number; pension: number } {
    const row = db
      .query(
        `WITH ranked AS (
           SELECT r.*, p.period,
                  ROW_NUMBER() OVER (PARTITION BY r.period_id, r.employee_id ORDER BY r.version DESC) AS position
           FROM payroll_runs r
           JOIN payroll_periods p ON p.id = r.period_id
           WHERE r.company_id = ? AND r.employee_id = ? AND p.period LIKE ?
             AND p.status IN ('APPROVED', 'PAID')
         )
         SELECT COALESCE(SUM(tax_bruto), 0) AS gross,
                COALESCE(SUM(pph21), 0) AS tax,
                COALESCE(SUM(jht_employee + jp_employee), 0) AS pension
         FROM ranked WHERE position = 1 AND period < ?`
      )
      .get(companyId, employeeId, `${period.slice(0, 4)}-%`, period) as AnyRow
    return {
      gross: Number(row.gross || 0),
      tax: Number(row.tax || 0),
      pension: Number(row.pension || 0)
    }
  }

  function activeWindow(employee: AnyRow, period: AnyRow) {
    const periodStart = `${period.period}-01`
    const periodEnd = lastDayOf(period.period)
    const start = String(employee.join_date) > periodStart ? String(employee.join_date) : periodStart
    const end = employee.exit_date && String(employee.exit_date) < periodEnd
      ? String(employee.exit_date)
      : periodEnd
    const calendarDays = daysInMonth(period.period)
    const activeDays = start <= end ? dayCount(start, end) : 0
    return {
      start,
      end,
      calendarDays,
      activeDays,
      prorationFactor: activeDays / calendarDays
    }
  }

  function calculationFor(period: AnyRow, employee: AnyRow) {
    const input = (db
      .query('SELECT * FROM payroll_inputs WHERE period_id = ? AND employee_id = ?')
      .get(period.id, employee.id) as AnyRow | null) ?? {}
    const window = activeWindow(employee, period)
    const ytd = ytdOf(employee.id, period.period)
    const exitMonth = employee.exit_date ? String(employee.exit_date).slice(0, 7) : ''
    const taxMode: TaxMode =
      period.period.endsWith('-12') || exitMonth === period.period ? 'ANNUAL' : 'TER'
    const employeeInput = {
      basicSalary: Number(employee.basic_salary),
      fixedAllowance: Number(employee.fixed_allowance),
      prorationFactor: window.prorationFactor,
      activeDays: window.activeDays,
      calendarDays: window.calendarDays
    }
    const periodInput = {
      period: period.period,
      absentDays: Number(input.absent_days ?? 0),
      lateMinutes: Number(input.late_minutes ?? 0),
      thrAmount: Number(input.thr_amount ?? 0),
      otherAllowance: Number(input.other_allowance ?? 0),
      otherDeduction: Number(input.other_deduction ?? 0),
      taxMode
    }
    const result = calculatePayroll(employeeInput, periodInput, ytd)
    const sourceFingerprint = JSON.stringify({
      period: period.period,
      employee: {
        basicSalary: employeeInput.basicSalary,
        fixedAllowance: employeeInput.fixedAllowance,
        employeeCode: employee.employee_code,
        name: employee.name,
        bankName: employee.bank_name,
        bankAccount: employee.bank_account,
        joinDate: employee.join_date,
        exitDate: employee.exit_date,
        status: employee.status
      },
      input: {
        absentDays: periodInput.absentDays,
        lateMinutes: periodInput.lateMinutes,
        thrAmount: periodInput.thrAmount,
        otherAllowance: periodInput.otherAllowance,
        otherDeduction: periodInput.otherDeduction
      },
      activeDays: window.activeDays,
      calendarDays: window.calendarDays,
      taxMode,
      ytd
    })
    return { result, sourceFingerprint, input, window, ytd }
  }

  function assertCurrentRuns(period: AnyRow, employees: AnyRow[]): AnyRow[] {
    const employeeIds = new Set(employees.map((employee) => Number(employee.id)))
    const runs = latestRuns(period.id, employeeIds)
    const byEmployee = new Map(runs.map((run) => [Number(run.employee_id), run]))
    if (!employees.length || runs.length !== employees.length) {
      throw AppError.badRequest('Hasil perhitungan belum lengkap untuk seluruh karyawan eligible.')
    }
    for (const employee of employees) {
      const run = byEmployee.get(Number(employee.id))
      if (!run) throw AppError.badRequest(`Hasil perhitungan ${employee.name} belum tersedia.`)
      const { sourceFingerprint } = calculationFor(period, employee)
      let calculation: AnyRow = {}
      try {
        calculation = JSON.parse(String(run.calculation_json || '{}'))
      } catch {
        calculation = {}
      }
      if (calculation.sourceFingerprint !== sourceFingerprint) {
        throw AppError.badRequest(
          `Hasil perhitungan ${employee.name} sudah tidak sesuai data terbaru. Jalankan Hitung ulang sebelum menyetujui.`
        )
      }
    }
    return runs
  }

  function codeAbbr(value: string): string {
    const letters = value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3)
    return letters.length >= 2 ? letters.padEnd(3, 'X') : 'UMU'
  }

  function nextEmployeeCode(department: string, position: string): string {
    const prefix = position ? `${codeAbbr(department)}-${codeAbbr(position)}` : codeAbbr(department)
    const rows = db
      .query('SELECT employee_code FROM payroll_employees WHERE company_id = ? AND employee_code LIKE ?')
      .all(companyId, `${prefix}-%`) as Array<{ employee_code: string }>
    let last = 0
    for (const row of rows) {
      const value = Number(String(row.employee_code).slice(prefix.length + 1))
      if (Number.isFinite(value) && value > last) last = value
    }
    return `${prefix}-${String(last + 1).padStart(3, '0')}`
  }

  function validateEmployee(body: Record<string, unknown>, partial = false): void {
    const code = strField(body, 'employee_code')
    const name = strField(body, 'name')
    const joinDate = strField(body, 'join_date')
    const employment = strField(body, 'employment_type') || 'PKWTT'
    const status = strField(body, 'status') || 'ACTIVE'
    const exitDate = strField(body, 'exit_date')
    if (body.employee_code !== undefined && !code) throw AppError.badRequest('Kode karyawan wajib diisi.')
    if (!partial && !strField(body, 'department')) {
      throw AppError.badRequest('Bagian wajib diisi.')
    }
    if (!partial || body.name !== undefined) {
      if (!name) throw AppError.badRequest('Nama karyawan wajib diisi.')
    }
    if (!partial || body.join_date !== undefined) {
      if (!isValidDate(joinDate)) throw AppError.badRequest('Tanggal masuk kerja tidak valid.')
    }
    if (exitDate && !isValidDate(exitDate)) throw AppError.badRequest('Tanggal keluar kerja tidak valid.')
    if (joinDate && exitDate && joinDate > exitDate) {
      throw AppError.badRequest('Tanggal keluar kerja tidak boleh sebelum tanggal masuk.')
    }
    if (!['PKWTT', 'PKWT'].includes(employment)) throw AppError.badRequest('Jenis kontrak tidak dikenal.')
    if (!['ACTIVE', 'INACTIVE'].includes(status)) throw AppError.badRequest('Status karyawan tidak dikenal.')
    if (status === 'INACTIVE' && !exitDate) {
      throw AppError.badRequest('Tanggal keluar kerja wajib diisi untuk karyawan nonaktif.')
    }
    if (numField(body, 'basic_salary') < 0 || numField(body, 'fixed_allowance') < 0) {
      throw AppError.badRequest('Gaji pokok dan tunjangan tidak boleh negatif.')
    }
  }

  return { actorOf, assertMaster, audit, accountId, documentOf, documentDir, storedDocumentPath, removeStoredFile, fileInfo, nextVoucher, postJournal, periodOf, employeeOf, assertChangeNotLocked, activeEmployeesOf, latestRuns, periodTotals, accruedNetTotal, ytdOf, activeWindow, calculationFor, assertCurrentRuns, codeAbbr, nextEmployeeCode, validateEmployee }
}

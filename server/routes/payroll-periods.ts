// Periode gaji: input, hitung, jurnal, bayar, export (BAB V-E).
import { AppError } from '../errors'
import { localTimestamp } from '../lib/format'
import { buildPayrollWorkbook } from '../payroll-export'
import { roundMoney, type AmountedLine } from '../domain'
import { jpWageCap, progressiveTax, suggestThrAmount, terRate } from '../payroll-domain'
import { intParam, readJson, strField } from '../http/router'
import type { AppState } from '../http/router'
import { createPayrollHelpers, type AnyRow, type Handler, PERIOD_RE, rupiahText, isValidDate, numField, lastDayOf } from './payroll-shared'

export function payrollPeriodRoutes(state: AppState): Array<[string, string, Handler]> {
  const db = state.db.connection
  const companyId = state.config.companyId
  const { actorOf, assertMaster, audit, accountId, postJournal, periodOf, employeeOf, activeEmployeesOf, latestRuns, periodTotals, activeWindow, calculationFor, assertCurrentRuns } = createPayrollHelpers(state)

  return [
    ['GET', '/api/payroll/journals', () => {
      const entries = db
        .query(
          `SELECT id, voucher_no, entry_date, description, source, status, posted_at
           FROM journal_entries WHERE company_id = ? AND source = 'PAYROLL'
           ORDER BY entry_date DESC, id DESC`
        )
        .all(companyId) as AnyRow[]
      const lines = db
        .query(
          `SELECT l.journal_entry_id, l.account_id, l.memo, l.debit, l.credit,
                  a.code AS account_code, a.name AS account_name
           FROM journal_lines l
           JOIN journal_entries e ON e.id = l.journal_entry_id
           JOIN accounts a ON a.id = l.account_id
           WHERE e.company_id = ? AND e.source = 'PAYROLL'
           ORDER BY l.journal_entry_id, l.line_no`
        )
        .all(companyId) as AnyRow[]
      const byEntry = new Map<number, AnyRow[]>()
      for (const line of lines) {
        const bucket = byEntry.get(line.journal_entry_id) ?? []
        bucket.push(line)
        byEntry.set(line.journal_entry_id, bucket)
      }
      return Response.json({
        journals: entries.map((entry) => ({ ...entry, lines: byEntry.get(entry.id) ?? [] }))
      })
    }],

    ['GET', '/api/payroll/parameters', () => Response.json({
      bpjs: {
        kesehatanCap: 12_000_000,
        jpCap: jpWageCap(new Date().toISOString().slice(0, 7)),
        jhtEmployer: 0.037,
        jhtEmployee: 0.02,
        jpEmployer: 0.02,
        jpEmployee: 0.01,
        jkmEmployer: 0.003,
        kesehatanEmployer: 0.04,
        kesehatanEmployee: 0.01
      },
      terSample: [[5_400_000, terRate('A', 5_400_000)], [10_454_000, terRate('A', 10_454_000)]],
      annualTaxExample: progressiveTax(60_000_000),
      thr: { fullMonths: 12, multiplier: 1, prorated: true }
    })],

    ['GET', '/api/payroll/periods', () => {
      const rows = db
        .query('SELECT * FROM payroll_periods WHERE company_id = ? ORDER BY period DESC')
        .all(companyId)
      return Response.json({ periods: rows })
    }],

    ['POST', '/api/payroll/periods', async (ctx) => {
      assertMaster(ctx, 'Periode gaji dikelola oleh administrator atau kasir.')
      const body = await readJson(ctx.req)
      const period = strField(body, 'period')
      if (!PERIOD_RE.test(period)) throw AppError.badRequest('Periode harus berformat YYYY-MM.')
      const payDate = strField(body, 'pay_date') || lastDayOf(period)
      if (!isValidDate(payDate)) throw AppError.badRequest('Tanggal bayar tidak valid.')
      db.run(
        'INSERT INTO payroll_periods (company_id, period, pay_date) VALUES (?, ?, ?)',
        [companyId, period, payDate]
      )
      const row = db
        .query('SELECT id FROM payroll_periods WHERE company_id = ? AND period = ?')
        .get(companyId, period) as { id: number }
      audit(ctx, 'PAYROLL_PERIOD', row.id, 'CREATED', { period })
      return Response.json({ id: row.id }, { status: 201 })
    }],

    ['DELETE', '/api/payroll/periods/:id', (ctx) => {
      const period = periodOf(intParam(ctx, 'id'))
      if (period.status !== 'DRAFT') {
        throw AppError.badRequest('Periode sudah disetujui atau dibayar; tidak bisa dihapus.')
      }
      const role = actorOf(ctx).role
      if (!['ADMIN', 'SDM', 'PENGGAJIAN'].includes(role)) {
        throw AppError.badRequest('Penghapusan periode harus dilakukan SDM, penggajian, atau admin.')
      }
      db.run('DELETE FROM payroll_periods WHERE id = ? AND company_id = ?', [period.id, companyId])
      audit(ctx, 'PAYROLL_PERIOD', period.id, 'DELETED', { period: period.period })
      return Response.json({ ok: true })
    }],

    ['GET', '/api/payroll/periods/:id/lines', (ctx) => {
      const period = periodOf(intParam(ctx, 'id'))
      const employees = activeEmployeesOf(period)
      const lines = employees.map((employee) => {
        const input = db
          .query('SELECT * FROM payroll_inputs WHERE period_id = ? AND employee_id = ?')
          .get(period.id, employee.id) as AnyRow | null
        const run = db
          .query(
            `SELECT * FROM payroll_runs WHERE period_id = ? AND employee_id = ?
             ORDER BY version DESC LIMIT 1`
          )
          .get(period.id, employee.id) as AnyRow | null
        let stale = false
        if (run) {
          try {
            const { sourceFingerprint } = calculationFor(period, employee)
            const calculation = JSON.parse(String(run.calculation_json || '{}'))
            stale = calculation.sourceFingerprint !== sourceFingerprint
          } catch {
            stale = true
          }
        }
        // Periode yang sudah dibayar tidak bisa dihitung ulang. Perubahan data
        // induk setelah pembayaran (mis. nama bank) tidak boleh memunculkan
        // peringatan "hitung ulang" yang tidak bisa dijalankan.
        if (period.status === 'PAID') stale = false
        return {
          employee,
          input,
          run,
          stale,
          thr_suggestion: suggestThrAmount(
            Number(employee.basic_salary) + Number(employee.fixed_allowance),
            String(employee.join_date),
            lastDayOf(period.period)
          )
        }
      })
      return Response.json({ period, lines })
    }],

    ['GET', '/api/payroll/periods/:id/export', async (ctx) => {
      const period = periodOf(intParam(ctx, 'id'))
      const employees = activeEmployeesOf(period)
      const employeeIds = new Set(employees.map((employee) => Number(employee.id)))
      const runs = new Map(latestRuns(period.id, employeeIds).map((run) => [Number(run.employee_id), run]))
      const inputs = new Map(
        (db
          .query('SELECT * FROM payroll_inputs WHERE company_id = ? AND period_id = ?')
          .all(companyId, period.id) as AnyRow[])
          .map((input) => [Number(input.employee_id), input])
      )
      const company = db.query('SELECT name FROM companies WHERE id = ?').get(companyId) as AnyRow | null
      const totals = periodTotals(period.id)
      const journalIds = [period.accrual_journal_id, period.payment_journal_id].filter(Boolean)
      const journalLines = journalIds.length
        ? (db
          .query(
            `SELECT je.voucher_no, je.entry_date, je.description, a.code AS account_code,
                    a.name AS account_name, l.debit, l.credit, l.memo
             FROM journal_entries je
             JOIN journal_lines l ON l.journal_entry_id = je.id
             JOIN accounts a ON a.id = l.account_id
             WHERE je.id IN (${journalIds.map(() => '?').join(',')})
             ORDER BY je.id, l.id`
          )
          .all(...journalIds) as AnyRow[])
        : []
      const buffer = await buildPayrollWorkbook({
        period,
        employees,
        runs,
        inputs,
        companyName: company?.name || 'Flaekis SIA',
        totals,
        journalLines
      })
      audit(ctx, 'PAYROLL_PERIOD', period.id, 'EXPORTED', { period: period.period })
      return new Response(buffer, {
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="Daftar-Gaji-${period.period}.xlsx"`,
          'Cache-Control': 'no-store'
        }
      })
    }],

    ['PUT', '/api/payroll/periods/:id/inputs/:employeeId', async (ctx) => {
      assertMaster(ctx, 'Input kehadiran dikelola oleh administrator atau kasir.')
      const periodId = intParam(ctx, 'id')
      const employeeId = intParam(ctx, 'employeeId')
      const period = periodOf(periodId)
      if (period.status !== 'DRAFT') throw AppError.badRequest('Periode sudah diproses; input tidak dapat diubah.')
      employeeOf(employeeId)
      const body = await readJson(ctx.req)
      const employee = employeeOf(employeeId)
      const window = activeWindow(employee, period)
      const absent = numField(body, 'absent_days')
      const lateMinutes = numField(body, 'late_minutes')
      const thr = numField(body, 'thr_amount')
      const allowance = numField(body, 'other_allowance')
      const deduction = numField(body, 'other_deduction')
      if (window.activeDays <= 0) throw AppError.badRequest('Karyawan tidak memiliki masa kerja aktif pada periode ini.')
      if (absent < 0 || absent > window.activeDays) {
        throw AppError.badRequest(`Absen harus 0–${window.activeDays} hari pada periode ini.`)
      }
      if (thr < 0 || allowance < 0 || deduction < 0) {
        throw AppError.badRequest('THR, tunjangan lain, dan potongan lain tidak boleh negatif.')
      }
      if (!Number.isInteger(lateMinutes) || lateMinutes < 0 || lateMinutes > 1440) {
        throw AppError.badRequest('Keterlambatan harus bilangan bulat 0 sampai 1440 menit per bulan.')
      }
      state.db.withTransaction(() => {
        db.run(
          `INSERT INTO payroll_inputs
            (company_id, period_id, employee_id, absent_days,
             late_minutes, thr_amount, other_allowance, other_deduction, notes, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now','localtime'), datetime('now','localtime'))
           ON CONFLICT(period_id, employee_id) DO UPDATE SET
             absent_days = excluded.absent_days,
             late_minutes = excluded.late_minutes,
             thr_amount = excluded.thr_amount,
             other_allowance = excluded.other_allowance,
             other_deduction = excluded.other_deduction,
             notes = excluded.notes,
             updated_at = datetime('now','localtime')`,
          [
            companyId, periodId, employeeId, absent, lateMinutes,
            thr, allowance, deduction,
            strField(body, 'notes') || null
          ]
        )
        audit(ctx, 'PAYROLL_INPUT', employeeId, 'UPSERTED', { period: period.period })
      })
      return Response.json({ ok: true })
    }],

    ['POST', '/api/payroll/periods/:id/run', (ctx) => {
      assertMaster(ctx, 'Perhitungan gaji dilakukan oleh administrator atau kasir.')
      const period = periodOf(intParam(ctx, 'id'))
      if (period.status !== 'DRAFT') throw AppError.badRequest('Periode sudah diproses dan tidak dapat dihitung ulang.')
      const employees = activeEmployeesOf(period)

      state.db.withTransaction(() => {
        for (const employee of employees) {
          const { result, sourceFingerprint } = calculationFor(period, employee)
          const versionRow = db
            .query(
              'SELECT COALESCE(MAX(version), 0) AS version FROM payroll_runs WHERE period_id = ? AND employee_id = ?'
            )
            .get(period.id, employee.id) as { version: number }
          const version = Number(versionRow.version) + 1
          db.run(
            `INSERT INTO payroll_runs
              (company_id, period_id, employee_id, version, tax_mode, tax_category, gross_cash,
               thr_amount, other_allowance, bpjs_kesehatan_employee, bpjs_kesehatan_employer, jht_employee, jht_employer,
               jp_employee, jp_employer, jkk_employer, jkm_employer, tax_bruto, pph21, other_deduction,
               net_pay, employer_contribution, employer_cost, calculation_json)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              companyId, period.id, employee.id, version, result.taxMode, result.terCategory,
              result.grossCash, result.thrAmount, result.otherAllowance,
              result.bpjsKesehatanEmployee, result.bpjsKesehatanEmployer,
              result.jhtEmployee, result.jhtEmployer, result.jpEmployee, result.jpEmployer,
              result.jkkEmployer, result.jkmEmployer, result.taxBruto, result.pph21,
              result.otherDeduction, result.netPay, result.employerContribution, result.employerCost,
              JSON.stringify({ ...result.calculation, sourceFingerprint })
            ]
          )
        }
        audit(ctx, 'PAYROLL_PERIOD', period.id, 'CALCULATED', { period: period.period, employees: employees.length })
      })
      return Response.json({ ok: true, employees: employees.length })
    }],

    ['POST', '/api/payroll/periods/:id/approve', async (ctx) => {
      const period = periodOf(intParam(ctx, 'id'))
      if (period.status !== 'DRAFT') throw AppError.badRequest('Periode sudah disetujui atau dibayar.')
      const operatorRole = actorOf(ctx).role
      if (!['ADMIN', 'PENGGAJIAN'].includes(operatorRole)) {
        throw AppError.badRequest('Persetujuan periode harus dilakukan bagian penggajian atau admin.')
      }
      const employees = activeEmployeesOf(period)
      if (employees.length) {
        const placeholders = employees.map(() => '?').join(',')
        const pending = db
          .query(
            `SELECT COUNT(*) AS total FROM payroll_change_requests
             WHERE company_id = ? AND status = 'PENDING' AND employee_id IN (${placeholders})`
          )
          .get(companyId, ...employees.map((employee) => employee.id)) as { total: number }
        if (Number(pending.total) > 0) {
          throw AppError.badRequest(
            'Masih ada perubahan data karyawan yang belum disetujui. Selesaikan persetujuan sebelum menyetujui periode.'
          )
        }
      }
      const runs = assertCurrentRuns(period, employees)
      const totals = runs.reduce(
        (sum, run) => ({
          employees: sum.employees + 1,
          gross: sum.gross + Number(run.gross_cash || 0),
          net: sum.net + Number(run.net_pay || 0),
          tax: sum.tax + Number(run.pph21 || 0),
          bpjs_employee: sum.bpjs_employee + Number(run.bpjs_kesehatan_employee || 0)
            + Number(run.jht_employee || 0) + Number(run.jp_employee || 0),
          bpjs_employer: sum.bpjs_employer + Number(run.employer_contribution || 0),
          other_deduction: sum.other_deduction + Number(run.other_deduction || 0),
          employer_cost: sum.employer_cost + Number(run.employer_cost || 0)
        }),
        {
          employees: 0, gross: 0, net: 0, tax: 0, bpjs_employee: 0,
          bpjs_employer: 0, other_deduction: 0, employer_cost: 0
        }
      )

      const lines: AmountedLine[] = [
        { account_id: accountId('5200'), debit: roundMoney(totals.employer_cost), credit: 0, memo: 'Beban gaji & upah karyawan' },
        { account_id: accountId('2110'), debit: 0, credit: roundMoney(totals.net), memo: 'Gaji bersih yang dibayarkan' },
        { account_id: accountId('2130'), debit: 0, credit: roundMoney(totals.bpjs_employee + totals.bpjs_employer), memo: `Iuran BPJS — karyawan ${rupiahText.format(totals.bpjs_employee)} + perusahaan ${rupiahText.format(totals.bpjs_employer)}` },
        { account_id: accountId('2140'), debit: 0, credit: roundMoney(totals.tax), memo: 'PPh 21 yang dipotong' },
        { account_id: accountId('2150'), debit: 0, credit: roundMoney(totals.other_deduction), memo: 'Potongan lain' }
      ].filter((line) => line.debit > 0 || line.credit > 0)

      let journalId = 0
      state.db.withTransaction(() => {
        journalId = postJournal(
          ctx,
          period.period,
          lastDayOf(period.period),
          `Akrual gaji karyawan periode ${period.period}`,
          lines
        )
        db.run(
          `UPDATE payroll_periods SET status = 'APPROVED', approved_by = ?, approved_at = ?,
           accrual_journal_id = ?, updated_at = datetime('now','localtime') WHERE id = ? AND company_id = ?`,
          [actorOf(ctx).id, localTimestamp(), journalId, period.id, companyId]
        )
        audit(ctx, 'PAYROLL_PERIOD', period.id, 'APPROVED', { period: period.period, journalId, totals, operatorRole })
      })
      return Response.json({ ok: true, journalId })
    }],

    ['POST', '/api/payroll/periods/:id/pay', async (ctx) => {
      const period = periodOf(intParam(ctx, 'id'))
      if (period.status !== 'APPROVED') throw AppError.badRequest('Periode belum disetujui.')
      if (!period.pay_date) throw AppError.badRequest('Tanggal bayar belum ditentukan.')
      const operatorRole = actorOf(ctx).role
      if (!['ADMIN', 'KEUANGAN'].includes(operatorRole)) {
        throw AppError.badRequest('Pembayaran gaji harus dilakukan keuangan atau admin.')
      }
      const checks = db
        .query('SELECT kind, status FROM payroll_control_checks WHERE company_id = ? AND period_id = ?')
        .all(companyId, period.id) as AnyRow[]
      if (!checks.some((check) => check.kind === 'PAYEE_VERIFICATION' && check.status === 'OK')) {
        throw AppError.badRequest('Daftar penerima gaji belum diverifikasi.')
      }
      if (!checks.some((check) => check.kind === 'RECONCILIATION' && check.status === 'OK')) {
        throw AppError.badRequest('Rekonsiliasi gaji dengan catatan akuntansi dan rekening bank belum sesuai.')
      }
      const net = roundMoney(Number(periodTotals(period.id).net))
      if (net <= 0) throw AppError.badRequest('Tidak ada gaji bersih untuk dibayar.')

      const lines: AmountedLine[] = [
        { account_id: accountId('2110'), debit: net, credit: 0, memo: 'Pembayaran gaji bersih' },
        { account_id: accountId('1110'), debit: 0, credit: net, memo: 'Transfer gaji karyawan' }
      ]
      let journalId = 0
      state.db.withTransaction(() => {
        journalId = postJournal(ctx, period.period, period.pay_date, `Pembayaran gaji periode ${period.period}`, lines)
        db.run(
          `UPDATE payroll_periods SET status = 'PAID', paid_by = ?, paid_at = ?,
           payment_journal_id = ?, updated_at = datetime('now','localtime') WHERE id = ? AND company_id = ?`,
          [actorOf(ctx).id, localTimestamp(), journalId, period.id, companyId]
        )
        audit(ctx, 'PAYROLL_PERIOD', period.id, 'PAID', { period: period.period, journalId, net, operatorRole })
      })
      return Response.json({ ok: true, journalId })
    }]
  ]
}

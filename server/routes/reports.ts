// Laporan Buku Besar & Pelaporan (BAB V.pptx bagian F):
// jurnal umum, buku besar per akun, dan neraca saldo — semuanya dibaca dari
// journal_entries/journal_lines yang berstatus POSTED.
import { AppError } from '../errors'
import { roundMoney } from '../domain'
import { type AppState, type Ctx } from '../http/router'

type AnyRow = Record<string, any>
type Handler = (ctx: Ctx) => Response | Promise<Response>

const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/

function periodRange(period: string): { start: string; end: string } {
  const [year, month] = period.split('-').map(Number)
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return {
    start: `${period}-01`,
    end: `${period}-${String(lastDay).padStart(2, '0')}`
  }
}

function readPeriod(ctx: Ctx): string {
  const period = (ctx.query.get('period') || '').trim()
  if (period && !PERIOD_RE.test(period)) {
    throw AppError.badRequest('Periode harus berformat YYYY-MM.')
  }
  return period
}

export function reportsRoutes(state: AppState): Array<[string, string, Handler]> {
  const db = state.db.connection
  const companyId = state.config.companyId

  return [
    // Jurnal umum: seluruh jurnal POSTED (opsional difilter per bulan).
    ['GET', '/api/reports/general-journal', (ctx) => {
      const period = readPeriod(ctx)
      const range = period ? periodRange(period) : null
      const entries = (
        range
          ? db
              .query(
                `SELECT id, voucher_no, entry_date, description, source, status, posted_at
                 FROM journal_entries
                 WHERE company_id = ? AND status = 'POSTED' AND entry_date BETWEEN ? AND ?
                 ORDER BY entry_date, id`
              )
              .all(companyId, range.start, range.end)
          : db
              .query(
                `SELECT id, voucher_no, entry_date, description, source, status, posted_at
                 FROM journal_entries
                 WHERE company_id = ? AND status = 'POSTED'
                 ORDER BY entry_date, id`
              )
              .all(companyId)
      ) as AnyRow[]

      const lines = (
        range
          ? db
              .query(
                `SELECT l.journal_entry_id, l.line_no, l.memo, l.debit, l.credit,
                        a.id AS account_id, a.code AS account_code, a.name AS account_name
                 FROM journal_lines l
                 JOIN journal_entries e ON e.id = l.journal_entry_id
                 JOIN accounts a ON a.id = l.account_id
                 WHERE e.company_id = ? AND e.status = 'POSTED' AND e.entry_date BETWEEN ? AND ?
                 ORDER BY l.journal_entry_id, l.line_no`
              )
              .all(companyId, range.start, range.end)
          : db
              .query(
                `SELECT l.journal_entry_id, l.line_no, l.memo, l.debit, l.credit,
                        a.id AS account_id, a.code AS account_code, a.name AS account_name
                 FROM journal_lines l
                 JOIN journal_entries e ON e.id = l.journal_entry_id
                 JOIN accounts a ON a.id = l.account_id
                 WHERE e.company_id = ? AND e.status = 'POSTED'
                 ORDER BY l.journal_entry_id, l.line_no`
              )
              .all(companyId)
      ) as AnyRow[]

      const byEntry = new Map<number, AnyRow[]>()
      for (const line of lines) {
        const bucket = byEntry.get(line.journal_entry_id) ?? []
        bucket.push(line)
        byEntry.set(line.journal_entry_id, bucket)
      }

      let totalDebit = 0
      let totalCredit = 0
      const journals = entries.map((entry) => {
        const entryLines = byEntry.get(entry.id) ?? []
        const debit = roundMoney(entryLines.reduce((sum, line) => sum + Number(line.debit || 0), 0))
        const credit = roundMoney(entryLines.reduce((sum, line) => sum + Number(line.credit || 0), 0))
        totalDebit = roundMoney(totalDebit + debit)
        totalCredit = roundMoney(totalCredit + credit)
        return { ...entry, lines: entryLines, debit, credit, balanced: Math.abs(debit - credit) < 0.005 }
      })

      return Response.json({
        period: period || null,
        journals,
        totals: { debit: totalDebit, credit: totalCredit, balanced: Math.abs(totalDebit - totalCredit) < 0.005 }
      })
    }],

    // Buku besar: mutasi satu akun + saldo berjalan (opsional per bulan).
    ['GET', '/api/reports/general-ledger', (ctx) => {
      const period = readPeriod(ctx)
      const accountId = Number(ctx.query.get('account_id') || 0)
      if (!Number.isInteger(accountId) || accountId <= 0) {
        throw AppError.badRequest('Pilih akun buku besar terlebih dahulu.')
      }
      const account = db
        .query(
          `SELECT id, code, name, account_group, account_subtype, normal_balance
           FROM accounts WHERE id = ? AND company_id = ?`
        )
        .get(accountId, companyId) as AnyRow | null
      if (!account) throw AppError.notFound('Akun buku besar tidak ditemukan.')

      const range = period ? periodRange(period) : { start: '0000-01-01', end: '9999-12-31' }
      const openingRow = db
        .query(
          `SELECT COALESCE(SUM(l.debit), 0) AS debit, COALESCE(SUM(l.credit), 0) AS credit
           FROM journal_lines l JOIN journal_entries e ON e.id = l.journal_entry_id
           WHERE l.account_id = ? AND e.company_id = ? AND e.status = 'POSTED' AND e.entry_date < ?`
        )
        .get(accountId, companyId, range.start) as { debit: number; credit: number }
      const openingBalance = roundMoney(Number(openingRow.debit) - Number(openingRow.credit))

      const rawLines = db
        .query(
          `SELECT e.id AS entry_id, e.voucher_no, e.entry_date, e.description, e.source,
                  l.memo, l.debit, l.credit
           FROM journal_lines l JOIN journal_entries e ON e.id = l.journal_entry_id
           WHERE l.account_id = ? AND e.company_id = ? AND e.status = 'POSTED'
             AND e.entry_date BETWEEN ? AND ?
           ORDER BY e.entry_date, e.id, l.line_no`
        )
        .all(accountId, companyId, range.start, range.end) as AnyRow[]

      let running = openingBalance
      let debitTotal = 0
      let creditTotal = 0
      const lines = rawLines.map((line) => {
        const debit = roundMoney(Number(line.debit || 0))
        const credit = roundMoney(Number(line.credit || 0))
        debitTotal = roundMoney(debitTotal + debit)
        creditTotal = roundMoney(creditTotal + credit)
        running = roundMoney(running + debit - credit)
        return { ...line, debit, credit, balance: running }
      })
      const closingBalance = roundMoney(openingBalance + debitTotal - creditTotal)
      const side = (value: number): string | null =>
        value > 0 ? 'DEBIT' : value < 0 ? 'KREDIT' : null

      return Response.json({
        account: {
          id: account.id,
          code: account.code,
          name: account.name,
          account_group: account.account_group,
          account_subtype: account.account_subtype,
          normal_balance: account.normal_balance
        },
        period: period || null,
        opening_balance: openingBalance,
        opening_side: side(openingBalance),
        lines,
        debit_total: debitTotal,
        credit_total: creditTotal,
        closing_balance: closingBalance,
        closing_side: side(closingBalance)
      })
    }],

    // Neraca saldo: saldo akhir semua akun per akhir periode (kumulatif).
    ['GET', '/api/reports/trial-balance', (ctx) => {
      const period = readPeriod(ctx)
      const end = period ? periodRange(period).end : '9999-12-31'
      const accounts = db
        .query(
          `SELECT a.id, a.code, a.name, a.account_group, a.normal_balance,
             COALESCE((SELECT SUM(l.debit) FROM journal_lines l
                       JOIN journal_entries e ON e.id = l.journal_entry_id
                       WHERE l.account_id = a.id AND e.company_id = a.company_id
                         AND e.status = 'POSTED' AND e.entry_date <= ?), 0) AS debit,
             COALESCE((SELECT SUM(l.credit) FROM journal_lines l
                       JOIN journal_entries e ON e.id = l.journal_entry_id
                       WHERE l.account_id = a.id AND e.company_id = a.company_id
                         AND e.status = 'POSTED' AND e.entry_date <= ?), 0) AS credit
           FROM accounts a
           WHERE a.company_id = ? AND a.is_active = 1
           ORDER BY a.code`
        )
        .all(end, end, companyId) as AnyRow[]

      let totalDebit = 0
      let totalCredit = 0
      let totalDebitBalance = 0
      let totalCreditBalance = 0
      const rows = accounts.map((account) => {
        const debit = roundMoney(Number(account.debit || 0))
        const credit = roundMoney(Number(account.credit || 0))
        const balance = roundMoney(debit - credit)
        const debitBalance = balance > 0 ? balance : 0
        const creditBalance = balance < 0 ? roundMoney(-balance) : 0
        totalDebit = roundMoney(totalDebit + debit)
        totalCredit = roundMoney(totalCredit + credit)
        totalDebitBalance = roundMoney(totalDebitBalance + debitBalance)
        totalCreditBalance = roundMoney(totalCreditBalance + creditBalance)
        return {
          account_id: account.id,
          code: account.code,
          name: account.name,
          account_group: account.account_group,
          normal_balance: account.normal_balance,
          debit,
          credit,
          balance,
          debit_balance: debitBalance,
          credit_balance: creditBalance
        }
      })

      return Response.json({
        period: period || null,
        as_of: period ? end : null,
        rows,
        totals: {
          debit: totalDebit,
          credit: totalCredit,
          debit_balance: totalDebitBalance,
          credit_balance: totalCreditBalance
        },
        balanced: Math.abs(totalDebitBalance - totalCreditBalance) < 0.005
      })
    }]
  ]
}

// Uji lapisan database — menjalankan dengan `bun test server/`.
import { afterAll, describe, expect, it } from 'bun:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Db } from './db'

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'flaekis-db-test-'))
const dbFile = path.join(tmpDir, 'flaekis.sqlite')

afterAll(() => {
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  } catch {
    /* abaikan */
  }
})

describe('Db.bootstrap', () => {
  it('membuat skema siklus pendapatan dan penggajian', () => {
    const db = Db.open(dbFile)
    db.bootstrap(1, 'Flakies Uji', 'Operator Uji')
    const tables = db.connection
      .query("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all() as { name: string }[]
    const names = tables.map((t) => t.name)
    for (const table of [
      'companies',
      'users',
      'accounts',
      'accounting_periods',
      'journal_entries',
      'journal_lines',
      'audit_logs',
      'revenue_menu_items',
      'revenue_privacy_tables',
      'revenue_maids',
      'revenue_private_services',
      'revenue_orders',
      'revenue_order_items',
      'revenue_order_events',
      'payroll_employees',
      'payroll_periods',
      'payroll_inputs',
      'payroll_runs',
      'payroll_change_requests',
      'payroll_documents',
      'payroll_control_checks'
    ]) {
      expect(names).toContain(table)
    }
    const orderColumns = db.connection.query('PRAGMA table_info(revenue_orders)').all() as Array<{
      name: string
    }>
    expect(orderColumns.map((column) => column.name)).not.toContain('customer_name')
    // Tabel siklus lama yang sudah tidak dipakai tidak boleh muncul lagi.
    expect(names).not.toContain('revenue_customers')
    expect(names).not.toContain('purchase_suppliers')
    expect(names).not.toContain('import_batches')
    expect(names).not.toContain('music_tracks')
  })

  it('menyemai sembilan akun dan 24 periode (tahun ini dan berikutnya)', () => {
    const db = Db.open(dbFile)
    db.bootstrap(1, 'Flakies Uji', 'Operator Uji')
    const accounts = db.connection.query('SELECT COUNT(*) AS c FROM accounts').get() as { c: number }
    const periods = db.connection
      .query('SELECT COUNT(*) AS c FROM accounting_periods')
      .get() as { c: number }
    expect(accounts.c).toBe(9)
    expect(periods.c).toBe(24)

    const codes = db.connection
      .query('SELECT code FROM accounts ORDER BY code')
      .all() as Array<{ code: string }>
    expect(codes.map((row) => row.code)).toEqual([
      '1110',
      '1120',
      '2110',
      '2130',
      '2140',
      '2150',
      '4100',
      '4110',
      '5200'
    ])
  })

  it('menyemai akun peran dan idempoten saat diulang', () => {
    const db = Db.open(dbFile)
    db.bootstrap(1, 'Flakies Uji', 'Operator Uji')
    const users = db.connection.query('SELECT role FROM users').all() as Array<{ role: string }>
    const roles = users.map((user) => user.role)
    for (const role of [
      'ADMIN',
      'KASIR',
      'MAID',
      'AKUNTANSI',
      'SDM',
      'PENGGAJIAN',
      'KEUANGAN',
      'SDM_MANAGER'
    ]) {
      expect(roles).toContain(role)
    }

    // Pemanggilan kedua tidak menggandakan apa pun.
    db.bootstrap(1, 'Flakies Uji', 'Operator Uji')
    const usersAgain = db.connection.query('SELECT COUNT(*) AS c FROM users').get() as { c: number }
    const accountsAgain = db.connection.query('SELECT COUNT(*) AS c FROM accounts').get() as {
      c: number
    }
    expect(usersAgain.c).toBe(8)
    expect(accountsAgain.c).toBe(9)
  })

  it('menyemai data induk kafe satu kali saja', () => {
    const db = Db.open(dbFile)
    db.bootstrap(1, 'Flakies Uji', 'Operator Uji')
    db.bootstrap(1, 'Flakies Uji', 'Operator Uji')
    const count = (table: string): number =>
      (db.connection.query(`SELECT COUNT(*) AS c FROM ${table}`).get() as { c: number }).c
    expect(count('revenue_menu_items')).toBe(10)
    expect(count('revenue_privacy_tables')).toBe(4)
    const capacities = (
      db.connection.query('SELECT capacity FROM revenue_privacy_tables ORDER BY table_code').all() as Array<{
        capacity: number
      }>
    ).map((row) => row.capacity)
    expect(capacities).toEqual([2, 2, 2, 2])
    expect(count('revenue_maids')).toBe(4)
    expect(count('revenue_private_services')).toBe(3)
    const serviceNames = (
      db.connection.query('SELECT name FROM revenue_private_services ORDER BY service_code').all() as Array<{
        name: string
      }>
    ).map((row) => row.name)
    expect(serviceNames).toEqual(['Time with Maid', 'Private Room Session', 'Birthday Surprise'])
  })
})

describe('Db.withTransaction', () => {
  it('melakukan rollback saat ada galat', () => {
    const db = Db.open(dbFile)
    db.bootstrap(1, 'Flakies Uji', 'Operator Uji')
    expect(() =>
      db.withTransaction(() => {
        db.connection.run("INSERT INTO companies (id, name) VALUES (99, 'Sementara')")
        throw new Error('sengaja gagal')
      })
    ).toThrow('sengaja gagal')
    const company = db.connection.query('SELECT id FROM companies WHERE id = 99').get()
    expect(company).toBeNull()
  })
})

describe('Db.clean', () => {
  it('membersihkan transaksi penggajian dan jurnal tertaut tanpa menghapus data induk', () => {
    const db = Db.open(dbFile)
    db.bootstrap(1, 'Flakies Uji', 'Operator Uji')
    const journal = db.connection.run(
      `INSERT INTO journal_entries (company_id, period_id, voucher_no, entry_date, description, source, status, created_by)
       VALUES (1, 1, 'PAY-TEST-1', '2026-10-01', 'Uji', 'PAYROLL', 'POSTED', 1)`
    )
    const journalId = Number(journal.lastInsertRowid)
    db.connection.run(
      `INSERT INTO journal_lines (journal_entry_id, account_id, line_no, debit, credit)
       VALUES (?, 1, 1, 100000, 0), (?, 2, 2, 0, 100000)`,
      [journalId, journalId]
    )
    db.connection.run(
      `INSERT INTO payroll_periods (company_id, period, accrual_journal_id)
       VALUES (1, '2026-10', ?)`,
      [journalId]
    )
    db.connection.run(
      `INSERT INTO payroll_employees (company_id, employee_code, name, join_date, basic_salary)
       VALUES (1, 'EMP-TEST', 'Karyawan Uji', '2026-01-01', 5000000)`
    )
    db.audit(1, 1, 'JOURNAL_ENTRY', journalId, 'CREATED', { uji: true })

    const { before, after } = db.clean(1)
    expect(before.payroll_periods).toBe(1)
    expect(before.journal_entries).toBe(1)
    expect(before.journal_lines).toBe(2)
    expect(after.payroll_periods).toBe(0)
    expect(after.journal_entries).toBe(0)
    expect(after.journal_lines).toBe(0)
    expect(after.audit_logs).toBe(0)

    const accounts = db.connection.query('SELECT COUNT(*) AS c FROM accounts').get() as { c: number }
    const employees = db.connection.query('SELECT COUNT(*) AS c FROM payroll_employees').get() as {
      c: number
    }
    const periods = db.connection
      .query('SELECT COUNT(*) AS c FROM accounting_periods')
      .get() as { c: number }
    const menu = db.connection.query('SELECT COUNT(*) AS c FROM revenue_menu_items').get() as {
      c: number
    }
    expect(accounts.c).toBe(9)
    expect(employees.c).toBe(1)
    expect(periods.c).toBe(24)
    expect(menu.c).toBe(10)
  })
})

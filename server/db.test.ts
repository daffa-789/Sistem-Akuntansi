// Uji lapisan database — menjalankan dengan `bun test server/`.
import { afterAll, describe, expect, it } from 'bun:test'
import { Database } from 'bun:sqlite'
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
    const maidColumns = db.connection.query('PRAGMA table_info(revenue_maids)').all() as Array<{
      name: string
      dflt_value: string | null
    }>
    const statusColumn = maidColumns.find((column) => column.name === 'status')
    expect(statusColumn).toBeTruthy()
    expect(statusColumn?.dflt_value).toContain('SIAP')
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
    const tableRows = db.connection
      .query('SELECT name, capacity FROM revenue_privacy_tables ORDER BY table_code')
      .all() as Array<{ name: string; capacity: number }>
    expect(tableRows.map((row) => row.name)).toEqual(['Meja 1', 'Meja 2', 'Meja 3', 'Meja 4'])
    expect(tableRows.map((row) => row.capacity)).toEqual([2, 2, 2, 2])
    expect(count('revenue_maids')).toBe(4)
    const maidStatuses = (
      db.connection.query('SELECT status FROM revenue_maids ORDER BY maid_code').all() as Array<{
        status: string
      }>
    ).map((row) => row.status)
    expect(maidStatuses).toEqual(['SIAP', 'SIAP', 'SIAP', 'SIAP'])
    // Karyawan awal: 4 maid kanon HoYoverse + staf pengisi kafe lainnya.
    expect(count('payroll_employees')).toBe(8)
    const employeeRows = db.connection
      .query('SELECT employee_code, name, department, position, basic_salary, fixed_allowance FROM payroll_employees ORDER BY id')
      .all() as Array<{
        employee_code: string
        name: string
        department: string
        position: string
        basic_salary: number
        fixed_allowance: number
      }>
    expect(employeeRows.map((row) => row.name)).toEqual([
      'Corin Wickes', 'Rina', 'Noelle', 'Ellen Joe',
      'Perlica', 'Xiangli Yao', 'Chen Qianyu', 'Zhongli'
    ])
    const maidNames = (
      db.connection.query('SELECT name FROM revenue_maids ORDER BY maid_code').all() as Array<{
        name: string
      }>
    ).map((row) => row.name)
    expect(maidNames).toEqual(['Corin Wickes', 'Rina', 'Noelle', 'Ellen Joe'])
    expect(employeeRows.map((row) => row.employee_code)).toEqual([
      'MAI-001', 'MAI-002', 'MAI-003', 'MAI-004', 'KAS-001', 'BAR-001', 'DAP-001', 'MAN-001'
    ])
    expect(employeeRows.map((row) => row.department)).toEqual([
      'Maid', 'Maid', 'Maid', 'Maid', 'Kasir', 'Barista', 'Dapur', 'Manajemen'
    ])
    expect(employeeRows.every((row) => row.position === '')).toBe(true)
    expect(employeeRows.every((row) => row.basic_salary > 0 && row.fixed_allowance > 0)).toBe(true)
    expect(count('revenue_private_services')).toBe(4)
    const serviceNames = (
      db.connection.query('SELECT name FROM revenue_private_services ORDER BY service_code').all() as Array<{
        name: string
      }>
    ).map((row) => row.name)
    expect(serviceNames).toEqual(['Time with Maid', 'Private Room Session', 'Birthday Surprise', 'Cheki'])
  })

  it('memigrasikan database lama: menambah kolom status maid dan mengganti nama meja bawaan', () => {
    const legacyFile = path.join(tmpDir, 'legacy.sqlite')
    const raw = new Database(legacyFile, { create: true })
    raw.run(`CREATE TABLE revenue_maids (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      maid_code TEXT NOT NULL,
      name TEXT NOT NULL,
      specialty TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      UNIQUE(company_id, maid_code)
    )`)
    raw.run("INSERT INTO revenue_maids (company_id, maid_code, name) VALUES (1, 'M001', 'Sakura')")
    raw.run(`CREATE TABLE revenue_privacy_tables (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      table_code TEXT NOT NULL,
      name TEXT NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 2,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      UNIQUE(company_id, table_code)
    )`)
    raw.run(
      `INSERT INTO revenue_privacy_tables (company_id, table_code, name, capacity) VALUES
        (1, 'P1', 'Meja Sakura', 4),
        (1, 'P2', 'Meja Mochi', 4),
        (1, 'P3', 'Meja Hanami', 4),
        (1, 'P4', 'Meja Kawaii', 4)`
    )
    raw.run(`CREATE TABLE payroll_employees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      employee_code TEXT NOT NULL,
      name TEXT NOT NULL,
      department TEXT NOT NULL DEFAULT '',
      position TEXT NOT NULL DEFAULT '',
      employment_type TEXT NOT NULL DEFAULT 'PKWTT',
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      join_date TEXT NOT NULL,
      exit_date TEXT NULL,
      bank_name TEXT NULL,
      bank_account TEXT NULL,
      basic_salary REAL NOT NULL DEFAULT 0,
      fixed_allowance REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      UNIQUE(company_id, employee_code)
    )`)
    raw.run(
      `INSERT INTO payroll_employees
        (company_id, employee_code, name, department, position, join_date, basic_salary, fixed_allowance)
       VALUES (1, 'PEL-MAI-001', 'Sakura', 'Pelayanan', 'Maid', '2025-01-15', 2600000, 250000)`
    )
    raw.close()

    const db = Db.open(legacyFile)
    db.bootstrap(1, 'Flakies Uji', 'Operator Uji')
    const maidColumns = db.connection.query('PRAGMA table_info(revenue_maids)').all() as Array<{
      name: string
    }>
    expect(maidColumns.map((column) => column.name)).toContain('status')
    const maid = db.connection.query('SELECT status FROM revenue_maids WHERE maid_code = ?').get('M001') as {
      status: string
    }
    expect(maid.status).toBe('SIAP')
    const tables = db.connection
      .query('SELECT name, capacity FROM revenue_privacy_tables ORDER BY table_code')
      .all() as Array<{ name: string; capacity: number }>
    expect(tables.map((row) => row.name)).toEqual(['Meja 1', 'Meja 2', 'Meja 3', 'Meja 4'])
    expect(tables.every((row) => row.capacity === 2)).toBe(true)
    const employee = db.connection
      .query('SELECT employee_code, name, department, position FROM payroll_employees WHERE employee_code = ?')
      .get('MAI-001') as { employee_code: string; name: string; department: string; position: string }
    expect(employee).toEqual({
      employee_code: 'MAI-001', name: 'Corin Wickes', department: 'Maid', position: ''
    })
    const legacyMaid = db.connection
      .query('SELECT name FROM revenue_maids WHERE maid_code = ?')
      .get('M001') as { name: string }
    expect(legacyMaid.name).toBe('Corin Wickes')
    const noelle = db.connection.query('SELECT name FROM revenue_maids WHERE maid_code = ?').get('M003') as {
      name: string
    }
    expect(noelle.name).toBe('Noelle')
    db.connection.close()
  })

  it('memigrasikan nama maid lama (Jinhsi, Kafka, Astra Yao) ke nama maid kanon HoYoverse', () => {
    const file = path.join(tmpDir, 'legacy-names.sqlite')
    const db = Db.open(file)
    db.bootstrap(1, 'Flakies Uji', 'Operator Uji')
    // Database yang dibuat sebelum pergantian nama: nama maid masih versi sebelumnya.
    db.connection.run(
      `UPDATE revenue_maids SET name = CASE maid_code
         WHEN 'M001' THEN 'Jinhsi' WHEN 'M002' THEN 'Kafka' WHEN 'M003' THEN 'Astra Yao'
       END WHERE maid_code IN ('M001', 'M002', 'M003')`
    )
    db.connection.run(
      `UPDATE payroll_employees SET name = CASE employee_code
         WHEN 'MAI-001' THEN 'Jinhsi' WHEN 'MAI-002' THEN 'Kafka' WHEN 'MAI-003' THEN 'Astra Yao'
         WHEN 'KAS-001' THEN 'Rina'
       END WHERE employee_code IN ('MAI-001', 'MAI-002', 'MAI-003', 'KAS-001')`
    )

    // Bootstrap ulang harus mengganti nama lama tanpa menimpa maid "Rina" menjadi Perlica.
    db.bootstrap(1, 'Flakies Uji', 'Operator Uji')
    const maids = db.connection
      .query('SELECT maid_code, name FROM revenue_maids ORDER BY maid_code')
      .all() as Array<{ maid_code: string; name: string }>
    expect(maids).toEqual([
      { maid_code: 'M001', name: 'Corin Wickes' },
      { maid_code: 'M002', name: 'Rina' },
      { maid_code: 'M003', name: 'Noelle' },
      { maid_code: 'M004', name: 'Ellen Joe' }
    ])
    const employees = db.connection
      .query(
        "SELECT employee_code, name FROM payroll_employees WHERE employee_code IN ('MAI-001', 'MAI-002', 'MAI-003', 'KAS-001') ORDER BY employee_code"
      )
      .all() as Array<{ employee_code: string; name: string }>
    expect(employees).toEqual([
      { employee_code: 'KAS-001', name: 'Perlica' },
      { employee_code: 'MAI-001', name: 'Corin Wickes' },
      { employee_code: 'MAI-002', name: 'Rina' },
      { employee_code: 'MAI-003', name: 'Noelle' }
    ])
    // Bootstrap berikutnya tetap idempoten: Rina tidak berubah menjadi Perlica.
    db.bootstrap(1, 'Flakies Uji', 'Operator Uji')
    const rina = db.connection
      .query("SELECT name FROM revenue_maids WHERE maid_code = 'M002'")
      .get() as { name: string }
    expect(rina.name).toBe('Rina')
    db.connection.close()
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
    db.connection.run("UPDATE revenue_maids SET status = 'DITUGASKAN' WHERE maid_code = 'M001'")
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
    expect(employees.c).toBe(9)
    expect(periods.c).toBe(24)
    expect(menu.c).toBe(10)
    const maid = db.connection.query("SELECT status FROM revenue_maids WHERE maid_code = 'M001'").get() as {
      status: string
    }
    expect(maid.status).toBe('SIAP')
  })
})

// Lapisan database Flaekis SIA (bun:sqlite).
//
// Bootstrap bersifat idempoten: skema, akun, pengguna demo, periode akuntansi,
// dan data induk kafe (menu, meja privasi, maid, layanan) hanya dibuat sekali.
import { Database } from 'bun:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import { SCHEMA_SQL } from './schema'
import { DEMO_PASSWORD, DEMO_USERS, hashPassword } from './auth'

export interface TableCounts {
  orders: number
  order_items: number
  payroll_periods: number
  payroll_runs: number
  journal_entries: number
  journal_lines: number
  audit_logs: number
}

/** Bagan akun minimum yang benar-benar dipakai siklus pendapatan & penggajian. */
export const SEED_ACCOUNTS = [
  ['1110', 'Kas di Bank', 'ASSET', 'BANK', 'DEBIT', 1],
  ['1120', 'Kas di Tangan', 'ASSET', 'CASH', 'DEBIT', 1],
  ['4100', 'Pendapatan Menu & Minuman', 'REVENUE', 'OPERATING_REVENUE', 'CREDIT', 0],
  ['4110', 'Pendapatan Layanan Maid Privat', 'REVENUE', 'OPERATING_REVENUE', 'CREDIT', 0],
  ['2110', 'Utang Gaji', 'LIABILITY', 'PAYABLE', 'CREDIT', 0],
  ['2130', 'Utang BPJS', 'LIABILITY', 'PAYABLE', 'CREDIT', 0],
  ['2140', 'Utang PPh 21', 'LIABILITY', 'PAYABLE', 'CREDIT', 0],
  ['2150', 'Utang Potongan Lain', 'LIABILITY', 'PAYABLE', 'CREDIT', 0],
  ['5200', 'Beban Gaji & Upah', 'EXPENSE', 'SALARY', 'DEBIT', 0]
] as const

export const SEED_MENU = [
  ['SB-01', 'Butterplain Saltbread', 'SALTBREAD', 'Classic saltbread, warm golden crust, best enjoyed fresh.', 15000, '/menu/saltbread-butterplain.jpg'],
  ['SB-02', 'Chocomint Saltbread', 'SALTBREAD', 'Cool mint drizzle over rich cocoa dough.', 18000, '/menu/saltbread-chocomint.jpg'],
  ['SB-03', 'Choco Mochi Saltbread', 'SALTBREAD', 'Soft stretchy mochi, melted dark glaze.', 18000, '/menu/saltbread-chocomochi.jpg'],
  ['SB-04', 'Garlic Creamy Saltbread', 'SALTBREAD', 'Roasted garlic aroma, rich cream cheese.', 19000, '/menu/saltbread-garlic.jpg'],
  ['SB-05', 'Egg Mayo Saltbread', 'SALTBREAD', 'Creamy egg salad, warm spicy mayo.', 18000, '/menu/saltbread-eggmayo.jpg'],
  ['SB-06', 'Pistachio Kunafa Saltbread', 'SALTBREAD', 'Crispy kunafa strands, roasted pistachio.', 22000, '/menu/saltbread-pistachio.jpg'],
  ['UB-01', 'Miruku Ube', 'MINUMAN', 'Ube series — creamy milk, original potion.', 19000, '/menu/ubee-miruku.jpg'],
  ['UB-02', 'Ube Choco', 'MINUMAN', 'Ube series — cocoa elixir.', 21000, '/menu/ubee-choco.jpg'],
  ['UB-03', 'Ube Pistachio', 'MINUMAN', 'Ube series — nutty buff.', 21000, '/menu/ubee-pistachio.jpg'],
  ['UB-04', 'Ube Matcha', 'MINUMAN', 'Ube series — matcha combo.', 21000, '/menu/ubee-matcha.jpg']
] as const

export const SEED_TABLES = [
  ['P1', 'Meja 1', 2],
  ['P2', 'Meja 2', 2],
  ['P3', 'Meja 3', 2],
  ['P4', 'Meja 4', 2]
] as const

/** Empat maid bawaan: karakter maid kanon HoYoverse (ZZZ & Genshin Impact). */
export const SEED_MAIDS = [
  ['M001', 'Corin Wickes'],
  ['M002', 'Rina'],
  ['M003', 'Noelle'],
  ['M004', 'Ellen Joe']
] as const

/** Data karyawan awal: empat maid kanon HoYoverse + staf non-maid (WuWa, Endfield, Genshin). */
export const SEED_EMPLOYEES = [
  ['MAI-001', 'Corin Wickes', 'Maid', '', 'PKWTT', '2025-01-15', 2_600_000, 250_000, 'BRI', '001234567801'],
  ['MAI-002', 'Rina', 'Maid', '', 'PKWTT', '2025-03-01', 2_400_000, 200_000, 'BCA', '001234567802'],
  ['MAI-003', 'Noelle', 'Maid', '', 'PKWTT', '2025-06-10', 2_400_000, 200_000, 'BRI', '001234567803'],
  ['MAI-004', 'Ellen Joe', 'Maid', '', 'PKWT', '2025-09-01', 2_300_000, 150_000, 'Mandiri', '001234567804'],
  ['KAS-001', 'Perlica', 'Kasir', '', 'PKWTT', '2025-02-01', 2_500_000, 200_000, 'BCA', '001234567805'],
  ['BAR-001', 'Xiangli Yao', 'Barista', '', 'PKWTT', '2025-04-15', 2_600_000, 200_000, 'BRI', '001234567806'],
  ['DAP-001', 'Chen Qianyu', 'Dapur', '', 'PKWTT', '2025-05-01', 2_700_000, 250_000, 'Mandiri', '001234567807'],
  ['MAN-001', 'Zhongli', 'Manajemen', '', 'PKWTT', '2025-01-05', 4_000_000, 500_000, 'BRI', '001234567808']
] as const

export const SEED_SERVICES = [
  ['PS-01', 'Time with Maid', 'Sesi kebersamaan santai bersama maid selama 30 menit.', 30, 75000],
  ['PS-02', 'Private Room Session', 'Layanan maid privat di meja privasi selama 60 menit.', 60, 140000],
  ['PS-03', 'Birthday Surprise', 'Perayaan ulang tahun privat bersama maid selama 90 menit.', 90, 210000],
  ['PS-04', 'Cheki', 'Sesi foto polaroid bersama maid (cheki) di meja privasi, termasuk 1 lembar cetak foto.', 15, 50000]
] as const

export class Db {
  private constructor(private readonly db: Database) {}

  static open(databaseFile: string): Db {
    const parent = path.dirname(databaseFile)
    if (parent && parent !== '.') {
      fs.mkdirSync(parent, { recursive: true })
    }
    const db = new Database(databaseFile, { create: true })
    db.run('PRAGMA foreign_keys = ON')
    db.run('PRAGMA journal_mode = WAL')
    db.run('PRAGMA busy_timeout = 5000')
    return new Db(db)
  }

  /** Koneksi mentah untuk pemakaian luar (query langsung). */
  get connection(): Database {
    return this.db
  }

  /** Bungkus satu rangkaian pernyataan dalam satu transaksi. */
  withTransaction<T>(fn: () => T): T {
    this.db.run('BEGIN IMMEDIATE')
    try {
      const result = fn()
      this.db.run('COMMIT')
      return result
    } catch (err) {
      try {
        this.db.run('ROLLBACK')
      } catch {
        /* transaksi sudah tidak aktif */
      }
      throw err
    }
  }

  bootstrap(companyId: number, companyName: string, _operatorName: string): void {
    this.withTransaction(() => {
      const cleanSql = SCHEMA_SQL.split('\n')
        .filter((line) => !line.trimStart().startsWith('--'))
        .join('\n')
      for (const stmt of cleanSql.split(';')) {
        const s = stmt.trim()
        if (s) this.db.run(s)
      }

      // Migrasi skema: field nama pelanggan sudah dihapus dari pesanan.
      // ALTER TABLE IF EXISTS tidak tersedia di SQLite, jadi periksa PRAGMA.
      const orderColumns = this.db.query('PRAGMA table_info(revenue_orders)').all() as Array<{
        name: string
      }>
      if (orderColumns.some((column) => column.name === 'customer_name')) {
        this.db.run('ALTER TABLE revenue_orders DROP COLUMN customer_name')
      }
      if (!orderColumns.some((column) => column.name === 'cheki_addon')) {
        this.db.run('ALTER TABLE revenue_orders ADD COLUMN cheki_addon INTEGER NOT NULL DEFAULT 0')
        this.db.run('ALTER TABLE revenue_orders ADD COLUMN cheki_price REAL NOT NULL DEFAULT 0')
      }

      // Migrasi skema: maid perlu status SIAP / DITUGASKAN / DILAYANI agar
      // daftar pilihan maid di kasir hanya menampilkan yang benar-benar siap.
      const maidColumns = this.db.query('PRAGMA table_info(revenue_maids)').all() as Array<{
        name: string
      }>
      if (!maidColumns.some((column) => column.name === 'status')) {
        this.db.run("ALTER TABLE revenue_maids ADD COLUMN status TEXT NOT NULL DEFAULT 'SIAP'")
        // Status awal mengikuti pesanan yang masih aktif, bila ada.
        this.db.run("UPDATE revenue_maids SET status = 'SIAP'")
        this.db.run(
          `UPDATE revenue_maids SET status = 'DITUGASKAN'
           WHERE id IN (SELECT maid_id FROM revenue_orders WHERE maid_id IS NOT NULL AND status = 'DITUGASKAN')`
        )
        this.db.run(
          `UPDATE revenue_maids SET status = 'DILAYANI'
           WHERE id IN (SELECT maid_id FROM revenue_orders WHERE maid_id IS NOT NULL AND status = 'DILAYANI')`
        )
      }

      this.db.run(
        "INSERT OR IGNORE INTO companies (id, name, currency) VALUES (?, ?, 'IDR')",
        [companyId, companyName]
      )
      this.db.run(
        `UPDATE companies SET name = ?, updated_at = datetime('now','localtime')
         WHERE id = ? AND name IN ('Maid Caffe Finova', 'PT Finova Penggajian Indonesia', 'PT Finova Akuntansi Indonesia')`,
        [companyName, companyId]
      )

      // Setiap peran memiliki akun sendiri; layar login hanya menampilkan admin.
      for (const demo of DEMO_USERS) {
        const exists = this.db.query('SELECT id FROM users WHERE email = ?').get(demo.email)
        if (!exists) {
          this.db.run(
            `INSERT INTO users (company_id, name, email, password_hash, role, is_active)
             VALUES (?, ?, ?, ?, ?, 1)`,
            [companyId, demo.name, demo.email, hashPassword(DEMO_PASSWORD), demo.role]
          )
        }
        this.db.run(
          'UPDATE users SET role = ?, is_active = 1 WHERE company_id = ? AND email = ?',
          [demo.role, companyId, demo.email]
        )
      }

      // Bagan akun minimum.
      for (const [code, name, group, subtype, normal, isCash] of SEED_ACCOUNTS) {
        this.db.run(
          `INSERT OR IGNORE INTO accounts
            (company_id, code, name, account_group, account_subtype, normal_balance, cash_flow_category, is_cash_account)
           VALUES (?, ?, ?, ?, ?, ?, 'OPERATING', ?)`,
          [companyId, code, name, group, subtype, normal, isCash]
        )
      }

      // Data induk kafe — hanya diisi bila tabel masih kosong.
      const count = (table: string): number =>
        (this.db.query(`SELECT COUNT(*) AS c FROM ${table} WHERE company_id = ?`).get(companyId) as {
          c: number
        }).c

      if (count('revenue_menu_items') === 0) {
        for (const [code, name, category, description, price, photo] of SEED_MENU) {
          this.db.run(
            `INSERT INTO revenue_menu_items
              (company_id, item_code, name, category, description, unit_price, photo_url)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [companyId, code, name, category, description, price, photo]
          )
        }
      }
      if (count('revenue_privacy_tables') === 0) {
        for (const [code, name, capacity] of SEED_TABLES) {
          this.db.run(
            'INSERT INTO revenue_privacy_tables (company_id, table_code, name, capacity) VALUES (?, ?, ?, ?)',
            [companyId, code, name, capacity]
          )
        }
      }
      // Layanan privat adalah untuk dua kursi. Rapikan kapasitas data lama
      // yang masih memakai 4/6 kursi (idempoten, hanya meja bawaan).
      for (const [code, name] of SEED_TABLES) {
        this.db.run(
          `UPDATE revenue_privacy_tables SET name = ?, capacity = 2, updated_at = datetime('now','localtime')
           WHERE company_id = ? AND table_code = ? AND (name <> ? OR capacity <> 2)`,
          [name, companyId, code, name]
        )
      }
      // Maid bawaan memakai nama karakter maid kanon HoYoverse; nama seed lama ikut diperbarui.
      const LEGACY_MAID_NAMES: Record<string, string> = {
        M001: 'Sakura', M002: 'Mochi', M003: 'Yuki', M004: 'Hana'
      }
      for (const [code, name] of SEED_MAIDS) {
        const oldName = LEGACY_MAID_NAMES[code]
        if (oldName) {
          this.db.run(
            `UPDATE revenue_maids SET name = ?, updated_at = datetime('now','localtime')
             WHERE company_id = ? AND maid_code = ? AND name = ?`,
            [name, companyId, code, oldName]
          )
        }
        this.db.run(
          'INSERT OR IGNORE INTO revenue_maids (company_id, maid_code, name) VALUES (?, ?, ?)',
          [companyId, code, name]
        )
      }
      // Maid tambahan lama (M005–M008) dilepas bila tidak dipakai pesanan mana pun.
      this.db.run(
        `DELETE FROM revenue_maids
         WHERE company_id = ? AND maid_code IN ('M005', 'M006', 'M007', 'M008')
           AND NOT EXISTS (SELECT 1 FROM revenue_orders o WHERE o.maid_id = revenue_maids.id)`,
        [companyId]
      )
      // Rapikan karyawan lama: bagian Pelayanan -> Maid tanpa jabatan, kode PEL-MAI-xxx -> MAI-xxx.
      for (let index = 0; index < SEED_EMPLOYEES.length; index += 1) {
        const newCode = SEED_EMPLOYEES[index][0]
        const oldCode = `PEL-MAI-${String(index + 1).padStart(3, '0')}`
        this.db.run(
          `UPDATE payroll_employees
           SET employee_code = ?, department = 'Maid', position = '', updated_at = datetime('now','localtime')
           WHERE company_id = ? AND employee_code = ?
             AND NOT EXISTS (SELECT 1 FROM payroll_employees WHERE company_id = ? AND employee_code = ?)`,
          [newCode, companyId, oldCode, companyId, newCode]
        )
      }
      this.db.run(
        `UPDATE payroll_employees
         SET department = 'Maid', position = '', updated_at = datetime('now','localtime')
         WHERE company_id = ? AND department = 'Pelayanan'`,
        [companyId]
      )
      // Ganti nama karyawan maid lama ke nama maid kanon HoYoverse.
      const LEGACY_EMPLOYEE_NAMES = ['Sakura', 'Mochi', 'Yuki', 'Hana']
      for (let index = 0; index < LEGACY_EMPLOYEE_NAMES.length; index += 1) {
        this.db.run(
          `UPDATE payroll_employees SET name = ?, updated_at = datetime('now','localtime')
           WHERE company_id = ? AND employee_code = ? AND name = ?`,
          [SEED_EMPLOYEES[index][1], companyId, SEED_EMPLOYEES[index][0], LEGACY_EMPLOYEE_NAMES[index]]
        )
      }
      // Karyawan maid tambahan lama (MAI-005..008) diubah menjadi staf non-maid.
      const LEGACY_EXTRA_EMPLOYEES = ['Aoi', 'Rin', 'Mei', 'Kana']
      for (let index = 0; index < LEGACY_EXTRA_EMPLOYEES.length; index += 1) {
        const oldCode = `MAI-${String(index + 5).padStart(3, '0')}`
        const [
          code, name, department, position, employment, joinDate,
          basicSalary, fixedAllowance, bankName, bankAccount
        ] = SEED_EMPLOYEES[index + 4]
        this.db.run(
          `UPDATE payroll_employees
           SET employee_code = ?, name = ?, department = ?, position = ?, employment_type = ?,
               join_date = ?, bank_name = ?, bank_account = ?, basic_salary = ?, fixed_allowance = ?,
               updated_at = datetime('now','localtime')
           WHERE company_id = ? AND employee_code = ? AND name = ?
             AND NOT EXISTS (SELECT 1 FROM payroll_employees WHERE company_id = ? AND employee_code = ?)`,
          [
            code, name, department, position, employment, joinDate,
            bankName, bankAccount, basicSalary, fixedAllowance,
            companyId, oldCode, LEGACY_EXTRA_EMPLOYEES[index], companyId, code
          ]
        )
      }
      // Nama seed dari iterasi sebelumnya diganti langsung ke nama final.
      // Empat maid kini memakai karakter maid kanon HoYoverse: Corin Wickes, Rina, Noelle, Ellen Joe.
      const LEGACY_TO_CANONICAL_NAMES: Record<string, string> = {
        Sakura: 'Corin Wickes',
        Furina: 'Corin Wickes',
        'Furina de Fontaine': 'Corin Wickes',
        'Raiden Shogun': 'Corin Wickes',
        Jinhsi: 'Corin Wickes',
        Mochi: 'Rina',
        Firefly: 'Rina',
        'Kiana Kaslana': 'Rina',
        'Ruan Mei': 'Rina',
        Kafka: 'Rina',
        Yuki: 'Noelle',
        Astra: 'Noelle',
        'Astra Yao': 'Noelle',
        Hana: 'Ellen Joe',
        Kiana: 'Ellen Joe',
        'Bronya Zaychik': 'Perlica',
        'Bronya Rand': 'Perlica',
        'Hu Tao': 'Perlica',
        Bima: 'Xiangli Yao',
        'Kaeya Alberich': 'Xiangli Yao',
        'Diluc Ragnvindr': 'Xiangli Yao',
        Sari: 'Chen Qianyu',
        'Naganohara Yoimiya': 'Chen Qianyu',
        'Kamisato Ayaka': 'Chen Qianyu',
        Andi: 'Zhongli',
        'Jean Gunnhildr': 'Zhongli'
      }
      for (const [oldName, newName] of Object.entries(LEGACY_TO_CANONICAL_NAMES)) {
        for (const table of ['revenue_maids', 'payroll_employees']) {
          this.db.run(
            `UPDATE ${table} SET name = ?, updated_at = datetime('now','localtime')
             WHERE company_id = ? AND name = ?`,
            [newName, companyId, oldName]
          )
        }
      }
      // "Rina" kini nama sah maid M002, jadi nama kasir lama "Rina" hanya dipetakan
      // ke Perlica pada baris KAS-001 agar tidak menimpa maid.
      this.db.run(
        `UPDATE payroll_employees SET name = 'Perlica', updated_at = datetime('now','localtime')
         WHERE company_id = ? AND employee_code = 'KAS-001' AND name = 'Rina'`,
        [companyId]
      )
      // Karyawan bawaan ditambahkan per kode; data lama tidak ditimpa.
      for (const [
        code, name, department, position, employment, joinDate,
        basicSalary, fixedAllowance, bankName, bankAccount
      ] of SEED_EMPLOYEES) {
        this.db.run(
          `INSERT OR IGNORE INTO payroll_employees
            (company_id, employee_code, name, department, position, employment_type, status,
             join_date, bank_name, bank_account, basic_salary, fixed_allowance)
           VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?, ?, ?)`,
          [
            companyId, code, name, department, position, employment, joinDate,
            bankName, bankAccount, basicSalary, fixedAllowance
          ]
        )
      }
      // Paket layanan bawaan ditambahkan per kode, jadi paket baru (mis. Cheki)
      // ikut masuk ke database lama tanpa menimpa paket yang sudah ada.
      for (const [code, name, description, duration, price] of SEED_SERVICES) {
        this.db.run(
          `INSERT OR IGNORE INTO revenue_private_services
            (company_id, service_code, name, description, duration_min, price)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [companyId, code, name, description, duration, price]
        )
      }
      // Nama layanan bawaan diperbarui di database yang sudah ada (idempoten).
      for (const [code, name] of SEED_SERVICES) {
        this.db.run(
          `UPDATE revenue_private_services SET name = ?, updated_at = datetime('now','localtime')
           WHERE company_id = ? AND service_code = ? AND name <> ?`,
          [name, companyId, code, name]
        )
      }

      // Periode akuntansi tahun berjalan dan tahun berikutnya.
      const year = new Date().getFullYear()
      for (const targetYear of [year, year + 1]) {
        for (let month = 1; month <= 12; month++) {
          const start = `${String(targetYear).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`
          const end = lastDayOfMonth(targetYear, month)
          const name = `${String(month).padStart(2, '0')}/${targetYear}`
          this.db.run(
            'INSERT OR IGNORE INTO accounting_periods (company_id, name, start_date, end_date) VALUES (?, ?, ?, ?)',
            [companyId, name, start, end]
          )
        }
      }

      this.db.run('INSERT OR IGNORE INTO schema_migrations (version) VALUES (1)')
    })
  }

  /** Hapus transaksi (pesanan, penggajian, jurnal, audit) tetapi pertahankan data induk. */
  clean(companyId: number): { before: TableCounts; after: TableCounts } {
    return this.withTransaction(() => {
      const getCounts = (): TableCounts => {
        const one = (sql: string): number =>
          (this.db.query(sql).get(companyId) as { c: number } | null)?.c ?? 0
        return {
          orders: one('SELECT COUNT(*) AS c FROM revenue_orders WHERE company_id = ?'),
          order_items: one('SELECT COUNT(*) AS c FROM revenue_order_items WHERE company_id = ?'),
          payroll_periods: one('SELECT COUNT(*) AS c FROM payroll_periods WHERE company_id = ?'),
          payroll_runs: one('SELECT COUNT(*) AS c FROM payroll_runs WHERE company_id = ?'),
          journal_entries: one('SELECT COUNT(*) AS c FROM journal_entries WHERE company_id = ?'),
          journal_lines: one(
            'SELECT COUNT(*) AS c FROM journal_lines WHERE journal_entry_id IN (SELECT id FROM journal_entries WHERE company_id = ?)'
          ),
          audit_logs: one('SELECT COUNT(*) AS c FROM audit_logs WHERE company_id = ?')
        }
      }

      const before = getCounts()
      this.db.run('DELETE FROM revenue_order_events WHERE company_id = ?', [companyId])
      this.db.run('DELETE FROM revenue_order_items WHERE company_id = ?', [companyId])
      this.db.run('UPDATE revenue_orders SET journal_id = NULL WHERE company_id = ?', [companyId])
      this.db.run('DELETE FROM revenue_orders WHERE company_id = ?', [companyId])
      // Tanpa pesanan aktif, semua maid kembali siap ditugaskan.
      this.db.run("UPDATE revenue_maids SET status = 'SIAP' WHERE company_id = ?", [companyId])
      // Data transaksi penggajian dibersihkan lebih dulu karena periode menunjuk
      // ke jurnal akrual/pembayaran.
      this.db.run('DELETE FROM payroll_control_checks WHERE company_id = ?', [companyId])
      this.db.run('DELETE FROM payroll_documents WHERE company_id = ?', [companyId])
      this.db.run('DELETE FROM payroll_change_requests WHERE company_id = ?', [companyId])
      this.db.run('DELETE FROM payroll_runs WHERE company_id = ?', [companyId])
      this.db.run('DELETE FROM payroll_inputs WHERE company_id = ?', [companyId])
      this.db.run('DELETE FROM payroll_periods WHERE company_id = ?', [companyId])
      this.db.run('UPDATE journal_entries SET reversal_of_id = NULL WHERE company_id = ?', [companyId])
      this.db.run(
        'DELETE FROM journal_lines WHERE journal_entry_id IN (SELECT id FROM journal_entries WHERE company_id = ?)',
        [companyId]
      )
      this.db.run('DELETE FROM journal_entries WHERE company_id = ?', [companyId])
      this.db.run('DELETE FROM audit_logs WHERE company_id = ?', [companyId])
      const after = getCounts()
      return { before, after }
    })
  }

  audit(
    companyId: number,
    userId: number,
    entityType: string,
    entityId: number | null,
    action: string,
    details: unknown
  ): void {
    const detailsJson = details === null || details === undefined ? null : JSON.stringify(details)
    this.db.run(
      `INSERT INTO audit_logs (company_id, user_id, entity_type, entity_id, action, details_json)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [companyId, userId, entityType, entityId, action, detailsJson]
    )
  }
}

function lastDayOfMonth(year: number, month: number): string {
  const firstOfNext = new Date(Date.UTC(year, month, 1))
  const last = new Date(firstOfNext.getTime() - 24 * 60 * 60 * 1000)
  return last.toISOString().slice(0, 10)
}

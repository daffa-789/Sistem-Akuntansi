// Skema database SQLite Flaekis SIA — kasir, siklus pendapatan maid cafe,
// dan buku besar. Ditulis sebagai string TypeScript agar ikut tertanam ke
// proses Bun tanpa langkah build terpisah.

export const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS companies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  address TEXT NULL,
  phone TEXT NULL,
  email TEXT NULL,
  currency TEXT NOT NULL DEFAULT 'IDR',
  fiscal_year_start INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'KASIR',
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  account_group TEXT NOT NULL,
  account_subtype TEXT NULL,
  normal_balance TEXT NOT NULL,
  cash_flow_category TEXT NOT NULL DEFAULT 'OPERATING',
  is_cash_account INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  UNIQUE(company_id, code)
);

CREATE TABLE IF NOT EXISTS accounting_periods (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN',
  closed_at TEXT NULL,
  closed_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  UNIQUE(company_id, start_date, end_date)
);

CREATE TABLE IF NOT EXISTS journal_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  period_id INTEGER NOT NULL REFERENCES accounting_periods(id),
  voucher_no TEXT NOT NULL,
  entry_date TEXT NOT NULL,
  description TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'REVENUE',
  status TEXT NOT NULL DEFAULT 'POSTED',
  reversal_of_id INTEGER REFERENCES journal_entries(id),
  created_by INTEGER NOT NULL REFERENCES users(id),
  posted_by INTEGER REFERENCES users(id),
  posted_at TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  UNIQUE(company_id, voucher_no)
);

CREATE INDEX IF NOT EXISTS idx_entries_period_date ON journal_entries(company_id, entry_date, status);

CREATE TABLE IF NOT EXISTS journal_lines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  journal_entry_id INTEGER NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
  account_id INTEGER NOT NULL REFERENCES accounts(id),
  line_no INTEGER NOT NULL,
  memo TEXT NULL,
  debit REAL NOT NULL DEFAULT 0,
  credit REAL NOT NULL DEFAULT 0,
  UNIQUE(journal_entry_id, line_no)
);

CREATE INDEX IF NOT EXISTS idx_lines_account ON journal_lines(account_id);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id),
  entity_type TEXT NOT NULL,
  entity_id INTEGER NULL,
  action TEXT NOT NULL,
  details_json TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_audit_company_created ON audit_logs(company_id, created_at);

-- ============================================================
-- Siklus Pendapatan Flaekis (kasir + layanan maid privat).
-- Alur: pesanan kasir -> tugaskan maid -> konfirmasi maid masuk
--       -> layanan selesai (meja privasi otomatis tersedia) -> bayar
--       (jurnal pendapatan otomatis diposting ke buku besar).
-- ============================================================

CREATE TABLE IF NOT EXISTS revenue_menu_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  item_code TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'SALTBREAD',
  description TEXT NOT NULL DEFAULT '',
  unit_price REAL NOT NULL DEFAULT 0,
  photo_url TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  UNIQUE(company_id, item_code)
);

CREATE TABLE IF NOT EXISTS revenue_privacy_tables (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  table_code TEXT NOT NULL,
  name TEXT NOT NULL,
  capacity INTEGER NOT NULL DEFAULT 2,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  UNIQUE(company_id, table_code)
);

CREATE TABLE IF NOT EXISTS revenue_maids (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  maid_code TEXT NOT NULL,
  name TEXT NOT NULL,
  specialty TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'SIAP',
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  UNIQUE(company_id, maid_code)
);

CREATE TABLE IF NOT EXISTS revenue_private_services (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  service_code TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  duration_min INTEGER NOT NULL DEFAULT 60,
  price REAL NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  UNIQUE(company_id, service_code)
);

CREATE TABLE IF NOT EXISTS revenue_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  order_no TEXT NOT NULL,
  order_date TEXT NOT NULL,
  order_type TEXT NOT NULL DEFAULT 'DINE_IN',
  payment_method TEXT NOT NULL DEFAULT 'TUNAI',
  status TEXT NOT NULL DEFAULT 'MENUNGGU',
  notes TEXT NULL,
  private_service INTEGER NOT NULL DEFAULT 0,
  service_id INTEGER REFERENCES revenue_private_services(id),
  service_name TEXT NULL,
  service_price REAL NOT NULL DEFAULT 0,
  cheki_addon INTEGER NOT NULL DEFAULT 0,
  cheki_price REAL NOT NULL DEFAULT 0,
  privacy_table_id INTEGER REFERENCES revenue_privacy_tables(id),
  maid_id INTEGER REFERENCES revenue_maids(id),
  subtotal_menu REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL DEFAULT 0,
  maid_assigned_at TEXT NULL,
  service_started_at TEXT NULL,
  service_ended_at TEXT NULL,
  paid_at TEXT NULL,
  invoice_no TEXT NULL,
  journal_id INTEGER REFERENCES journal_entries(id),
  created_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  UNIQUE(company_id, order_no)
);

CREATE INDEX IF NOT EXISTS idx_revenue_orders_status ON revenue_orders(company_id, status, order_date);
CREATE INDEX IF NOT EXISTS idx_revenue_orders_table ON revenue_orders(company_id, privacy_table_id, status);
CREATE INDEX IF NOT EXISTS idx_revenue_orders_maid ON revenue_orders(company_id, maid_id, status);

CREATE TABLE IF NOT EXISTS revenue_order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  order_id INTEGER NOT NULL REFERENCES revenue_orders(id) ON DELETE CASCADE,
  menu_item_id INTEGER REFERENCES revenue_menu_items(id),
  description TEXT NOT NULL,
  qty INTEGER NOT NULL DEFAULT 1,
  unit_price REAL NOT NULL DEFAULT 0,
  line_total REAL NOT NULL DEFAULT 0,
  UNIQUE(order_id, description)
);

CREATE TABLE IF NOT EXISTS revenue_order_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  order_id INTEGER NOT NULL REFERENCES revenue_orders(id) ON DELETE CASCADE,
  event TEXT NOT NULL,
  actor_id INTEGER REFERENCES users(id),
  actor_name TEXT NOT NULL DEFAULT '',
  note TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_revenue_events_order ON revenue_order_events(order_id, id);

-- ============================================================
-- Siklus Penggajian / SDM (BAB V.pptx bagian E).
-- Alur: karyawan -> periode -> input kehadiran -> hitung -> setujui
--       (jurnal akrual) -> bayar (jurnal kas). Dokumen dan pengendalian
--       internal disimpan di sini; UI dokumen sengaja tidak ditampilkan.
-- ============================================================

CREATE TABLE IF NOT EXISTS payroll_employees (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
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
);

CREATE TABLE IF NOT EXISTS payroll_periods (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  period TEXT NOT NULL,
  pay_date TEXT NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT',
  approved_by INTEGER REFERENCES users(id),
  approved_at TEXT NULL,
  paid_by INTEGER REFERENCES users(id),
  paid_at TEXT NULL,
  accrual_journal_id INTEGER REFERENCES journal_entries(id),
  payment_journal_id INTEGER REFERENCES journal_entries(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  UNIQUE(company_id, period)
);

CREATE TABLE IF NOT EXISTS payroll_inputs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  period_id INTEGER NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
  employee_id INTEGER NOT NULL REFERENCES payroll_employees(id),
  absent_days REAL NOT NULL DEFAULT 0,
  overtime_hours REAL NOT NULL DEFAULT 0,
  holiday_overtime_hours REAL NOT NULL DEFAULT 0,
  thr_amount REAL NOT NULL DEFAULT 0,
  other_allowance REAL NOT NULL DEFAULT 0,
  other_deduction REAL NOT NULL DEFAULT 0,
  late_minutes INTEGER NOT NULL DEFAULT 0,
  notes TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  UNIQUE(period_id, employee_id)
);

CREATE TABLE IF NOT EXISTS payroll_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  period_id INTEGER NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
  employee_id INTEGER NOT NULL REFERENCES payroll_employees(id),
  version INTEGER NOT NULL DEFAULT 1,
  tax_mode TEXT NOT NULL DEFAULT 'TER',
  tax_category TEXT NOT NULL DEFAULT 'A',
  gross_cash REAL NOT NULL DEFAULT 0,
  overtime_pay REAL NOT NULL DEFAULT 0,
  thr_amount REAL NOT NULL DEFAULT 0,
  other_allowance REAL NOT NULL DEFAULT 0,
  bpjs_kesehatan_employee REAL NOT NULL DEFAULT 0,
  bpjs_kesehatan_employer REAL NOT NULL DEFAULT 0,
  jht_employee REAL NOT NULL DEFAULT 0,
  jht_employer REAL NOT NULL DEFAULT 0,
  jp_employee REAL NOT NULL DEFAULT 0,
  jp_employer REAL NOT NULL DEFAULT 0,
  jkk_employer REAL NOT NULL DEFAULT 0,
  jkm_employer REAL NOT NULL DEFAULT 0,
  tax_bruto REAL NOT NULL DEFAULT 0,
  pph21 REAL NOT NULL DEFAULT 0,
  other_deduction REAL NOT NULL DEFAULT 0,
  net_pay REAL NOT NULL DEFAULT 0,
  employer_contribution REAL NOT NULL DEFAULT 0,
  employer_cost REAL NOT NULL DEFAULT 0,
  calculation_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  UNIQUE(period_id, employee_id, version)
);

CREATE INDEX IF NOT EXISTS idx_payroll_runs_period ON payroll_runs(company_id, period_id, employee_id);
CREATE INDEX IF NOT EXISTS idx_payroll_inputs_period ON payroll_inputs(company_id, period_id);

CREATE TABLE IF NOT EXISTS payroll_change_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  employee_id INTEGER NOT NULL REFERENCES payroll_employees(id) ON DELETE CASCADE,
  field_name TEXT NOT NULL,
  old_value TEXT NULL,
  new_value TEXT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING',
  requested_by_role TEXT NOT NULL DEFAULT 'SDM',
  decided_by INTEGER REFERENCES users(id),
  decided_at TEXT NULL,
  decision_note TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_payroll_change_requests_status
  ON payroll_change_requests(company_id, status);

CREATE TABLE IF NOT EXISTS payroll_documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  period_id INTEGER NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
  doc_type TEXT NOT NULL,
  reference_no TEXT NOT NULL DEFAULT '',
  doc_date TEXT NULL,
  title TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'DRAFT',
  note TEXT NULL,
  file_name TEXT NULL,
  file_original TEXT NULL,
  file_size INTEGER NOT NULL DEFAULT 0,
  mime_type TEXT NULL,
  uploaded_at TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  UNIQUE(company_id, period_id, doc_type)
);

CREATE TABLE IF NOT EXISTS payroll_control_checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  period_id INTEGER NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  expected_value REAL NOT NULL DEFAULT 0,
  actual_value REAL NOT NULL DEFAULT 0,
  difference REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'DONE',
  operator_id INTEGER REFERENCES users(id),
  operator_role TEXT NOT NULL DEFAULT '',
  checked_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  note TEXT NULL,
  UNIQUE(company_id, period_id, kind)
);
`

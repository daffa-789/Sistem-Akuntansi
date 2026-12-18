// Endpoint Siklus Pendapatan Flaekis SIA (BAB V.pptx bagian B).
//
// Alur kasir:
//   pesanan reguler: pesan menu -> bayar (faktur, kwitansi, jurnal pendapatan).
//   layanan maid privat: pesan menu + pilih paket, maid, dan meja privasi
//   -> bayar di awal (faktur, kwitansi, jurnal pendapatan)
//   -> konfirmasi maid masuk melayani -> layanan selesai (meja tersedia kembali).
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { AppError } from '../errors'
import { assertBalanced, roundMoney, type AmountedLine } from '../domain'
import {
  MENU_CATEGORIES,
  ORDER_TYPES,
  PAYMENT_METHODS,
  buildOrderItems,
  cashAccountCodeFor,
  grandTotal,
  orderTotal,
  type OrderItemInput
} from '../revenue-domain'
import { localTimestamp } from '../lib/format'
import { intParam, readJson, strField, type AppState, type Ctx } from '../http/router'

type AnyRow = Record<string, any>
type Handler = (ctx: Ctx) => Response | Promise<Response>

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
// Pesanan yang masih memegang meja/maid: antrean aktif, ditambah pesanan privat
// yang sudah dibayar di awal tetapi layanannya belum selesai.
const ACTIVE_WHERE =
  "(o.status IN ('MENUNGGU','DITUGASKAN','DILAYANI') OR (o.status = 'DIBAYAR' AND o.private_service = 1 AND o.service_ended_at IS NULL))"
const MAX_MENU_PHOTO_BYTES = 5 * 1024 * 1024
const MENU_PHOTO_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif'])
const MASTER_ROLES = ['ADMIN', 'KASIR']

const STATUS_LABEL: Record<string, string> = {
  MENUNGGU: 'Menunggu',
  DITUGASKAN: 'Maid ditugaskan',
  DILAYANI: 'Sedang dilayani',
  SELESAI: 'Layanan selesai',
  DIBAYAR: 'Dibayar',
  DIBATALKAN: 'Dibatalkan'
}

const PAYMENT_LABEL: Record<string, string> = {
  TUNAI: 'Tunai',
  QRIS: 'QRIS',
  DEBIT: 'Kartu debit'
}

function isValidDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function todayISO(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function numField(body: Record<string, unknown>, key: string, fallback = 0): number {
  const raw = body[key]
  if (raw === undefined || raw === null || raw === '') return fallback
  const value = Number(raw)
  if (!Number.isFinite(value)) throw AppError.badRequest(`Kolom ${key} harus berupa angka.`)
  return value
}

function boolField(body: Record<string, unknown>, key: string): boolean {
  const raw = body[key]
  return raw === true || raw === 1 || raw === '1' || raw === 'true'
}

export function revenueRoutes(state: AppState): Array<[string, string, Handler]> {
  const db = state.db.connection
  const companyId = state.config.companyId

  /** Peran dan identitas berasal dari sesi login, bukan dari body request. */
  function actorOf(ctx: Ctx) {
    if (!ctx.user) throw new AppError(401, 'Silakan masuk terlebih dahulu.')
    return ctx.user
  }

  function assertRole(ctx: Ctx, roles: string[], message: string): void {
    const role = actorOf(ctx).role
    if (!roles.includes(role)) throw AppError.badRequest(message)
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

  /** Nomor dokumen berurutan per bulan: ORD-202612-001, FJ-202612-001. */
  function nextDocNo(prefix: string, table: string, column: string, date: string): string {
    const stamp = date.slice(0, 7).replace('-', '')
    const fullPrefix = `${prefix}-${stamp}-`
    const last = db
      .query(`SELECT ${column} AS no FROM ${table} WHERE company_id = ? AND ${column} LIKE ? ORDER BY id DESC LIMIT 1`)
      .get(companyId, `${fullPrefix}%`) as { no: string } | null
    let sequence = 1
    if (last) {
      const parsed = Number(String(last.no).slice(fullPrefix.length))
      if (Number.isInteger(parsed)) sequence = parsed + 1
    }
    return `${fullPrefix}${String(sequence).padStart(3, '0')}`
  }

  /** Kode meja privat berikutnya: P1, P2, ... mengikuti kode yang sudah ada. */
  function nextTableCode(): string {
    const rows = db
      .query('SELECT table_code FROM revenue_privacy_tables WHERE company_id = ?')
      .all(companyId) as Array<{ table_code: string }>
    let max = 0
    for (const row of rows) {
      const match = /^P(\d+)$/.exec(String(row.table_code || ''))
      if (match) max = Math.max(max, Number(match[1]) || 0)
    }
    let sequence = max + 1
    while (
      db
        .query('SELECT id FROM revenue_privacy_tables WHERE company_id = ? AND table_code = ?')
        .get(companyId, `P${sequence}`)
    ) {
      sequence += 1
    }
    return `P${sequence}`
  }

  function nextVoucher(period: string): string {
    const prefix = `REV-${period}-`
    const last = db
      .query('SELECT voucher_no FROM journal_entries WHERE company_id = ? AND voucher_no LIKE ? ORDER BY id DESC LIMIT 1')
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
    entryDate: string,
    description: string,
    lines: AmountedLine[]
  ): number {
    if (!DATE_RE.test(entryDate)) throw AppError.badRequest('Tanggal jurnal pendapatan tidak valid.')
    const balanced = assertBalanced(lines)
    const accountingPeriod = db
      .query(
        `SELECT id, status FROM accounting_periods
         WHERE company_id = ? AND ? BETWEEN start_date AND end_date LIMIT 1`
      )
      .get(companyId, entryDate) as { id: number; status: string } | null
    if (!accountingPeriod) throw AppError.badRequest('Tanggal jurnal belum memiliki periode akuntansi.')
    if (accountingPeriod.status !== 'OPEN') throw AppError.badRequest('Periode akuntansi telah ditutup.')

    const voucherNo = nextVoucher(entryDate.slice(0, 7))
    const info = db.run(
      `INSERT INTO journal_entries (company_id, period_id, voucher_no, entry_date, description, source, status, created_by, posted_by, posted_at)
       VALUES (?, ?, ?, ?, ?, 'REVENUE', 'POSTED', ?, ?, ?)`,
      [companyId, accountingPeriod.id, voucherNo, entryDate, description, actorOf(ctx).id, actorOf(ctx).id, localTimestamp()]
    )
    const entryId = Number(info.lastInsertRowid)
    balanced.forEach((line, index) => {
      db.run(
        'INSERT INTO journal_lines (journal_entry_id, account_id, line_no, memo, debit, credit) VALUES (?, ?, ?, ?, ?, ?)',
        [entryId, line.account_id, index + 1, line.memo, line.debit, line.credit]
      )
    })
    audit(ctx, 'JOURNAL_ENTRY', entryId, 'POSTED', { source: 'REVENUE', voucherNo })
    return entryId
  }

  function menuOf(id: number): AnyRow {
    const row = db
      .query('SELECT * FROM revenue_menu_items WHERE id = ? AND company_id = ?')
      .get(id, companyId) as AnyRow | null
    if (!row) throw AppError.notFound('Menu tidak ditemukan.')
    return row
  }

  function tableOf(id: number): AnyRow {
    const row = db
      .query('SELECT * FROM revenue_privacy_tables WHERE id = ? AND company_id = ?')
      .get(id, companyId) as AnyRow | null
    if (!row) throw AppError.notFound('Meja privasi tidak ditemukan.')
    return row
  }

  function maidOf(id: number): AnyRow {
    const row = db
      .query('SELECT * FROM revenue_maids WHERE id = ? AND company_id = ?')
      .get(id, companyId) as AnyRow | null
    if (!row) throw AppError.notFound('Maid tidak ditemukan.')
    return row
  }

  function serviceOf(id: number): AnyRow {
    const row = db
      .query('SELECT * FROM revenue_private_services WHERE id = ? AND company_id = ?')
      .get(id, companyId) as AnyRow | null
    if (!row) throw AppError.notFound('Layanan maid privat tidak ditemukan.')
    return row
  }

  function orderOf(id: number): AnyRow {
    const row = db
      .query('SELECT * FROM revenue_orders WHERE id = ? AND company_id = ?')
      .get(id, companyId) as AnyRow | null
    if (!row) throw AppError.notFound('Pesanan tidak ditemukan.')
    return row
  }

  function orderItemsOf(orderId: number): AnyRow[] {
    return db
      .query('SELECT * FROM revenue_order_items WHERE order_id = ? ORDER BY id')
      .all(orderId) as AnyRow[]
  }

  function orderEventsOf(orderId: number): AnyRow[] {
    return db
      .query('SELECT * FROM revenue_order_events WHERE order_id = ? ORDER BY id')
      .all(orderId) as AnyRow[]
  }

  /** Meja privasi sedang terpakai bila ada pesanan aktif yang merujuknya. */
  function activeOrderForTable(tableId: number): AnyRow | null {
    return db
      .query(
        `SELECT o.id, o.order_no, o.status, o.service_name, m.name AS maid_name
         FROM revenue_orders o LEFT JOIN revenue_maids m ON m.id = o.maid_id
         WHERE o.company_id = ? AND o.privacy_table_id = ? AND ${ACTIVE_WHERE}
         ORDER BY o.id DESC LIMIT 1`
      )
      .get(companyId, tableId) as AnyRow | null
  }

  /** Pesanan aktif yang sedang memakai seorang maid. */
  function activeOrderForMaid(maidId: number, excludeOrderId = 0): AnyRow | null {
    return db
      .query(
        `SELECT o.id, o.order_no, o.status, o.service_name
         FROM revenue_orders o
         WHERE o.company_id = ? AND o.maid_id = ? AND ${ACTIVE_WHERE} AND o.id <> ?
         ORDER BY o.id DESC LIMIT 1`
      )
      .get(companyId, maidId, excludeOrderId) as AnyRow | null
  }

  /** Status maid mengikuti transisi pesanan: SIAP -> DITUGASKAN -> DILAYANI -> SIAP. */
  function setMaidStatus(maidId: number, status: string): void {
    db.run(
      `UPDATE revenue_maids SET status = ?, updated_at = datetime('now','localtime')
       WHERE id = ? AND company_id = ?`,
      [status, maidId, companyId]
    )
  }

  function addEvent(orderId: number, event: string, ctx: Ctx, note: string | null): void {
    const actor = actorOf(ctx)
    db.run(
      `INSERT INTO revenue_order_events (company_id, order_id, event, actor_id, actor_name, note)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [companyId, orderId, event, actor.id, actor.name, note]
    )
  }

  function enrichOrder(order: AnyRow): AnyRow {
    const table = order.privacy_table_id
      ? (db
          .query('SELECT id, table_code, name FROM revenue_privacy_tables WHERE id = ?')
          .get(order.privacy_table_id) as AnyRow | null)
      : null
    const maid = order.maid_id
      ? (db
          .query('SELECT id, maid_code, name FROM revenue_maids WHERE id = ?')
          .get(order.maid_id) as AnyRow | null)
      : null
    return {
      ...order,
      private_service: Number(order.private_service) === 1,
      cheki_addon: Number(order.cheki_addon) === 1,
      cheki_price: Number(order.cheki_price || 0),
      status_label: STATUS_LABEL[String(order.status)] || order.status,
      payment_label: PAYMENT_LABEL[String(order.payment_method)] || order.payment_method,
      table_code: table?.table_code ?? null,
      table_name: table?.name ?? null,
      maid_code: maid?.maid_code ?? null,
      maid_name: maid?.name ?? null,
      items: orderItemsOf(order.id)
    }
  }

  /** Posting jurnal pendapatan + faktur lalu tandai pesanan DIBAYAR. Dipanggil di dalam transaksi. */
  function settleOrder(ctx: Ctx, order: AnyRow, paymentMethod: string, paymentDate: string) {
    const subtotal = roundMoney(Number(order.subtotal_menu))
    const servicePrice = roundMoney(Number(order.service_price))
    const chekiPrice = roundMoney(Number(order.cheki_price || 0))
    const total = grandTotal(subtotal, servicePrice, chekiPrice)
    const cashAccount = accountId(cashAccountCodeFor(paymentMethod))
    const menuAccount = accountId('4100')
    const serviceAccount = accountId('4110')

    const lines: AmountedLine[] = [
      {
        account_id: cashAccount,
        debit: total,
        credit: 0,
        memo: `Penerimaan ${PAYMENT_LABEL[paymentMethod] || paymentMethod} — ${order.order_no}`,
        line_no: 1,
        source: 'REVENUE',
        entry_date: paymentDate,
        voucher_no: '',
        description: ''
      }
    ]
    if (subtotal > 0) {
      lines.push({
        account_id: menuAccount,
        debit: 0,
        credit: subtotal,
        memo: `Pendapatan menu — ${order.order_no}`,
        line_no: lines.length + 1,
        source: 'REVENUE',
        entry_date: paymentDate,
        voucher_no: '',
        description: ''
      })
    }
    if (servicePrice > 0) {
      lines.push({
        account_id: serviceAccount,
        debit: 0,
        credit: servicePrice,
        memo: `Layanan ${order.service_name || 'maid privat'} — ${order.order_no}`,
        line_no: lines.length + 1,
        source: 'REVENUE',
        entry_date: paymentDate,
        voucher_no: '',
        description: ''
      })
    }
    if (chekiPrice > 0) {
      lines.push({
        account_id: serviceAccount,
        debit: 0,
        credit: chekiPrice,
        memo: `Tambahan Cheki — ${order.order_no}`,
        line_no: lines.length + 1,
        source: 'REVENUE',
        entry_date: paymentDate,
        voucher_no: '',
        description: ''
      })
    }
    const balanced = assertBalanced(lines)

    const descriptionParts = [`Penjualan ${order.order_no}`]
    if (Number(order.private_service) === 1) {
      const tableName = order.privacy_table_id ? tableOf(Number(order.privacy_table_id)).name : ''
      const maidName = order.maid_id ? maidOf(Number(order.maid_id)).name : ''
      descriptionParts.push(
        `${order.service_name || 'Maid privat'}${tableName ? ` · ${tableName}` : ''}${maidName ? ` · Maid ${maidName}` : ''}${chekiPrice > 0 ? ' · Tambahan Cheki' : ''}`
      )
    }

    const journalId = postJournal(ctx, paymentDate, descriptionParts.join(' · '), balanced)
    const invoiceNo = nextDocNo('FJ', 'revenue_orders', 'invoice_no', paymentDate)
    db.run(
      `UPDATE revenue_orders SET status = 'DIBAYAR', paid_at = ?, payment_method = ?, invoice_no = ?,
       journal_id = ?, updated_at = datetime('now','localtime') WHERE id = ? AND company_id = ?`,
      [localTimestamp(), paymentMethod, invoiceNo, journalId, order.id, companyId]
    )
    addEvent(
      order.id,
      'DIBAYAR',
      ctx,
      `Faktur ${invoiceNo} · ${PAYMENT_LABEL[paymentMethod] || paymentMethod} · jurnal diposting`
    )
    audit(ctx, 'REVENUE_ORDER', order.id, 'PAID', { orderNo: order.order_no, invoiceNo, total, journalId })
    return { journalId, invoiceNo, total }
  }

  return [
    // ---------------------------------------------------------------- master
    ['GET', '/api/revenue/menu-items', () => {
      const rows = db
        .query('SELECT * FROM revenue_menu_items WHERE company_id = ? ORDER BY category, item_code')
        .all(companyId)
      return Response.json({ menu_items: rows })
    }],

    ['POST', '/api/revenue/menu-items', async (ctx) => {
      assertRole(ctx, MASTER_ROLES, 'Data menu dikelola oleh administrator atau kasir.')
      const body = await readJson(ctx.req)
      const code = strField(body, 'item_code').toUpperCase()
      const name = strField(body, 'name')
      if (!code) throw AppError.badRequest('Kode menu wajib diisi.')
      if (!name) throw AppError.badRequest('Nama menu wajib diisi.')
      const category = strField(body, 'category') || 'SALTBREAD'
      if (!MENU_CATEGORIES.includes(category as any)) throw AppError.badRequest('Kategori menu tidak dikenal.')
      const price = numField(body, 'unit_price')
      if (price < 0) throw AppError.badRequest('Harga jual tidak boleh negatif.')
      const exists = db
        .query('SELECT id FROM revenue_menu_items WHERE company_id = ? AND item_code = ?')
        .get(companyId, code)
      if (exists) throw AppError.badRequest(`Kode menu ${code} sudah dipakai.`)
      const info = db.run(
        `INSERT INTO revenue_menu_items (company_id, item_code, name, category, description, unit_price, photo_url)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [companyId, code, name, category, strField(body, 'description'), roundMoney(price), strField(body, 'photo_url')]
      )
      const id = Number(info.lastInsertRowid)
      audit(ctx, 'REVENUE_MENU', id, 'CREATED', { code, name, price })
      return Response.json({ id }, { status: 201 })
    }],

    ['PUT', '/api/revenue/menu-items/:id', async (ctx) => {
      assertRole(ctx, MASTER_ROLES, 'Data menu dikelola oleh administrator atau kasir.')
      const menu = menuOf(intParam(ctx, 'id'))
      const body = await readJson(ctx.req)
      const name = strField(body, 'name')
      if (!name) throw AppError.badRequest('Nama menu wajib diisi.')
      const category = strField(body, 'category') || 'SALTBREAD'
      if (!MENU_CATEGORIES.includes(category as any)) throw AppError.badRequest('Kategori menu tidak dikenal.')
      const price = numField(body, 'unit_price')
      if (price < 0) throw AppError.badRequest('Harga jual tidak boleh negatif.')
      db.run(
        `UPDATE revenue_menu_items SET name = ?, category = ?, description = ?, unit_price = ?,
         photo_url = ?, is_active = ?, updated_at = datetime('now','localtime') WHERE id = ? AND company_id = ?`,
        [
          name,
          category,
          strField(body, 'description'),
          roundMoney(price),
          strField(body, 'photo_url'),
          numField(body, 'is_active', menu.is_active ? 1 : 0) ? 1 : 0,
          menu.id,
          companyId
        ]
      )
      audit(ctx, 'REVENUE_MENU', menu.id, 'UPDATED', { code: menu.item_code, name })
      return Response.json({ ok: true })
    }],

    ['POST', '/api/revenue/menu-photos', async (ctx) => {
      assertRole(ctx, MASTER_ROLES, 'Foto menu diunggah oleh administrator atau kasir.')
      const form = await ctx.req.formData().catch(() => null)
      const file = form?.get('file')
      if (!file || typeof file === 'string' || typeof file.arrayBuffer !== 'function') {
        throw AppError.badRequest('Pilih foto menu terlebih dahulu.')
      }
      if (file.size === 0) throw AppError.badRequest('Berkas foto kosong.')
      if (file.size > MAX_MENU_PHOTO_BYTES) throw AppError.badRequest('Ukuran foto maksimal 5 MB.')
      const ext = path.extname(String(file.name || '')).toLowerCase()
      if (!MENU_PHOTO_EXT.has(ext)) {
        throw AppError.badRequest('Format foto harus JPG, PNG, WEBP, atau GIF.')
      }
      const filename = `menu-${randomUUID()}${ext}`
      const dir = path.resolve(state.config.menuPhotoDir)
      fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(path.join(dir, filename), Buffer.from(await file.arrayBuffer()))
      audit(ctx, 'REVENUE_MENU_PHOTO', null, 'UPLOADED', { filename, size: file.size })
      return Response.json({ photo_url: `/menu/${filename}` }, { status: 201 })
    }],

    ['GET', '/api/revenue/privacy-tables', () => {
      const rows = db
        .query('SELECT * FROM revenue_privacy_tables WHERE company_id = ? ORDER BY table_code')
        .all(companyId) as AnyRow[]
      return Response.json({
        tables: rows.map((table) => {
          const active = activeOrderForTable(table.id)
          return { ...table, occupied: Boolean(active), current_order: active }
        })
      })
    }],

    ['POST', '/api/revenue/privacy-tables', async (ctx) => {
      assertRole(ctx, ['ADMIN'], 'Data meja privasi dikelola oleh administrator.')
      const body = await readJson(ctx.req)
      const code = strField(body, 'table_code').toUpperCase()
      const name = strField(body, 'name')
      if (!code) throw AppError.badRequest('Kode meja wajib diisi.')
      if (!name) throw AppError.badRequest('Nama meja wajib diisi.')
      const capacity = numField(body, 'capacity', 2)
      if (!Number.isInteger(capacity) || capacity < 1 || capacity > 2) {
        throw AppError.badRequest('Kapasitas meja privasi maksimal 2 kursi.')
      }
      const exists = db
        .query('SELECT id FROM revenue_privacy_tables WHERE company_id = ? AND table_code = ?')
        .get(companyId, code)
      if (exists) throw AppError.badRequest(`Kode meja ${code} sudah dipakai.`)
      const info = db.run(
        'INSERT INTO revenue_privacy_tables (company_id, table_code, name, capacity) VALUES (?, ?, ?, ?)',
        [companyId, code, name, capacity]
      )
      const id = Number(info.lastInsertRowid)
      audit(ctx, 'REVENUE_TABLE', id, 'CREATED', { code, name })
      return Response.json({ id }, { status: 201 })
    }],

    ['GET', '/api/revenue/maids', () => {
      const rows = db
        .query('SELECT * FROM revenue_maids WHERE company_id = ? ORDER BY maid_code')
        .all(companyId) as AnyRow[]
      return Response.json({
        maids: rows.map((maid) => ({
          ...maid,
          status: String(maid.status || 'SIAP'),
          current_order: activeOrderForMaid(maid.id)
        }))
      })
    }],

    ['POST', '/api/revenue/maids', async (ctx) => {
      assertRole(ctx, ['ADMIN'], 'Data maid dikelola oleh administrator.')
      const body = await readJson(ctx.req)
      const code = strField(body, 'maid_code').toUpperCase()
      const name = strField(body, 'name')
      if (!code) throw AppError.badRequest('Kode maid wajib diisi.')
      if (!name) throw AppError.badRequest('Nama maid wajib diisi.')
      const exists = db
        .query('SELECT id FROM revenue_maids WHERE company_id = ? AND maid_code = ?')
        .get(companyId, code)
      if (exists) throw AppError.badRequest(`Kode maid ${code} sudah dipakai.`)
      let maidId = 0
      let tableId = 0
      let tableCode = ''
      let tableName = ''
      state.db.withTransaction(() => {
        const info = db.run(
          'INSERT INTO revenue_maids (company_id, maid_code, name, specialty) VALUES (?, ?, ?, ?)',
          [companyId, code, name, strField(body, 'specialty')]
        )
        maidId = Number(info.lastInsertRowid)
        audit(ctx, 'REVENUE_MAID', maidId, 'CREATED', { code, name })
        // Setiap maid baru mendapat satu meja privat sendiri (2 kursi).
        tableCode = nextTableCode()
        tableName = `Meja ${Number(tableCode.slice(1))} · ${name}`
        const tableInfo = db.run(
          'INSERT INTO revenue_privacy_tables (company_id, table_code, name, capacity) VALUES (?, ?, ?, 2)',
          [companyId, tableCode, tableName]
        )
        tableId = Number(tableInfo.lastInsertRowid)
        audit(ctx, 'REVENUE_TABLE', tableId, 'CREATED', { code: tableCode, name: tableName, maid_id: maidId })
      })
      return Response.json(
        { id: maidId, table_id: tableId, table_code: tableCode, table_name: tableName },
        { status: 201 }
      )
    }],

    ['GET', '/api/revenue/services', () => {
      const rows = db
        .query('SELECT * FROM revenue_private_services WHERE company_id = ? AND is_active = 1 ORDER BY service_code')
        .all(companyId)
      return Response.json({ services: rows })
    }],

    // ---------------------------------------------------------------- orders
    ['GET', '/api/revenue/orders', () => {
      const rows = db
        .query(
          `SELECT * FROM revenue_orders WHERE company_id = ?
           ORDER BY CASE
             WHEN status = 'MENUNGGU' THEN 0
             WHEN status = 'DITUGASKAN' THEN 1
             WHEN status = 'DIBAYAR' AND private_service = 1 AND service_ended_at IS NULL THEN 2
             WHEN status = 'DILAYANI' THEN 3
             WHEN status = 'SELESAI' THEN 4
             WHEN status = 'DIBAYAR' THEN 5
             ELSE 6 END,
             order_date DESC, id DESC`
        )
        .all(companyId) as AnyRow[]
      return Response.json({ orders: rows.map(enrichOrder) })
    }],

    ['GET', '/api/revenue/orders/:id', (ctx) => {
      const order = orderOf(intParam(ctx, 'id'))
      return Response.json({ order: { ...enrichOrder(order), events: orderEventsOf(order.id) } })
    }],

    ['POST', '/api/revenue/orders', async (ctx) => {
      assertRole(ctx, ['ADMIN', 'KASIR'], 'Pencatatan pesanan dilakukan oleh kasir.')
      const body = await readJson(ctx.req)
      const orderDate = strField(body, 'order_date') || todayISO()
      if (!isValidDate(orderDate)) throw AppError.badRequest('Tanggal pesanan tidak valid.')
      const orderType = strField(body, 'order_type') || 'DINE_IN'
      if (!ORDER_TYPES.includes(orderType as any)) throw AppError.badRequest('Jenis pesanan tidak dikenal.')
      const paymentMethod = strField(body, 'payment_method') || 'TUNAI'
      if (!PAYMENT_METHODS.includes(paymentMethod as any)) throw AppError.badRequest('Metode pembayaran tidak dikenal.')

      const rawItems = Array.isArray(body.items) ? (body.items as AnyRow[]) : []
      if (!rawItems.length) throw AppError.badRequest('Pesanan harus memiliki sedikitnya satu item menu.')
      const itemInputs: OrderItemInput[] = rawItems.map((raw) => {
        const menu = menuOf(Number(raw.menu_item_id))
        if (Number(menu.is_active) !== 1) throw AppError.badRequest(`Menu ${menu.name} sedang tidak tersedia.`)
        return {
          menu_item_id: Number(menu.id),
          name: String(menu.name),
          unit_price: Number(menu.unit_price),
          qty: Number(raw.qty ?? 1)
        }
      })
      const items = buildOrderItems(itemInputs)
      const subtotal = orderTotal(items)

      const privateService = boolField(body, 'private_service')
      if (privateService && orderType === 'TAKE_AWAY') {
        throw AppError.badRequest('Layanan maid privat hanya tersedia untuk makan di tempat.')
      }
      let service: AnyRow | null = null
      let table: AnyRow | null = null
      let maid: AnyRow | null = null
      let servicePrice = 0
      if (privateService) {
        const serviceId = Number(body.service_id)
        if (!Number.isInteger(serviceId) || serviceId <= 0) {
          throw AppError.badRequest('Pilih paket layanan maid privat.')
        }
        service = serviceOf(serviceId)
        if (Number(service.is_active) !== 1) throw AppError.badRequest('Layanan maid privat sedang tidak tersedia.')
        if (String(service.service_code) === 'PS-04') {
          throw AppError.badRequest('Cheki harus dipilih sebagai tambahan, bukan paket utama.')
        }
        const tableId = Number(body.privacy_table_id)
        if (!Number.isInteger(tableId) || tableId <= 0) {
          throw AppError.badRequest('Pilih meja privasi untuk layanan maid privat.')
        }
        table = tableOf(tableId)
        if (Number(table.is_active) !== 1) throw AppError.badRequest('Meja privasi sedang tidak tersedia.')
        const occupied = activeOrderForTable(table.id)
        if (occupied) {
          throw AppError.badRequest(`Meja privasi ${table.name} sedang digunakan (${occupied.order_no}).`)
        }
        const maidId = Number(body.maid_id)
        if (!Number.isInteger(maidId) || maidId <= 0) {
          throw AppError.badRequest('Pilih maid yang akan menemani layanan privat.')
        }
        maid = maidOf(maidId)
        if (Number(maid.is_active) !== 1) throw AppError.badRequest('Maid sedang tidak aktif.')
        const busyMaid = activeOrderForMaid(maid.id)
        if (busyMaid) {
          throw AppError.badRequest(`Maid ${maid.name} sedang bertugas di ${busyMaid.order_no}.`)
        }
        servicePrice = roundMoney(Number(service.price))
      }

      let chekiPrice = 0
      if (privateService && boolField(body, 'cheki_addon')) {
        const cheki = db
          .query(
            "SELECT * FROM revenue_private_services WHERE company_id = ? AND service_code = 'PS-04' AND is_active = 1"
          )
          .get(companyId) as AnyRow | null
        if (!cheki) throw AppError.badRequest('Paket tambahan Cheki tidak tersedia.')
        chekiPrice = roundMoney(Number(cheki.price))
      }

      const total = grandTotal(subtotal, servicePrice, chekiPrice)
      let orderId = 0
      let orderNo = ''
      state.db.withTransaction(() => {
        orderNo = nextDocNo('ORD', 'revenue_orders', 'order_no', orderDate)
        const info = db.run(
          `INSERT INTO revenue_orders
            (company_id, order_no, order_date, order_type, payment_method, status, notes,
             private_service, service_id, service_name, service_price, cheki_addon, cheki_price,
             privacy_table_id, subtotal_menu, total, created_by)
           VALUES (?, ?, ?, ?, ?, 'MENUNGGU', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            companyId, orderNo, orderDate, orderType, paymentMethod,
            strField(body, 'notes') || null,
            privateService ? 1 : 0, service?.id ?? null, service?.name ?? null, servicePrice,
            chekiPrice > 0 ? 1 : 0, chekiPrice,
            table?.id ?? null, subtotal, total, actorOf(ctx).id
          ]
        )
        orderId = Number(info.lastInsertRowid)
        for (const item of items) {
          db.run(
            `INSERT INTO revenue_order_items (company_id, order_id, menu_item_id, description, qty, unit_price, line_total)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [companyId, orderId, item.menu_item_id, item.description, item.qty, item.unit_price, item.line_total]
          )
        }
        addEvent(
          orderId,
          'DIBUAT',
          ctx,
          privateService && table && service
            ? `Pesanan kasir dibuat · ${service.name} · ${table.name}${maid ? ` · Maid ${maid.name}` : ''}${chekiPrice > 0 ? ' · Tambahan Cheki' : ''} (meja privasi ter-check)`
            : 'Pesanan kasir dibuat'
        )
        audit(ctx, 'REVENUE_ORDER', orderId, 'CREATED', { orderNo, total, privateService })
        if (maid) {
          db.run(
            `UPDATE revenue_orders SET maid_id = ?, status = 'DITUGASKAN', maid_assigned_at = ?,
             updated_at = datetime('now','localtime') WHERE id = ? AND company_id = ?`,
            [maid.id, localTimestamp(), orderId, companyId]
          )
          setMaidStatus(maid.id, 'DITUGASKAN')
          addEvent(orderId, 'MAID_DITUGASKAN', ctx, `Maid ${maid.name} (${maid.maid_code}) ditugaskan saat pesanan dibuat`)
          audit(ctx, 'REVENUE_ORDER', orderId, 'MAID_ASSIGNED', { orderNo, maid: maid.name })
        }
      })
      return Response.json(
        {
          id: orderId,
          order_no: orderNo,
          total,
          status: maid ? 'DITUGASKAN' : 'MENUNGGU',
          private_service: privateService,
          maid_name: maid?.name ?? null,
          order: enrichOrder(orderOf(orderId))
        },
        { status: 201 }
      )
    }],

    ['POST', '/api/revenue/orders/:id/assign-maid', async (ctx) => {
      assertRole(ctx, ['ADMIN', 'KASIR'], 'Penugasan maid dilakukan oleh kasir.')
      // Body dibaca sebelum validasi supaya cek status dan penulisan tidak terpisah oleh await.
      const body = await readJson(ctx.req)
      const order = orderOf(intParam(ctx, 'id'))
      if (Number(order.private_service) !== 1) {
        throw AppError.badRequest('Pesanan ini tidak memakai layanan maid privat.')
      }
      if (order.status !== 'MENUNGGU') {
        throw AppError.badRequest(
          order.status === 'DITUGASKAN' || order.status === 'DILAYANI'
            ? 'Maid sudah ditugaskan untuk pesanan ini.'
            : 'Pesanan tidak dapat ditugaskan maid pada status ini.'
        )
      }
      const maidId = Number(body.maid_id)
      if (!Number.isInteger(maidId) || maidId <= 0) throw AppError.badRequest('Pilih maid yang akan ditugaskan.')
      const maid = maidOf(maidId)
      if (Number(maid.is_active) !== 1) throw AppError.badRequest('Maid sedang tidak aktif.')
      const busy = activeOrderForMaid(maid.id, order.id)
      if (busy) throw AppError.badRequest(`Maid ${maid.name} sedang bertugas di ${busy.order_no}.`)

      state.db.withTransaction(() => {
        db.run(
          `UPDATE revenue_orders SET maid_id = ?, status = 'DITUGASKAN', maid_assigned_at = ?,
           updated_at = datetime('now','localtime') WHERE id = ? AND company_id = ?`,
          [maid.id, localTimestamp(), order.id, companyId]
        )
        setMaidStatus(maid.id, 'DITUGASKAN')
        addEvent(order.id, 'MAID_DITUGASKAN', ctx, `Maid ${maid.name} (${maid.maid_code}) ditugaskan`)
        audit(ctx, 'REVENUE_ORDER', order.id, 'MAID_ASSIGNED', { orderNo: order.order_no, maid: maid.name })
      })
      return Response.json({ ok: true, status: 'DITUGASKAN', maid: { id: maid.id, name: maid.name, maid_code: maid.maid_code } })
    }],

    ['POST', '/api/revenue/orders/:id/confirm-maid', (ctx) => {
      assertRole(ctx, ['ADMIN', 'KASIR', 'MAID'], 'Konfirmasi maid masuk dilakukan kasir atau maid.')
      const order = orderOf(intParam(ctx, 'id'))
      if (Number(order.private_service) !== 1) {
        throw AppError.badRequest('Pesanan ini tidak memakai layanan maid privat.')
      }
      if (order.status === 'MENUNGGU') {
        throw AppError.badRequest('Pilih dan tugaskan maid terlebih dahulu sebelum konfirmasi masuk.')
      }
      if (order.status === 'DITUGASKAN') {
        throw AppError.badRequest('Pesanan harus dibayar terlebih dahulu sebelum maid melayani.')
      }
      if (order.status === 'DILAYANI') throw AppError.badRequest('Maid sudah dikonfirmasi masuk untuk pesanan ini.')
      if (order.status === 'SELESAI' || order.service_ended_at) {
        throw AppError.badRequest('Layanan pesanan ini sudah selesai.')
      }
      if (order.status !== 'DIBAYAR' || !order.invoice_no) {
        throw AppError.badRequest('Pesanan tidak menunggu konfirmasi maid masuk.')
      }
      const maid = maidOf(Number(order.maid_id))
      const startedAt = localTimestamp()
      state.db.withTransaction(() => {
        db.run(
          `UPDATE revenue_orders SET status = 'DILAYANI', service_started_at = ?,
           updated_at = datetime('now','localtime') WHERE id = ? AND company_id = ?`,
          [startedAt, order.id, companyId]
        )
        setMaidStatus(maid.id, 'DILAYANI')
        addEvent(order.id, 'MAID_MASUK', ctx, `Maid ${maid.name} dikonfirmasi masuk melayani pelanggan`)
        audit(ctx, 'REVENUE_ORDER', order.id, 'MAID_CONFIRMED', { orderNo: order.order_no, maid: maid.name })
      })
      return Response.json({ ok: true, status: 'DILAYANI', service_started_at: startedAt })
    }],

    ['POST', '/api/revenue/orders/:id/complete-service', (ctx) => {
      assertRole(ctx, ['ADMIN', 'KASIR', 'MAID'], 'Penyelesaian layanan dilakukan kasir atau maid.')
      const order = orderOf(intParam(ctx, 'id'))
      if (order.status === 'MENUNGGU' || order.status === 'DITUGASKAN') {
        throw AppError.badRequest('Layanan belum dimulai — konfirmasi maid masuk terlebih dahulu.')
      }
      if (order.status !== 'DILAYANI') {
        throw AppError.badRequest(
          order.status === 'SELESAI' || order.status === 'DIBAYAR'
            ? 'Layanan pesanan ini sudah selesai.'
            : 'Pesanan tidak sedang dilayani.'
        )
      }
      const table = order.privacy_table_id ? tableOf(Number(order.privacy_table_id)) : null
      const paymentMethod = String(order.payment_method || 'TUNAI')
      if (!PAYMENT_METHODS.includes(paymentMethod as any)) throw AppError.badRequest('Metode pembayaran tidak dikenal.')
      const paymentDate = String(order.order_date)
      if (!isValidDate(paymentDate)) throw AppError.badRequest('Tanggal pembayaran tidak valid.')
      const endedAt = localTimestamp()
      let settlement = {
        journalId: Number(order.journal_id || 0),
        invoiceNo: String(order.invoice_no || ''),
        total: roundMoney(Number(order.total || 0))
      }
      state.db.withTransaction(() => {
        db.run(
          `UPDATE revenue_orders SET status = 'SELESAI', service_ended_at = ?,
           updated_at = datetime('now','localtime') WHERE id = ? AND company_id = ?`,
          [endedAt, order.id, companyId]
        )
        if (order.maid_id) setMaidStatus(Number(order.maid_id), 'SIAP')
        addEvent(
          order.id,
          'LAYANAN_SELESAI',
          ctx,
          table
            ? `Layanan selesai — ${table.name} otomatis ter-uncheck dan tersedia kembali`
            : 'Layanan selesai'
        )
        audit(ctx, 'REVENUE_ORDER', order.id, 'SERVICE_COMPLETED', {
          orderNo: order.order_no,
          table: table?.name ?? null
        })
        // Kompatibilitas data lama: pesanan yang belum sempat dibayar di awal
        // dilunasi saat layanan diselesaikan agar buku besar tetap lengkap.
        if (!order.invoice_no) {
          settlement = settleOrder(ctx, order, paymentMethod, paymentDate)
          db.run(
            `UPDATE revenue_orders SET status = 'SELESAI', updated_at = datetime('now','localtime')
             WHERE id = ? AND company_id = ?`,
            [order.id, companyId]
          )
        }
      })
      return Response.json({
        ok: true,
        status: 'SELESAI',
        service_ended_at: endedAt,
        table_released: Boolean(table),
        invoice_no: settlement.invoiceNo,
        journal_id: settlement.journalId,
        total: settlement.total,
        payment_method: paymentMethod,
        order: enrichOrder(orderOf(order.id))
      })
    }],

    ['POST', '/api/revenue/orders/:id/pay', async (ctx) => {
      assertRole(ctx, ['ADMIN', 'KASIR'], 'Pembayaran pesanan dilakukan oleh kasir.')
      // Body dibaca lebih dulu: tanpa await setelah cek status, dua permintaan bayar
      // bersamaan tidak bisa sama-sama lolos dan memposting jurnal ganda.
      const body = await readJson(ctx.req)
      const order = orderOf(intParam(ctx, 'id'))
      if (order.status === 'DIBATALKAN') throw AppError.badRequest('Pesanan yang dibatalkan tidak dapat dibayar.')
      if (order.invoice_no) throw AppError.badRequest('Pesanan ini sudah dibayar.')
      if (Number(order.private_service) === 1) {
        if (order.status === 'MENUNGGU') {
          throw AppError.badRequest('Pilih dan tugaskan maid terlebih dahulu sebelum pembayaran.')
        }
        if (order.status !== 'DITUGASKAN') {
          throw AppError.badRequest('Pesanan tidak dapat dibayar pada status ini.')
        }
      } else if (order.status !== 'MENUNGGU') {
        throw AppError.badRequest('Pesanan belum dapat dibayar.')
      }

      const paymentMethod = strField(body, 'payment_method') || String(order.payment_method)
      if (!PAYMENT_METHODS.includes(paymentMethod as any)) throw AppError.badRequest('Metode pembayaran tidak dikenal.')
      const paymentDate = strField(body, 'payment_date') || String(order.order_date)
      if (!isValidDate(paymentDate)) throw AppError.badRequest('Tanggal pembayaran tidak valid.')

      let settlement = { journalId: 0, invoiceNo: '', total: 0 }
      state.db.withTransaction(() => {
        settlement = settleOrder(ctx, order, paymentMethod, paymentDate)
      })
      return Response.json({
        ok: true,
        status: 'DIBAYAR',
        invoice_no: settlement.invoiceNo,
        journal_id: settlement.journalId,
        total: settlement.total,
        payment_method: paymentMethod,
        order: enrichOrder(orderOf(order.id))
      })
    }],

    ['POST', '/api/revenue/orders/:id/cancel', (ctx) => {
      assertRole(ctx, ['ADMIN', 'KASIR'], 'Pembatalan pesanan dilakukan oleh kasir.')
      const order = orderOf(intParam(ctx, 'id'))
      if (!['MENUNGGU', 'DITUGASKAN'].includes(String(order.status))) {
        throw AppError.badRequest('Pesanan yang sudah dilayani atau dibayar tidak dapat dibatalkan.')
      }
      state.db.withTransaction(() => {
        db.run(
          `UPDATE revenue_orders SET status = 'DIBATALKAN', updated_at = datetime('now','localtime')
           WHERE id = ? AND company_id = ?`,
          [order.id, companyId]
        )
        if (order.maid_id) setMaidStatus(Number(order.maid_id), 'SIAP')
        addEvent(order.id, 'DIBATALKAN', ctx, 'Pesanan dibatalkan — meja privasi dan maid otomatis dilepas')
        audit(ctx, 'REVENUE_ORDER', order.id, 'CANCELLED', { orderNo: order.order_no })
      })
      return Response.json({ ok: true, status: 'DIBATALKAN' })
    }]
  ]
}

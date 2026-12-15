// Uji integrasi endpoint Siklus Pendapatan Flaekis — `bun test server/`.
//
// Pola sama dengan payroll.test.ts: server nyata per test, DB scratch, login peran.
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'bun:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createFinovaApp, type FinovaApp } from './app'
import { DEMO_PASSWORD, DEMO_USERS, SESSION_COOKIE } from './auth'

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'flaekis-revenue-test-'))
let app: FinovaApp
let base = ''
let databaseFile = ''
let databaseSequence = 0

interface ApiResult {
  status: number
  payload: any
}

let sessionCookie = ''

async function rawApi(method: string, route: string, body?: unknown): Promise<ApiResult> {
  const response = await fetch(base + route, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(sessionCookie ? { Cookie: sessionCookie } : {})
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  return { status: response.status, payload: await response.json() }
}

async function loginAs(role: string): Promise<void> {
  const demo = DEMO_USERS.find((user) => user.role === role || user.email === role)
  const email = demo?.email ?? role
  const response = await fetch(base + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: DEMO_PASSWORD })
  })
  if (response.status !== 200) throw new Error(`Gagal login sebagai ${role}: ${await response.text()}`)
  const cookie = response.headers.get('set-cookie') || ''
  const token = new RegExp(`${SESSION_COOKIE}=([^;]+)`).exec(cookie)?.[1]
  if (!token) throw new Error(`Cookie sesi tidak diterima untuk ${role}`)
  sessionCookie = `${SESSION_COOKIE}=${token}`
}

async function api(method: string, route: string, body?: unknown): Promise<ApiResult> {
  return rawApi(method, route, body)
}

function expectBadRequest(result: ApiResult, message: string): void {
  expect(result.status).toBe(422)
  expect(result.payload.message).toContain(message)
}

async function menuItems(): Promise<any[]> {
  return (await api('GET', '/api/revenue/menu-items')).payload.menu_items
}

async function tables(): Promise<any[]> {
  return (await api('GET', '/api/revenue/privacy-tables')).payload.tables
}

async function maids(): Promise<any[]> {
  return (await api('GET', '/api/revenue/maids')).payload.maids
}

async function services(): Promise<any[]> {
  return (await api('GET', '/api/revenue/services')).payload.services
}

function journalLines(journalId: number): Array<{ code: string; debit: number; credit: number }> {
  return app.db.connection
    .query(
      `SELECT a.code AS code, l.debit AS debit, l.credit AS credit
       FROM journal_lines l JOIN accounts a ON a.id = l.account_id
       WHERE l.journal_entry_id = ? ORDER BY l.line_no`
    )
    .all(journalId) as Array<{ code: string; debit: number; credit: number }>
}

beforeEach(async () => {
  databaseSequence += 1
  databaseFile = path.join(scratch, `revenue-${databaseSequence}.sqlite`)
  app = createFinovaApp({ databaseFile, port: 0 })
  base = `http://127.0.0.1:${app.start()}`
  await loginAs('KASIR')
})

afterEach(() => {
  app.stop()
  app.db.connection.close()
})

afterAll(() => {
  fs.rmSync(scratch, { recursive: true, force: true })
})

describe('data induk kasir', () => {
  it('menyemai menu, meja privasi, maid, dan layanan maid privat', async () => {
    const [menu, table, maid, service] = await Promise.all([
      menuItems(),
      tables(),
      maids(),
      services()
    ])
    expect(menu.length).toBeGreaterThan(0)
    expect(menu[0].photo_url).toContain('/menu/')
    expect(table).toHaveLength(4)
    expect(table.every((row) => row.occupied === false)).toBe(true)
    expect(maid).toHaveLength(4)
    expect(maid.every((row) => row.status === 'SIAP')).toBe(true)
    expect(service).toHaveLength(3)
  })

  it('hanya administrator yang boleh menambah menu', async () => {
    expectBadRequest(
      await api('POST', '/api/revenue/menu-items', {
        item_code: 'XX-01',
        name: 'Menu Uji',
        category: 'MINUMAN',
        unit_price: 10_000
      }),
      'Data menu dikelola oleh administrator.'
    )
    await loginAs('ADMIN')
    const created = await api('POST', '/api/revenue/menu-items', {
      item_code: 'XX-01',
      name: 'Menu Uji',
      category: 'MINUMAN',
      unit_price: 10_000
    })
    expect(created.status).toBe(201)
  })
})

describe('pesanan reguler', () => {
  it('mencatat pesanan kasir lalu membayarnya dan memposting jurnal', async () => {
    const menu = await menuItems()
    const created = await api('POST', '/api/revenue/orders', {
      items: [
        { menu_item_id: menu[0].id, qty: 2 },
        { menu_item_id: menu[1].id, qty: 1 }
      ],
      payment_method: 'TUNAI',
      customer_name: 'Tamu Reguler'
    })
    expect(created.status).toBe(201)
    expect(created.payload.status).toBe('MENUNGGU')
    const subtotal = Number(menu[0].unit_price) * 2 + Number(menu[1].unit_price)
    expect(created.payload.total).toBe(subtotal)

    const paid = await api('POST', `/api/revenue/orders/${created.payload.id}/pay`, {})
    expect(paid.status).toBe(200)
    expect(paid.payload.status).toBe('DIBAYAR')
    expect(paid.payload.invoice_no).toContain('FJ-')

    const lines = journalLines(paid.payload.journal_id)
    expect(lines).toHaveLength(2)
    expect(lines[0]).toMatchObject({ code: '1120', debit: subtotal, credit: 0 })
    expect(lines[1]).toMatchObject({ code: '4100', debit: 0, credit: subtotal })
  })

  it('menolak pesanan tanpa item menu', async () => {
    expectBadRequest(
      await api('POST', '/api/revenue/orders', { items: [], payment_method: 'TUNAI' }),
      'sedikitnya satu item menu'
    )
  })
})

describe('layanan maid privat', () => {
  it('mencheck meja privasi, menugaskan maid, mengonfirmasi masuk, menyelesaikan layanan, lalu membebaskan meja', async () => {
    const [menu, table, maid, service] = [
      await menuItems(),
      await tables(),
      await maids(),
      await services()
    ]
    const created = await api('POST', '/api/revenue/orders', {
      items: [{ menu_item_id: menu[0].id, qty: 1 }],
      payment_method: 'QRIS',
      customer_name: 'Rina',
      private_service: true,
      service_id: service[1].id,
      privacy_table_id: table[0].id
    })
    expect(created.status).toBe(201)
    expect(created.payload.private_service).toBe(true)

    // Meja privasi ter-check selama pesanan masih aktif.
    const occupied = (await tables()).find((row) => row.id === table[0].id)
    expect(occupied.occupied).toBe(true)

    // Meja yang sama tidak bisa dipakai pesanan lain.
    expectBadRequest(
      await api('POST', '/api/revenue/orders', {
        items: [{ menu_item_id: menu[0].id, qty: 1 }],
        private_service: true,
        service_id: service[0].id,
        privacy_table_id: table[0].id
      }),
      'sedang digunakan'
    )

    // Layanan privat tidak boleh dibayar sebelum selesai.
    expectBadRequest(
      await api('POST', `/api/revenue/orders/${created.payload.id}/pay`, {}),
      'harus selesai sebelum pesanan dibayar'
    )

    const assigned = await api('POST', `/api/revenue/orders/${created.payload.id}/assign-maid`, {
      maid_id: maid[0].id
    })
    expect(assigned.payload.status).toBe('DITUGASKAN')
    expect((await maids()).find((row) => row.id === maid[0].id).status).toBe('DITUGASKAN')

    const confirmed = await api('POST', `/api/revenue/orders/${created.payload.id}/confirm-maid`)
    expect(confirmed.payload.status).toBe('DILAYANI')

    const completed = await api('POST', `/api/revenue/orders/${created.payload.id}/complete-service`)
    expect(completed.payload.status).toBe('SELESAI')
    expect(completed.payload.table_released).toBe(true)

    // Meja privasi otomatis ter-uncheck setelah layanan selesai.
    const released = (await tables()).find((row) => row.id === table[0].id)
    expect(released.occupied).toBe(false)
    expect((await maids()).find((row) => row.id === maid[0].id).status).toBe('SIAP')

    const paid = await api('POST', `/api/revenue/orders/${created.payload.id}/pay`, {})
    expect(paid.payload.status).toBe('DIBAYAR')
    const lines = journalLines(paid.payload.journal_id)
    const servicePrice = Number(service[1].price)
    expect(lines[0].code).toBe('1110')
    expect(lines[0].debit).toBe(Number(menu[0].unit_price) + servicePrice)
    expect(lines.find((line) => line.code === '4110')?.credit).toBe(servicePrice)
  })

  it('membatalkan pesanan melepas meja privasi', async () => {
    const [menu, table, service] = [await menuItems(), await tables(), await services()]
    const created = await api('POST', '/api/revenue/orders', {
      items: [{ menu_item_id: menu[0].id, qty: 1 }],
      private_service: true,
      service_id: service[0].id,
      privacy_table_id: table[1].id
    })
    expect((await tables()).find((row) => row.id === table[1].id).occupied).toBe(true)

    const cancelled = await api('POST', `/api/revenue/orders/${created.payload.id}/cancel`)
    expect(cancelled.payload.status).toBe('DIBATALKAN')
    expect((await tables()).find((row) => row.id === table[1].id).occupied).toBe(false)
  })

  it('maid tidak boleh mencatat pesanan', async () => {
    const menu = await menuItems()
    await loginAs('MAID')
    expectBadRequest(
      await api('POST', '/api/revenue/orders', {
        items: [{ menu_item_id: menu[0].id, qty: 1 }]
      }),
      'Pencatatan pesanan dilakukan oleh kasir.'
    )
  })

  it('menolak layanan maid privat untuk pesanan bawa pulang', async () => {
    const menu = await menuItems()
    const table = await tables()
    const service = await services()
    expectBadRequest(
      await api('POST', '/api/revenue/orders', {
        items: [{ menu_item_id: menu[0].id, qty: 1 }],
        order_type: 'TAKE_AWAY',
        private_service: true,
        service_id: service[0].id,
        privacy_table_id: table[0].id
      }),
      'hanya tersedia untuk makan di tempat'
    )
  })
})

describe('buku besar dari transaksi kasir', () => {
  it('menampilkan jurnal umum dan neraca saldo yang seimbang', async () => {
    const menu = await menuItems()
    const created = await api('POST', '/api/revenue/orders', {
      items: [{ menu_item_id: menu[0].id, qty: 3 }],
      payment_method: 'DEBIT'
    })
    await api('POST', `/api/revenue/orders/${created.payload.id}/pay`, {})

    const period = new Date().toISOString().slice(0, 7)
    const journal = await api('GET', `/api/reports/general-journal?period=${period}`)
    expect(journal.status).toBe(200)
    expect(journal.payload.journals.length).toBeGreaterThan(0)
    expect(journal.payload.journals.every((entry: any) => entry.source === 'REVENUE')).toBe(true)
    expect(journal.payload.totals.balanced).toBe(true)

    const trial = await api('GET', `/api/reports/trial-balance?period=${period}`)
    expect(trial.status).toBe(200)
    expect(trial.payload.balanced).toBe(true)
    const cash = trial.payload.rows.find((row: any) => row.code === '1110')
    expect(cash.debit_balance).toBe(Number(menu[0].unit_price) * 3)
  })
})

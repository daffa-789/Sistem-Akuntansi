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
  app = createFinovaApp({ databaseFile, port: 0, menuPhotoDir: path.join(scratch, 'menu-photos') })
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
    expect(table.map((row) => row.name)).toEqual(['Meja 1', 'Meja 2', 'Meja 3', 'Meja 4'])
    expect(maid).toHaveLength(4)
    expect(maid.every((row) => row.status === 'SIAP')).toBe(true)
    expect(service).toHaveLength(4)
    expect(service.find((row) => row.service_code === 'PS-04')).toMatchObject({
      name: 'Cheki',
      duration_min: 15,
      price: 50000
    })
  })

  it('menambah maid otomatis membuat satu meja privat baru', async () => {
    const beforeMaids = await maids()
    const beforeTables = await tables()
    await loginAs('ADMIN')

    const created = await api('POST', '/api/revenue/maids', { maid_code: 'M009', name: 'Aoi' })
    expect(created.status).toBe(201)
    expect(created.payload.table_code).toMatch(/^P\d+$/)
    expect(created.payload.table_name).toContain('Aoi')

    const afterMaids = await maids()
    const afterTables = await tables()
    expect(afterMaids).toHaveLength(beforeMaids.length + 1)
    expect(afterTables).toHaveLength(beforeTables.length + 1)
    expect(afterMaids.find((row) => row.id === created.payload.id)).toMatchObject({
      maid_code: 'M009',
      name: 'Aoi',
      status: 'SIAP'
    })
    expect(afterTables.find((row) => row.id === created.payload.table_id)).toMatchObject({
      table_code: created.payload.table_code,
      name: created.payload.table_name,
      capacity: 2,
      occupied: false
    })

    // Kode maid duplikat ditolak dan tidak menyisakan meja tambahan.
    expectBadRequest(
      await api('POST', '/api/revenue/maids', { maid_code: 'M009', name: 'Aoi' }),
      'sudah dipakai'
    )
    expect(await tables()).toHaveLength(afterTables.length)
  })

  it('mengunggah foto menu ke folder proyek dan menyajikannya kembali', async () => {
    const form = new FormData()
    form.append('file', new File([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], 'foto-menu.jpg', { type: 'image/jpeg' }))
    const uploaded = await fetch(base + '/api/revenue/menu-photos', {
      method: 'POST',
      headers: { Cookie: sessionCookie },
      body: form
    })
    expect(uploaded.status).toBe(201)
    const { photo_url: photoUrl } = (await uploaded.json()) as { photo_url: string }
    expect(photoUrl).toMatch(/^\/menu\/menu-[\w-]+\.jpg$/)
    expect(fs.existsSync(path.join(scratch, 'menu-photos', path.basename(photoUrl)))).toBe(true)

    const served = await fetch(base + photoUrl)
    expect(served.status).toBe(200)
    expect(served.headers.get('content-type')).toContain('image/jpeg')

    const created = await api('POST', '/api/revenue/menu-items', {
      item_code: 'XX-02',
      name: 'Menu Berfoto',
      category: 'MINUMAN',
      unit_price: 18_000,
      photo_url: photoUrl
    })
    expect(created.status).toBe(201)
    const saved = (await menuItems()).find((item) => item.item_code === 'XX-02')
    expect(saved.photo_url).toBe(photoUrl)
    expect(Number(saved.unit_price)).toBe(18_000)

    // Peran selain administrator/kasir ditolak.
    await loginAs('MAID')
    const denied = await fetch(base + '/api/revenue/menu-photos', {
      method: 'POST',
      headers: { Cookie: sessionCookie },
      body: (() => {
        const deniedForm = new FormData()
        deniedForm.append('file', new File([new Uint8Array([1, 2, 3])], 'x.png', { type: 'image/png' }))
        return deniedForm
      })()
    })
    expect(denied.status).toBe(422)
  })

  it('hanya administrator dan kasir yang boleh menambah menu', async () => {
    await loginAs('MAID')
    expectBadRequest(
      await api('POST', '/api/revenue/menu-items', {
        item_code: 'XX-01',
        name: 'Menu Uji',
        category: 'MINUMAN',
        unit_price: 10_000
      }),
      'Data menu dikelola oleh administrator atau kasir.'
    )
    await loginAs('KASIR')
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
      payment_method: 'TUNAI'
    })
    expect(created.status).toBe(201)
    expect(created.payload.status).toBe('MENUNGGU')
    const subtotal = Number(menu[0].unit_price) * 2 + Number(menu[1].unit_price)
    expect(created.payload.total).toBe(subtotal)
    // Respons pembuatan pesanan membawa data lengkap untuk dicetak.
    expect(created.payload.order).toMatchObject({
      order_no: created.payload.order_no,
      order_type: 'DINE_IN',
      payment_method: 'TUNAI',
      subtotal_menu: subtotal,
      total: subtotal
    })
    expect(created.payload.order.items).toHaveLength(2)

    const paid = await api('POST', `/api/revenue/orders/${created.payload.id}/pay`, {})
    expect(paid.status).toBe(200)
    expect(paid.payload.status).toBe('DIBAYAR')
    expect(paid.payload.invoice_no).toContain('FJ-')
    expect(paid.payload.order.invoice_no).toBe(paid.payload.invoice_no)
    expect(paid.payload.order.status).toBe('DIBAYAR')
    expect(paid.payload.order.items).toHaveLength(2)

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

  it('hanya memposting satu jurnal saat dua permintaan bayar datang bersamaan', async () => {
    const menu = await menuItems()
    const created = await api('POST', '/api/revenue/orders', {
      items: [{ menu_item_id: menu[0].id, qty: 1 }],
      payment_method: 'TUNAI'
    })
    const results = await Promise.all([
      api('POST', `/api/revenue/orders/${created.payload.id}/pay`, {}),
      api('POST', `/api/revenue/orders/${created.payload.id}/pay`, {})
    ])
    expect(results.map((result) => result.status).sort()).toEqual([200, 422])
    const journals = app.db.connection
      .query("SELECT COUNT(*) AS c FROM journal_entries WHERE source = 'REVENUE'")
      .get() as { c: number }
    expect(journals.c).toBe(1)
  })
})

describe('layanan maid privat', () => {
  it('mewajibkan maid saat membuat pesanan privat, bayar di awal, lalu maid melayani sampai selesai', async () => {
    const [menu, table, maid, service] = [
      await menuItems(),
      await tables(),
      await maids(),
      await services()
    ]

    // Pesanan privat wajib menyertakan maid sejak dibuat.
    expectBadRequest(
      await api('POST', '/api/revenue/orders', {
        items: [{ menu_item_id: menu[0].id, qty: 1 }],
        payment_method: 'QRIS',
        private_service: true,
        service_id: service[1].id,
        privacy_table_id: table[0].id
      }),
      'Pilih maid yang akan menemani layanan privat.'
    )

    const created = await api('POST', '/api/revenue/orders', {
      items: [{ menu_item_id: menu[0].id, qty: 1 }],
      payment_method: 'QRIS',
      private_service: true,
      service_id: service[1].id,
      privacy_table_id: table[0].id,
      maid_id: maid[0].id
    })
    expect(created.status).toBe(201)
    expect(created.payload.private_service).toBe(true)
    expect(created.payload.status).toBe('DITUGASKAN')
    expect(created.payload.maid_name).toBe(maid[0].name)
    expect(created.payload.order.invoice_no).toBeNull()

    // Meja privasi ter-check dan maid langsung ditugaskan dalam transaksi yang sama.
    const occupied = (await tables()).find((row) => row.id === table[0].id)
    expect(occupied.occupied).toBe(true)
    expect(occupied.current_order?.status).toBe('DITUGASKAN')
    expect((await maids()).find((row) => row.id === maid[0].id).status).toBe('DITUGASKAN')

    // Meja yang sama tidak bisa dipakai pesanan lain.
    expectBadRequest(
      await api('POST', '/api/revenue/orders', {
        items: [{ menu_item_id: menu[0].id, qty: 1 }],
        private_service: true,
        service_id: service[0].id,
        privacy_table_id: table[0].id,
        maid_id: maid[1].id
      }),
      'sedang digunakan'
    )

    // Maid yang sama tidak bisa ditugaskan ke pesanan lain selama masih aktif.
    expectBadRequest(
      await api('POST', '/api/revenue/orders', {
        items: [{ menu_item_id: menu[0].id, qty: 1 }],
        private_service: true,
        service_id: service[0].id,
        privacy_table_id: table[1].id,
        maid_id: maid[0].id
      }),
      'sedang bertugas'
    )

    // Maid belum boleh melayani sebelum pesanan dibayar di awal.
    expectBadRequest(
      await api('POST', `/api/revenue/orders/${created.payload.id}/confirm-maid`),
      'harus dibayar terlebih dahulu'
    )

    // Bayar di awal: faktur terbit, jurnal pendapatan diposting, meja & maid tetap terikat.
    const paid = await api('POST', `/api/revenue/orders/${created.payload.id}/pay`, {})
    expect(paid.status).toBe(200)
    expect(paid.payload.status).toBe('DIBAYAR')
    expect(paid.payload.invoice_no).toContain('FJ-')
    expect(paid.payload.order.invoice_no).toBe(paid.payload.invoice_no)
    expect(paid.payload.order.paid_at).toBeTruthy()
    expect((await tables()).find((row) => row.id === table[0].id).occupied).toBe(true)
    expect((await maids()).find((row) => row.id === maid[0].id).status).toBe('DITUGASKAN')

    const lines = journalLines(paid.payload.journal_id)
    const servicePrice = Number(service[1].price)
    expect(lines[0].code).toBe('1110')
    expect(lines[0].debit).toBe(Number(menu[0].unit_price) + servicePrice)
    expect(lines.find((line) => line.code === '4100')?.credit).toBe(Number(menu[0].unit_price))
    expect(lines.find((line) => line.code === '4110')?.credit).toBe(servicePrice)

    // Pembayaran ulang ditolak dan pesanan lunas tidak dapat dibatalkan.
    expectBadRequest(
      await api('POST', `/api/revenue/orders/${created.payload.id}/pay`, {}),
      'sudah dibayar'
    )
    expectBadRequest(
      await api('POST', `/api/revenue/orders/${created.payload.id}/cancel`),
      'tidak dapat dibatalkan'
    )

    // Konfirmasi maid masuk -> pesanan dan maid sama-sama DILAYANI.
    const confirmed = await api('POST', `/api/revenue/orders/${created.payload.id}/confirm-maid`)
    expect(confirmed.payload.status).toBe('DILAYANI')
    expect((await maids()).find((row) => row.id === maid[0].id).status).toBe('DILAYANI')

    // Selesaikan layanan: meja & maid dilepas, faktur tetap sama.
    const completed = await api('POST', `/api/revenue/orders/${created.payload.id}/complete-service`)
    expect(completed.status).toBe(200)
    expect(completed.payload.status).toBe('SELESAI')
    expect(completed.payload.table_released).toBe(true)
    expect(completed.payload.invoice_no).toBe(paid.payload.invoice_no)

    // Meja privasi otomatis ter-uncheck dan maid kembali SIAP setelah layanan selesai.
    const released = (await tables()).find((row) => row.id === table[0].id)
    expect(released.occupied).toBe(false)
    expect((await maids()).find((row) => row.id === maid[0].id).status).toBe('SIAP')

    expect(completed.payload.order).toMatchObject({
      id: created.payload.id,
      status: 'SELESAI',
      invoice_no: paid.payload.invoice_no,
      payment_method: 'QRIS',
      table_name: 'Meja 1',
      maid_name: maid[0].name,
      service_name: service[1].name
    })
    expect(completed.payload.order.items).toHaveLength(1)
    expect(completed.payload.order.total).toBe(Number(menu[0].unit_price) + servicePrice)
  })

  it('menugaskan maid lewat assign-maid untuk pesanan privat lama dan melepasnya saat dibatalkan', async () => {
    const [menu, table, maid, service] = [
      await menuItems(),
      await tables(),
      await maids(),
      await services()
    ]
    const orderDate = '2026-12-15'
    const orderNo = 'ORD-202612-900'
    const subtotal = Number(menu[0].unit_price)
    const total = subtotal + Number(service[0].price)
    const info = app.db.connection.run(
      `INSERT INTO revenue_orders
        (company_id, order_no, order_date, order_type, payment_method, status, private_service,
         service_id, service_name, service_price, privacy_table_id, subtotal_menu, total, created_by)
       VALUES (1, ?, ?, 'DINE_IN', 'TUNAI', 'MENUNGGU', 1, ?, ?, ?, ?, ?, ?, 1)`,
      [orderNo, orderDate, service[0].id, service[0].name, Number(service[0].price), table[0].id, subtotal, total]
    )
    const orderId = Number(info.lastInsertRowid)
    expect((await tables()).find((row) => row.id === table[0].id).occupied).toBe(true)

    const assigned = await api('POST', `/api/revenue/orders/${orderId}/assign-maid`, {
      maid_id: maid[0].id
    })
    expect(assigned.status).toBe(200)
    expect(assigned.payload.status).toBe('DITUGASKAN')
    expect((await maids()).find((row) => row.id === maid[0].id).status).toBe('DITUGASKAN')

    const cancelled = await api('POST', `/api/revenue/orders/${orderId}/cancel`)
    expect(cancelled.payload.status).toBe('DIBATALKAN')
    expect((await tables()).find((row) => row.id === table[0].id).occupied).toBe(false)
    expect((await maids()).find((row) => row.id === maid[0].id).status).toBe('SIAP')
  })

  it('membatalkan pesanan melepas meja privasi dan mengembalikan maid ke SIAP', async () => {
    const [menu, table, maid, service] = [await menuItems(), await tables(), await maids(), await services()]
    const created = await api('POST', '/api/revenue/orders', {
      items: [{ menu_item_id: menu[0].id, qty: 1 }],
      private_service: true,
      service_id: service[0].id,
      privacy_table_id: table[1].id,
      maid_id: maid[0].id
    })
    expect(created.status).toBe(201)
    expect(created.payload.status).toBe('DITUGASKAN')
    expect((await tables()).find((row) => row.id === table[1].id).occupied).toBe(true)
    expect((await maids()).find((row) => row.id === maid[0].id).status).toBe('DITUGASKAN')

    const cancelled = await api('POST', `/api/revenue/orders/${created.payload.id}/cancel`)
    expect(cancelled.payload.status).toBe('DIBATALKAN')
    expect((await tables()).find((row) => row.id === table[1].id).occupied).toBe(false)
    expect((await maids()).find((row) => row.id === maid[0].id).status).toBe('SIAP')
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
    const maid = await maids()
    expectBadRequest(
      await api('POST', '/api/revenue/orders', {
        items: [{ menu_item_id: menu[0].id, qty: 1 }],
        order_type: 'TAKE_AWAY',
        private_service: true,
        service_id: service[0].id,
        privacy_table_id: table[0].id,
        maid_id: maid[0].id
      }),
      'hanya tersedia untuk makan di tempat'
    )
  })
})

describe('otorisasi data perusahaan dan periode akuntansi', () => {
  it('hanya administrator dan kasir yang boleh mengubah perusahaan atau menambah periode', async () => {
    await loginAs('MAID')
    expectBadRequest(
      await api('PUT', '/api/company', { name: 'Diubah Maid' }),
      'administrator atau kasir'
    )
    expectBadRequest(
      await api('POST', '/api/periods', {
        name: 'Periode Maid',
        startDate: '2026-12-01',
        endDate: '2026-12-31'
      }),
      'administrator atau kasir'
    )
    await loginAs('KASIR')
    expect((await api('PUT', '/api/company', { name: 'Flakies Kediri' })).status).toBe(200)
    expectBadRequest(
      await api('POST', '/api/periods', {
        name: 'Periode Invalid',
        startDate: '2026-13-99',
        endDate: 'zzz'
      }),
      'rentang tanggal periode tidak valid'
    )
    expectBadRequest(
      await api('POST', '/api/periods', {
        name: 'Periode Tumpang',
        startDate: '2026-12-02',
        endDate: '2026-12-20'
      }),
      'tumpang tindih'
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

describe('tambahan cheki', () => {
  it('menolak cheki sebagai paket utama dan mempostingnya sebagai tambahan', async () => {
    const [menu, table, maid, service, cheki] = [
      await menuItems(), await tables(), await maids(), await services(), await services()
    ]
    const chekiPackage = cheki.find((row) => row.service_code === 'PS-04')!
    const mainPackage = service.find((row) => row.service_code !== 'PS-04')!

    expectBadRequest(
      await api('POST', '/api/revenue/orders', {
        items: [{ menu_item_id: menu[0].id, qty: 1 }],
        private_service: true,
        service_id: chekiPackage.id,
        privacy_table_id: table[0].id,
        maid_id: maid[0].id
      }),
      'Cheki harus dipilih sebagai tambahan'
    )

    const created = await api('POST', '/api/revenue/orders', {
      items: [{ menu_item_id: menu[0].id, qty: 1 }],
      private_service: true,
      service_id: mainPackage.id,
      privacy_table_id: table[0].id,
      maid_id: maid[0].id,
      cheki_addon: true
    })
    expect(created.status).toBe(201)
    expect(created.payload.order).toMatchObject({ cheki_addon: true, cheki_price: 50_000 })
    expect(created.payload.total).toBe(
      Number(menu[0].unit_price) + Number(mainPackage.price) + 50_000
    )

    const paid = await api('POST', `/api/revenue/orders/${created.payload.id}/pay`, {})
    expect(paid.status).toBe(200)
    expect(paid.payload.status).toBe('DIBAYAR')
    const lines = journalLines(paid.payload.journal_id)
    const serviceCredits = lines.filter((line) => line.code === '4110').map((line) => line.credit)
    expect(serviceCredits.sort((a, b) => a - b)).toEqual(
      [Number(mainPackage.price), 50_000].sort((a, b) => a - b)
    )
    expect(lines.reduce((sum, line) => sum + line.debit, 0)).toBe(
      lines.reduce((sum, line) => sum + line.credit, 0)
    )

    // Setelah lunas, maid tetap bisa melayani sampai selesai tanpa jurnal kedua.
    const confirmed = await api('POST', `/api/revenue/orders/${created.payload.id}/confirm-maid`, {})
    expect(confirmed.payload.status).toBe('DILAYANI')
    const completed = await api('POST', `/api/revenue/orders/${created.payload.id}/complete-service`, {})
    expect(completed.payload.status).toBe('SELESAI')
    expect(completed.payload.invoice_no).toBe(paid.payload.invoice_no)
  })
})

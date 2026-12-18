// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, tick, unmount } from 'svelte'
import RevenueCycleView from './RevenueCycleView.svelte'

const menuFixture = [
  { id: 1, item_code: 'UB-04', name: 'Ube Matcha', category: 'MINUMAN', description: 'Ube series — matcha combo.', unit_price: 21000, photo_url: '', is_active: 1 },
  { id: 2, item_code: 'SB-01', name: 'Butterplain Saltbread', category: 'SALTBREAD', description: 'Classic saltbread.', unit_price: 15000, photo_url: '', is_active: 1 }
]

const tableFixture = [
  { id: 11, table_code: 'P1', name: 'Meja 1', capacity: 2, is_active: 1, occupied: false, current_order: null },
  { id: 12, table_code: 'P2', name: 'Meja 2', capacity: 2, is_active: 1, occupied: false, current_order: null },
  { id: 13, table_code: 'P3', name: 'Meja 3', capacity: 2, is_active: 1, occupied: false, current_order: null },
  { id: 14, table_code: 'P4', name: 'Meja 4', capacity: 2, is_active: 1, occupied: false, current_order: null }
]

// Yuki sengaja tanpa kolom status untuk menguji fallback 'SIAP'.
const maidFixture = [
  { id: 21, maid_code: 'M001', name: 'Sakura', specialty: 'Ramah & sigap melayani', is_active: 1, status: 'SIAP', current_order: null },
  {
    id: 22,
    maid_code: 'M002',
    name: 'Mochi',
    specialty: 'Ceria dan komunikatif',
    is_active: 1,
    status: 'DITUGASKAN',
    current_order: { id: 99, order_no: 'ORD-202612-009', status: 'DITUGASKAN', service_name: 'Time with Maid' }
  },
  { id: 23, maid_code: 'M003', name: 'Yuki', specialty: 'Tenang dan teliti', is_active: 1, current_order: null }
]

const serviceFixture = [
  { id: 31, service_code: 'PS-01', name: 'Time with Maid', description: 'Sesi kebersamaan santai bersama maid selama 30 menit.', duration_min: 30, price: 75000, is_active: 1 },
  { id: 32, service_code: 'PS-02', name: 'Private Room Session', description: 'Layanan maid privat di meja privasi selama 60 menit.', duration_min: 60, price: 140000, is_active: 1 },
  { id: 33, service_code: 'PS-03', name: 'Birthday Surprise', description: 'Perayaan ulang tahun privat bersama maid selama 90 menit.', duration_min: 90, price: 210000, is_active: 1 },
  { id: 34, service_code: 'PS-04', name: 'Cheki', description: 'Sesi foto polaroid bersama maid.', duration_min: 15, price: 50000, is_active: 1 }
]

// Layanan privat dibayar di awal: DIBAYAR = lunas, maid belum masuk melayani.
const paidOrder = {
  id: 101,
  order_no: 'ORD-202612-001',
  order_date: '2026-12-15',
  order_type: 'DINE_IN',
  payment_method: 'TUNAI',
  status: 'DIBAYAR',
  status_label: 'Dibayar',
  payment_label: 'Tunai',
  private_service: true,
  service_name: 'Time with Maid',
  service_price: 75000,
  table_name: 'Meja 1',
  maid_name: 'Sakura',
  subtotal_menu: 21000,
  total: 96000,
  invoice_no: 'FJ-202612-001',
  paid_at: '2026-12-15 11:58:00',
  service_started_at: null,
  service_ended_at: null,
  items: [{ id: 1, description: 'Ube Matcha', qty: 1, unit_price: 21000, line_total: 21000 }]
}

const servedOrder = {
  ...paidOrder,
  id: 102,
  order_no: 'ORD-202612-002',
  status: 'SELESAI',
  status_label: 'Layanan selesai',
  invoice_no: 'FJ-202612-003',
  paid_at: '2026-12-15 12:00:00',
  service_started_at: '2026-12-15 12:01:00',
  service_ended_at: '2026-12-15 12:03:00'
}

const dilayaniOrder = {
  ...paidOrder,
  id: 103,
  order_no: 'ORD-202612-004',
  status: 'DILAYANI',
  status_label: 'Sedang dilayani',
  invoice_no: 'FJ-202612-004',
  paid_at: '2026-12-15 11:59:00',
  service_started_at: '2026-12-15 12:00:00',
  service_ended_at: null
}

const unpaidPrivateOrder = {
  ...paidOrder,
  id: 104,
  order_no: 'ORD-202612-005',
  status: 'DITUGASKAN',
  status_label: 'Maid ditugaskan',
  invoice_no: null,
  paid_at: null
}

let ordersState: any[]
let fetchMock: ReturnType<typeof vi.fn>
let container: HTMLDivElement
let current: ReturnType<typeof mount> | null = null
let notify: ReturnType<typeof vi.fn>
let printSpy: ReturnType<typeof vi.fn>

function ok(payload: unknown) {
  return { ok: true, status: 200, json: async () => payload }
}

function render(props: Record<string, unknown> = {}): void {
  if (current) unmount(current)
  current = mount(RevenueCycleView, {
    target: container,
    props: {
      notify,
      user: { id: 2, name: 'Kasir', role: 'KASIR' },
      view: 'kasir',
      onViewChange: vi.fn(),
      ...props
    }
  })
}

async function flush(): Promise<void> {
  for (let i = 0; i < 3; i += 1) {
    await tick()
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  await tick()
}

function findButton(label: string, scope: ParentNode = container): HTMLButtonElement {
  const candidate = Array.from(scope.querySelectorAll('button')).find(
    (button) => button.textContent?.trim() === label
  )
  if (!candidate) throw new Error(`Tombol "${label}" tidak ditemukan`)
  return candidate as HTMLButtonElement
}

async function click(label: string, scope: ParentNode = container): Promise<void> {
  const target = findButton(label, scope)
  if (target.disabled) throw new Error(`Tombol "${label}" nonaktif`)
  target.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  await flush()
}

async function selectMaid(value: string): Promise<HTMLSelectElement> {
  const wrapper = Array.from(container.querySelectorAll('label')).find(
    (label) => label.querySelector('span')?.textContent?.trim() === 'Pilih maid'
  )
  const field = wrapper?.querySelector('select') as HTMLSelectElement | null
  if (!field) throw new Error('Field "Pilih maid" tidak ditemukan')
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set?.call(field, value)
  field.dispatchEvent(new window.Event('change', { bubbles: true }))
  await flush()
  return field
}

async function fillField(label: string, value: string): Promise<void> {
  const wrapper = Array.from(container.querySelectorAll('label')).find(
    (labelEl) => labelEl.querySelector('span')?.textContent?.trim() === label
  )
  const field = wrapper?.querySelector('input, select, textarea') as HTMLInputElement | null
  if (!field) throw new Error(`Field "${label}" tidak ditemukan`)
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, value)
  field.dispatchEvent(new window.Event('input', { bubbles: true }))
  await flush()
}

beforeEach(() => {
  ordersState = []
  notify = vi.fn()
  printSpy = vi.fn()
  vi.stubGlobal('print', printSpy)
  // jsdom 31 + Vitest 5.1 gagal membaca Blob jsdom di URL.createObjectURL bawaan; preview hanya butuh URL apa pun.
  URL.createObjectURL = () => 'blob:mock-preview'
  container = document.createElement('div')
  document.body.appendChild(container)
  current = null
  fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input)
    const method = init?.method || 'GET'
    if (method === 'POST' && url === '/api/revenue/menu-photos') {
      return { ok: true, status: 201, json: async () => ({ photo_url: '/menu/menu-test.jpg' }) }
    }
    if (method === 'POST' && url === '/api/revenue/menu-items') {
      return { ok: true, status: 201, json: async () => ({ id: 3 }) }
    }
    if (method === 'POST' && url === '/api/revenue/maids') {
      return { ok: true, status: 201, json: async () => ({ id: 9, table_id: 9, table_code: 'P5', table_name: 'Meja 5 · Aoi' }) }
    }
    if (method === 'POST' && url === '/api/revenue/orders') {
      const body = init?.body ? JSON.parse(String(init.body)) : {}
      const chekiAddon = Boolean(body.cheki_addon)
      const total = 96000 + (chekiAddon ? 50000 : 0)
      const created = {
        id: 201,
        order_no: 'ORD-202612-003',
        order_date: '2026-12-15',
        order_type: 'DINE_IN',
        payment_method: 'TUNAI',
        status: 'DITUGASKAN',
        status_label: 'Maid ditugaskan',
        payment_label: 'Tunai',
        private_service: true,
        cheki_addon: chekiAddon,
        cheki_price: chekiAddon ? 50000 : 0,
        service_name: 'Time with Maid',
        service_price: 75000,
        table_name: 'Meja 1',
        maid_name: 'Sakura',
        subtotal_menu: 21000,
        total,
        invoice_no: null,
        paid_at: null,
        items: [{ id: 1, description: 'Ube Matcha', qty: 1, unit_price: 21000, line_total: 21000 }]
      }
      return {
        ok: true,
        status: 201,
        json: async () => ({
          id: 201,
          order_no: 'ORD-202612-003',
          total,
          status: 'DITUGASKAN',
          private_service: true,
          maid_name: 'Sakura',
          order: created
        })
      }
    }
    if (method === 'POST' && url.endsWith('/pay')) {
      const id = Number(url.split('/').slice(-2)[0])
      const source = ordersState.find((order) => order.id === id) || paidOrder
      const paid = {
        ...source,
        status: 'DIBAYAR',
        status_label: 'Dibayar',
        invoice_no: source.invoice_no || 'FJ-202612-009',
        paid_at: source.paid_at || '2026-12-15 12:05:00',
        payment_label: 'Tunai'
      }
      ordersState = ordersState.map((order) => (order.id === id ? paid : order))
      return ok({
        ok: true,
        status: 'DIBAYAR',
        invoice_no: paid.invoice_no,
        journal_id: 7,
        total: paid.total,
        payment_method: 'TUNAI',
        order: paid
      })
    }
    if (method === 'POST' && url.endsWith('/confirm-maid')) {
      const id = Number(url.split('/').slice(-2)[0])
      const source = ordersState.find((order) => order.id === id) || paidOrder
      const started = {
        ...source,
        status: 'DILAYANI',
        status_label: 'Sedang dilayani',
        service_started_at: '2026-12-15 12:06:00'
      }
      ordersState = ordersState.map((order) => (order.id === id ? started : order))
      return ok({ ok: true, status: 'DILAYANI', service_started_at: started.service_started_at })
    }
    if (method === 'POST' && url.endsWith('/complete-service')) {
      const id = Number(url.split('/').slice(-2)[0])
      const source = ordersState.find((order) => order.id === id) || dilayaniOrder
      const completed = {
        ...source,
        status: 'SELESAI',
        status_label: 'Layanan selesai',
        service_ended_at: '2026-12-15 12:10:00'
      }
      ordersState = ordersState.map((order) => (order.id === id ? completed : order))
      return ok({
        ok: true,
        status: 'SELESAI',
        invoice_no: completed.invoice_no,
        journal_id: 7,
        total: completed.total,
        payment_method: 'TUNAI',
        order: completed
      })
    }
    if (method === 'GET' && url.startsWith('/api/revenue/orders/')) {
      const id = Number(url.split('/').pop())
      const found = ordersState.find((order) => order.id === id) || paidOrder
      return ok({ order: { ...found, events: [] } })
    }
    if (url === '/api/revenue/menu-items') return ok({ menu_items: menuFixture })
    if (url === '/api/revenue/privacy-tables') return ok({ tables: tableFixture })
    if (url === '/api/revenue/maids') return ok({ maids: maidFixture })
    if (url === '/api/revenue/services') return ok({ services: serviceFixture })
    if (url === '/api/revenue/orders') return ok({ orders: ordersState })
    return ok({})
  })
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  if (current) unmount(current)
  current = null
  container.remove()
  document.body.classList.remove('receipt-print')
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('RevenueCycleView', () => {
  it('menampilkan pilihan maid privat dari availableMaids dan mengirim maid_id saat menyimpan pesanan', async () => {
    render({ view: 'kasir' })
    await flush()

    // Maid tanpa kolom status dihitung siap (fallback 'SIAP'): Sakura + Yuki dari 3 maid.
    const metricValues = Array.from(container.querySelectorAll('.cycle-metric strong')).map((el) =>
      el.textContent?.trim()
    )
    expect(metricValues[3]).toBe('2/3')

    // Tambah satu menu ke keranjang.
    const menuCard = container.querySelector('.menu-card') as HTMLElement
    menuCard.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
    await flush()

    // Aktifkan layanan maid privat.
    const toggle = container.querySelector('.private-toggle input[type="checkbox"]') as HTMLInputElement
    toggle.checked = true
    toggle.dispatchEvent(new window.Event('change', { bubbles: true }))
    await flush()

    const maidWrapper = Array.from(container.querySelectorAll('label')).find(
      (label) => label.querySelector('span')?.textContent?.trim() === 'Pilih maid'
    )
    const maidSelect = maidWrapper?.querySelector('select') as HTMLSelectElement | null
    expect(maidSelect).toBeTruthy()
    const optionTexts = Array.from(maidSelect!.options).map((option) => option.textContent || '')
    expect(optionTexts.some((text) => text.includes('Sakura'))).toBe(true)
    expect(optionTexts.some((text) => text.includes('Yuki'))).toBe(true)
    expect(optionTexts.some((text) => text.includes('Mochi'))).toBe(false)
    // Sifat/keahlian maid tidak ditampilkan di pilihan.
    expect(optionTexts.some((text) => text.includes('Ramah'))).toBe(false)

    // Pilih Meja 1; tanpa maid tombol simpan tetap nonaktif.
    const tablePick = Array.from(container.querySelectorAll('.table-pick')).find((el) =>
      el.textContent?.includes('Meja 1')
    ) as HTMLButtonElement
    tablePick.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
    await flush()
    const submitButton = container.querySelector('.pos-cart > .button') as HTMLButtonElement
    expect(submitButton.textContent).toContain('Cetak Pesanan')
    expect(submitButton.disabled).toBe(true)

    // Pilih maid Sakura -> tombol aktif dan payload menyertakan maid_id.
    await selectMaid('21')
    expect(submitButton.disabled).toBe(false)
    submitButton.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
    await flush()

    const orderCall = fetchMock.mock.calls.find(
      ([url, init]) => String(url) === '/api/revenue/orders' && (init as RequestInit)?.method === 'POST'
    )
    expect(orderCall).toBeTruthy()
    const payload = JSON.parse(String((orderCall as [string, RequestInit])[1].body))
    expect(payload).toMatchObject({
      private_service: true,
      service_id: 31,
      privacy_table_id: 11,
      maid_id: 21
    })
    expect(payload.items).toEqual([{ menu_item_id: 1, qty: 1 }])
    expect(notify).toHaveBeenCalledWith(expect.stringContaining('Sakura'))

    // Setelah disimpan, struk pesanan langsung terbuka untuk dicetak.
    const orderReceipt = container.querySelector('.receipt-modal') as HTMLElement
    expect(orderReceipt).toBeTruthy()
    expect(orderReceipt.textContent).toContain('Pesanan ORD-202612-003')
    expect(orderReceipt.textContent).toContain('PESANAN')
    expect(orderReceipt.textContent).toContain('Ube Matcha')
    expect(orderReceipt.textContent).toContain('Time with Maid')
    expect(orderReceipt.textContent).toContain('Meja 1')
    expect(orderReceipt.textContent).toContain('Maid Sakura')
    expect(orderReceipt.textContent).toContain('Sudah termasuk PPN')
    const factLabels = Array.from(orderReceipt.querySelectorAll('.receipt-facts dt')).map((dt) =>
      dt.textContent?.trim()
    )
    expect(factLabels).toEqual(['Tanggal', 'Jenis pesanan', 'Metode bayar', 'No. pesanan'])
    await click('Cetak', orderReceipt)
    expect(printSpy).toHaveBeenCalledOnce()
    await click('Tutup', orderReceipt)
    expect(container.querySelector('.receipt-modal')).toBeNull()
  })

  it('menambahkan Cheki sebagai tambahan pesanan maid, bukan paket utama', async () => {
    render({ view: 'kasir' })
    await flush()

    const menuCard = container.querySelector('.menu-card') as HTMLElement
    menuCard.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
    const toggle = container.querySelector('.private-toggle input[type="checkbox"]') as HTMLInputElement
    toggle.checked = true
    toggle.dispatchEvent(new window.Event('change', { bubbles: true }))
    await flush()

    // Cheki tidak ada di dropdown paket utama.
    const packageSelect = Array.from(container.querySelectorAll('label'))
      .find((label) => label.querySelector('span')?.textContent?.trim() === 'Paket layanan')
      ?.querySelector('select') as HTMLSelectElement
    expect(Array.from(packageSelect.options).some((option) => option.textContent?.includes('Cheki'))).toBe(false)

    const tablePick = Array.from(container.querySelectorAll('.table-pick')).find((el) =>
      el.textContent?.includes('Meja 1')
    ) as HTMLButtonElement
    tablePick.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
    await selectMaid('21')

    const chekiInput = container.querySelector('.cheki-addon input') as HTMLInputElement
    expect(chekiInput).toBeTruthy()
    chekiInput.checked = true
    chekiInput.dispatchEvent(new window.Event('change', { bubbles: true }))
    await flush()
    expect(container.querySelector('.cart-summary')?.textContent).toContain('Tambahan Cheki')
    expect(container.querySelector('.cart-total')?.textContent).toContain('146.000')

    const submitButton = container.querySelector('.pos-cart > .button') as HTMLButtonElement
    submitButton.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
    await flush()
    const orderCall = fetchMock.mock.calls.find(
      ([url, init]) => String(url) === '/api/revenue/orders' && (init as RequestInit)?.method === 'POST'
    )!
    const payload = JSON.parse(String((orderCall as [string, RequestInit])[1].body))
    expect(payload.cheki_addon).toBe(true)
    expect(payload.service_id).toBe(31)

    const receipt = container.querySelector('.receipt-modal') as HTMLElement
    expect(receipt.textContent).toContain('Tambahan Cheki')
    expect(receipt.textContent).toContain('146.000')
  })

  it('menambah maid baru otomatis membuat meja privat dan memberitahukannya', async () => {
    render({ view: 'meja', user: { id: 1, name: 'Admin', role: 'ADMIN' } })
    await flush()

    await click('Tambah maid')
    await fillField('Kode maid', 'M009')
    await fillField('Nama maid', 'Aoi')
    await click('Simpan maid')

    const maidCall = fetchMock.mock.calls.find(
      ([url, init]) => String(url) === '/api/revenue/maids' && (init as RequestInit)?.method === 'POST'
    )
    expect(maidCall).toBeTruthy()
    expect(JSON.parse(String((maidCall as [string, RequestInit])[1].body))).toMatchObject({
      maid_code: 'M009',
      name: 'Aoi'
    })
    expect(notify).toHaveBeenCalledWith(expect.stringContaining('meja privat P5'))
  })

  it('menampilkan pill status maid yang benar dan aman untuk data tanpa kolom status', async () => {
    render({ view: 'meja' })
    await flush()

    const cards = Array.from(container.querySelectorAll('.maid-card')).map((card) => ({
      text: card.textContent || '',
      pill: card.querySelector('.status-pill')?.textContent?.trim(),
      className: card.querySelector('.status-pill')?.className || ''
    }))
    expect(cards).toHaveLength(3)
    expect(cards.find((card) => card.text.includes('Sakura'))?.pill).toBe('Siap')
    expect(cards.find((card) => card.text.includes('Sakura'))?.className).toContain('is-done')
    expect(cards.some((card) => card.text.includes('Ramah'))).toBe(false)
    expect(cards.find((card) => card.text.includes('Mochi'))?.pill).toBe('Ditugaskan')
    expect(cards.find((card) => card.text.includes('Mochi'))?.className).toContain('is-assigned')
    expect(cards.find((card) => card.text.includes('Yuki'))?.pill).toBe('Siap')
    expect(cards.find((card) => card.text.includes('Yuki'))?.className).toContain('is-done')
  })

  it('membayar di awal lalu konfirmasi maid dan selesaikan layanan tanpa kwitansi otomatis', async () => {
    ordersState = [unpaidPrivateOrder, paidOrder, dilayaniOrder, servedOrder]
    render({ view: 'pesanan' })
    await flush()

    const cardOf = (orderNo: string) =>
      Array.from(container.querySelectorAll('.order-card')).find((card) =>
        card.textContent?.includes(orderNo)
      ) as HTMLElement

    // Pesanan privat belum dibayar: tombol bayar di awal tersedia, belum bisa konfirmasi maid.
    const unpaidCard = cardOf('ORD-202612-005')
    expect(unpaidCard.textContent).toContain('Bayar & Cetak Kwitansi')
    expect(unpaidCard.textContent).not.toContain('Konfirmasi Maid Masuk')
    await click('Bayar & Cetak Kwitansi', unpaidCard)
    expect((container.querySelector('.receipt-modal') as HTMLElement).textContent).toContain('Kwitansi FJ-202612-009')
    await click('Tutup', container.querySelector('.receipt-modal') as HTMLElement)

    // Setelah lunas: kartu menampilkan konfirmasi maid + cetak kwitansi.
    const paidCard = cardOf('ORD-202612-005')
    expect(paidCard.textContent).toContain('Konfirmasi Maid Masuk')
    expect(paidCard.textContent).toContain('Cetak kwitansi')
    expect(paidCard.textContent).toContain('FJ-202612-009')

    // Pesanan lunas yang belum dilayani bisa dikonfirmasi maid masuk.
    const awaitingCard = cardOf('ORD-202612-001')
    await click('Konfirmasi Maid Masuk', awaitingCard)
    expect(cardOf('ORD-202612-001').textContent).toContain('Selesaikan Layanan')

    // Selesaikan layanan DILAYANI -> SELESAI tanpa modal cetak otomatis.
    expect(container.textContent).toContain('Maid melapor ke kasir setelah layanan selesai')
    await click('Selesaikan Layanan', cardOf('ORD-202612-004'))
    expect(container.querySelector('.receipt-modal')).toBeNull()
    expect(document.body.classList.contains('receipt-print')).toBe(false)
    const completedCard = cardOf('ORD-202612-004')
    expect(completedCard.textContent).toContain('Layanan selesai')
    expect(completedCard.textContent).toContain('FJ-202612-004')

    // Kartu pesanan lunas tetap bisa mencetak ulang kwitansi secara manual.
    await click('Cetak kwitansi', cardOf('ORD-202612-002'))
    expect((container.querySelector('.receipt-modal') as HTMLElement).textContent).toContain('FJ-202612-003')
    await click('Tutup', container.querySelector('.receipt-modal') as HTMLElement)

    // Modal detail pesanan DIBAYAR juga menyediakan tombol cetak kwitansi.
    await click('Detail', cardOf('ORD-202612-001'))
    const detailModal = container.querySelector('.modal:not(.receipt-modal)') as HTMLElement
    expect(detailModal).toBeTruthy()
    expect(detailModal.textContent).toContain('Detail ORD-202612-001')
    await click('Cetak kwitansi', detailModal)
    const reprint = container.querySelector('.receipt-modal') as HTMLElement
    expect(reprint).toBeTruthy()
    expect(reprint.textContent).toContain('FJ-202612-001')
    expect(container.querySelector('.modal:not(.receipt-modal)')).toBeNull()
  })

  it('menambah menu dengan harga dan mengunggah foto dari komputer', async () => {
    render({ view: 'menu' })
    await flush()

    await click('Tambah menu')
    await fillField('Kode menu', 'MN-01')
    await fillField('Nama menu', 'Matcha Latte')
    await fillField('Harga (Rp)', '24000')

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement
    expect(fileInput).toBeTruthy()
    const file = new File(['foto'], 'matcha.jpg', { type: 'image/jpeg' })
    Object.defineProperty(fileInput, 'files', { value: [file], configurable: true })
    fileInput.dispatchEvent(new window.Event('change', { bubbles: true }))
    await flush()

    await click('Simpan menu')

    const photoCall = fetchMock.mock.calls.find(
      ([url, init]) => String(url) === '/api/revenue/menu-photos' && (init as RequestInit)?.method === 'POST'
    )
    expect(photoCall).toBeTruthy()
    const photoBody = (photoCall as [string, RequestInit])[1].body
    expect(photoBody instanceof FormData).toBe(true)
    expect((photoBody as FormData).get('file')).toBeTruthy()

    const createCall = fetchMock.mock.calls.find(
      ([url, init]) => String(url) === '/api/revenue/menu-items' && (init as RequestInit)?.method === 'POST'
    )
    expect(createCall).toBeTruthy()
    const payload = JSON.parse(String((createCall as [string, RequestInit])[1].body))
    expect(payload).toMatchObject({
      item_code: 'MN-01',
      name: 'Matcha Latte',
      unit_price: 24000,
      photo_url: '/menu/menu-test.jpg'
    })
  })
})

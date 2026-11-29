<script module>
  // Susunan tab mengikuti BAB V.pptx bagian B (Siklus Pendapatan).
  export const REVENUE_VIEWS = [
    ['summary', 'Ringkasan', 'BookOpen'],
    ['master', 'Menu & Pelanggan', 'UtensilsCrossed'],
    ['orders', 'Pesanan', 'ClipboardList'],
    ['invoices', 'Faktur & Piutang', 'FileText'],
    ['receipts', 'Kas Masuk', 'Banknote'],
    ['journal', 'Jurnal', 'Landmark'],
    ['controls', 'Pengendalian', 'ShieldCheck']
  ]
</script>

<script>
  import { onMount, untrack } from 'svelte'
  import Button from '../../lib/ui/Button.svelte'
  import Modal from '../../lib/ui/Modal.svelte'
  import ErrorNotice from '../../lib/ui/ErrorNotice.svelte'
  import Icon from '../../lib/Icon.svelte'
  import CycleEmpty from '../../lib/CycleEmpty.svelte'
  import CycleMetric from '../../lib/CycleMetric.svelte'
  import CycleStatus from '../../lib/CycleStatus.svelte'
  import JournalList from '../../lib/JournalList.svelte'
  import { money, todayISO, monthLabel, dateText } from '../../lib/format.js'
  import { request } from '../../api.js'

  let { notify = () => {}, user, view = 'summary', onViewChange = () => {} } = $props()

  const MENU_CATEGORIES = [
    ['MINUMAN', 'Minuman'],
    ['MAKANAN', 'Makanan'],
    ['DESSERT', 'Dessert'],
    ['PAKET_EVENT', 'Paket Event'],
    ['MERCH', 'Merchandise']
  ]
  const ORDER_TYPES = [
    ['DINE_IN', 'Makan di tempat'],
    ['TAKE_AWAY', 'Bawa pulang'],
    ['CATERING', 'Catering'],
    ['EVENT', 'Paket event']
  ]
  const CUSTOMER_TYPES = [
    ['TUNAI', 'Tunai'],
    ['MEMBER', 'Member'],
    ['KORPORAT', 'Korporat']
  ]

  // Slide 9 BAB V: empat aktivitas siklus pendapatan.
  const ACTIVITY_STEPS = [
    ['Penerimaan pesanan pelanggan', 'Pesanan diterima, informasi pelanggan diperiksa, harga ditentukan, dan ketersediaan menu diperiksa.', 'PENJUALAN'],
    ['Pengiriman barang atau pemberian jasa', 'Bagian gudang/pelayanan menyiapkan dan menyajikan pesanan sesuai pesanan penjualan yang disetujui.', 'GUDANG'],
    ['Penagihan pelanggan', 'Faktur penjualan dibuat dan transaksi dicatat. Penjualan kredit menimbulkan piutang; penjualan tunai langsung menerima kas.', 'AKUNTANSI'],
    ['Penerimaan kas', 'Bagian keuangan menerima pembayaran, memverifikasi jumlahnya, dan memastikan kas disetor ke rekening kafe.', 'KEUANGAN']
  ]

  // Slide 8: tujuan siklus pendapatan.
  const REVENUE_GOALS = [
    'Pesanan pelanggan diproses secara tepat.',
    'Menu dan layanan diberikan kepada pelanggan yang benar.',
    'Penjualan dan piutang dicatat secara akurat.',
    'Penerimaan kas dicatat dan disetorkan ke bank.',
    'Risiko kesalahan penjualan, penipuan, dan piutang tidak tertagih ditekan.'
  ]

  // Slide 10: dokumen siklus pendapatan.
  const REVENUE_DOCUMENTS = [
    ['Pesanan penjualan (sales order)', 'Nomor SO otomatis per bulan beserta menu, jumlah, dan harga.'],
    ['Dokumen penyajian / surat jalan', 'Waktu penyajian dan catatan pelayanan tersimpan pada pesanan.'],
    ['Faktur penjualan', 'Nomor FJ otomatis; penjualan tunai langsung terbayar, kredit menunggu pelunasan.'],
    ['Bukti penerimaan kas', 'Nomor BKM otomatis untuk setiap penerimaan, termasuk pembayaran tunai.'],
    ['Bukti setoran bank', 'Kas di tangan disetor lewat aksi Setor Bank dengan nomor referensi.'],
    ['Kartu piutang pelanggan', 'Daftar faktur dan sisa piutang per pelanggan pada tab Faktur & Piutang.']
  ]

  // Slide 11: pemisahan tugas siklus pendapatan.
  const CONTROL_DUTIES = [
    ['Penjualan', 'Menerima pesanan, mengelola menu dan pelanggan, membatalkan pesanan.'],
    ['Gudang / Pelayanan', 'Mengonfirmasi kesiapan dan mencatat penyajian pesanan.'],
    ['Manajer', 'Menyetujui penjualan kredit sebelum faktur dibuat.'],
    ['Penagihan (Akuntansi)', 'Membuat faktur penjualan dan merekonsiliasi penerimaan kas.'],
    ['Penerimaan kas (Keuangan)', 'Menerima pembayaran dan menyetorkan kas ke rekening bank.']
  ]

  function emptyCustomer() {
    return {
      id: null,
      customer_code: '',
      name: '',
      customer_type: 'TUNAI',
      phone: '',
      address: '',
      credit_limit: 0,
      is_active: 1
    }
  }

  function emptyMenu() {
    return { id: null, item_code: '', name: '', category: 'MINUMAN', unit_price: 0, is_active: 1 }
  }

  function emptyOrderItem() {
    return { menu_item_id: '', description: '', qty: 1, unit_price: 0 }
  }

  function emptyOrder() {
    return {
      order_date: todayISO(),
      customer_id: '',
      order_type: 'DINE_IN',
      payment_type: 'TUNAI',
      notes: '',
      items: [emptyOrderItem()]
    }
  }

  async function fetchRevenueJournals() {
    const response = await request('/api/revenue/journals')
    return Array.isArray(response?.journals) ? response.journals : []
  }

  // Tab bisa dikendalikan dari sidebar (AppShell); tanpa prop, tetap mandiri.
  let internalView = $state(untrack(() => view))
  let activeView = $derived(internalView)
  let customers = $state([])
  let menuItems = $state([])
  let orders = $state([])
  let invoices = $state([])
  let receipts = $state([])
  let journals = $state([])
  let controls = $state([])
  let controlSuggested = $state({ depositedTotal: 0, outstandingTotal: 0 })
  let loading = $state(true)
  let loadError = $state('')
  let busy = $state(false)
  let customerModal = $state(null)
  let menuModal = $state(null)
  let orderModal = $state(null)
  let invoiceModal = $state(null)
  let receiptModal = $state(null)
  let depositModal = $state(null)
  let controlDraft = $state({ period: todayISO().slice(0, 7), bank_total: '', note: '' })
  let query = $state('')

  async function loadAll() {
    loading = true
    const [customerResult, menuResult, orderResult, invoiceResult, receiptResult, journalResult] =
      await Promise.allSettled([
        request('/api/revenue/customers'),
        request('/api/revenue/menu-items'),
        request('/api/revenue/orders'),
        request('/api/revenue/invoices'),
        request('/api/revenue/receipts'),
        fetchRevenueJournals()
      ])
    const failures = []
    if (customerResult.status === 'fulfilled') customers = customerResult.value?.customers || []
    else failures.push(`Data pelanggan: ${customerResult.reason?.message || 'gagal dimuat.'}`)
    if (menuResult.status === 'fulfilled') menuItems = menuResult.value?.menu_items || []
    else failures.push(`Data menu: ${menuResult.reason?.message || 'gagal dimuat.'}`)
    if (orderResult.status === 'fulfilled') orders = orderResult.value?.orders || []
    else failures.push(`Data pesanan: ${orderResult.reason?.message || 'gagal dimuat.'} Pastikan server Finova sudah berjalan.`)
    if (invoiceResult.status === 'fulfilled') invoices = invoiceResult.value?.invoices || []
    else failures.push(`Data faktur: ${invoiceResult.reason?.message || 'gagal dimuat.'}`)
    if (receiptResult.status === 'fulfilled') receipts = receiptResult.value?.receipts || []
    else failures.push(`Data penerimaan kas: ${receiptResult.reason?.message || 'gagal dimuat.'}`)
    if (journalResult.status === 'fulfilled') journals = journalResult.value || []
    loadError = failures.join(' ')
    loading = false
  }

  onMount(() => { loadAll() })

  const month = todayISO().slice(0, 7)

  async function refreshControls(period) {
    try {
      const result = await request(`/api/revenue/controls?period=${period}`)
      controls = result?.checks || []
      controlSuggested = {
        depositedTotal: Number(result?.suggested?.depositedTotal || 0),
        outstandingTotal: Number(result?.suggested?.outstandingTotal || 0)
      }
      const check = (result?.checks || []).find((item) => item.kind === 'CASH_RECONCILIATION')
      controlDraft = {
        period,
        bank_total: check ? String(check.actual_value) : '',
        note: check?.note || ''
      }
    } catch (err) {
      notify(err.message || 'Gagal memuat pengendalian.', true)
    }
  }

  // Efek turunan: jangan memuat ulang ketika refreshControls menulis periode yang sama.
  let loadedControlsPeriod = null
  $effect(() => {
    const period = controlDraft.period || month
    if (activeView !== 'controls') {
      loadedControlsPeriod = null
      return
    }
    if (loadedControlsPeriod === period) return
    loadedControlsPeriod = period
    refreshControls(period)
  })

  // Ringkasan angka bulan ini.
  const monthRevenue = $derived(invoices
    .filter((invoice) => String(invoice.invoice_date || '').slice(0, 7) === month)
    .reduce((sum, invoice) => sum + Number(invoice.amount || 0), 0))
  const outstandingTotal = $derived(invoices
    .filter((invoice) => invoice.status === 'OPEN')
    .reduce((sum, invoice) => sum + Number(invoice.amount || 0) - Number(invoice.paid || 0), 0))
  const activeOrders = $derived(orders.filter((order) => !['DIFAKTURKAN', 'DIBATALKAN'].includes(order.status)))
  const undepositedTotal = $derived(receipts
    .filter((receipt) => receipt.deposit_status !== 'DEPOSITED')
    .reduce((sum, receipt) => sum + Number(receipt.amount || 0), 0))
  const pendingCreditOrders = $derived(orders.filter(
    (order) => order.payment_type === 'KREDIT' && order.status === 'DISAJIKAN' && !order.credit_approved_at
  ))
  const openInvoices = $derived(invoices.filter((invoice) => invoice.status === 'OPEN'))

  const filteredCustomers = $derived.by(() => {
    const needle = query.trim().toLocaleLowerCase('id')
    return customers.filter((customer) => !needle || [
      customer.customer_code,
      customer.name,
      customer.phone
    ].some((value) => String(value || '').toLocaleLowerCase('id').includes(needle)))
  })

  const filteredMenu = $derived.by(() => {
    const needle = query.trim().toLocaleLowerCase('id')
    return menuItems.filter((item) => !needle || [
      item.item_code,
      item.name,
      item.category
    ].some((value) => String(value || '').toLocaleLowerCase('id').includes(needle)))
  })

  function refresh() {
    return loadAll()
  }

  function setView(next) {
    internalView = next
    onViewChange(next)
  }

  /** Handler input teks standar: setField(() => modal, 'key'). */
  function setField(getModal, key) {
    return (event) => {
      const modal = getModal()
      if (modal) modal[key] = event.target.value
    }
  }

  /** Handler untuk modal berbentuk { ..., draft }: perbarui field di dalam draft. */
  function setDraftField(getModal, key) {
    return (event) => {
      const modal = getModal()
      if (modal) modal.draft[key] = event.target.value
    }
  }

  async function saveCustomer(event) {
    event.preventDefault()
    const draft = customerModal
    if (!draft.customer_code.trim() || !draft.name.trim()) {
      notify('Kode dan nama pelanggan wajib diisi.', true)
      return
    }
    busy = true
    try {
      const payload = {
        customer_code: draft.customer_code.trim().toUpperCase(),
        name: draft.name.trim(),
        customer_type: draft.customer_type,
        phone: draft.phone,
        address: draft.address,
        credit_limit: Number(draft.credit_limit || 0),
        is_active: Number(draft.is_active) === 1 ? 1 : 0
      }
      await request(draft.id ? `/api/revenue/customers/${draft.id}` : '/api/revenue/customers', {
        method: draft.id ? 'PUT' : 'POST',
        body: payload
      })
      notify(draft.id ? 'Data pelanggan diperbarui.' : 'Pelanggan baru berhasil ditambahkan.')
      customerModal = null
      await refresh()
    } catch (err) {
      notify(err.message || 'Gagal menyimpan pelanggan.', true)
    } finally {
      busy = false
    }
  }

  async function saveMenu(event) {
    event.preventDefault()
    const draft = menuModal
    if (!draft.item_code.trim() || !draft.name.trim()) {
      notify('Kode dan nama menu wajib diisi.', true)
      return
    }
    busy = true
    try {
      const payload = {
        item_code: draft.item_code.trim().toUpperCase(),
        name: draft.name.trim(),
        category: draft.category,
        unit_price: Number(draft.unit_price || 0),
        is_active: Number(draft.is_active) === 1 ? 1 : 0
      }
      await request(draft.id ? `/api/revenue/menu-items/${draft.id}` : '/api/revenue/menu-items', {
        method: draft.id ? 'PUT' : 'POST',
        body: payload
      })
      notify(draft.id ? 'Menu diperbarui.' : 'Menu baru berhasil ditambahkan.')
      menuModal = null
      await refresh()
    } catch (err) {
      notify(err.message || 'Gagal menyimpan menu.', true)
    } finally {
      busy = false
    }
  }

  function patchOrderItem(index, key, value) {
    const item = orderModal?.items[index]
    if (!item) return
    item[key] = value
    if (key === 'menu_item_id' && value) {
      const menu = menuItems.find((entry) => entry.id === Number(value))
      if (menu) {
        item.description = menu.name
        item.unit_price = Number(menu.unit_price)
      }
    }
  }

  function addOrderItem() {
    orderModal.items = [...orderModal.items, emptyOrderItem()]
  }

  function removeOrderItem(index) {
    orderModal.items = orderModal.items.filter((_, position) => position !== index)
  }

  const orderDraftTotal = $derived(orderModal
    ? orderModal.items.reduce(
        (sum, item) => sum + Number(item.qty || 0) * Number(item.unit_price || 0),
        0
      )
    : 0)

  async function saveOrder(event) {
    event.preventDefault()
    const draft = orderModal
    if (!draft.order_date) {
      notify('Tanggal pesanan wajib diisi.', true)
      return
    }
    if (!draft.customer_id) {
      notify('Pilih pelanggan terlebih dahulu.', true)
      return
    }
    const items = draft.items
      .map((item) => ({
        menu_item_id: item.menu_item_id ? Number(item.menu_item_id) : null,
        description: item.description,
        qty: Number(item.qty || 0),
        unit_price: Number(item.unit_price || 0)
      }))
      .filter((item) => item.description.trim() && item.qty > 0)
    if (!items.length) {
      notify('Isi sedikitnya satu item pesanan.', true)
      return
    }
    busy = true
    try {
      const result = await request('/api/revenue/orders', {
        method: 'POST',
        body: {
          order_date: draft.order_date,
          customer_id: Number(draft.customer_id),
          order_type: draft.order_type,
          payment_type: draft.payment_type,
          notes: draft.notes,
          items
        }
      })
      notify(`Pesanan ${result.order_no} dicatat. Total ${money(result.total)}.`)
      orderModal = null
      await refresh()
    } catch (err) {
      notify(err.message || 'Gagal menyimpan pesanan.', true)
    } finally {
      busy = false
    }
  }

  async function orderAction(orderId, path, message, body) {
    busy = true
    try {
      await request(`/api/revenue/orders/${orderId}/${path}`, { method: 'POST', body: body || {} })
      notify(message)
      invoiceModal = null
      await refresh()
    } catch (err) {
      notify(err.message || 'Gagal memproses permintaan.', true)
    } finally {
      busy = false
    }
  }

  async function createInvoice(event) {
    event.preventDefault()
    if (!invoiceModal) return
    const draft = invoiceModal.draft
    if (!draft.invoice_date) {
      notify('Tanggal faktur wajib diisi.', true)
      return
    }
    await orderAction(
      invoiceModal.order.id,
      'invoice',
      `Faktur untuk pesanan ${invoiceModal.order.order_no} berhasil dibuat.`,
      {
        invoice_date: draft.invoice_date,
        due_date: draft.due_date,
        method: draft.method
      }
    )
  }

  async function saveReceipt(event) {
    event.preventDefault()
    if (!receiptModal) return
    const draft = receiptModal.draft
    const amount = Number(draft.amount || 0)
    if (amount <= 0) {
      notify('Jumlah penerimaan harus lebih dari nol.', true)
      return
    }
    busy = true
    try {
      const result = await request('/api/revenue/receipts', {
        method: 'POST',
        body: {
          invoice_id: receiptModal.invoice.id,
          amount,
          method: draft.method,
          receipt_date: draft.receipt_date
        }
      })
      notify(`Bukti penerimaan ${result.receipt_no} dicatat. Jurnal kas dibuat otomatis.`)
      receiptModal = null
      await refresh()
    } catch (err) {
      notify(err.message || 'Gagal mencatat penerimaan kas.', true)
    } finally {
      busy = false
    }
  }

  async function saveDeposit(event) {
    event.preventDefault()
    if (!depositModal) return
    busy = true
    try {
      await request(`/api/revenue/receipts/${depositModal.receipt.id}/deposit`, {
        method: 'POST',
        body: { reference_no: depositModal.draft.reference_no }
      })
      notify('Setoran bank dicatat. Jurnal transfer kas ke bank dibuat.')
      depositModal = null
      await refresh()
    } catch (err) {
      notify(err.message || 'Gagal mencatat setoran bank.', true)
    } finally {
      busy = false
    }
  }

  async function saveControl(event) {
    event.preventDefault()
    busy = true
    try {
      const result = await request('/api/revenue/controls', {
        method: 'POST',
        body: {
          period: controlDraft.period,
          kind: 'CASH_RECONCILIATION',
          bank_total: Number(controlDraft.bank_total || 0),
          note: controlDraft.note
        }
      })
      if (result.status === 'OK') {
        notify('Rekonsiliasi penerimaan kas dan rekening bank sesuai.')
      } else {
        notify(`Rekonsiliasi menyatakan selisih ${money(result.difference)}. Periksa setoran dan rekening koran.`, true)
      }
      await refreshControls(controlDraft.period)
    } catch (err) {
      notify(err.message || 'Gagal menyimpan rekonsiliasi.', true)
    } finally {
      busy = false
    }
  }
</script>

{#snippet orderBadge(status)}
  {#if status === 'DIFAKTURKAN'}<CycleStatus status="paid" label="Difakturkan" />
  {:else if status === 'DISAJIKAN'}<CycleStatus status="progress" label="Disajikan" />
  {:else if status === 'DITERIMA'}<CycleStatus status="hold" label="Diterima" />
  {:else if status === 'DIBATALKAN'}<CycleStatus status="overdue" label="Dibatalkan" />
  {:else}<CycleStatus status="planned" label="Draft" />{/if}
{/snippet}

{#snippet invoiceBadge(status)}
  {#if status === 'PAID'}<CycleStatus status="paid" label="Lunas" />
  {:else}<CycleStatus status="open" label="Belum dibayar" />{/if}
{/snippet}

{#snippet depositBadge(status)}
  {#if status === 'DEPOSITED'}<CycleStatus status="complete" label="Disetor" />
  {:else}<CycleStatus status="hold" label="Belum disetor" />{/if}
{/snippet}

{#snippet controlBadge(status, label)}
  {#if status === 'OK'}<span class="cycle-control-badge is-ok"><Icon name="CheckCircle2" size={12} /> {label || 'Sesuai'}</span>
  {:else if status === 'MISMATCH'}<span class="cycle-control-badge is-mismatch"><Icon name="XCircle" size={12} /> {label || 'Selisih'}</span>
  {:else}<span class="cycle-control-badge is-pending">{label || 'Belum diperiksa'}</span>{/if}
{/snippet}

{#snippet detailRow(label, note, value)}
  <div class="cycle-breakdown-row">
    <span>{label}</span>
    <span>{note}</span>
    <strong>{money(value)}</strong>
  </div>
{/snippet}

<div class="cycle-page-label">
  <span>{REVENUE_VIEWS.find(([key]) => key === activeView)?.[1]}</span>
  <span>{customers.length} pelanggan <i>·</i> {menuItems.length} menu <i>·</i> {activeOrders.length} pesanan aktif <i>·</i> {monthLabel(month)}</span>
  <span class="cycle-inline-actions">
    <Button small variant="secondary" onclick={() => (menuModal = emptyMenu())}><Icon name="UtensilsCrossed" size={14} /> Tambah menu</Button>
    <Button small onclick={() => (orderModal = emptyOrder())}><Icon name="Plus" size={14} /> Pesanan baru</Button>
  </span>
</div>

<ErrorNotice error={loadError} />
{#if loading}
  <CycleEmpty>Memuat data siklus pendapatan dari server…</CycleEmpty>
{/if}

{#if !loading && activeView === 'summary'}
  <div class="cycle-metrics">
    <CycleMetric label="Pendapatan bulan ini" value={monthRevenue} note={`Faktur ${monthLabel(month)}`} icon="Banknote" tone="is-amber" />
    <CycleMetric label="Piutang belum tertagih" value={outstandingTotal} note={`${openInvoices.length} faktur terbuka`} icon="FileText" tone="is-blue" />
    <CycleMetric label="Pesanan aktif" value={activeOrders.length} format="number" note={`${orders.length} pesanan tercatat`} icon="ShoppingBag" />
    <CycleMetric label="Kas belum disetor" value={undepositedTotal} note="Kas di tangan menunggu setoran bank" icon="Landmark" tone="is-red" />
  </div>

  <div class="cycle-two-column">
    <section class="panel cycle-card">
      <div class="cycle-card-heading"><div><h2>Empat aktivitas siklus pendapatan</h2><p>Alur dari pesanan pelanggan sampai penerimaan kas.</p></div><Icon name="ClipboardList" size={18} /></div>
      {#each ACTIVITY_STEPS as [title, note, role], index (title)}
        <div class="cycle-check-row">
          <span class="cycle-check-mark">{String(index + 1).padStart(2, '0')}</span>
          <span><strong>{title}</strong><small>{note}</small></span>
          <span class="cycle-role-tag">{role}</span>
        </div>
      {/each}
    </section>

    <section class="panel cycle-card">
      <div class="cycle-card-heading"><div><h2>Tujuan & dokumen siklus</h2><p>Tujuan siklus dan dokumen yang dibentuk otomatis dari transaksi.</p></div><Icon name="BookOpen" size={18} /></div>
      <ul class="cycle-goal-list">
        {#each REVENUE_GOALS as goal (goal)}<li>{goal}</li>{/each}
      </ul>
      <div class="cycle-formula"><strong>Penjualan Tunai = Kas Masuk Langsung</strong></div>
      <div class="cycle-formula"><small>Penjualan Kredit = Piutang Usaha sampai pelunasan</small></div>
      <ul class="cycle-goal-list" style="margin-top: 10px">
        {#each REVENUE_DOCUMENTS as [label, note] (label)}<li><strong>{label}</strong> — {note}</li>{/each}
      </ul>
    </section>
  </div>

  <section class="panel panel-tight cycle-recent" style="margin-top: 16px">
    <div class="cycle-table-heading"><div><h2>Pesanan terbaru</h2><p>Alur pesanan kafe maid: ditagih setelah disajikan.</p></div><Button small variant="ghost" onclick={() => setView('orders')}>Lihat semua</Button></div>
    <div class="cycle-table-wrap"><table class="cycle-table">
      <thead><tr><th>Nomor</th><th>Pelanggan</th><th>Jenis</th><th>Pembayaran</th><th class="num">Total</th><th>Status</th></tr></thead>
      <tbody>
        {#each orders.slice(0, 5) as order (order.id)}
          <tr>
            <td><strong class="cycle-id">{order.order_no}</strong><small>{dateText(order.order_date)}</small></td>
            <td class="cycle-party"><strong>{order.customer_name}</strong><small>{order.customer_type}</small></td>
            <td>{ORDER_TYPES.find(([key]) => key === order.order_type)?.[1] || order.order_type}</td>
            <td>{order.payment_type === 'KREDIT' ? 'Kredit' : 'Tunai'}</td>
            <td class="num">{money(order.total)}</td>
            <td>{@render orderBadge(order.status)}</td>
          </tr>
        {:else}
          <tr><td class="cycle-empty" colspan="6">Belum ada pesanan. Catat pesanan pelanggan pertama untuk memulai.</td></tr>
        {/each}
      </tbody>
    </table></div>
  </section>
  <section class="panel cycle-card" style="margin-top: 16px">
    <div class="cycle-card-heading"><div><h2>Jurnal pendapatan terbaru</h2><p>Jurnal faktur, penerimaan kas, dan setoran bank yang dibuat otomatis.</p></div><Icon name="FileText" size={18} /></div>
    {#if journals.length}
      <JournalList entries={journals} limit={3} />
    {:else}
      <div class="cycle-journal-list"><CycleEmpty>Belum ada jurnal pendapatan yang diposting.</CycleEmpty></div>
    {/if}
  </section>
{/if}

{#if !loading && activeView === 'master'}
  <section class="panel panel-tight cycle-table-panel" style="margin-bottom: 16px">
    <div class="cycle-table-heading">
      <div><h2>Data menu kafe maid</h2><p>Harga jual menjadi dasar harga pesanan dan pendapatan.</p></div>
      <Button small onclick={() => (menuModal = emptyMenu())}><Icon name="Plus" size={15} /> Tambah menu</Button>
    </div>
    <div class="cycle-table-wrap"><table class="cycle-table">
      <thead><tr><th>Kode</th><th>Nama menu</th><th>Kategori</th><th class="num">Harga jual</th><th>Status</th><th></th></tr></thead>
      <tbody>
        {#each filteredMenu as item (item.id)}
          <tr>
            <td><strong class="cycle-id">{item.item_code}</strong></td>
            <td class="cycle-party"><strong>{item.name}</strong></td>
            <td>{MENU_CATEGORIES.find(([key]) => key === item.category)?.[1] || item.category}</td>
            <td class="num">{money(item.unit_price)}</td>
            <td><CycleStatus status={Number(item.is_active) === 1 ? 'paid' : 'overdue'} label={Number(item.is_active) === 1 ? 'Aktif' : 'Nonaktif'} /></td>
            <td class="cycle-action-cell">
              <Button small variant="ghost" onclick={() => (menuModal = { ...emptyMenu(), ...item })} aria-label={`Ubah ${item.name}`}><Icon name="Pencil" size={13} /> Ubah</Button>
            </td>
          </tr>
        {:else}
          <tr><td class="cycle-empty" colspan="6">Belum ada menu. Tambahkan menu kafe maid untuk memulai.</td></tr>
        {/each}
      </tbody>
    </table></div>
  </section>

  <section class="panel panel-tight cycle-table-panel">
    <div class="cycle-table-heading">
      <div><h2>Data pelanggan</h2><p>Pelanggan member dan korporat dapat diberi limit kredit.</p></div>
      <label class="cycle-search"><span class="sr-only">Cari pelanggan atau menu</span><input value={query} oninput={(event) => (query = event.target.value)} placeholder="Cari pelanggan atau menu" /></label>
      <Button small onclick={() => (customerModal = emptyCustomer())}><Icon name="Plus" size={15} /> Tambah pelanggan</Button>
    </div>
    <div class="cycle-table-wrap"><table class="cycle-table">
      <thead><tr><th>Kode</th><th>Nama</th><th>Tipe</th><th>Kontak</th><th class="num">Limit kredit</th><th>Status</th><th></th></tr></thead>
      <tbody>
        {#each filteredCustomers as customer (customer.id)}
          <tr>
            <td><strong class="cycle-id">{customer.customer_code}</strong></td>
            <td class="cycle-party"><strong>{customer.name}</strong><small>{customer.address || 'Alamat belum diisi'}</small></td>
            <td>{CUSTOMER_TYPES.find(([key]) => key === customer.customer_type)?.[1] || customer.customer_type}</td>
            <td>{customer.phone || '—'}</td>
            <td class="num">{Number(customer.credit_limit) > 0 ? money(customer.credit_limit) : '—'}</td>
            <td><CycleStatus status={Number(customer.is_active) === 1 ? 'paid' : 'overdue'} label={Number(customer.is_active) === 1 ? 'Aktif' : 'Nonaktif'} /></td>
            <td class="cycle-action-cell">
              <Button small variant="ghost" onclick={() => (customerModal = { ...emptyCustomer(), ...customer })} aria-label={`Ubah ${customer.name}`}><Icon name="Pencil" size={13} /> Ubah</Button>
            </td>
          </tr>
        {:else}
          <tr><td class="cycle-empty" colspan="7">Belum ada pelanggan. Tambahkan member atau pelanggan korporat.</td></tr>
        {/each}
      </tbody>
    </table></div>
  </section>
{/if}

{#if !loading && activeView === 'orders'}
  <section class="panel panel-tight cycle-table-panel">
    <div class="cycle-table-heading">
      <div><h2>Pesanan penjualan</h2><p>Alur: dicatat → dikonfirmasi penjualan → disajikan gudang → difakturkan akuntansi.</p></div>
      <Button small onclick={() => (orderModal = emptyOrder())}><Icon name="Plus" size={15} /> Pesanan baru</Button>
    </div>
    {#if pendingCreditOrders.length > 0}<div class="cycle-form-hint" style="color: #8a5a2b">{pendingCreditOrders.length} pesanan kredit menunggu persetujuan manajer sebelum dapat difakturkan.</div>{/if}
    <div class="cycle-table-wrap"><table class="cycle-table">
      <thead><tr><th>Nomor</th><th>Pelanggan</th><th>Jenis</th><th>Pembayaran</th><th class="num">Total</th><th>Status</th><th>Aksi</th></tr></thead>
      <tbody>
        {#each orders as order (order.id)}
          <tr>
            <td><strong class="cycle-id">{order.order_no}</strong><small>{dateText(order.order_date)}</small></td>
            <td class="cycle-party"><strong>{order.customer_name}</strong><small>{order.customer_type}{order.payment_type === 'KREDIT' ? (order.credit_approved_at ? ' · kredit disetujui' : ' · kredit menunggu') : ''}</small></td>
            <td>{ORDER_TYPES.find(([key]) => key === order.order_type)?.[1] || order.order_type}</td>
            <td>{order.payment_type === 'KREDIT' ? 'Kredit' : 'Tunai'}</td>
            <td class="num">{money(order.total)}</td>
            <td>{@render orderBadge(order.status)}</td>
            <td class="cycle-action-cell">
              {#if order.status === 'DRAFT'}
                <Button small disabled={busy} onclick={() => orderAction(order.id, 'confirm', `Pesanan ${order.order_no} dikonfirmasi bagian penjualan.`)}>Konfirmasi</Button>
                <Button small variant="secondary" disabled={busy} onclick={() => { if (window.confirm(`Batalkan pesanan ${order.order_no}?`)) orderAction(order.id, 'cancel', 'Pesanan dibatalkan.') }}>Batalkan</Button>
              {/if}
              {#if order.status === 'DITERIMA'}<Button small disabled={busy} onclick={() => orderAction(order.id, 'serve', `Pesanan ${order.order_no} dicatat sudah disajikan.`)}>Catat disajikan</Button>{/if}
              {#if order.status === 'DISAJIKAN' && order.payment_type === 'KREDIT' && !order.credit_approved_at}
                <Button small disabled={busy} title="Persetujuan manajer (peran SDM_MANAGER)" onclick={() => orderAction(order.id, 'approve-credit', `Kredit pesanan ${order.order_no} disetujui manajer.`)}>Setujui kredit</Button>
              {/if}
              {#if order.status === 'DISAJIKAN'}
                <Button small variant="secondary" disabled={busy || (order.payment_type === 'KREDIT' && !order.credit_approved_at)} onclick={() => (invoiceModal = { order, draft: { invoice_date: todayISO(), due_date: '', method: 'BANK' } })}><Icon name="FileText" size={13} /> Buat faktur</Button>
              {/if}
              {#if ['DIFAKTURKAN', 'DIBATALKAN'].includes(order.status)}<span class="muted">Selesai</span>{/if}
            </td>
          </tr>
        {:else}
          <tr><td class="cycle-empty" colspan="7">Belum ada pesanan penjualan. Catat pesanan pertama kafe maid.</td></tr>
        {/each}
      </tbody>
    </table></div>
  </section>
{/if}

{#if !loading && activeView === 'invoices'}
  <section class="panel panel-tight cycle-table-panel">
    <div class="cycle-table-heading">
      <div><h2>Faktur penjualan & kartu piutang</h2><p>Penjualan kredit menimbulkan piutang usaha; tunai langsung lunas.</p></div>
    </div>
    <div class="cycle-table-wrap"><table class="cycle-table">
      <thead><tr><th>Faktur</th><th>Pelanggan</th><th>Pesanan</th><th>Pembayaran</th><th class="num">Nilai</th><th class="num">Dibayar</th><th class="num">Sisa</th><th>Jatuh tempo</th><th>Status</th></tr></thead>
      <tbody>
        {#each invoices as invoice (invoice.id)}
          <tr>
            <td><strong class="cycle-id">{invoice.invoice_no}</strong><small>{dateText(invoice.invoice_date)}</small></td>
            <td class="cycle-party"><strong>{invoice.customer_name}</strong><small>{invoice.customer_type}</small></td>
            <td>{invoice.order_no}</td>
            <td>{invoice.payment_type === 'KREDIT' ? 'Kredit' : 'Tunai'}</td>
            <td class="num">{money(invoice.amount)}</td>
            <td class="num">{money(invoice.paid)}</td>
            <td class="num">{money(Number(invoice.amount) - Number(invoice.paid))}</td>
            <td>{dateText(invoice.due_date)}</td>
            <td>{@render invoiceBadge(invoice.status)}</td>
          </tr>
        {:else}
          <tr><td class="cycle-empty" colspan="9">Belum ada faktur penjualan. Faktur dibuat dari pesanan yang sudah disajikan.</td></tr>
        {/each}
      </tbody>
    </table></div>
    {#if openInvoices.length > 0}<div class="cycle-footnote"><Icon name="FileText" size={14} /><span>Total piutang berjalan {money(outstandingTotal)} dari {openInvoices.length} faktur terbuka. Lakukan penagihan dan catat penerimaan kas pada tab Kas Masuk.</span></div>{/if}
  </section>
{/if}

{#if !loading && activeView === 'receipts'}
  <section class="panel panel-tight cycle-table-panel">
    <div class="cycle-table-heading">
      <div><h2>Penerimaan kas & setoran bank</h2><p>Bukti penerimaan kas (BKM) dibuat oleh keuangan; kas di tangan disetor ke bank.</p></div>
      <Button small disabled={!openInvoices.length} onclick={() => (receiptModal = { invoice: openInvoices[0], draft: { amount: '', method: 'BANK', receipt_date: todayISO() } })}><Icon name="Plus" size={15} /> Penerimaan kas</Button>
    </div>
    <div class="cycle-table-wrap"><table class="cycle-table">
      <thead><tr><th>Bukti</th><th>Faktur</th><th class="num">Jumlah</th><th>Metode</th><th>Setoran</th><th>Referensi</th><th>Tanggal</th></tr></thead>
      <tbody>
        {#each receipts as receipt (receipt.id)}
          <tr>
            <td><strong class="cycle-id">{receipt.receipt_no}</strong></td>
            <td>{receipt.invoice_no}</td>
            <td class="num">{money(receipt.amount)}</td>
            <td>{receipt.method === 'KAS' ? 'Kas di tangan' : 'Transfer/QRIS'}</td>
            <td>
              {@render depositBadge(receipt.deposit_status)}
              {#if receipt.method === 'KAS' && receipt.deposit_status !== 'DEPOSITED'}
                <span class="cycle-inline-actions"><Button small variant="secondary" disabled={busy} onclick={() => (depositModal = { receipt, draft: { reference_no: '' } })}>Setor bank</Button></span>
              {/if}
            </td>
            <td>{receipt.deposit_reference || '—'}</td>
            <td>{dateText(receipt.receipt_date)}</td>
          </tr>
        {:else}
          <tr><td class="cycle-empty" colspan="7">Belum ada penerimaan kas. Catat pelunasan faktur kredit dari bagian keuangan.</td></tr>
        {/each}
      </tbody>
    </table></div>
  </section>
{/if}

{#if !loading && activeView === 'journal'}
  <section class="panel cycle-card">
    <div class="cycle-card-heading"><div><h2>Jurnal siklus pendapatan</h2><p>Faktur kredit: debit Piutang; penjualan tunai: debit Kas; setoran: transfer Kas di Tangan ke Bank.</p></div><Icon name="Landmark" size={18} /></div>
    {#if journals.length}
      <JournalList entries={journals} />
    {:else}
      <div class="cycle-journal-list"><CycleEmpty>Belum ada jurnal pendapatan yang diposting.</CycleEmpty></div>
    {/if}
  </section>
{/if}

{#if !loading && activeView === 'controls'}
  <div class="cycle-two-column">
    <section class="panel cycle-card">
      <div class="cycle-card-heading"><div><h2>Pemisahan tugas</h2><p>Penjualan, gudang, penagihan, dan penerimaan kas dipisah.</p></div><Icon name="ShieldCheck" size={18} /></div>
      {#each CONTROL_DUTIES as [role, note], index (role)}
        <div class="cycle-check-row">
          <span class="cycle-check-mark">{String(index + 1).padStart(2, '0')}</span>
          <span><strong>{role}</strong><small>{note}</small></span>
        </div>
      {/each}
      <p class="cycle-form-hint">Peran diperiksa dari sesi login: penjualan (PENJUALAN), penyajian (GUDANG), persetujuan kredit (SDM_MANAGER), faktur (AKUNTANSI), kas (KEUANGAN).</p>
    </section>

    <section class="panel cycle-card">
      <div class="cycle-card-heading"><div><h2>Persetujuan penjualan kredit</h2><p>Faktur kredit hanya dibuat setelah manajer menyetujui dan limit mencukupi.</p></div><Icon name="CheckCircle2" size={18} /></div>
      {#if pendingCreditOrders.length}
        {#each pendingCreditOrders as order (order.id)}
          <div class="cycle-check-row">
            <span class="cycle-check-mark">KR</span>
            <span><strong>{order.order_no} — {order.customer_name}</strong><small>Total {money(order.total)} · menunggu persetujuan manajer</small></span>
            <span class="cycle-inline-actions"><Button small disabled={busy} onclick={() => orderAction(order.id, 'approve-credit', `Kredit pesanan ${order.order_no} disetujui.`)}>Setujui</Button></span>
          </div>
        {/each}
      {:else}
        <CycleEmpty>Semua pesanan kredit sudah diputuskan.</CycleEmpty>
      {/if}
      <div class="cycle-formula" style="margin-top: 10px"><small>Sisa limit = limit kredit pelanggan − piutang berjalan. Sistem menolak faktur kredit yang melebihi sisa limit.</small></div>
    </section>
  </div>

  <section class="panel cycle-card" style="margin-top: 16px">
    <div class="cycle-card-heading"><div><h2>Rekonsiliasi penerimaan kas dengan rekening bank</h2><p>Penerimaan kas direkonsiliasi dengan rekening bank perusahaan.</p></div><Icon name="Landmark" size={18} /></div>
    <div style="margin-bottom: 10px">{@render controlBadge(controls.find((check) => check.kind === 'CASH_RECONCILIATION')?.status)}</div>
    <div class="cycle-breakdown">
      <div>
        {@render detailRow('Kas sudah disetor ke bank', `Bukti BKM ${monthLabel(controlDraft.period || month)}`, controlSuggested.depositedTotal)}
        {@render detailRow('Piutang belum tertagih', 'Seluruh faktur OPEN', controlSuggested.outstandingTotal)}
      </div>
      <div>
        {@render detailRow('Selisih', 'Rekening koran − setoran', Number(controlDraft.bank_total || 0) - controlSuggested.depositedTotal)}
      </div>
    </div>
    <form class="cycle-form" onsubmit={saveControl}>
      <div class="cycle-form-grid">
        <label class="cycle-field"><span>Periode rekonsiliasi</span><input class="input" type="month" value={controlDraft.period} oninput={(event) => (controlDraft.period = event.target.value)} /></label>
        <label class="cycle-field"><span>Mutasi masuk rekening koran (Rp)</span><input class="input" type="number" min="0" step="0.01" disabled={busy} value={controlDraft.bank_total} oninput={(event) => (controlDraft.bank_total = event.target.value)} /></label>
        <div class="cycle-field"><span>Petugas (dari sesi login)</span><input class="input" value={`${user?.name || '—'} · ${user?.role || '—'}`} readonly disabled /></div>
        <label class="cycle-field cycle-field-wide"><span>Catatan rekonsiliasi</span><input class="input" disabled={busy} value={controlDraft.note} oninput={(event) => (controlDraft.note = event.target.value)} placeholder="Nomor rekening koran / tanggal rekonsiliasi" /></label>
      </div>
      <Button type="submit" small disabled={busy} style="margin-top: 10px">Simpan rekonsiliasi</Button>
    </form>
  </section>

  <section class="panel panel-tight cycle-table-panel" style="margin-top: 16px">
    <div class="cycle-table-heading"><div><h2>Pemeriksaan terbaru</h2><p>Status rekonsiliasi kas terakhir per periode.</p></div></div>
    <div class="cycle-table-wrap"><table class="cycle-table">
      <thead><tr><th>Periode</th><th>Pemeriksaan</th><th class="num">Harapan</th><th class="num">Aktual</th><th class="num">Selisih</th><th>Status</th><th>Petugas</th><th>Waktu</th></tr></thead>
      <tbody>
        {#each controls as check (check.id)}
          <tr>
            <td><strong class="cycle-id">{monthLabel(check.period)}</strong></td>
            <td>Rekonsiliasi kas-bank</td>
            <td class="num">{money(check.expected_value)}</td>
            <td class="num">{money(check.actual_value)}</td>
            <td class="num">{money(check.difference)}</td>
            <td>{@render controlBadge(check.status)}</td>
            <td>{check.operator_role || '—'}</td>
            <td>{dateText(check.checked_at)}</td>
          </tr>
        {:else}
          <tr><td class="cycle-empty" colspan="8">Belum ada pemeriksaan rekonsiliasi kas.</td></tr>
        {/each}
      </tbody>
    </table></div>
  </section>
{/if}

{#if customerModal}
  <Modal
    title={customerModal.id ? 'Ubah pelanggan' : 'Tambah pelanggan'}
    onClose={() => (customerModal = null)}
    maxWidth="680px"
  >
    {#snippet footer()}
      <Button variant="secondary" onclick={() => (customerModal = null)}>Batal</Button>
      <Button type="submit" form="revenue-customer-form"><Icon name="Plus" size={15} /> Simpan pelanggan</Button>
    {/snippet}
    <form id="revenue-customer-form" class="cycle-form" onsubmit={saveCustomer}>
      <p class="cycle-form-intro">Member kafe maid dan pelanggan korporat dapat diberi limit kredit untuk penjualan kredit.</p>
      <div class="cycle-form-grid">
        <label class="cycle-field"><span>Kode pelanggan</span><input class="input" required maxlength="30" value={customerModal.customer_code} oninput={setField(() => customerModal, 'customer_code')} placeholder="MBR-001" /></label>
        <label class="cycle-field"><span>Nama pelanggan</span><input class="input" required maxlength="100" value={customerModal.name} oninput={setField(() => customerModal, 'name')} placeholder="Member Mochi" /></label>
        <label class="cycle-field"><span>Tipe pelanggan</span><select class="input" value={customerModal.customer_type} onchange={setField(() => customerModal, 'customer_type')}>{#each CUSTOMER_TYPES as [key, label] (key)}<option value={key}>{label}</option>{/each}</select></label>
        <label class="cycle-field"><span>Telepon</span><input class="input" value={customerModal.phone} oninput={setField(() => customerModal, 'phone')} placeholder="0812-…" /></label>
        <label class="cycle-field"><span>Limit kredit (Rp)</span><input class="input" type="number" min="0" step="1000" value={customerModal.credit_limit} oninput={setField(() => customerModal, 'credit_limit')} /><small>Pelanggan tunai selalu tanpa limit kredit.</small></label>
        <label class="cycle-field"><span>Status</span><select class="input" value={customerModal.is_active} onchange={(event) => (customerModal.is_active = Number(event.target.value))}><option value={1}>Aktif</option><option value={0}>Nonaktif</option></select></label>
        <label class="cycle-field cycle-field-wide"><span>Alamat</span><textarea class="input" rows="2" value={customerModal.address} oninput={setField(() => customerModal, 'address')}></textarea></label>
      </div>
    </form>
  </Modal>
{/if}

{#if menuModal}
  <Modal
    title={menuModal.id ? 'Ubah menu' : 'Tambah menu'}
    onClose={() => (menuModal = null)}
    maxWidth="560px"
  >
    {#snippet footer()}
      <Button variant="secondary" onclick={() => (menuModal = null)}>Batal</Button>
      <Button type="submit" form="revenue-menu-form"><Icon name="Plus" size={15} /> Simpan menu</Button>
    {/snippet}
    <form id="revenue-menu-form" class="cycle-form" onsubmit={saveMenu}>
      <p class="cycle-form-intro">Menu kafe maid: minuman, makanan, dessert, paket event, atau merchandise.</p>
      <div class="cycle-form-grid">
        <label class="cycle-field"><span>Kode menu</span><input class="input" required maxlength="30" value={menuModal.item_code} oninput={setField(() => menuModal, 'item_code')} placeholder="MN-001" /></label>
        <label class="cycle-field"><span>Nama menu</span><input class="input" required maxlength="100" value={menuModal.name} oninput={setField(() => menuModal, 'name')} placeholder="Omurice Melody" /></label>
        <label class="cycle-field"><span>Kategori</span><select class="input" value={menuModal.category} onchange={setField(() => menuModal, 'category')}>{#each MENU_CATEGORIES as [key, label] (key)}<option value={key}>{label}</option>{/each}</select></label>
        <label class="cycle-field"><span>Harga jual (Rp)</span><input class="input" type="number" min="0" step="500" value={menuModal.unit_price} oninput={setField(() => menuModal, 'unit_price')} /></label>
        <label class="cycle-field"><span>Status</span><select class="input" value={menuModal.is_active} onchange={(event) => (menuModal.is_active = Number(event.target.value))}><option value={1}>Aktif</option><option value={0}>Nonaktif</option></select></label>
      </div>
    </form>
  </Modal>
{/if}

{#if orderModal}
  <Modal
    title="Pesanan penjualan baru"
    onClose={() => (orderModal = null)}
    maxWidth="820px"
  >
    {#snippet footer()}
      <Button variant="secondary" onclick={() => (orderModal = null)}>Batal</Button>
      <Button type="submit" form="revenue-order-form"><Icon name="Plus" size={15} /> Simpan pesanan</Button>
    {/snippet}
    <form id="revenue-order-form" class="cycle-form" onsubmit={saveOrder}>
      <p class="cycle-form-intro">Pesanan dicatat sebagai draft, lalu dikonfirmasi bagian penjualan dan disajikan sebelum difakturkan.</p>
      <div class="cycle-form-grid">
        <label class="cycle-field"><span>Tanggal pesanan</span><input class="input" type="date" required value={orderModal.order_date} oninput={setField(() => orderModal, 'order_date')} /></label>
        <label class="cycle-field"><span>Pelanggan</span><select class="input" required value={orderModal.customer_id} onchange={setField(() => orderModal, 'customer_id')}><option value="">— pilih pelanggan —</option>{#each customers.filter((customer) => Number(customer.is_active) === 1) as customer (customer.id)}<option value={customer.id}>{customer.name} ({customer.customer_type})</option>{/each}</select></label>
        <label class="cycle-field"><span>Jenis pesanan</span><select class="input" value={orderModal.order_type} onchange={setField(() => orderModal, 'order_type')}>{#each ORDER_TYPES as [key, label] (key)}<option value={key}>{label}</option>{/each}</select></label>
        <label class="cycle-field"><span>Pembayaran</span><select class="input" value={orderModal.payment_type} onchange={setField(() => orderModal, 'payment_type')}><option value="TUNAI">Tunai</option><option value="KREDIT">Kredit (butuh persetujuan manajer)</option></select></label>
        <label class="cycle-field cycle-field-wide"><span>Catatan</span><input class="input" value={orderModal.notes} oninput={setField(() => orderModal, 'notes')} placeholder="Misalnya: dekasi ulang tahun member, set boneka chibi" /></label>
      </div>
      <div class="cycle-table-heading" style="margin-top: 12px"><div><h2>Item pesanan</h2><p>Pilih menu untuk mengisi nama dan harga otomatis.</p></div><Button small variant="secondary" onclick={addOrderItem}><Icon name="Plus" size={13} /> Tambah baris</Button></div>
      <div class="cycle-form-grid">
        {#each orderModal.items as item, index (index)}
          <div class="cycle-field cycle-field-wide" style="display: grid; grid-template-columns: 2fr 1fr 1fr auto; gap: 8px">
            <select class="input" aria-label="Menu" value={item.menu_item_id} onchange={(event) => patchOrderItem(index, 'menu_item_id', event.target.value)}>
              <option value="">— menu / item manual —</option>
              {#each menuItems.filter((entry) => Number(entry.is_active) === 1) as entry (entry.id)}<option value={entry.id}>{entry.name} — {money(entry.unit_price)}</option>{/each}
            </select>
            <input class="input" aria-label="Deskripsi" placeholder="Deskripsi item" value={item.description} oninput={(event) => patchOrderItem(index, 'description', event.target.value)} />
            <input class="input" aria-label="Jumlah" type="number" min="1" step="1" value={item.qty} oninput={(event) => patchOrderItem(index, 'qty', event.target.value)} />
            <div style="display: flex; gap: 6px">
              <input class="input" aria-label="Harga satuan" type="number" min="0" step="500" value={item.unit_price} oninput={(event) => patchOrderItem(index, 'unit_price', event.target.value)} />
              {#if orderModal.items.length > 1}<Button small variant="ghost" aria-label="Hapus baris" onclick={() => removeOrderItem(index)}><Icon name="Trash2" size={13} /></Button>{/if}
            </div>
          </div>
        {/each}
      </div>
      <div class="cycle-form-total"><span>Total pesanan<small>Hitungan sementara sebelum disimpan</small></span><strong>{money(orderDraftTotal)}</strong></div>
    </form>
  </Modal>
{/if}

{#if invoiceModal}
  <Modal
    title={`Buat faktur — ${invoiceModal.order.order_no}`}
    onClose={() => (invoiceModal = null)}
    maxWidth="560px"
  >
    {#snippet footer()}
      <Button variant="secondary" onclick={() => (invoiceModal = null)}>Batal</Button>
      <Button type="submit" form="revenue-invoice-form"><Icon name="Plus" size={15} /> Simpan faktur</Button>
    {/snippet}
    <form id="revenue-invoice-form" class="cycle-form" onsubmit={createInvoice}>
      <p class="cycle-form-intro">{#if invoiceModal.order.payment_type === 'KREDIT'}Faktur kredit membentuk piutang usaha. Pastikan persetujuan manajer sudah diberikan.{:else}Faktur tunai langsung terbayar: bukti penerimaan kas dan jurnal kas dibuat otomatis.{/if}</p>
      <div class="cycle-form-grid">
        <label class="cycle-field"><span>Tanggal faktur</span><input class="input" type="date" required value={invoiceModal.draft.invoice_date} oninput={setDraftField(() => invoiceModal, 'invoice_date')} /></label>
        {#if invoiceModal.order.payment_type === 'KREDIT'}
          <label class="cycle-field"><span>Jatuh tempo</span><input class="input" type="date" value={invoiceModal.draft.due_date} oninput={setDraftField(() => invoiceModal, 'due_date')} /><small>Kosongkan untuk +14 hari otomatis.</small></label>
        {:else}
          <label class="cycle-field"><span>Kas diterima lewat</span><select class="input" value={invoiceModal.draft.method} onchange={setDraftField(() => invoiceModal, 'method')}><option value="BANK">Transfer / QRIS (Kas di Bank)</option><option value="KAS">Kas di tangan</option></select></label>
        {/if}
        <div class="cycle-field cycle-field-wide"><span>Total faktur</span><input class="input" value={money(invoiceModal.order.total)} readonly disabled /></div>
      </div>
    </form>
  </Modal>
{/if}

{#if receiptModal}
  <Modal
    title={`Penerimaan kas — faktur ${receiptModal.invoice.invoice_no}`}
    onClose={() => (receiptModal = null)}
    maxWidth="560px"
  >
    {#snippet footer()}
      <Button variant="secondary" onclick={() => (receiptModal = null)}>Batal</Button>
      <Button type="submit" form="revenue-receipt-form"><Icon name="Plus" size={15} /> Simpan penerimaan</Button>
    {/snippet}
    <form id="revenue-receipt-form" class="cycle-form" onsubmit={saveReceipt}>
      <p class="cycle-form-intro">Penerimaan kas dilakukan bagian keuangan. Sisa faktur {money(Number(receiptModal.invoice.amount) - Number(receiptModal.invoice.paid))}.</p>
      <div class="cycle-form-grid">
        <label class="cycle-field"><span>Faktur</span><select class="input" value={receiptModal.invoice.id} onchange={(event) => {
          const invoice = openInvoices.find((entry) => entry.id === Number(event.target.value))
          if (invoice) {
            receiptModal.invoice = invoice
            receiptModal.draft.amount = String(Number(invoice.amount) - Number(invoice.paid))
          }
        }}>{#each openInvoices as invoice (invoice.id)}<option value={invoice.id}>{invoice.invoice_no} — {invoice.customer_name} (sisa {money(Number(invoice.amount) - Number(invoice.paid))})</option>{/each}</select></label>
        <label class="cycle-field"><span>Tanggal penerimaan</span><input class="input" type="date" required value={receiptModal.draft.receipt_date} oninput={setDraftField(() => receiptModal, 'receipt_date')} /></label>
        <label class="cycle-field"><span>Jumlah diterima (Rp)</span><input class="input" type="number" min="1" step="0.01" required value={receiptModal.draft.amount} oninput={setDraftField(() => receiptModal, 'amount')} /></label>
        <label class="cycle-field"><span>Masuk ke</span><select class="input" value={receiptModal.draft.method} onchange={setDraftField(() => receiptModal, 'method')}><option value="BANK">Transfer / QRIS (langsung bank)</option><option value="KAS">Kas di tangan (perlu setoran)</option></select></label>
      </div>
    </form>
  </Modal>
{/if}

{#if depositModal}
  <Modal
    title={`Setor bank — ${depositModal.receipt.receipt_no}`}
    onClose={() => (depositModal = null)}
    maxWidth="480px"
  >
    {#snippet footer()}
      <Button variant="secondary" onclick={() => (depositModal = null)}>Batal</Button>
      <Button type="submit" form="revenue-deposit-form"><Icon name="Plus" size={15} /> Catat setoran</Button>
    {/snippet}
    <form id="revenue-deposit-form" class="cycle-form" onsubmit={saveDeposit}>
      <p class="cycle-form-intro">Setoran mencatat jurnal transfer Kas di Tangan ke Kas di Bank dan menjadi bukti setoran bank.</p>
      <div class="cycle-form-grid">
        <div class="cycle-field"><span>Jumlah disetor</span><input class="input" value={money(depositModal.receipt.amount)} readonly disabled /></div>
        <label class="cycle-field"><span>Nomor bukti setoran</span><input class="input" value={depositModal.draft.reference_no} oninput={setDraftField(() => depositModal, 'reference_no')} placeholder="STP-2026-001" /></label>
      </div>
    </form>
  </Modal>
{/if}

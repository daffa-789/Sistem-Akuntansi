<script module>
  // Susunan tab mengikuti BAB V.pptx bagian C (Siklus Pengeluaran).
  export const EXPENDITURE_VIEWS = [
    ['summary', 'Ringkasan', 'BookOpen'],
    ['suppliers', 'Pemasok', 'Truck'],
    ['requests', 'Permintaan & PO', 'ClipboardList'],
    ['receipts', 'Penerimaan Barang', 'PackageCheck'],
    ['bills', 'Utang & Pembayaran', 'Banknote'],
    ['journal', 'Jurnal', 'Landmark'],
    ['controls', 'Pengendalian', 'ShieldCheck']
  ]
</script>

<script>
  import { onMount } from 'svelte'
  import Icon from '../../lib/Icon.svelte'
  import Button from '../../lib/ui/Button.svelte'
  import Modal from '../../lib/ui/Modal.svelte'
  import ErrorNotice from '../../lib/ui/ErrorNotice.svelte'
  import CycleEmpty from '../../lib/CycleEmpty.svelte'
  import CycleMetric from '../../lib/CycleMetric.svelte'
  import CycleStatus from '../../lib/CycleStatus.svelte'
  import JournalList from '../../lib/JournalList.svelte'
  import { money, todayISO, monthLabel, dateText } from '../../lib/format.js'
  import { request } from '../../api.js'

  let { notify = () => {}, user, view = 'summary', onViewChange = () => {} } = $props()

  const SUPPLIER_CATEGORIES = [
    ['BAHAN_BAKU', 'Bahan baku'],
    ['KOSTUM', 'Kostum & perlengkapan'],
    ['UTILITY', 'Utilitas'],
    ['JASA', 'Jasa']
  ]
  const REQUISITION_DEPARTMENTS = [
    ['DAPUR', 'Dapur'],
    ['KAFE', 'Kafe'],
    ['KOSTUM', 'Kostum'],
    ['UMUM', 'Umum']
  ]

  // Bagian C BAB V: lima aktivitas siklus pengeluaran.
  const ACTIVITY_STEPS = [
    ['Permintaan pembelian', 'Bagian yang membutuhkan (dapur, kafe, kostum) mengajukan permintaan pembelian kepada pengadaan.', 'SEMUA BAGIAN'],
    ['Pemilihan pemasok dan pemesanan', 'Bagian pembelian membandingkan harga, kualitas, dan ketentuan, lalu menerbitkan pesanan pembelian.', 'PEMBELIAN'],
    ['Penerimaan barang atau jasa', 'Bagian gudang memeriksa jumlah dan kondisi barang, lalu membuat laporan penerimaan barang.', 'GUDANG'],
    ['Pencatatan faktur dan utang', 'Akuntansi mencocokkan PO, laporan penerimaan, dan faktur pemasok sebelum mencatat utang usaha.', 'AKUNTANSI'],
    ['Pembayaran kepada pemasok', 'Keuangan membayar tagihan yang telah diverifikasi dan mencatat pengurangan kas dan utang.', 'KEUANGAN']
  ]

  // Bagian C BAB V: tujuan siklus pengeluaran.
  const EXPENDITURE_GOALS = [
    'Barang dan jasa yang dibeli sesuai kebutuhan kafe maid.',
    'Barang diperoleh dengan harga dan kualitas yang sesuai.',
    'Setiap pembelian mendapat persetujuan manajer.',
    'Utang usaha dan pembayaran dicatat secara akurat.',
    'Kas kafe digunakan secara tepat.',
    'Pembayaran ganda atau atas barang yang tidak diterima dihindari.'
  ]

  // Bagian C BAB V: dokumen siklus pengeluaran.
  const EXPENDITURE_DOCUMENTS = [
    ['Surat permintaan pembelian', 'Nomor PR otomatis beserta estimasi harga per item.'],
    ['Pesanan pembelian (PO)', 'Nomor PO otomatis kepada pemasok terpilih.'],
    ['Laporan penerimaan barang', 'Nomor LPB otomatis; jumlah diterima dan kondisi barang.'],
    ['Faktur pemasok', 'Nomor faktur pemasok dicatat pada kartu utang FP.'],
    ['Bukti kas keluar', 'Nomor BKK otomatis untuk setiap pembayaran pemasok.'],
    ['Bukti transfer / pembayaran', 'Nomor referensi transfer tersimpan pada pembayaran.'],
    ['Catatan utang usaha', 'Daftar faktur dan sisa utang per pemasok pada tab Utang & Pembayaran.']
  ]

  // Pengendalian internal siklus pengeluaran (bagian C BAB V).
  const CONTROL_DUTIES = [
    ['Persetujuan pembelian', 'Permintaan pembelian disetujui manajer sebelum dipesan.'],
    ['Pemasok terpercaya', 'Pembelian memilih pemasok yang dapat dipercaya; sistem menandai pemasok non-terpercaya.'],
    ['Pemeriksaan barang', 'Gudang memeriksa jumlah dan kondisi barang sebelum PO diselesaikan.'],
    ['Pencocokan dokumen', 'Faktur pemasok wajib cocok dengan PO dan laporan penerimaan (three-way match).'],
    ['Pembatasan akses kas', 'Pembayaran hanya oleh keuangan dengan faktur yang sudah MATCHED.'],
    ['Rekonsiliasi utang', 'Catatan utang direkonsiliasi dengan laporan pemasok.']
  ]

  function emptySupplier() {
    return { id: null, supplier_code: '', name: '', category: 'BAHAN_BAKU', phone: '', address: '', is_trusted: 0, is_active: 1 }
  }

  function emptyRequisitionItem() {
    return { description: '', qty: 1, unit_price: 0 }
  }

  function emptyRequisition() {
    return {
      requisition_date: todayISO(),
      department: 'DAPUR',
      requested_by: '',
      reason: '',
      items: [emptyRequisitionItem()]
    }
  }

  function emptyPo() {
    return {
      order_date: todayISO(),
      requisition_id: '',
      supplier_id: '',
      notes: '',
      items: [emptyRequisitionItem()]
    }
  }

  async function fetchExpenditureJournals() {
    const response = await request('/api/expenditure/journals')
    return Array.isArray(response?.journals) ? response.journals : []
  }

  const month = todayISO().slice(0, 7)

  // Tab bisa dikendalikan dari sidebar (AppShell); tanpa prop, tetap mandiri.
  let selectedView = $state(null)
  let currentView = $derived(selectedView ?? view)
  $effect(() => { selectedView = view })
  function setView(next) {
    selectedView = next
    onViewChange(next)
  }

  let suppliers = $state([])
  let requisitions = $state([])
  let orders = $state([])
  let goodsReceipts = $state([])
  let bills = $state([])
  let payments = $state([])
  let journals = $state([])
  let controls = $state([])
  let controlSuggested = $state({ payableTotal: 0, untrustedSuppliers: 0 })
  let loading = $state(true)
  let loadError = $state('')
  let busy = $state(false)
  let supplierModal = $state(null)
  let requisitionModal = $state(null)
  let poModal = $state(null)
  let goodsReceiptModal = $state(null)
  let billModal = $state(null)
  let paymentModal = $state(null)
  let controlDraft = $state({ period: todayISO().slice(0, 7), statement_total: '', note: '' })
  let query = $state('')
  let lastControlsPeriod = null

  // Svelte 5 tidak memakai setter useState; ini pengganti setXxxModal dari React.
  const setSupplierModal = (value) => { supplierModal = value }
  const setRequisitionModal = (value) => { requisitionModal = value }
  const setPoModal = (value) => { poModal = value }
  const setGoodsReceiptModal = (value) => { goodsReceiptModal = value }
  const setBillModal = (value) => { billModal = value }
  const setPaymentModal = (value) => { paymentModal = value }

  let activeLabel = $derived(EXPENDITURE_VIEWS.find(([key]) => key === currentView)?.[1])

  async function loadAll() {
    loading = true
    const [supplierResult, requisitionResult, orderResult, receiptResult, billResult, paymentResult, journalResult] =
      await Promise.allSettled([
        request('/api/expenditure/suppliers'),
        request('/api/expenditure/requisitions'),
        request('/api/expenditure/orders'),
        request('/api/expenditure/receipts'),
        request('/api/expenditure/bills'),
        request('/api/expenditure/payments'),
        fetchExpenditureJournals()
      ])
    const failures = []
    if (supplierResult.status === 'fulfilled') suppliers = supplierResult.value?.suppliers || []
    else failures.push(`Data pemasok: ${supplierResult.reason?.message || 'gagal dimuat.'} Pastikan server Finova sudah berjalan.`)
    if (requisitionResult.status === 'fulfilled') requisitions = requisitionResult.value?.requisitions || []
    else failures.push(`Data permintaan pembelian: ${requisitionResult.reason?.message || 'gagal dimuat.'}`)
    if (orderResult.status === 'fulfilled') orders = orderResult.value?.orders || []
    else failures.push(`Data pesanan pembelian: ${orderResult.reason?.message || 'gagal dimuat.'}`)
    if (receiptResult.status === 'fulfilled') goodsReceipts = receiptResult.value?.receipts || []
    else failures.push(`Data penerimaan barang: ${receiptResult.reason?.message || 'gagal dimuat.'}`)
    if (billResult.status === 'fulfilled') bills = billResult.value?.bills || []
    else failures.push(`Data utang pemasok: ${billResult.reason?.message || 'gagal dimuat.'}`)
    if (paymentResult.status === 'fulfilled') payments = paymentResult.value?.payments || []
    else failures.push(`Data pembayaran pemasok: ${paymentResult.reason?.message || 'gagal dimuat.'}`)
    if (journalResult.status === 'fulfilled') journals = journalResult.value || []
    loadError = failures.join(' ')
    loading = false
  }

  onMount(() => { loadAll() })

  async function refreshControls(period) {
    try {
      const result = await request(`/api/expenditure/controls?period=${period}`)
      controls = result?.checks || []
      controlSuggested = {
        payableTotal: Number(result?.suggested?.payableTotal || 0),
        untrustedSuppliers: Number(result?.suggested?.untrustedSuppliers || 0)
      }
      const check = (result?.checks || []).find((item) => item.kind === 'AP_RECONCILIATION')
      controlDraft = {
        period,
        statement_total: check ? String(check.actual_value) : '',
        note: check?.note || ''
      }
    } catch (err) {
      notify(err.message || 'Gagal memuat pengendalian.', true)
    }
  }

  $effect(() => {
    // Hanya muat ulang ketika periode berubah: refreshControls menimpa
    // controlDraft, jadi efek tanpa penjaga ini akan berulang tanpa henti.
    const period = currentView === 'controls' ? (controlDraft.period || month) : null
    if (!period || period === lastControlsPeriod) return
    lastControlsPeriod = period
    refreshControls(period)
  })

  // Ringkasan.
  let payableTotal = $derived(bills
    .filter((bill) => bill.status === 'OPEN')
    .reduce((sum, bill) => sum + Number(bill.amount || 0) - Number(bill.paid || 0), 0))
  let monthPayments = $derived(payments
    .filter((payment) => String(payment.payment_date || '').slice(0, 7) === month)
    .reduce((sum, payment) => sum + Number(payment.amount || 0), 0))
  let openOrders = $derived(orders.filter((order) => ['DRAFT', 'DIKIRIM'].includes(order.status)))
  let pendingRequisitions = $derived(requisitions.filter((requisition) => requisition.status === 'DRAFT'))
  let monthReceiptValue = $derived(goodsReceipts
    .filter((receipt) => String(receipt.receipt_date || '').slice(0, 7) === month)
    .reduce((sum, receipt) => sum + Number(receipt.accepted_total || 0), 0))
  let openBills = $derived(bills.filter((bill) => bill.status === 'OPEN' && bill.match_status === 'MATCHED'))
  let untrustedSuppliers = $derived(suppliers.filter((supplier) => Number(supplier.is_trusted) !== 1 && Number(supplier.is_active) === 1))

  let approvedRequisitions = $derived(requisitions.filter((requisition) => requisition.status === 'APPROVED'))
  let sentOrders = $derived(orders.filter((order) => order.status === 'DIKIRIM'))
  // PO yang barangnya sudah diterima tetapi utangnya belum dicatat.
  let eligibleBillOrders = $derived(orders.filter(
    (order) => order.status === 'SELESAI' && !bills.some((bill) => bill.order_id === order.id)
  ))

  let filteredSuppliers = $derived.by(() => {
    const needle = query.trim().toLocaleLowerCase('id')
    return suppliers.filter((supplier) => !needle || [
      supplier.supplier_code,
      supplier.name,
      supplier.category
    ].some((value) => String(value || '').toLocaleLowerCase('id').includes(needle)))
  })

  let requisitionDraftTotal = $derived(requisitionModal
    ? requisitionModal.items.reduce((sum, item) => sum + Number(item.qty || 0) * Number(item.unit_price || 0), 0)
    : 0)
  let poDraftTotal = $derived(poModal
    ? poModal.items.reduce((sum, item) => sum + Number(item.qty || 0) * Number(item.unit_price || 0), 0)
    : 0)

  function refresh() {
    return loadAll()
  }

  function setField(target, key) {
    return (event) => { target[key] = event.target.value }
  }

  /** Handler untuk modal berbentuk { ..., draft }: perbarui field di dalam draft. */
  function setDraftField(target, key) {
    return (event) => { target.draft[key] = event.target.value }
  }

  function setNumberField(target, key) {
    return (event) => { target[key] = Number(event.target.value || 0) }
  }

  function patchRequisitionItem(index, key, value) {
    requisitionModal.items[index][key] = value
  }

  function patchPoItem(index, key, value) {
    poModal.items[index][key] = value
  }

  function addItem(target) {
    target.items = [...target.items, emptyRequisitionItem()]
  }

  function removeItem(target, index) {
    target.items = target.items.filter((_, position) => position !== index)
  }

  async function saveSupplier(event) {
    event.preventDefault()
    const draft = supplierModal
    if (!draft.supplier_code.trim() || !draft.name.trim()) {
      notify('Kode dan nama pemasok wajib diisi.', true)
      return
    }
    busy = true
    try {
      const payload = {
        supplier_code: draft.supplier_code.trim().toUpperCase(),
        name: draft.name.trim(),
        category: draft.category,
        phone: draft.phone,
        address: draft.address,
        is_trusted: Number(draft.is_trusted) === 1 ? 1 : 0,
        is_active: Number(draft.is_active) === 1 ? 1 : 0
      }
      await request(draft.id ? `/api/expenditure/suppliers/${draft.id}` : '/api/expenditure/suppliers', {
        method: draft.id ? 'PUT' : 'POST',
        body: payload
      })
      notify(draft.id ? 'Data pemasok diperbarui.' : 'Pemasok baru berhasil ditambahkan.')
      supplierModal = null
      await refresh()
    } catch (err) {
      notify(err.message || 'Gagal menyimpan pemasok.', true)
    } finally {
      busy = false
    }
  }

  async function saveRequisition(event) {
    event.preventDefault()
    const draft = requisitionModal
    const items = draft.items
      .map((item) => ({ description: item.description, qty: Number(item.qty || 0), unit_price: Number(item.unit_price || 0) }))
      .filter((item) => item.description.trim() && item.qty > 0)
    if (!items.length) {
      notify('Isi sedikitnya satu item permintaan.', true)
      return
    }
    busy = true
    try {
      const result = await request('/api/expenditure/requisitions', {
        method: 'POST',
        body: {
          requisition_date: draft.requisition_date,
          department: draft.department,
          requested_by: draft.requested_by || user?.name || '',
          reason: draft.reason,
          items
        }
      })
      notify(`Permintaan ${result.requisition_no} diajukan. Menunggu persetujuan manajer.`)
      requisitionModal = null
      await refresh()
    } catch (err) {
      notify(err.message || 'Gagal mengajukan permintaan.', true)
    } finally {
      busy = false
    }
  }

  async function decideRequisition(id, decision) {
    busy = true
    try {
      await request(`/api/expenditure/requisitions/${id}/decide`, {
        method: 'POST',
        body: { decision, note: decision === 'APPROVED' ? 'Disetujui sesuai anggaran kafe.' : 'Ditolak oleh manajer.' }
      })
      notify(decision === 'APPROVED' ? 'Permintaan pembelian disetujui manajer.' : 'Permintaan pembelian ditolak.')
      await refresh()
    } catch (err) {
      notify(err.message || 'Gagal memproses persetujuan.', true)
    } finally {
      busy = false
    }
  }

  async function savePo(event) {
    event.preventDefault()
    const draft = poModal
    if (!draft.requisition_id) {
      notify('Pilih permintaan pembelian yang sudah disetujui.', true)
      return
    }
    if (!draft.supplier_id) {
      notify('Pilih pemasok terlebih dahulu.', true)
      return
    }
    const items = draft.items
      .map((item) => ({ description: item.description, qty: Number(item.qty || 0), unit_price: Number(item.unit_price || 0) }))
      .filter((item) => item.description.trim() && item.qty > 0)
    if (!items.length) {
      notify('Isi sedikitnya satu item pesanan pembelian.', true)
      return
    }
    busy = true
    try {
      const result = await request('/api/expenditure/orders', {
        method: 'POST',
        body: {
          order_date: draft.order_date,
          requisition_id: Number(draft.requisition_id),
          supplier_id: Number(draft.supplier_id),
          notes: draft.notes,
          items
        }
      })
      notify(`Pesanan pembelian ${result.order_no} dicatat dengan total ${money(result.total)}.`)
      if (Array.isArray(result?.warnings) && result.warnings.length) {
        notify(result.warnings.join(' '), true)
      }
      poModal = null
      await refresh()
    } catch (err) {
      notify(err.message || 'Gagal menyimpan pesanan pembelian.', true)
    } finally {
      busy = false
    }
  }

  async function poAction(orderId, path, message) {
    busy = true
    try {
      await request(`/api/expenditure/orders/${orderId}/${path}`, { method: 'POST' })
      notify(message)
      await refresh()
    } catch (err) {
      notify(err.message || 'Gagal memproses permintaan.', true)
    } finally {
      busy = false
    }
  }

  async function saveGoodsReceipt(event) {
    event.preventDefault()
    if (!goodsReceiptModal) return
    const draft = goodsReceiptModal.draft
    const accepted = Number(draft.accepted_total || 0)
    if (accepted <= 0) {
      notify('Nilai barang diterima harus lebih dari nol.', true)
      return
    }
    busy = true
    try {
      const result = await request(`/api/expenditure/orders/${goodsReceiptModal.order.id}/receipt`, {
        method: 'POST',
        body: {
          receipt_date: draft.receipt_date,
          accepted_total: accepted,
          condition_note: draft.condition_note,
          checked_by: draft.checked_by
        }
      })
      notify(`Laporan penerimaan ${result.receipt_no} tersimpan. PO siap dicatat utangnya.`)
      goodsReceiptModal = null
      await refresh()
    } catch (err) {
      notify(err.message || 'Gagal mencatat penerimaan barang.', true)
    } finally {
      busy = false
    }
  }

  async function saveBill(event) {
    event.preventDefault()
    if (!billModal) return
    const draft = billModal.draft
    busy = true
    try {
      const result = await request('/api/expenditure/bills', {
        method: 'POST',
        body: {
          order_id: billModal.order.id,
          bill_date: draft.bill_date,
          supplier_invoice_no: draft.supplier_invoice_no,
          amount: Number(draft.amount || 0)
        }
      })
      notify(`Utang ${result.bill_no} dicatat. Jurnal beban dan utang usaha dibuat.`)
      billModal = null
      await refresh()
    } catch (err) {
      notify(err.message || 'Gagal mencatat faktur pemasok.', true)
    } finally {
      busy = false
    }
  }

  async function savePayment(event) {
    event.preventDefault()
    if (!paymentModal) return
    const draft = paymentModal.draft
    const amount = Number(draft.amount || 0)
    if (amount <= 0) {
      notify('Jumlah pembayaran harus lebih dari nol.', true)
      return
    }
    busy = true
    try {
      const result = await request('/api/expenditure/payments', {
        method: 'POST',
        body: {
          bill_id: paymentModal.bill.id,
          amount,
          method: draft.method,
          reference_no: draft.reference_no,
          payment_date: draft.payment_date
        }
      })
      notify(`Bukti kas keluar ${result.payment_no} tercatat. Jurnal pembayaran dibuat.`)
      paymentModal = null
      await refresh()
    } catch (err) {
      notify(err.message || 'Gagal mencatat pembayaran pemasok.', true)
    } finally {
      busy = false
    }
  }

  async function saveControl(event) {
    event.preventDefault()
    busy = true
    try {
      const result = await request('/api/expenditure/controls', {
        method: 'POST',
        body: {
          period: controlDraft.period,
          kind: 'AP_RECONCILIATION',
          statement_total: Number(controlDraft.statement_total || 0),
          note: controlDraft.note
        }
      })
      if (result.status === 'OK') {
        notify('Rekonsiliasi catatan utang dan laporan pemasok sesuai.')
      } else {
        notify(`Rekonsiliasi menyatakan selisih ${money(result.difference)}. Cocokkan dengan laporan pemasok.`, true)
      }
      await refreshControls(controlDraft.period)
    } catch (err) {
      notify(err.message || 'Gagal menyimpan rekonsiliasi.', true)
    } finally {
      busy = false
    }
  }
</script>

{#snippet requisitionBadge(status)}
  {#if status === 'APPROVED'}
    <CycleStatus status="complete" label="Disetujui" />
  {:else if status === 'REJECTED'}
    <CycleStatus status="overdue" label="Ditolak" />
  {:else}
    <CycleStatus status="planned" label="Menunggu" />
  {/if}
{/snippet}

{#snippet poBadge(status)}
  {#if status === 'SELESAI'}
    <CycleStatus status="complete" label="Diterima" />
  {:else if status === 'DIKIRIM'}
    <CycleStatus status="progress" label="Dikirim" />
  {:else if status === 'DIBATALKAN'}
    <CycleStatus status="overdue" label="Dibatalkan" />
  {:else}
    <CycleStatus status="planned" label="Draft" />
  {/if}
{/snippet}

{#snippet matchBadge(status)}
  {#if status === 'MATCHED'}
    <span class="cycle-control-badge is-ok"><Icon name="CheckCircle2" size={12} /> Cocok</span>
  {:else if status === 'MISMATCH'}
    <span class="cycle-control-badge is-mismatch"><Icon name="XCircle" size={12} /> Selisih</span>
  {:else}
    <span class="cycle-control-badge is-pending">Menunggu</span>
  {/if}
{/snippet}

{#snippet billBadge(status)}
  {#if status === 'PAID'}
    <CycleStatus status="paid" label="Lunas" />
  {:else}
    <CycleStatus status="open" label="Belum dibayar" />
  {/if}
{/snippet}

{#snippet controlBadge(status, label)}
  {#if status === 'OK'}
    <span class="cycle-control-badge is-ok"><Icon name="CheckCircle2" size={12} /> {label || 'Sesuai'}</span>
  {:else if status === 'MISMATCH'}
    <span class="cycle-control-badge is-mismatch"><Icon name="XCircle" size={12} /> {label || 'Selisih'}</span>
  {:else}
    <span class="cycle-control-badge is-pending">{label || 'Belum diperiksa'}</span>
  {/if}
{/snippet}

{#snippet trustedBadge(isTrusted)}
  {#if Number(isTrusted) === 1}
    <span class="cycle-control-badge is-ok"><Icon name="CheckCircle2" size={12} /> Terpercaya</span>
  {:else}
    <span class="cycle-control-badge is-pending">Belum terpercaya</span>
  {/if}
{/snippet}

{#snippet detailRow(label, note, value)}
  <div class="cycle-breakdown-row">
    <span>{label}</span>
    <span>{note}</span>
    <strong>{money(value)}</strong>
  </div>
{/snippet}

<div class="cycle-page-label">
  <span>{activeLabel}</span>
  <span>{suppliers.length} pemasok <i>·</i> {requisitions.length} permintaan <i>·</i> {openOrders.length} PO aktif <i>·</i> {monthLabel(month)}</span>
  <span class="cycle-inline-actions">
    <Button small variant="secondary" onclick={() => setSupplierModal(emptySupplier())}><Icon name="Truck" size={14} /> Tambah pemasok</Button>
    <Button small onclick={() => setRequisitionModal(emptyRequisition())}><Icon name="Plus" size={14} /> Permintaan pembelian</Button>
  </span>
</div>

<ErrorNotice error={loadError} />
{#if loading}
  <CycleEmpty>Memuat data siklus pengeluaran dari server…</CycleEmpty>
{/if}

{#if !loading && currentView === 'summary'}
  <div class="cycle-metrics">
    <CycleMetric label="Utang usaha belum dibayar" value={payableTotal} note={`${bills.filter((bill) => bill.status === 'OPEN').length} faktur terbuka`} icon="Banknote" tone="is-red" />
    <CycleMetric label="Pembayaran bulan ini" value={monthPayments} note={`Bukti kas keluar ${monthLabel(month)}`} icon="Landmark" tone="is-amber" />
    <CycleMetric label="PO aktif" value={openOrders.length} format="number" note={`${orders.length} PO tercatat`} icon="ClipboardList" />
    <CycleMetric label="Nilai barang diterima" value={monthReceiptValue} note={`Laporan penerimaan ${monthLabel(month)}`} icon="PackageCheck" tone="is-blue" />
  </div>

  <div class="cycle-two-column">
    <section class="panel cycle-card">
      <div class="cycle-card-heading"><div><h2>Lima aktivitas siklus pengeluaran</h2><p>Alur dari permintaan pembelian sampai pembayaran pemasok.</p></div><Icon name="ClipboardList" size={18} /></div>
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
        {#each EXPENDITURE_GOALS as goal (goal)}
          <li>{goal}</li>
        {/each}
      </ul>
      <div class="cycle-formula"><strong>Total Biaya Pembelian = Bahan Baku + Perlengkapan + Jasa</strong></div>
      <div class="cycle-formula"><small>Pencocokan tiga arah: PO = laporan penerimaan barang = faktur pemasok</small></div>
      <ul class="cycle-goal-list" style="margin-top: 10px">
        {#each EXPENDITURE_DOCUMENTS as [label, note] (label)}
          <li><strong>{label}</strong> — {note}</li>
        {/each}
      </ul>
    </section>
  </div>

  <section class="panel panel-tight cycle-recent" style="margin-top: 16px">
    <div class="cycle-table-heading"><div><h2>Pesanan pembelian terbaru</h2><p>PO kepada pemasok kopi, bahan kue, dan kostum maid.</p></div><Button small variant="ghost" onclick={() => setView('requests')}>Lihat semua</Button></div>
    <div class="cycle-table-wrap"><table class="cycle-table">
      <thead><tr><th>Nomor</th><th>Pemasok</th><th>Permintaan</th><th class="num">Total</th><th>Status</th></tr></thead>
      <tbody>
        {#each orders.slice(0, 5) as order (order.id)}
          <tr>
            <td><strong class="cycle-id">{order.order_no}</strong><small>{dateText(order.order_date)}</small></td>
            <td class="cycle-party"><strong>{order.supplier_name}</strong><small>{order.supplier_category}</small></td>
            <td>{order.requisition_no}</td>
            <td class="num">{money(order.total)}</td>
            <td>{@render poBadge(order.status)}</td>
          </tr>
        {/each}
        {#if !orders.length}
          <tr><td class="cycle-empty" colspan={5}>Belum ada pesanan pembelian.</td></tr>
        {/if}
      </tbody>
    </table></div>
  </section>
  <section class="panel cycle-card" style="margin-top: 16px">
    <div class="cycle-card-heading"><div><h2>Jurnal pengeluaran terbaru</h2><p>Jurnal utang pemasok dan pembayaran yang dibuat otomatis.</p></div><Icon name="FileText" size={18} /></div>
    {#if journals.length}
      <JournalList entries={journals} limit={3} />
    {:else}
      <div class="cycle-journal-list">
        <CycleEmpty>Belum ada jurnal pengeluaran yang diposting.</CycleEmpty>
      </div>
    {/if}
  </section>
{/if}

{#if !loading && currentView === 'suppliers'}
  <section class="panel panel-tight cycle-table-panel">
    <div class="cycle-table-heading">
      <div><h2>Data pemasok kafe maid</h2><p>Roastery kopi, toko bahan kue, atelier kostum maid, dan utilitas.</p></div>
      <label class="cycle-search"><span class="sr-only">Cari pemasok</span><input value={query} oninput={(event) => query = event.target.value} placeholder="Cari kode, nama, atau kategori" /></label>
      <Button small onclick={() => setSupplierModal(emptySupplier())}><Icon name="Plus" size={15} /> Tambah pemasok</Button>
    </div>
    {#if untrustedSuppliers.length > 0}
      <div class="cycle-form-hint" style="color: #8a5a2b">{untrustedSuppliers.length} pemasok belum ditandai terpercaya; pengendalian internal menyarankan pemilihan pemasok yang dapat dipercaya.</div>
    {/if}
    <div class="cycle-table-wrap"><table class="cycle-table">
      <thead><tr><th>Kode</th><th>Nama</th><th>Kategori</th><th>Kontak</th><th>Kepercayaan</th><th>Status</th><th></th></tr></thead>
      <tbody>
        {#each filteredSuppliers as supplier (supplier.id)}
          {@const category = SUPPLIER_CATEGORIES.find(([key]) => key === supplier.category)?.[1] || supplier.category}
          <tr>
            <td><strong class="cycle-id">{supplier.supplier_code}</strong></td>
            <td class="cycle-party"><strong>{supplier.name}</strong><small>{supplier.address || 'Alamat belum diisi'}</small></td>
            <td>{category}</td>
            <td>{supplier.phone || '—'}</td>
            <td>{@render trustedBadge(supplier.is_trusted)}</td>
            <td><CycleStatus status={Number(supplier.is_active) === 1 ? 'paid' : 'overdue'} label={Number(supplier.is_active) === 1 ? 'Aktif' : 'Nonaktif'} /></td>
            <td class="cycle-action-cell">
              <Button small variant="ghost" onclick={() => setSupplierModal({ ...emptySupplier(), ...supplier })} aria-label={`Ubah ${supplier.name}`}><Icon name="Pencil" size={13} /> Ubah</Button>
            </td>
          </tr>
        {/each}
        {#if !filteredSuppliers.length}
          <tr><td class="cycle-empty" colspan={7}>Belum ada pemasok. Tambahkan pemasok bahan dan kostum kafe maid.</td></tr>
        {/if}
      </tbody>
    </table></div>
  </section>
{/if}

{#if !loading && currentView === 'requests'}
  <section class="panel panel-tight cycle-table-panel" style="margin-bottom: 16px">
    <div class="cycle-table-heading">
      <div><h2>Surat permintaan pembelian</h2><p>Diajukan bagian yang membutuhkan; disetujui manajer sebelum dipesan.</p></div>
      <Button small onclick={() => setRequisitionModal(emptyRequisition())}><Icon name="Plus" size={15} /> Permintaan baru</Button>
    </div>
    <div class="cycle-table-wrap"><table class="cycle-table">
      <thead><tr><th>Nomor</th><th>Bagian</th><th>Pengusul</th><th class="num">Estimasi</th><th>Status</th><th>Aksi</th></tr></thead>
      <tbody>
        {#each requisitions as requisition (requisition.id)}
          {@const department = REQUISITION_DEPARTMENTS.find(([key]) => key === requisition.department)?.[1] || requisition.department}
          <tr>
            <td><strong class="cycle-id">{requisition.requisition_no}</strong><small>{dateText(requisition.requisition_date)}</small></td>
            <td class="cycle-party"><strong>{department}</strong><small>{requisition.reason || 'Tanpa alasan'}</small></td>
            <td>{requisition.requested_by || '—'}</td>
            <td class="num">{money(requisition.estimated_total)}</td>
            <td>{@render requisitionBadge(requisition.status)}</td>
            <td class="cycle-action-cell">
              {#if requisition.status === 'DRAFT'}
                <Button small disabled={busy} title="Persetujuan manajer (peran SDM_MANAGER)" onclick={() => decideRequisition(requisition.id, 'APPROVED')}>Setujui</Button>
                <Button small variant="secondary" disabled={busy} onclick={() => decideRequisition(requisition.id, 'REJECTED')}>Tolak</Button>
              {/if}
              {#if requisition.status !== 'DRAFT'}
                <span class="muted">{requisition.status === 'APPROVED' ? 'Selesai' : 'Diputuskan'}</span>
              {/if}
            </td>
          </tr>
        {/each}
        {#if !requisitions.length}
          <tr><td class="cycle-empty" colspan={6}>Belum ada permintaan pembelian.</td></tr>
        {/if}
      </tbody>
    </table></div>
  </section>

  <section class="panel panel-tight cycle-table-panel">
    <div class="cycle-table-heading">
      <div><h2>Pesanan pembelian (PO)</h2><p>Diterbitkan bagian pembelian dari permintaan yang disetujui.</p></div>
      <Button small disabled={!approvedRequisitions.length} onclick={() => setPoModal(emptyPo())}><Icon name="Plus" size={15} /> Pesanan pembelian</Button>
    </div>
    <div class="cycle-table-wrap"><table class="cycle-table">
      <thead><tr><th>Nomor</th><th>Pemasok</th><th>Permintaan</th><th class="num">Total</th><th>Status</th><th>Aksi</th></tr></thead>
      <tbody>
        {#each orders as order (order.id)}
          <tr>
            <td><strong class="cycle-id">{order.order_no}</strong><small>{dateText(order.order_date)}</small></td>
            <td class="cycle-party"><strong>{order.supplier_name}</strong><small>{order.supplier_category}{Number(order.is_trusted) !== 1 ? ' · belum terpercaya' : ''}</small></td>
            <td>{order.requisition_no}</td>
            <td class="num">{money(order.total)}</td>
            <td>{@render poBadge(order.status)}</td>
            <td class="cycle-action-cell">
              {#if order.status === 'DRAFT'}
                <Button small disabled={busy} onclick={() => poAction(order.id, 'send', `PO ${order.order_no} dikirim ke pemasok.`)}>Kirim ke pemasok</Button>
              {/if}
              {#if order.status === 'DIKIRIM'}
                <Button small disabled={busy} onclick={() => setGoodsReceiptModal({ order, draft: { receipt_date: todayISO(), accepted_total: String(order.total), condition_note: '', checked_by: user?.name || '' } })}><Icon name="PackageCheck" size={13} /> Catat penerimaan</Button>
              {/if}
              {#if order.status === 'SELESAI' && !bills.some((bill) => bill.order_id === order.id)}
                <Button small variant="secondary" disabled={busy} onclick={() => setBillModal({ order, draft: { bill_date: todayISO(), supplier_invoice_no: '', amount: String(order.total) } })}><Icon name="FileText" size={13} /> Catat faktur</Button>
              {/if}
              {#if ['SELESAI', 'DIBATALKAN'].includes(order.status) && bills.some((bill) => bill.order_id === order.id)}
                <span class="muted">Selesai</span>
              {/if}
            </td>
          </tr>
        {/each}
        {#if !orders.length}
          <tr><td class="cycle-empty" colspan={6}>Belum ada pesanan pembelian. Buat PO dari permintaan yang sudah disetujui.</td></tr>
        {/if}
      </tbody>
    </table></div>
  </section>
{/if}

{#if !loading && currentView === 'receipts'}
  <section class="panel panel-tight cycle-table-panel">
    <div class="cycle-table-heading">
      <div><h2>Laporan penerimaan barang (LPB)</h2><p>Gudang memeriksa jumlah dan kondisi barang sebelum utang dicatat.</p></div>
      <Button small disabled={!sentOrders.length} onclick={() => setGoodsReceiptModal({ order: sentOrders[0], draft: { receipt_date: todayISO(), accepted_total: String(sentOrders[0]?.total || ''), condition_note: '', checked_by: user?.name || '' } })}><Icon name="Plus" size={15} /> Penerimaan barang</Button>
    </div>
    <div class="cycle-table-wrap"><table class="cycle-table">
      <thead><tr><th>Laporan</th><th>PO</th><th class="num">Nilai diterima</th><th>Kondisi barang</th><th>Pemeriksa</th><th>Tanggal</th></tr></thead>
      <tbody>
        {#each goodsReceipts as receipt (receipt.id)}
          <tr>
            <td><strong class="cycle-id">{receipt.receipt_no}</strong></td>
            <td>{receipt.order_no}</td>
            <td class="num">{money(receipt.accepted_total)}</td>
            <td>{receipt.condition_note || '—'}</td>
            <td>{receipt.checked_by || '—'}</td>
            <td>{dateText(receipt.receipt_date)}</td>
          </tr>
        {/each}
        {#if !goodsReceipts.length}
          <tr><td class="cycle-empty" colspan={6}>Belum ada laporan penerimaan barang.</td></tr>
        {/if}
      </tbody>
    </table></div>
  </section>
{/if}

{#if !loading && currentView === 'bills'}
  <section class="panel panel-tight cycle-table-panel" style="margin-bottom: 16px">
    <div class="cycle-table-heading">
      <div><h2>Faktur pemasok & catatan utang usaha</h2><p>Nilai faktur wajib cocok dengan PO dan laporan penerimaan (three-way match).</p></div>
      <Button small disabled={!eligibleBillOrders.length} onclick={() => setBillModal({ order: eligibleBillOrders[0], draft: { bill_date: todayISO(), supplier_invoice_no: '', amount: String(eligibleBillOrders[0]?.total || '') } })}><Icon name="Plus" size={15} /> Catat faktur</Button>
    </div>
    <div class="cycle-table-wrap"><table class="cycle-table">
      <thead><tr><th>Utang</th><th>Pemasok</th><th>PO</th><th>Faktur pemasok</th><th class="num">Nilai</th><th class="num">Dibayar</th><th class="num">Sisa</th><th>Pencocokan</th><th>Status</th><th>Aksi</th></tr></thead>
      <tbody>
        {#each bills as bill (bill.id)}
          <tr>
            <td><strong class="cycle-id">{bill.bill_no}</strong><small>{dateText(bill.bill_date)}</small></td>
            <td class="cycle-party"><strong>{bill.supplier_name}</strong><small>{bill.supplier_category}</small></td>
            <td>{bill.order_no}</td>
            <td>{bill.supplier_invoice_no || '—'}</td>
            <td class="num">{money(bill.amount)}</td>
            <td class="num">{money(bill.paid)}</td>
            <td class="num">{money(Number(bill.amount) - Number(bill.paid))}</td>
            <td>{@render matchBadge(bill.match_status)}</td>
            <td>{@render billBadge(bill.status)}</td>
            <td class="cycle-action-cell">
              {#if bill.status === 'OPEN' && bill.match_status === 'MATCHED'}
                <Button small disabled={busy} title="Pembayaran keuangan (peran KEUANGAN)" onclick={() => setPaymentModal({ bill, draft: { amount: String(Number(bill.amount) - Number(bill.paid)), method: 'BANK', reference_no: '', payment_date: todayISO() } })}><Icon name="Banknote" size={13} /> Bayar</Button>
              {/if}
              {#if bill.status === 'PAID'}
                <span class="muted">Lunas</span>
              {/if}
            </td>
          </tr>
        {/each}
        {#if !bills.length}
          <tr><td class="cycle-empty" colspan={10}>Belum ada utang pemasok. Catat faktur pemasok setelah barang diterima.</td></tr>
        {/if}
      </tbody>
    </table></div>
    {#if openBills.length > 0}
      <div class="cycle-footnote"><Icon name="FileText" size={14} /><span>Total utang berjalan {money(payableTotal)}. Pembayaran hanya dapat dilakukan pada faktur berstatus Cocok oleh bagian keuangan.</span></div>
    {/if}
  </section>

  <section class="panel panel-tight cycle-table-panel">
    <div class="cycle-table-heading"><div><h2>Bukti kas keluar (BKK)</h2><p>Pembayaran kepada pemasok oleh bagian keuangan.</p></div></div>
    <div class="cycle-table-wrap"><table class="cycle-table">
      <thead><tr><th>Bukti</th><th>Utang</th><th class="num">Jumlah</th><th>Metode</th><th>Referensi</th><th>Tanggal</th></tr></thead>
      <tbody>
        {#each payments as payment (payment.id)}
          <tr>
            <td><strong class="cycle-id">{payment.payment_no}</strong></td>
            <td>{payment.bill_no}</td>
            <td class="num">{money(payment.amount)}</td>
            <td>{payment.method === 'KAS' ? 'Kas di tangan' : 'Transfer bank'}</td>
            <td>{payment.reference_no || '—'}</td>
            <td>{dateText(payment.payment_date)}</td>
          </tr>
        {/each}
        {#if !payments.length}
          <tr><td class="cycle-empty" colspan={6}>Belum ada pembayaran pemasok.</td></tr>
        {/if}
      </tbody>
    </table></div>
  </section>
{/if}

{#if !loading && currentView === 'journal'}
  <section class="panel cycle-card">
    <div class="cycle-card-heading"><div><h2>Jurnal siklus pengeluaran</h2><p>Faktur pemasok: debit Beban, kredit Utang Usaha; pembayaran: debit Utang, kredit Kas/Bank.</p></div><Icon name="Landmark" size={18} /></div>
    {#if journals.length}
      <JournalList entries={journals} />
    {:else}
      <div class="cycle-journal-list">
        <CycleEmpty>Belum ada jurnal pengeluaran yang diposting.</CycleEmpty>
      </div>
    {/if}
  </section>
{/if}

{#if !loading && currentView === 'controls'}
  <div class="cycle-two-column">
    <section class="panel cycle-card">
      <div class="cycle-card-heading"><div><h2>Pengendalian internal pengeluaran</h2><p>Persetujuan pembelian, pemasok terpercaya, pemeriksaan barang, pencocokan dokumen, dan pembatasan akses kas.</p></div><Icon name="ShieldCheck" size={18} /></div>
      {#each CONTROL_DUTIES as [roleTitle, note], index (roleTitle)}
        <div class="cycle-check-row">
          <span class="cycle-check-mark">{String(index + 1).padStart(2, '0')}</span>
          <span><strong>{roleTitle}</strong><small>{note}</small></span>
        </div>
      {/each}
      <p class="cycle-form-hint">Peran diperiksa dari sesi login: pengusul (semua), persetujuan (SDM_MANAGER), PO (PEMBELIAN), barang (GUDANG), utang (AKUNTANSI), pembayaran (KEUANGAN).</p>
    </section>

    <section class="panel cycle-card">
      <div class="cycle-card-heading"><div><h2>Pemasok & pencocokan dokumen</h2><p>Pemilihan pemasok terpercaya dan three-way match PO–LPB–faktur.</p></div><Icon name="Truck" size={18} /></div>
      {#if untrustedSuppliers.length}
        {#each untrustedSuppliers as supplier (supplier.id)}
          <div class="cycle-check-row">
            <span class="cycle-check-mark">!</span>
            <span><strong>{supplier.name}</strong><small>{supplier.supplier_code} · belum ditandai terpercaya</small></span>
            <span class="cycle-inline-actions"><Button small disabled={busy} onclick={async () => {
              busy = true
              try {
                await request(`/api/expenditure/suppliers/${supplier.id}`, {
                  method: 'PUT',
                  body: {
                    supplier_code: supplier.supplier_code,
                    name: supplier.name,
                    category: supplier.category,
                    phone: supplier.phone,
                    address: supplier.address,
                    is_trusted: 1,
                    is_active: Number(supplier.is_active) === 1 ? 1 : 0
                  }
                })
                notify(`${supplier.name} ditandai terpercaya.`)
                await refresh()
              } catch (err) {
                notify(err.message || 'Gagal memperbarui pemasok.', true)
              } finally {
                busy = false
              }
            }}>Tandai terpercaya</Button></span>
          </div>
        {/each}
      {:else}
        <CycleEmpty>Semua pemasok aktif sudah ditandai terpercaya.</CycleEmpty>
      {/if}
      <div class="cycle-formula" style="margin-top: 10px"><small>Sistem menolak mencatat utang bila nilai faktur ≠ nilai PO/laporan penerimaan, dan menolak pembayaran pada faktur yang belum cocok.</small></div>
    </section>
  </div>

  <section class="panel cycle-card" style="margin-top: 16px">
    <div class="cycle-card-heading"><div><h2>Rekonsiliasi catatan utang dengan laporan pemasok</h2><p>Bagian C BAB V: rekonsiliasi memastikan saldo utang benar.</p></div><Icon name="Landmark" size={18} /></div>
    <div style="margin-bottom: 10px">{@render controlBadge(controls.find((check) => check.kind === 'AP_RECONCILIATION')?.status)}</div>
    <div class="cycle-breakdown">
      <div>
        {@render detailRow('Catatan utang usaha', `Faktur OPEN ${monthLabel(controlDraft.period || month)}`, controlSuggested.payableTotal)}
        {@render detailRow('Pemasok belum terpercaya', 'Pengendalian pemilihan pemasok', controlSuggested.untrustedSuppliers)}
      </div>
      <div>
        {@render detailRow('Selisih', 'Laporan pemasok − catatan utang', Number(controlDraft.statement_total || 0) - controlSuggested.payableTotal)}
      </div>
    </div>
    <form class="cycle-form" onsubmit={saveControl}>
      <div class="cycle-form-grid">
        <label class="cycle-field"><span>Periode rekonsiliasi</span><input class="input" type="month" value={controlDraft.period} oninput={setField(controlDraft, 'period')} /></label>
        <label class="cycle-field"><span>Saldo menurut laporan pemasok (Rp)</span><input class="input" type="number" min="0" step="0.01" disabled={busy} value={controlDraft.statement_total} oninput={setField(controlDraft, 'statement_total')} /></label>
        <div class="cycle-field"><span>Petugas (dari sesi login)</span><input class="input" value={`${user?.name || '—'} · ${user?.role || '—'}`} readonly disabled /></div>
        <label class="cycle-field cycle-field-wide"><span>Catatan rekonsiliasi</span><input class="input" disabled={busy} value={controlDraft.note} oninput={setField(controlDraft, 'note')} placeholder="Nomor laporan pemasok / tanggal rekonsiliasi" /></label>
      </div>
      <Button type="submit" small disabled={busy} style="margin-top: 10px">Simpan rekonsiliasi</Button>
    </form>
  </section>

  <section class="panel panel-tight cycle-table-panel" style="margin-top: 16px">
    <div class="cycle-table-heading"><div><h2>Pemeriksaan terbaru</h2><p>Status rekonsiliasi utang terakhir per periode.</p></div></div>
    <div class="cycle-table-wrap"><table class="cycle-table">
      <thead><tr><th>Periode</th><th>Pemeriksaan</th><th class="num">Harapan</th><th class="num">Aktual</th><th class="num">Selisih</th><th>Status</th><th>Petugas</th><th>Waktu</th></tr></thead>
      <tbody>
        {#each controls as check (check.id)}
          <tr>
            <td><strong class="cycle-id">{monthLabel(check.period)}</strong></td>
            <td>Rekonsiliasi utang pemasok</td>
            <td class="num">{money(check.expected_value)}</td>
            <td class="num">{money(check.actual_value)}</td>
            <td class="num">{money(check.difference)}</td>
            <td>{@render controlBadge(check.status)}</td>
            <td>{check.operator_role || '—'}</td>
            <td>{dateText(check.checked_at)}</td>
          </tr>
        {/each}
        {#if !controls.length}
          <tr><td class="cycle-empty" colspan={8}>Belum ada pemeriksaan rekonsiliasi utang.</td></tr>
        {/if}
      </tbody>
    </table></div>
  </section>
{/if}

{#if supplierModal}
  <Modal
    title={supplierModal.id ? 'Ubah pemasok' : 'Tambah pemasok'}
    onClose={() => setSupplierModal(null)}
    maxWidth="680px"
  >
    <form id="expenditure-supplier-form" class="cycle-form" onsubmit={saveSupplier}>
      <p class="cycle-form-intro">Pemasok kafe maid: roastery kopi, toko bahan kue, atelier kostum maid, listrik/air, dan jasa.</p>
      <div class="cycle-form-grid">
        <label class="cycle-field"><span>Kode pemasok</span><input class="input" required maxlength={30} value={supplierModal.supplier_code} oninput={setField(supplierModal, 'supplier_code')} placeholder="SPK-001" /></label>
        <label class="cycle-field"><span>Nama pemasok</span><input class="input" required maxlength={100} value={supplierModal.name} oninput={setField(supplierModal, 'name')} placeholder="Roastery Kopi Nusantara" /></label>
        <label class="cycle-field"><span>Kategori</span><select class="input" value={supplierModal.category} onchange={setField(supplierModal, 'category')}>{#each SUPPLIER_CATEGORIES as [key, label] (key)}<option value={key}>{label}</option>{/each}</select></label>
        <label class="cycle-field"><span>Telepon</span><input class="input" value={supplierModal.phone} oninput={setField(supplierModal, 'phone')} /></label>
        <label class="cycle-field"><span>Terpercaya</span><select class="input" value={supplierModal.is_trusted} onchange={setNumberField(supplierModal, 'is_trusted')}><option value={0}>Belum terpercaya</option><option value={1}>Terpercaya</option></select></label>
        <label class="cycle-field"><span>Status</span><select class="input" value={supplierModal.is_active} onchange={setNumberField(supplierModal, 'is_active')}><option value={1}>Aktif</option><option value={0}>Nonaktif</option></select></label>
        <label class="cycle-field cycle-field-wide"><span>Alamat</span><textarea class="input" rows="2" value={supplierModal.address} oninput={setField(supplierModal, 'address')}></textarea></label>
      </div>
    </form>
    {#snippet footer()}
      <Button variant="secondary" onclick={() => setSupplierModal(null)}>Batal</Button>
      <Button type="submit" form="expenditure-supplier-form"><Icon name="Plus" size={15} /> Simpan pemasok</Button>
    {/snippet}
  </Modal>
{/if}

{#if requisitionModal}
  <Modal
    title="Surat permintaan pembelian"
    onClose={() => setRequisitionModal(null)}
    maxWidth="760px"
  >
    <form id="expenditure-requisition-form" class="cycle-form" onsubmit={saveRequisition}>
      <p class="cycle-form-intro">Setiap bagian kafe maid boleh mengajukan permintaan; persetujuan dilakukan manajer sebelum PO dibuat.</p>
      <div class="cycle-form-grid">
        <label class="cycle-field"><span>Tanggal permintaan</span><input class="input" type="date" required value={requisitionModal.requisition_date} oninput={setField(requisitionModal, 'requisition_date')} /></label>
        <label class="cycle-field"><span>Bagian pengusul</span><select class="input" value={requisitionModal.department} onchange={setField(requisitionModal, 'department')}>{#each REQUISITION_DEPARTMENTS as [key, label] (key)}<option value={key}>{label}</option>{/each}</select></label>
        <label class="cycle-field"><span>Diusulkan oleh</span><input class="input" value={requisitionModal.requested_by} oninput={setField(requisitionModal, 'requested_by')} placeholder={user?.name || 'Nama pengusul'} /></label>
        <label class="cycle-field"><span>Alasan / kebutuhan</span><input class="input" value={requisitionModal.reason} oninput={setField(requisitionModal, 'reason')} placeholder="Stok biji kopi mingguan habis" /></label>
      </div>
      <div class="cycle-table-heading" style="margin-top: 12px"><div><h2>Item permintaan</h2><p>Estimasi harga boleh nol bila belum diminta penawaran.</p></div><Button small variant="secondary" onclick={() => addItem(requisitionModal)}><Icon name="Plus" size={13} /> Tambah baris</Button></div>
      <div class="cycle-form-grid">
        {#each requisitionModal.items as item, index (index)}
          <div class="cycle-field cycle-field-wide" style="display: grid; grid-template-columns: 3fr 1fr 1.5fr auto; gap: 8px">
            <input class="input" aria-label="Deskripsi item" placeholder="Biji kopi Arabika 1 kg" value={item.description} oninput={(event) => patchRequisitionItem(index, 'description', event.target.value)} />
            <input class="input" aria-label="Jumlah" type="number" min="1" step="1" value={item.qty} oninput={(event) => patchRequisitionItem(index, 'qty', event.target.value)} />
            <input class="input" aria-label="Estimasi harga" type="number" min="0" step="500" value={item.unit_price} oninput={(event) => patchRequisitionItem(index, 'unit_price', event.target.value)} />
            {#if requisitionModal.items.length > 1}
              <Button small variant="ghost" aria-label="Hapus baris" onclick={() => removeItem(requisitionModal, index)}><Icon name="Trash2" size={13} /></Button>
            {/if}
          </div>
        {/each}
      </div>
      <div class="cycle-form-total"><span>Estimasi total<small>Hitungan sementara sebelum diajukan</small></span><strong>{money(requisitionDraftTotal)}</strong></div>
    </form>
    {#snippet footer()}
      <Button variant="secondary" onclick={() => setRequisitionModal(null)}>Batal</Button>
      <Button type="submit" form="expenditure-requisition-form"><Icon name="Plus" size={15} /> Ajukan permintaan</Button>
    {/snippet}
  </Modal>
{/if}

{#if poModal}
  <Modal
    title="Pesanan pembelian (PO)"
    onClose={() => setPoModal(null)}
    maxWidth="760px"
  >
    <form id="expenditure-po-form" class="cycle-form" onsubmit={savePo}>
      <p class="cycle-form-intro">PO diterbitkan bagian pembelian dari permintaan yang sudah disetujui manajer.</p>
      <div class="cycle-form-grid">
        <label class="cycle-field"><span>Tanggal PO</span><input class="input" type="date" required value={poModal.order_date} oninput={setField(poModal, 'order_date')} /></label>
        <label class="cycle-field"><span>Permintaan sumber</span><select class="input" required value={poModal.requisition_id} onchange={setField(poModal, 'requisition_id')}><option value="">— pilih permintaan disetujui —</option>{#each approvedRequisitions as requisition (requisition.id)}<option value={requisition.id}>{requisition.requisition_no} — {requisition.department} ({money(requisition.estimated_total)})</option>{/each}</select></label>
        <label class="cycle-field"><span>Pemasok</span><select class="input" required value={poModal.supplier_id} onchange={setField(poModal, 'supplier_id')}><option value="">— pilih pemasok —</option>{#each suppliers.filter((supplier) => Number(supplier.is_active) === 1) as supplier (supplier.id)}<option value={supplier.id}>{supplier.name}{Number(supplier.is_trusted) === 1 ? ' ✓' : ' (belum terpercaya)'}</option>{/each}</select></label>
        <label class="cycle-field cycle-field-wide"><span>Catatan</span><input class="input" value={poModal.notes} oninput={setField(poModal, 'notes')} placeholder="Ketentuan kirim dan tempo pembayaran" /></label>
      </div>
      <div class="cycle-table-heading" style="margin-top: 12px"><div><h2>Item pesanan</h2><p>Nilai PO harus sama dengan laporan penerimaan dan faktur pemasok.</p></div><Button small variant="secondary" onclick={() => addItem(poModal)}><Icon name="Plus" size={13} /> Tambah baris</Button></div>
      <div class="cycle-form-grid">
        {#each poModal.items as item, index (index)}
          <div class="cycle-field cycle-field-wide" style="display: grid; grid-template-columns: 3fr 1fr 1.5fr auto; gap: 8px">
            <input class="input" aria-label="Deskripsi item" placeholder="Biji kopi Arabika 1 kg" value={item.description} oninput={(event) => patchPoItem(index, 'description', event.target.value)} />
            <input class="input" aria-label="Jumlah" type="number" min="1" step="1" value={item.qty} oninput={(event) => patchPoItem(index, 'qty', event.target.value)} />
            <input class="input" aria-label="Harga satuan" type="number" min="0" step="500" value={item.unit_price} oninput={(event) => patchPoItem(index, 'unit_price', event.target.value)} />
            {#if poModal.items.length > 1}
              <Button small variant="ghost" aria-label="Hapus baris" onclick={() => removeItem(poModal, index)}><Icon name="Trash2" size={13} /></Button>
            {/if}
          </div>
        {/each}
      </div>
      <div class="cycle-form-total"><span>Total PO<small>Hitungan sementara sebelum disimpan</small></span><strong>{money(poDraftTotal)}</strong></div>
    </form>
    {#snippet footer()}
      <Button variant="secondary" onclick={() => setPoModal(null)}>Batal</Button>
      <Button type="submit" form="expenditure-po-form"><Icon name="Plus" size={15} /> Simpan PO</Button>
    {/snippet}
  </Modal>
{/if}

{#if goodsReceiptModal}
  <Modal
    title={`Penerimaan barang — ${goodsReceiptModal.order.order_no}`}
    onClose={() => setGoodsReceiptModal(null)}
    maxWidth="560px"
  >
    <form id="expenditure-receipt-form" class="cycle-form" onsubmit={saveGoodsReceipt}>
      <p class="cycle-form-intro">Gudang memeriksa jumlah dan kondisi barang dari {goodsReceiptModal.order.supplier_name}. Nilai yang disetujui dipakai dalam pencocokan tiga arah.</p>
      <div class="cycle-form-grid">
        <label class="cycle-field"><span>Tanggal terima</span><input class="input" type="date" required value={goodsReceiptModal.draft.receipt_date} oninput={setDraftField(goodsReceiptModal, 'receipt_date')} /></label>
        <label class="cycle-field"><span>Nilai barang diterima (Rp)</span><input class="input" type="number" min="1" step="0.01" required value={goodsReceiptModal.draft.accepted_total} oninput={setDraftField(goodsReceiptModal, 'accepted_total')} /><small>Nilai PO {money(goodsReceiptModal.order.total)}</small></label>
        <div class="cycle-field"><span>Pemeriksa (dari sesi login)</span><input class="input" value={goodsReceiptModal.draft.checked_by} oninput={setDraftField(goodsReceiptModal, 'checked_by')} /></div>
        <label class="cycle-field cycle-field-wide"><span>Kondisi barang</span><textarea class="input" rows="2" value={goodsReceiptModal.draft.condition_note} oninput={setDraftField(goodsReceiptModal, 'condition_note')} placeholder="Segar, tidak rusak, jumlah sesuai"></textarea></label>
      </div>
    </form>
    {#snippet footer()}
      <Button variant="secondary" onclick={() => setGoodsReceiptModal(null)}>Batal</Button>
      <Button type="submit" form="expenditure-receipt-form"><Icon name="Plus" size={15} /> Simpan laporan</Button>
    {/snippet}
  </Modal>
{/if}

{#if billModal}
  <Modal
    title="Catat faktur pemasok"
    onClose={() => setBillModal(null)}
    maxWidth="560px"
  >
    <form id="expenditure-bill-form" class="cycle-form" onsubmit={saveBill}>
      <p class="cycle-form-intro">Pilih PO yang barangnya sudah diterima. Nilai faktur harus sama dengan PO dan laporan penerimaan; selisih ditolak sistem.</p>
      <div class="cycle-form-grid">
        <label class="cycle-field"><span>Pesanan pembelian</span><select class="input" required value={billModal.order?.id || ''} onchange={(event) => {
          const order = orders.find((entry) => entry.id === Number(event.target.value) && entry.status === 'SELESAI')
          if (order) billModal = { order, draft: { ...billModal.draft, amount: String(order.total) } }
        }}>{#each orders.filter((entry) => entry.status === 'SELESAI' && !bills.some((bill) => bill.order_id === entry.id)) as entry (entry.id)}<option value={entry.id}>{entry.order_no} — {entry.supplier_name} ({money(entry.total)})</option>{/each}</select></label>
        <label class="cycle-field"><span>Tanggal faktur</span><input class="input" type="date" required value={billModal.draft.bill_date} oninput={setDraftField(billModal, 'bill_date')} /></label>
        <label class="cycle-field"><span>Nomor faktur pemasok</span><input class="input" value={billModal.draft.supplier_invoice_no} oninput={setDraftField(billModal, 'supplier_invoice_no')} placeholder="INV-PMS-2026-01" /></label>
        <label class="cycle-field"><span>Nilai faktur (Rp)</span><input class="input" type="number" min="1" step="0.01" required value={billModal.draft.amount} oninput={setDraftField(billModal, 'amount')} /></label>
      </div>
    </form>
    {#snippet footer()}
      <Button variant="secondary" onclick={() => setBillModal(null)}>Batal</Button>
      <Button type="submit" form="expenditure-bill-form"><Icon name="Plus" size={15} /> Simpan utang</Button>
    {/snippet}
  </Modal>
{/if}

{#if paymentModal}
  <Modal
    title={`Pembayaran pemasok — ${paymentModal.bill.bill_no}`}
    onClose={() => setPaymentModal(null)}
    maxWidth="560px"
  >
    <form id="expenditure-payment-form" class="cycle-form" onsubmit={savePayment}>
      <p class="cycle-form-intro">Pembayaran dilakukan bagian keuangan pada faktur yang sudah cocok. Sisa utang {money(Number(paymentModal.bill.amount) - Number(paymentModal.bill.paid))}.</p>
      <div class="cycle-form-grid">
        <label class="cycle-field"><span>Tanggal pembayaran</span><input class="input" type="date" required value={paymentModal.draft.payment_date} oninput={setDraftField(paymentModal, 'payment_date')} /></label>
        <label class="cycle-field"><span>Jumlah dibayar (Rp)</span><input class="input" type="number" min="1" step="0.01" required value={paymentModal.draft.amount} oninput={setDraftField(paymentModal, 'amount')} /></label>
        <label class="cycle-field"><span>Sumber kas</span><select class="input" value={paymentModal.draft.method} onchange={setDraftField(paymentModal, 'method')}><option value="BANK">Transfer bank</option><option value="KAS">Kas di tangan</option></select></label>
        <label class="cycle-field"><span>Nomor bukti transfer</span><input class="input" value={paymentModal.draft.reference_no} oninput={setDraftField(paymentModal, 'reference_no')} placeholder="TRF-2026-0001" /></label>
      </div>
    </form>
    {#snippet footer()}
      <Button variant="secondary" onclick={() => setPaymentModal(null)}>Batal</Button>
      <Button type="submit" form="expenditure-payment-form"><Icon name="Plus" size={15} /> Simpan pembayaran</Button>
    {/snippet}
  </Modal>
{/if}

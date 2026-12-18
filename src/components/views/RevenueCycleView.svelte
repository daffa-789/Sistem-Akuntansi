<script>
  import { onMount } from 'svelte'
  import Button from '../../lib/ui/Button.svelte'
  import Modal from '../../lib/ui/Modal.svelte'
  import Icon from '../../lib/Icon.svelte'
  import { money, dateText, todayISO } from '../../lib/format.js'
  import { CATEGORY_LABEL, ORDER_TYPE_LABEL, MAID_STATUS_META, maidStatus, PAYMENT_LABEL, STATUS_META, EVENT_LABEL, ORDER_FILTERS, timeText } from '../../lib/revenue-meta.js'
  import OrderCard from './OrderCard.svelte'
  import OrderDetailModal from './OrderDetailModal.svelte'
  import ReceiptModal from './ReceiptModal.svelte'
  import { request } from '../../api.js'

  let { notify = () => {}, user, view = 'kasir', onViewChange = () => {} } = $props()


  let menu = $state([])
  let tables = $state([])
  let maids = $state([])
  let services = $state([])
  let orders = $state([])
  let loading = $state(true)
  let busy = $state(false)
  let pageError = $state('')

  // Form kasir
  let cart = $state([])
  let orderType = $state('DINE_IN')
  let paymentMethod = $state('TUNAI')
  let privateService = $state(false)
  let serviceId = $state(null)
  let chekiAddon = $state(false)
  let tableId = $state(null)
  let privateMaidId = $state(null)
  let categoryFilter = $state('SEMUA')
  let search = $state('')

  // Pilihan aksi per pesanan
  let maidPicks = $state({})
  let payPicks = $state({})
  let orderFilter = $state('SEMUA')

  // Modal
  let detail = $state(null)
  let receipt = $state(null)
  let menuModal = $state(null)
  let menuPhotoFile = $state(null)
  let menuPhotoPreview = $state('')
  let menuPhotoInput = $state(null)
  let tableModal = $state(null)
  let maidModal = $state(null)

  const today = todayISO()
  const categories = $derived(['SEMUA', ...new Set(menu.filter((item) => Number(item.is_active) === 1).map((item) => item.category))])
  const visibleMenu = $derived(
    menu.filter(
      (item) =>
        Number(item.is_active) === 1 &&
        (categoryFilter === 'SEMUA' || item.category === categoryFilter) &&
        (!search.trim() || String(item.name).toLowerCase().includes(search.trim().toLowerCase()))
    )
  )
  const cartSubtotal = $derived(cart.reduce((sum, line) => sum + line.unit_price * line.qty, 0))
  const selectedService = $derived(services.find((service) => service.id === serviceId) || null)
  const mainServices = $derived(services.filter((service) => String(service.service_code) !== 'PS-04'))
  const chekiService = $derived(services.find((service) => String(service.service_code) === 'PS-04') || null)
  const servicePrice = $derived(privateService ? Number(selectedService?.price || 0) : 0)
  const chekiPrice = $derived(privateService && chekiAddon ? Number(chekiService?.price || 0) : 0)
  const grandTotal = $derived(cartSubtotal + servicePrice + chekiPrice)
  const cartCount = $derived(cart.reduce((sum, line) => sum + line.qty, 0))
  const cartQty = $derived(new Map(cart.map((line) => [line.menu_item_id, line.qty])))
  const qtyOf = (menuItemId) => cartQty.get(menuItemId) || 0
  const canSubmit = $derived(
    cart.length > 0 && !busy && (!privateService || Boolean(selectedService && tableId && privateMaidId))
  )
  // Layanan privat yang sudah dibayar di awal tetap memegang meja & maid sampai layanan selesai.
  const isPrivateAwaitingMaid = (order) =>
    Boolean(order.private_service) && order.status === 'DIBAYAR' && !order.service_ended_at
  const activeOrders = $derived(
    orders.filter(
      (order) => ['MENUNGGU', 'DITUGASKAN', 'DILAYANI'].includes(order.status) || isPrivateAwaitingMaid(order)
    )
  )
  const filteredOrders = $derived(
    orders.filter((order) => orderFilter === 'SEMUA' || order.status === orderFilter)
  )
  const availableTables = $derived(tables.filter((table) => Number(table.is_active) === 1))
  const availableMaids = $derived(
    maids.filter((maid) => Number(maid.is_active) === 1 && maidStatus(maid) === 'SIAP')
  )
  const occupiedTables = $derived(tables.filter((table) => table.occupied).length)
  const readyMaids = $derived(maids.filter((maid) => maidStatus(maid) === 'SIAP').length)
  const todayRevenue = $derived(
    orders
      .filter((order) => order.invoice_no && String(order.paid_at || '').slice(0, 10) === today)
      .reduce((sum, order) => sum + Number(order.total || 0), 0)
  )
  const canManageMaster = $derived(user?.role === 'ADMIN')
  const canManageMenu = $derived(['ADMIN', 'KASIR'].includes(user?.role))

  onMount(() => {
    load()
  })

  $effect(() => {
    document.body.classList.toggle('receipt-print', Boolean(receipt))
    return () => document.body.classList.remove('receipt-print')
  })

  async function load(silent = false) {
    if (!silent) loading = true
    try {
      const [menuRes, tableRes, maidRes, serviceRes, orderRes] = await Promise.all([
        request('/api/revenue/menu-items'),
        request('/api/revenue/privacy-tables'),
        request('/api/revenue/maids'),
        request('/api/revenue/services'),
        request('/api/revenue/orders')
      ])
      menu = menuRes.menu_items || []
      tables = tableRes.tables || []
      maids = maidRes.maids || []
      services = serviceRes.services || []
      orders = orderRes.orders || []
      if (serviceId && !services.some((service) => service.id === serviceId)) serviceId = null
      if (tableId) {
        const picked = tables.find((table) => table.id === tableId)
        if (!picked || picked.occupied) tableId = null
      }
      if (privateMaidId) {
        const pickedMaid = maids.find((maid) => maid.id === privateMaidId)
        if (!pickedMaid || Number(pickedMaid.is_active) !== 1 || maidStatus(pickedMaid) !== 'SIAP') {
          privateMaidId = null
        }
      }
      pageError = ''
    } catch (error) {
      pageError = error?.message || 'Gagal memuat data siklus pendapatan.'
    } finally {
      loading = false
    }
  }

  function addItem(item) {
    const existing = cart.find((line) => line.menu_item_id === item.id)
    if (existing) {
      cart = cart.map((line) =>
        line.menu_item_id === item.id ? { ...line, qty: Math.min(99, line.qty + 1) } : line
      )
    } else {
      cart = [
        ...cart,
        {
          menu_item_id: item.id,
          name: item.name,
          unit_price: Number(item.unit_price),
          photo_url: item.photo_url,
          qty: 1
        }
      ]
    }
  }

  function changeQty(menuItemId, delta) {
    cart = cart
      .map((line) =>
        line.menu_item_id === menuItemId ? { ...line, qty: Math.min(99, line.qty + delta) } : line
      )
      .filter((line) => line.qty > 0)
  }

  function setOrderType(next) {
    orderType = next
    if (next === 'TAKE_AWAY' && privateService) {
      privateService = false
      serviceId = null
      tableId = null
      privateMaidId = null
    }
  }

  function togglePrivate() {
    if (orderType === 'TAKE_AWAY') return
    privateService = !privateService
    if (privateService) {
      if (!serviceId && mainServices.length) serviceId = mainServices[0].id
    } else {
      tableId = null
      privateMaidId = null
      chekiAddon = false
    }
  }

  function pickTable(table) {
    if (table.occupied) {
      notify(`${table.name} sedang terpakai. Pilih meja yang belum ter-check.`, true)
      return
    }
    tableId = tableId === table.id ? null : table.id
  }

  function resetForm() {
    cart = []
    orderType = 'DINE_IN'
    paymentMethod = 'TUNAI'
    privateService = false
    serviceId = null
    chekiAddon = false
    tableId = null
    privateMaidId = null
  }

  async function submitOrder() {
    if (!cart.length) {
      notify('Pilih minimal satu menu untuk pesanan.', true)
      return
    }
    if (orderType === 'TAKE_AWAY' && privateService) {
      notify('Layanan maid privat hanya tersedia untuk makan di tempat.', true)
      return
    }
    if (privateService && !selectedService) {
      notify('Pilih paket layanan maid privat.', true)
      return
    }
    if (privateService && !tableId) {
      notify('Pilih meja privasi yang tersedia.', true)
      return
    }
    if (privateService && !privateMaidId) {
      notify('Pilih maid yang akan menemani layanan privat.', true)
      return
    }
    busy = true
    try {
      const payload = await request('/api/revenue/orders', {
        method: 'POST',
        body: {
          order_type: orderType,
          payment_method: paymentMethod,
          items: cart.map((line) => ({ menu_item_id: line.menu_item_id, qty: line.qty })),
          private_service: privateService,
          service_id: privateService ? serviceId : null,
          cheki_addon: privateService ? chekiAddon : false,
          privacy_table_id: privateService ? tableId : null,
          maid_id: privateService ? privateMaidId : null
        }
      })
      const created = payload.order || {
        order_no: payload.order_no,
        order_date: todayISO(),
        order_type: orderType,
        payment_method: paymentMethod,
        private_service: privateService,
        cheki_addon: privateService && chekiAddon,
        cheki_price: chekiPrice,
        total: payload.total,
        items: []
      }
      notify(
        `Pesanan ${payload.order_no} tersimpan (${money(payload.total)}).${
          privateService
            ? ` Meja privasi ter-check dan maid ${payload.maid_name || 'siap'} langsung ditugaskan — terima pembayaran untuk mencetak kwitansi, lalu konfirmasi saat maid masuk melayani.`
            : ''
        }`
      )
      resetForm()
      await load(true)
      receipt = created
    } catch (error) {
      notify(error?.message || 'Gagal menyimpan pesanan.', true)
    } finally {
      busy = false
    }
  }

  async function act(path, body, okMessage, { announceInvoice = false } = {}) {
    if (busy) return null
    busy = true
    try {
      const result = await request(path, { method: 'POST', body })
      notify(
        announceInvoice && result?.invoice_no
          ? `${okMessage} Faktur ${result.invoice_no} terbit dan jurnal ${money(result.total)} diposting.`
          : okMessage
      )
      await load(true)
      return result
    } catch (error) {
      notify(error?.message || 'Aksi tidak dapat diproses.', true)
      return null
    } finally {
      busy = false
    }
  }

  function assignMaid(order) {
    const maidId = Number(maidPicks[order.id] || 0)
    if (!maidId) {
      notify('Pilih maid yang akan ditugaskan terlebih dahulu.', true)
      return
    }
    act(`/api/revenue/orders/${order.id}/assign-maid`, { maid_id: maidId }, `Maid ditugaskan ke ${order.order_no}. Konfirmasi saat maid masuk melayani.`)
  }

  function confirmMaid(order) {
    act(`/api/revenue/orders/${order.id}/confirm-maid`, {}, `Maid dikonfirmasi masuk melayani pelanggan (${order.order_no}).`)
  }

  async function completeService(order) {
    await act(
      `/api/revenue/orders/${order.id}/complete-service`,
      {},
      `Layanan ${order.order_no} selesai. Meja privasi otomatis ter-uncheck dan tersedia kembali.`
    )
  }

  function receiptFromResult(order, result, method) {
    if (!result?.invoice_no) return
    receipt = result.order || {
      ...order,
      invoice_no: result.invoice_no,
      payment_method: result.payment_method || method
    }
  }

  async function payOrder(order) {
    const method = payPicks[order.id] || order.payment_method
    const result = await act(
      `/api/revenue/orders/${order.id}/pay`,
      { payment_method: method },
      `Pembayaran ${order.order_no} diterima.`,
      { announceInvoice: true }
    )
    receiptFromResult(order, result, method)
  }

  function receiptFromDetail() {
    receipt = detail
    detail = null
  }

  async function cancelOrder(order) {
    if (!window.confirm(`Batalkan pesanan ${order.order_no}? Meja privasi dan maid akan dilepas.`)) return
    await act(`/api/revenue/orders/${order.id}/cancel`, {}, `Pesanan ${order.order_no} dibatalkan.`)
  }

  async function openDetail(order) {
    try {
      const res = await request(`/api/revenue/orders/${order.id}`)
      detail = res.order
    } catch (error) {
      notify(error?.message || 'Gagal memuat detail pesanan.', true)
    }
  }

  function releaseMenuPreview() {
    if (menuPhotoPreview && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(menuPhotoPreview)
    }
    menuPhotoPreview = ''
  }

  function openMenuModal(item = null) {
    releaseMenuPreview()
    menuPhotoFile = null
    menuModal = item
      ? {
          id: item.id,
          item_code: item.item_code,
          name: item.name,
          category: item.category,
          description: item.description || '',
          unit_price: Number(item.unit_price),
          photo_url: item.photo_url || '',
          is_active: Number(item.is_active) === 1
        }
      : { id: null, item_code: '', name: '', category: 'SALTBREAD', description: '', unit_price: 15000, photo_url: '', is_active: true }
  }

  function closeMenuModal() {
    releaseMenuPreview()
    menuPhotoFile = null
    menuModal = null
  }

  function pickMenuPhoto(event) {
    const file = event.currentTarget.files?.[0] || null
    releaseMenuPreview()
    menuPhotoFile = file
    if (file && typeof URL.createObjectURL === 'function') {
      menuPhotoPreview = URL.createObjectURL(file)
    }
  }

  function removeMenuPhoto() {
    releaseMenuPreview()
    menuPhotoFile = null
    if (menuPhotoInput) menuPhotoInput.value = ''
    if (menuModal) menuModal = { ...menuModal, photo_url: '' }
  }

  async function saveMenu() {
    if (!menuModal) return
    if (!menuModal.name.trim()) {
      notify('Nama menu wajib diisi.', true)
      return
    }
    const price = Number(menuModal.unit_price)
    if (!Number.isFinite(price) || price < 0) {
      notify('Harga menu tidak boleh negatif.', true)
      return
    }
    busy = true
    try {
      let photoUrl = menuModal.photo_url || ''
      if (menuPhotoFile) {
        const form = new FormData()
        form.append('file', menuPhotoFile)
        const upload = await request('/api/revenue/menu-photos', { method: 'POST', body: form })
        photoUrl = upload.photo_url
      }
      const body = {
        ...menuModal,
        unit_price: price,
        photo_url: photoUrl,
        is_active: menuModal.is_active ? 1 : 0
      }
      if (menuModal.id) {
        await request(`/api/revenue/menu-items/${menuModal.id}`, { method: 'PUT', body })
        notify(`Menu ${menuModal.name} diperbarui.`)
      } else {
        await request('/api/revenue/menu-items', { method: 'POST', body })
        notify(`Menu ${menuModal.name} ditambahkan.`)
      }
      closeMenuModal()
      await load(true)
    } catch (error) {
      notify(error?.message || 'Gagal menyimpan menu.', true)
    } finally {
      busy = false
    }
  }

  async function saveTable() {
    if (!tableModal) return
    busy = true
    try {
      await request('/api/revenue/privacy-tables', { method: 'POST', body: tableModal })
      notify(`Meja privasi ${tableModal.name} ditambahkan.`)
      tableModal = null
      await load(true)
    } catch (error) {
      notify(error?.message || 'Gagal menambah meja privasi.', true)
    } finally {
      busy = false
    }
  }

  async function saveMaid() {
    if (!maidModal) return
    busy = true
    try {
      const result = await request('/api/revenue/maids', { method: 'POST', body: maidModal })
      notify(
        result?.table_code
          ? `Maid ${maidModal.name} ditambahkan bersama meja privat ${result.table_code} — ${result.table_name}.`
          : `Maid ${maidModal.name} ditambahkan.`
      )
      maidModal = null
      await load(true)
    } catch (error) {
      notify(error?.message || 'Gagal menambah maid.', true)
    } finally {
      busy = false
    }
  }

  function pickMaid(id, event) {
    maidPicks = { ...maidPicks, [id]: Number(event.currentTarget.value) || null }
  }

  function pickPayment(id, event) {
    payPicks = { ...payPicks, [id]: event.currentTarget.value }
  }

  function showReceipt(order) {
    receipt = order
  }

</script>


<div class="cycle-page">
  {#if loading}
    <div class="loading" role="status"><div><div class="spinner"></div><div>Memuat kasir…</div></div></div>
  {:else if pageError}
    <div class="error-box" role="alert">{pageError}</div>
  {:else if view === 'kasir'}
    <header class="cycle-intro">
      <div class="cycle-intro-copy">
        <div class="cycle-kicker"><span>KASIR</span><i></i>Flakies Kediri · {user?.name || 'Kasir'}</div>
        <h1 class="page-title">Kasir &amp; Pesanan</h1>
        <p class="page-copy">
          Catat pesanan, pilih layanan maid privat beserta meja privasi untuk makan di tempat, lalu terima
          pembayaran di awal: kwitansi terbit dan jurnal langsung diposting sebelum maid melayani.
        </p>
      </div>
      <div class="cycle-actions">
        <Button variant="secondary" small onclick={() => load(true)}><Icon name="RefreshCw" size={14} /> Muat ulang</Button>
      </div>
    </header>

    <ol class="flow-steps" aria-label="Alur siklus pendapatan">
      <li><b>1</b><span>Pesan menu</span></li>
      <li><b>2</b><span>Pilih maid privat &amp; meja</span></li>
      <li><b>3</b><span>Bayar → kwitansi &amp; jurnal</span></li>
      <li><b>4</b><span>Maid masuk melayani</span></li>
      <li><b>5</b><span>Layanan selesai → meja tersedia</span></li>
    </ol>

    <div class="cycle-metrics">
      <article class="cycle-metric is-green">
        <div class="cycle-metric-top"><span>Pendapatan hari ini</span><span class="cycle-metric-icon"><Icon name="Banknote" size={16} /></span></div>
        <strong>{money(todayRevenue)}</strong>
        <small>Total pembayaran lunas hari ini</small>
      </article>
      <article class="cycle-metric is-blue">
        <div class="cycle-metric-top"><span>Pesanan aktif</span><span class="cycle-metric-icon"><Icon name="ClipboardList" size={16} /></span></div>
        <strong>{activeOrders.length}</strong>
        <small>Menunggu · ditugaskan · dilayani · selesai</small>
      </article>
      <article class="cycle-metric is-purple">
        <div class="cycle-metric-top"><span>Meja privasi terpakai</span><span class="cycle-metric-icon"><Icon name="Armchair" size={16} /></span></div>
        <strong>{occupiedTables}/{tables.length}</strong>
        <small>Ter-check saat dipakai, otomatis ter-uncheck saat selesai</small>
      </article>
      <article class="cycle-metric is-amber">
        <div class="cycle-metric-top"><span>Maid siap</span><span class="cycle-metric-icon"><Icon name="Users" size={16} /></span></div>
        <strong>{readyMaids}/{maids.length}</strong>
        <small>Maid berstatus siap dapat ditugaskan</small>
      </article>
    </div>

    <section class="table-strip" aria-label="Status meja privasi">
      <div class="table-strip-head">
        <h2><Icon name="Armchair" size={15} /> Status Meja Privasi</h2>
        <small>Ter-check = sedang dipakai · otomatis ter-uncheck saat layanan selesai</small>
      </div>
      <div class="table-strip-grid">
        {#each tables as table (table.id)}
          <label class={`table-check ${table.occupied ? 'is-occupied' : 'is-free'}`}>
            <input
              type="checkbox"
              checked={table.occupied}
              disabled
              aria-label={`${table.name} ${table.occupied ? 'terpakai' : 'tersedia'}`}
            />
            <span class="table-check-copy">
              <strong>{table.name}</strong>
              <small>{table.occupied ? `Terpakai · ${table.current_order?.order_no || 'pesanan aktif'}` : 'Tersedia'}</small>
            </span>
            <span class="table-code">{table.table_code}</span>
          </label>
        {/each}
      </div>
    </section>

    <div class="pos-layout">
      <section class="panel pos-menu">
        <div class="pos-menu-head">
          <div>
            <h2>Menu Kasir</h2>
            <p>Klik menu untuk menambahkan ke pesanan pelanggan.</p>
          </div>
          <label class="search-box">
            <Icon name="Search" size={15} />
            <input type="search" placeholder="Cari menu…" bind:value={search} />
          </label>
        </div>
        <div class="chip-row">
          {#each categories as category (category)}
            <button
              type="button"
              class={`chip ${categoryFilter === category ? 'active' : ''}`}
              onclick={() => (categoryFilter = category)}
            >
              {category === 'SEMUA' ? 'Semua' : CATEGORY_LABEL[category] || category}
            </button>
          {/each}
        </div>
        <div class="menu-grid">
          {#each visibleMenu as item (item.id)}
            <div class="menu-card" role="button" tabindex="0" aria-label={`Tambah ${item.name}`} onclick={() => addItem(item)} onkeydown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); addItem(item) } }}>
              <span class="menu-photo">
                {#if item.photo_url}
                  <img src={item.photo_url} alt={item.name} loading="lazy" />
                {:else}
                  <span class="menu-photo-fallback"><Icon name="Coffee" size={26} /></span>
                {/if}
                {#if qtyOf(item.id) > 0}
                  <span class="menu-qty" aria-label={`Jumlah ${item.name} di pesanan: ${qtyOf(item.id)}`}>
                    <button type="button" aria-label={`Kurangi ${item.name}`} onclick={(event) => { event.stopPropagation(); changeQty(item.id, -1) }}><Icon name="Minus" size={12} /></button>
                    <b>{qtyOf(item.id)}</b>
                    <button type="button" aria-label={`Tambah ${item.name}`} onclick={(event) => { event.stopPropagation(); changeQty(item.id, 1) }}><Icon name="Plus" size={12} /></button>
                  </span>
                {:else}
                  <span class="menu-add"><Icon name="Plus" size={14} /></span>
                {/if}
              </span>
              <span class="menu-info">
                <strong>{item.name}</strong>
                <small>{item.description}</small>
                <b>{money(item.unit_price)}</b>
              </span>
            </div>
          {:else}
            <p class="pos-empty">Tidak ada menu yang cocok dengan pencarian.</p>
          {/each}
        </div>
      </section>

      <aside class="panel pos-cart" aria-label="Pesanan baru">
        <div class="pos-cart-head">
          <h2><Icon name="ShoppingBag" size={16} /> Pesanan Baru</h2>
          <span class="cart-count">{cartCount} item</span>
        </div>

        <div class="cart-fields-row">
          <label class="cycle-field">
            <span>Jenis pesanan</span>
            <select class="input" value={orderType} onchange={(event) => setOrderType(event.currentTarget.value)}>
              {#each Object.entries(ORDER_TYPE_LABEL) as [value, label] (value)}
                <option value={value}>{label}</option>
              {/each}
            </select>
          </label>
          <label class="cycle-field">
            <span>Pembayaran</span>
            <select class="input" bind:value={paymentMethod}>
              {#each Object.entries(PAYMENT_LABEL) as [value, label] (value)}
                <option value={value}>{label}</option>
              {/each}
            </select>
          </label>
        </div>

        <div class="cart-items">
          {#each cart as line (line.menu_item_id)}
            <div class="cart-line">
              {#if line.photo_url}
                <img src={line.photo_url} alt="" />
              {:else}
                <span class="cart-thumb-fallback"><Icon name="Coffee" size={16} /></span>
              {/if}
              <div class="cart-line-copy">
                <strong>{line.name}</strong>
                <small>{money(line.unit_price)}</small>
              </div>
              <div class="qty-control">
                <button type="button" onclick={() => changeQty(line.menu_item_id, -1)} aria-label={`Kurangi ${line.name}`}>
                  <Icon name="Minus" size={12} />
                </button>
                <span>{line.qty}</span>
                <button type="button" onclick={() => changeQty(line.menu_item_id, 1)} aria-label={`Tambah ${line.name}`}>
                  <Icon name="Plus" size={12} />
                </button>
              </div>
              <b>{money(line.unit_price * line.qty)}</b>
            </div>
          {:else}
            <p class="cart-empty">Belum ada item. Klik menu di sebelah kiri untuk mulai mencatat pesanan.</p>
          {/each}
        </div>

        <div class={`private-box ${privateService ? 'is-on' : ''} ${orderType === 'TAKE_AWAY' ? 'is-disabled' : ''}`}>
          <label class="private-toggle">
            <input type="checkbox" checked={privateService} disabled={orderType === 'TAKE_AWAY'} onchange={togglePrivate} />
            <span>
              <strong><Icon name="Sparkles" size={14} /> Layanan Maid Privat</strong>
              <small>{orderType === 'TAKE_AWAY' ? 'Tidak tersedia untuk pesanan bawa pulang.' : 'Pelanggan memilih paket layanan beserta meja privasi.'}</small>
            </span>
          </label>
          {#if privateService}
            <div class="private-body">
              <label class="cycle-field">
                <span>Paket layanan</span>
                <select
                  class="input"
                  value={serviceId ?? ''}
                  onchange={(event) => (serviceId = Number(event.currentTarget.value) || null)}
                >
                  <option value="">Pilih paket…</option>
                  {#each mainServices as service (service.id)}
                    <option value={service.id}>{service.name} · {service.duration_min} menit · {money(service.price)}</option>
                  {/each}
                </select>
              </label>
              {#if chekiService}
                <label class="cheki-addon">
                  <input
                    type="checkbox"
                    checked={chekiAddon}
                    onchange={(event) => (chekiAddon = event.currentTarget.checked)}
                  />
                  <span>Tambah Cheki <small>Sesi foto polaroid · {chekiService.duration_min} menit · {money(chekiService.price)}</small></span>
                </label>
              {/if}
              <label class="cycle-field">
                <span>Pilih maid</span>
                <select
                  class="input"
                  value={privateMaidId ?? ''}
                  onchange={(event) => (privateMaidId = Number(event.currentTarget.value) || null)}
                >
                  <option value="">Pilih maid yang siap…</option>
                  {#each availableMaids as maid (maid.id)}
                    <option value={maid.id}>{maid.name} ({maid.maid_code})</option>
                  {/each}
                </select>
              </label>
              {#if !availableMaids.length}
                <p class="private-note">
                  <Icon name="Info" size={13} /> Belum ada maid berstatus siap — selesaikan layanan aktif atau batalkan pesanan terlebih dahulu.
                </p>
              {/if}
              <div class="cycle-field">
                <span>Pilih meja privasi</span>
                <div class="table-picks">
                  {#each availableTables as table (table.id)}
                    <button
                      type="button"
                      class={`table-pick ${tableId === table.id ? 'active' : ''} ${table.occupied ? 'is-busy' : ''}`}
                      disabled={table.occupied}
                      onclick={() => pickTable(table)}
                    >
                      <strong>{table.name}</strong>
                      <small>{table.occupied ? 'Terpakai' : `Kapasitas ${table.capacity}`}</small>
                    </button>
                  {/each}
                </div>
              </div>
              {#if selectedService}
                <p class="private-note">
                  <Icon name="Info" size={13} /> {selectedService.description} · {selectedService.duration_min} menit
                </p>
              {/if}
            </div>
          {/if}
        </div>

        <div class="cart-summary">
          <div><span>Subtotal menu</span><b>{money(cartSubtotal)}</b></div>
          {#if privateService}
            <div><span>Layanan maid privat</span><b>{money(servicePrice)}</b></div>
          {/if}
          {#if chekiPrice > 0}
            <div><span>Tambahan Cheki</span><b>{money(chekiPrice)}</b></div>
          {/if}
          <div class="cart-total"><span>Total tagihan</span><strong>{money(grandTotal)}</strong></div>
        </div>

        <Button disabled={!canSubmit} onclick={submitOrder}>
          <Icon name="Printer" size={15} />
          {busy ? 'Memproses…' : 'Cetak Pesanan'}
        </Button>
      </aside>
    </div>

    <section class="orders-section">
      <div class="section-head">
        <div>
          <h2>Antrean Pesanan Aktif</h2>
          <p>Pesanan berjalan sampai layanan selesai. Layanan privat dibayar di awal; meja privasi ter-uncheck otomatis saat layanan diselesaikan.</p>
        </div>
        <Button variant="ghost" small onclick={() => onViewChange('pesanan')}>
          Semua pesanan <Icon name="ChevronRight" size={14} />
        </Button>
      </div>
      <div class="order-grid">
        {#each activeOrders as order (order.id)}
          <OrderCard {order} {maidPicks} {payPicks} {availableMaids} {busy} {assignMaid} {confirmMaid} {completeService} {payOrder} {cancelOrder} {openDetail} {pickMaid} {pickPayment} onReceipt={showReceipt} />
        {:else}
          <div class="panel empty-card">
            <Icon name="ClipboardList" size={26} />
            <p>Belum ada pesanan aktif. Mulai dengan mencatat pesanan di kasir.</p>
          </div>
        {/each}
      </div>
    </section>

  {:else if view === 'pesanan'}
    <header class="cycle-intro">
      <div class="cycle-intro-copy">
        <div class="cycle-kicker"><span>PESANAN</span><i></i>Flakies Kediri</div>
        <h1 class="page-title">Pesanan &amp; Layanan Maid</h1>
        <p class="page-copy">
          Riwayat lengkap pesanan: status layanan, maid yang ditugaskan, meja privasi, faktur, dan jurnal
          yang terbentuk saat pembayaran.
        </p>
      </div>
      <div class="cycle-actions">
        <Button variant="secondary" small onclick={() => load(true)}><Icon name="RefreshCw" size={14} /> Muat ulang</Button>
      </div>
    </header>

    <div class="chip-row">
      {#each ORDER_FILTERS as [value, label] (value)}
        <button type="button" class={`chip ${orderFilter === value ? 'active' : ''}`} onclick={() => (orderFilter = value)}>
          {label}
        </button>
      {/each}
    </div>

    <div class="order-grid">
      {#each filteredOrders as order (order.id)}
        <OrderCard {order} {maidPicks} {payPicks} {availableMaids} {busy} {assignMaid} {confirmMaid} {completeService} {payOrder} {cancelOrder} {openDetail} {pickMaid} {pickPayment} onReceipt={showReceipt} />
      {:else}
        <div class="panel empty-card">
          <Icon name="ClipboardList" size={26} />
          <p>Belum ada pesanan pada filter ini.</p>
        </div>
      {/each}
    </div>

  {:else if view === 'meja'}
    <header class="cycle-intro">
      <div class="cycle-intro-copy">
        <div class="cycle-kicker"><span>MEJA &amp; MAID</span><i></i>Flakies Kediri</div>
        <h1 class="page-title">Meja Privasi, Maid &amp; Paket Layanan</h1>
        <p class="page-copy">
          Status meja privasi dihitung langsung dari pesanan aktif: ter-check saat layanan berjalan dan
          otomatis ter-uncheck begitu layanan selesai atau pesanan dibatalkan.
        </p>
      </div>
      <div class="cycle-actions">
        {#if canManageMaster}
          <Button variant="secondary" small onclick={() => (tableModal = { table_code: '', name: '', capacity: 2 })}>
            <Icon name="Plus" size={14} /> Tambah meja
          </Button>
          <Button variant="secondary" small onclick={() => (maidModal = { maid_code: '', name: '' })}>
            <Icon name="Plus" size={14} /> Tambah maid
          </Button>
        {/if}
      </div>
    </header>

    <div class="master-grid">
      <section class="panel">
        <div class="section-head compact">
          <div><h2>Meja Privasi</h2><p>Checkbox menunjukkan status pemakaian saat ini.</p></div>
          <span class="cart-count">{occupiedTables}/{tables.length} terpakai</span>
        </div>
        <div class="table-master-list">
          {#each tables as table (table.id)}
            <div class={`table-master ${table.occupied ? 'is-occupied' : 'is-free'}`}>
              <label class="table-check">
                <input type="checkbox" checked={table.occupied} disabled aria-label={`${table.name} ${table.occupied ? 'terpakai' : 'tersedia'}`} />
                <span class="table-check-copy">
                  <strong>{table.name}</strong>
                  <small>{table.table_code} · kapasitas {table.capacity} orang</small>
                </span>
              </label>
              <div class="table-master-state">
                {#if table.occupied}
                  <span class="status-pill is-served">Terpakai</span>
                  <small>{table.current_order?.order_no} · {table.current_order?.service_name || 'Maid privat'}{table.current_order?.maid_name ? ` · Maid ${table.current_order.maid_name}` : ''}</small>
                {:else}
                  <span class="status-pill is-done">Tersedia</span>
                  <small>Belum ada layanan aktif</small>
                {/if}
              </div>
            </div>
          {/each}
        </div>
      </section>

      <section class="panel">
        <div class="section-head compact">
          <div><h2>Maid</h2><p>Maid berstatus siap dapat ditugaskan ke pesanan.</p></div>
          <span class="cart-count">{readyMaids}/{maids.length} siap</span>
        </div>
        <div class="maid-grid">
          {#each maids as maid (maid.id)}
            {@const status = maidStatus(maid)}
            {@const meta = MAID_STATUS_META[status] || { label: status, tone: 'assigned' }}
            <article class="maid-card">
              <span class="maid-avatar">{maid.name.slice(0, 1)}</span>
              <div class="maid-copy">
                <strong>{maid.name}</strong>
                <small>{maid.maid_code}</small>
                {#if maid.current_order}
                  <small class="maid-order">Pesanan {maid.current_order.order_no} · {maid.current_order.status === 'DILAYANI' ? 'sedang melayani' : 'menunggu masuk'}</small>
                {/if}
              </div>
              <span class={`status-pill is-${meta.tone}`}>{meta.label}</span>
            </article>
          {/each}
        </div>
      </section>

      <section class="panel master-wide">
        <div class="section-head compact">
          <div><h2>Paket Layanan Maid Privat</h2><p>Harga paket masuk ke akun Pendapatan Layanan Maid Privat (4110).</p></div>
        </div>
        <div class="service-grid">
          {#each services as service (service.id)}
            <article class="service-card">
              <span class="service-code">{service.service_code}</span>
              <strong>{service.name}</strong>
              <p>{service.description}</p>
              <div class="service-foot"><span><Icon name="Clock" size={13} /> {service.duration_min} menit</span><b>{money(service.price)}</b></div>
            </article>
          {/each}
        </div>
      </section>
    </div>

  {:else if view === 'menu'}
    <header class="cycle-intro">
      <div class="cycle-intro-copy">
        <div class="cycle-kicker"><span>MENU &amp; FOTO</span><i></i>Flakies Kediri</div>
        <h1 class="page-title">Menu &amp; Foto Produk</h1>
        <p class="page-copy">
          Menu Flakies beserta foto produknya. Administrator atau kasir dapat menambah menu, mengunggah
          foto makanan dari komputer, dan mengubah harga.
        </p>
      </div>
      <div class="cycle-actions">
        {#if canManageMenu}
          <Button small onclick={() => openMenuModal(null)}><Icon name="Plus" size={14} /> Tambah menu</Button>
        {/if}
      </div>
    </header>

    <div class="menu-grid is-admin">
      {#each menu as item (item.id)}
        <article class={`menu-card is-static ${Number(item.is_active) === 1 ? '' : 'is-inactive'}`}>
          <span class="menu-photo">
            {#if item.photo_url}
              <img src={item.photo_url} alt={item.name} loading="lazy" />
            {:else}
              <span class="menu-photo-fallback"><Icon name="Coffee" size={26} /></span>
            {/if}
            <span class="menu-tag">{CATEGORY_LABEL[item.category] || item.category}</span>
          </span>
          <span class="menu-info">
            <strong>{item.name}</strong>
            <small>{item.description}</small>
            <span class="menu-foot">
              <b>{money(item.unit_price)}</b>
              {#if canManageMenu}
                <Button variant="secondary" small onclick={() => openMenuModal(item)}><Icon name="Pencil" size={13} /> Ubah</Button>
              {/if}
            </span>
          </span>
        </article>
      {/each}
    </div>
  {/if}
</div>

{#if detail}
  <OrderDetailModal {detail} onClose={() => (detail = null)} onReceipt={receiptFromDetail} />
{/if}

{#if receipt}
  <ReceiptModal {receipt} onClose={() => (receipt = null)} />
{/if}

{#if menuModal}
  <Modal title={menuModal.id ? 'Ubah menu' : 'Tambah menu'} onClose={closeMenuModal} maxWidth="640px">
    <div class="cycle-form-grid">
      {#if !menuModal.id}
        <label class="cycle-field"><span>Kode menu</span><input class="input" placeholder="SB-07" bind:value={menuModal.item_code} /></label>
      {/if}
      <label class="cycle-field"><span>Nama menu</span><input class="input" bind:value={menuModal.name} /></label>
      <label class="cycle-field">
        <span>Kategori</span>
        <select class="input" bind:value={menuModal.category}>
          {#each Object.entries(CATEGORY_LABEL) as [value, label] (value)}<option value={value}>{label}</option>{/each}
        </select>
      </label>
      <label class="cycle-field"><span>Harga (Rp)</span><input class="input" type="number" min="0" step="500" bind:value={menuModal.unit_price} /></label>
      <label class="cycle-field cycle-field-wide"><span>Deskripsi singkat</span><input class="input" bind:value={menuModal.description} /></label>
      <div class="cycle-field cycle-field-wide">
        <span>Foto produk (pilih dari komputer)</span>
        <div class="menu-photo-upload">
          {#if menuPhotoPreview || menuModal.photo_url}
            <img class="menu-photo-preview" src={menuPhotoPreview || menuModal.photo_url} alt="Pratinjau foto menu" />
          {:else}
            <span class="menu-photo-preview menu-photo-empty"><Icon name="Coffee" size={24} /></span>
          {/if}
          <div class="menu-photo-controls">
            <input
              bind:this={menuPhotoInput}
              class="menu-photo-input"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              aria-label="Pilih foto menu dari komputer"
              onchange={pickMenuPhoto}
            />
            <small>{menuPhotoFile ? menuPhotoFile.name : 'JPG, PNG, WEBP, atau GIF — maksimal 5 MB. Foto disimpan di folder proyek.'}</small>
            {#if menuPhotoPreview || menuModal.photo_url}
              <Button variant="ghost" small type="button" onclick={removeMenuPhoto}><Icon name="X" size={13} /> Hapus foto</Button>
            {/if}
          </div>
        </div>
      </div>
      <label class="cycle-field cycle-field-wide"><span><input type="checkbox" checked={menuModal.is_active} onchange={(event) => (menuModal.is_active = event.currentTarget.checked)} /> &nbsp;Menu aktif dijual</span></label>
    </div>
    <div class="modal-actions">
      <Button variant="secondary" onclick={closeMenuModal}>Batal</Button>
      <Button disabled={busy} onclick={saveMenu}>{busy ? 'Menyimpan…' : 'Simpan menu'}</Button>
    </div>
  </Modal>
{/if}

{#if tableModal}
  <Modal title="Tambah meja privasi" onClose={() => (tableModal = null)} maxWidth="520px">
    <div class="cycle-form-grid">
      <label class="cycle-field"><span>Kode meja</span><input class="input" placeholder="P5" bind:value={tableModal.table_code} /></label>
      <label class="cycle-field"><span>Nama meja</span><input class="input" placeholder="Meja Lavender" bind:value={tableModal.name} /></label>
      <label class="cycle-field"><span>Kapasitas</span><input class="input" type="number" min="1" max="2" bind:value={tableModal.capacity} /></label>
    </div>
    <div class="modal-actions">
      <Button variant="secondary" onclick={() => (tableModal = null)}>Batal</Button>
      <Button disabled={busy} onclick={saveTable}>{busy ? 'Menyimpan…' : 'Simpan meja'}</Button>
    </div>
  </Modal>
{/if}

{#if maidModal}
  <Modal title="Tambah maid" onClose={() => (maidModal = null)} maxWidth="520px">
    <div class="cycle-form-grid">
      <label class="cycle-field"><span>Kode maid</span><input class="input" placeholder="M005" bind:value={maidModal.maid_code} /></label>
      <label class="cycle-field"><span>Nama maid</span><input class="input" placeholder="Aoi" bind:value={maidModal.name} /></label>
    </div>
    <div class="modal-actions">
      <Button variant="secondary" onclick={() => (maidModal = null)}>Batal</Button>
      <Button disabled={busy} onclick={saveMaid}>{busy ? 'Menyimpan…' : 'Simpan maid'}</Button>
    </div>
  </Modal>
{/if}

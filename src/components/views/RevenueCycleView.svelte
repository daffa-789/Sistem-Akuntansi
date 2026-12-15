<script>
  import { onMount } from 'svelte'
  import Button from '../../lib/ui/Button.svelte'
  import Modal from '../../lib/ui/Modal.svelte'
  import Icon from '../../lib/Icon.svelte'
  import { money, dateText, todayISO } from '../../lib/format.js'
  import { request } from '../../api.js'

  let { notify = () => {}, user, view = 'kasir', onViewChange = () => {} } = $props()

  const CATEGORY_LABEL = { SALTBREAD: 'Saltbread', MINUMAN: 'Minuman' }
  const ORDER_TYPE_LABEL = { DINE_IN: 'Makan di tempat', TAKE_AWAY: 'Bawa pulang' }
  const PAYMENT_LABEL = { TUNAI: 'Tunai', QRIS: 'QRIS', DEBIT: 'Kartu debit' }
  const STATUS_META = {
    MENUNGGU: { label: 'Menunggu', tone: 'wait' },
    DITUGASKAN: { label: 'Maid ditugaskan', tone: 'assigned' },
    DILAYANI: { label: 'Sedang dilayani', tone: 'served' },
    SELESAI: { label: 'Layanan selesai', tone: 'done' },
    DIBAYAR: { label: 'Dibayar', tone: 'paid' },
    DIBATALKAN: { label: 'Dibatalkan', tone: 'cancel' }
  }
  const EVENT_LABEL = {
    DIBUAT: 'Pesanan dibuat',
    MAID_DITUGASKAN: 'Maid ditugaskan',
    MAID_MASUK: 'Maid masuk melayani',
    LAYANAN_SELESAI: 'Layanan selesai',
    DIBAYAR: 'Pembayaran & faktur',
    DIBATALKAN: 'Pesanan dibatalkan'
  }
  const ORDER_FILTERS = [
    ['SEMUA', 'Semua'],
    ['MENUNGGU', 'Menunggu'],
    ['DITUGASKAN', 'Maid ditugaskan'],
    ['DILAYANI', 'Sedang dilayani'],
    ['SELESAI', 'Layanan selesai'],
    ['DIBAYAR', 'Dibayar'],
    ['DIBATALKAN', 'Dibatalkan']
  ]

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
  let notes = $state('')
  let privateService = $state(false)
  let serviceId = $state(null)
  let tableId = $state(null)
  let categoryFilter = $state('SEMUA')
  let search = $state('')

  // Pilihan aksi per pesanan
  let maidPicks = $state({})
  let payPicks = $state({})
  let orderFilter = $state('SEMUA')

  // Modal
  let detail = $state(null)
  let menuModal = $state(null)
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
  const servicePrice = $derived(privateService ? Number(selectedService?.price || 0) : 0)
  const grandTotal = $derived(cartSubtotal + servicePrice)
  const cartCount = $derived(cart.reduce((sum, line) => sum + line.qty, 0))
  const cartQty = $derived(new Map(cart.map((line) => [line.menu_item_id, line.qty])))
  const qtyOf = (menuItemId) => cartQty.get(menuItemId) || 0
  const canSubmit = $derived(
    cart.length > 0 && !busy && (!privateService || Boolean(selectedService && tableId))
  )
  const activeOrders = $derived(
    orders.filter((order) => ['MENUNGGU', 'DITUGASKAN', 'DILAYANI', 'SELESAI'].includes(order.status))
  )
  const filteredOrders = $derived(
    orders.filter((order) => orderFilter === 'SEMUA' || order.status === orderFilter)
  )
  const availableTables = $derived(tables.filter((table) => Number(table.is_active) === 1))
  const availableMaids = $derived(maids.filter((maid) => Number(maid.is_active) === 1 && maid.status === 'SIAP'))
  const occupiedTables = $derived(tables.filter((table) => table.occupied).length)
  const readyMaids = $derived(maids.filter((maid) => maid.status === 'SIAP').length)
  const todayRevenue = $derived(
    orders
      .filter((order) => order.status === 'DIBAYAR' && String(order.paid_at || '').slice(0, 10) === today)
      .reduce((sum, order) => sum + Number(order.total || 0), 0)
  )
  const canManageMaster = $derived(user?.role === 'ADMIN')

  onMount(() => {
    load()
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
    }
  }

  function togglePrivate() {
    if (orderType === 'TAKE_AWAY') return
    privateService = !privateService
    if (privateService) {
      if (!serviceId && services.length) serviceId = services[0].id
    } else {
      tableId = null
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
    notes = ''
    orderType = 'DINE_IN'
    paymentMethod = 'TUNAI'
    privateService = false
    serviceId = null
    tableId = null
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
    busy = true
    try {
      const payload = await request('/api/revenue/orders', {
        method: 'POST',
        body: {
          order_type: orderType,
          payment_method: paymentMethod,
          notes: notes.trim(),
          items: cart.map((line) => ({ menu_item_id: line.menu_item_id, qty: line.qty })),
          private_service: privateService,
          service_id: privateService ? serviceId : null,
          privacy_table_id: privateService ? tableId : null
        }
      })
      notify(
        `Pesanan ${payload.order_no} tersimpan (${money(payload.total)}).${
          privateService ? ' Meja privasi ter-check dan menunggu penugasan maid.' : ''
        }`
      )
      resetForm()
      await load(true)
    } catch (error) {
      notify(error?.message || 'Gagal menyimpan pesanan.', true)
    } finally {
      busy = false
    }
  }

  async function act(path, body, okMessage) {
    if (busy) return
    busy = true
    try {
      const result = await request(path, { method: 'POST', body })
      notify(
        result?.invoice_no
          ? `${okMessage} Faktur ${result.invoice_no} terbit dan jurnal ${money(result.total)} diposting.`
          : okMessage
      )
      await load(true)
    } catch (error) {
      notify(error?.message || 'Aksi tidak dapat diproses.', true)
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

  function completeService(order) {
    act(
      `/api/revenue/orders/${order.id}/complete-service`,
      {},
      `Layanan ${order.order_no} selesai. Meja privasi otomatis ter-uncheck dan tersedia kembali.`
    )
  }

  function payOrder(order) {
    const method = payPicks[order.id] || order.payment_method
    act(`/api/revenue/orders/${order.id}/pay`, { payment_method: method }, `Pembayaran ${order.order_no} diterima.`)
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

  function openMenuModal(item = null) {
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

  async function saveMenu() {
    if (!menuModal) return
    if (!menuModal.name.trim()) {
      notify('Nama menu wajib diisi.', true)
      return
    }
    busy = true
    try {
      if (menuModal.id) {
        await request(`/api/revenue/menu-items/${menuModal.id}`, {
          method: 'PUT',
          body: { ...menuModal, is_active: menuModal.is_active ? 1 : 0 }
        })
        notify(`Menu ${menuModal.name} diperbarui.`)
      } else {
        await request('/api/revenue/menu-items', {
          method: 'POST',
          body: { ...menuModal, unit_price: Number(menuModal.unit_price || 0) }
        })
        notify(`Menu ${menuModal.name} ditambahkan.`)
      }
      menuModal = null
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
      await request('/api/revenue/maids', { method: 'POST', body: maidModal })
      notify(`Maid ${maidModal.name} ditambahkan.`)
      maidModal = null
      await load(true)
    } catch (error) {
      notify(error?.message || 'Gagal menambah maid.', true)
    } finally {
      busy = false
    }
  }

  function timeText(value) {
    if (!value) return '—'
    return String(value).slice(11, 16)
  }
</script>

{#snippet orderCard(order)}
  {@const meta = STATUS_META[order.status] || { label: order.status_label || order.status, tone: 'wait' }}
  <article class={`order-card tone-${meta.tone}`}>
    <header class="order-card-head">
      <div>
        <span class="order-no">{order.order_no}</span>
        <h3>{ORDER_TYPE_LABEL[order.order_type] || order.order_type}</h3>
        <small>{dateText(order.order_date)} · {ORDER_TYPE_LABEL[order.order_type] || order.order_type}</small>
      </div>
      <div class="order-card-side">
        <span class={`status-pill is-${meta.tone}`}>{meta.label}</span>
        <strong>{money(order.total)}</strong>
      </div>
    </header>

    <ul class="order-items">
      {#each order.items as item (item.id)}
        <li><span>{item.qty}× {item.description}</span><b>{money(item.line_total)}</b></li>
      {/each}
      {#if order.private_service}
        <li class="order-service-line">
          <span>
            <Icon name="Sparkles" size={13} />
            {order.service_name} · {order.table_name || '—'}{order.maid_name ? ` · Maid ${order.maid_name}` : ' · maid belum dipilih'}
          </span>
          <b>{money(order.service_price)}</b>
        </li>
      {/if}
    </ul>

    <div class="order-actions">
      {#if order.status === 'MENUNGGU' && order.private_service}
        <div class="inline-field">
          <select
            class="input"
            aria-label={`Pilih maid untuk ${order.order_no}`}
            value={maidPicks[order.id] || ''}
            onchange={(event) => (maidPicks = { ...maidPicks, [order.id]: event.currentTarget.value })}
          >
            <option value="">Pilih maid…</option>
            {#each availableMaids as maid (maid.id)}
              <option value={maid.id}>{maid.name} ({maid.maid_code})</option>
            {/each}
          </select>
          <Button small disabled={busy || !maidPicks[order.id]} onclick={() => assignMaid(order)}>
            <Icon name="UserCheck" size={14} /> Tugaskan Maid
          </Button>
        </div>
      {:else if order.status === 'DITUGASKAN'}
        <Button small disabled={busy} onclick={() => confirmMaid(order)}>
          <Icon name="Check" size={14} /> Konfirmasi Maid Masuk
        </Button>
      {:else if order.status === 'DILAYANI'}
        <Button small disabled={busy} onclick={() => completeService(order)}>
          <Icon name="Check" size={14} /> Selesaikan Layanan
        </Button>
      {:else if order.status === 'SELESAI' || (order.status === 'MENUNGGU' && !order.private_service)}
        <div class="inline-field">
          <select
            class="input"
            aria-label={`Metode pembayaran ${order.order_no}`}
            value={payPicks[order.id] || order.payment_method}
            onchange={(event) => (payPicks = { ...payPicks, [order.id]: event.currentTarget.value })}
          >
            {#each Object.entries(PAYMENT_LABEL) as [value, label] (value)}
              <option value={value}>{label}</option>
            {/each}
          </select>
          <Button small disabled={busy} onclick={() => payOrder(order)}>
            <Icon name="Receipt" size={14} /> Bayar &amp; Faktur
          </Button>
        </div>
      {/if}
      {#if ['MENUNGGU', 'DITUGASKAN'].includes(order.status)}
        <Button variant="ghost" small disabled={busy} onclick={() => cancelOrder(order)}>Batalkan</Button>
      {/if}
      <Button variant="ghost" small onclick={() => openDetail(order)}>Detail</Button>
    </div>

    {#if order.status === 'DIBAYAR'}
      <p class="order-foot">
        <Icon name="CheckCircle2" size={13} /> Faktur {order.invoice_no} · {order.payment_label}
        <span>· {timeText(order.paid_at)}</span>
      </p>
    {:else if order.status === 'DILAYANI'}
      <p class="order-foot"><Icon name="Clock" size={13} /> Mulai dilayani {timeText(order.service_started_at)} · {order.maid_name || '—'}</p>
    {:else if order.status === 'SELESAI'}
      <p class="order-foot"><Icon name="CheckCircle2" size={13} /> Layanan selesai {timeText(order.service_ended_at)} · meja {order.table_name || '—'} sudah tersedia kembali</p>
    {/if}
  </article>
{/snippet}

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
          Catat pesanan, pilih layanan maid privat beserta meja privasi untuk makan di tempat, lalu kelola antrean:
          tugaskan maid, konfirmasi saat maid masuk, selesaikan layanan, dan terima pembayaran.
        </p>
      </div>
      <div class="cycle-actions">
        <Button variant="secondary" small onclick={() => load(true)}><Icon name="RefreshCw" size={14} /> Muat ulang</Button>
      </div>
    </header>

    <ol class="flow-steps" aria-label="Alur siklus pendapatan">
      <li><b>1</b><span>Pesan menu</span></li>
      <li><b>2</b><span>Pilih maid privat &amp; meja</span></li>
      <li><b>3</b><span>Tugaskan &amp; konfirmasi maid</span></li>
      <li><b>4</b><span>Layanan selesai → meja ter-uncheck</span></li>
      <li><b>5</b><span>Bayar → jurnal &amp; buku besar</span></li>
    </ol>

    <div class="cycle-metrics">
      <article class="cycle-metric is-green">
        <div class="cycle-metric-top"><span>Pendapatan hari ini</span><span class="cycle-metric-icon"><Icon name="Banknote" size={16} /></span></div>
        <strong>{money(todayRevenue)}</strong>
        <small>Total pesanan berstatus dibayar hari ini</small>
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
                  {#each services as service (service.id)}
                    <option value={service.id}>{service.name} · {service.duration_min} menit · {money(service.price)}</option>
                  {/each}
                </select>
              </label>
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

        <label class="cycle-field cart-notes">
          <span>Catatan (opsional)</span>
          <input class="input" placeholder="Mis. tanpa es, ulang tahun…" bind:value={notes} />
        </label>

        <div class="cart-summary">
          <div><span>Subtotal menu</span><b>{money(cartSubtotal)}</b></div>
          {#if privateService}
            <div><span>Layanan maid privat</span><b>{money(servicePrice)}</b></div>
          {/if}
          <div class="cart-total"><span>Total tagihan</span><strong>{money(grandTotal)}</strong></div>
        </div>

        <Button disabled={!canSubmit} onclick={submitOrder}>
          <Icon name="Check" size={15} />
          {busy ? 'Menyimpan…' : privateService ? 'Simpan & Check Meja Privasi' : 'Simpan Pesanan'}
        </Button>
      </aside>
    </div>

    <section class="orders-section">
      <div class="section-head">
        <div>
          <h2>Antrean Pesanan Aktif</h2>
          <p>Pesanan berjalan hingga siap dibayar. Meja privasi ter-uncheck otomatis saat layanan diselesaikan.</p>
        </div>
        <Button variant="ghost" small onclick={() => onViewChange('pesanan')}>
          Semua pesanan <Icon name="ChevronRight" size={14} />
        </Button>
      </div>
      <div class="order-grid">
        {#each activeOrders as order (order.id)}
          {@render orderCard(order)}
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
        {@render orderCard(order)}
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
          <Button variant="secondary" small onclick={() => (maidModal = { maid_code: '', name: '', specialty: '' })}>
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
            <article class="maid-card">
              <span class="maid-avatar">{maid.name.slice(0, 1)}</span>
              <div class="maid-copy">
                <strong>{maid.name}</strong>
                <small>{maid.maid_code} · {maid.specialty}</small>
                {#if maid.current_order}
                  <small class="maid-order">Pesanan {maid.current_order.order_no} · {maid.current_order.status === 'DILAYANI' ? 'sedang melayani' : 'menunggu masuk'}</small>
                {/if}
              </div>
              <span class={`status-pill ${maid.status === 'SIAP' ? 'is-done' : maid.status === 'DILAYANI' ? 'is-served' : 'is-assigned'}`}>
                {maid.status === 'SIAP' ? 'Siap' : maid.status === 'DILAYANI' ? 'Sedang melayani' : 'Ditugaskan'}
              </span>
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
          Menu Flakies beserta foto produk dari Instagram @flakies.co. Harga dan ketersediaan dapat
          diubah administrator.
        </p>
      </div>
      <div class="cycle-actions">
        {#if canManageMaster}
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
              {#if canManageMaster}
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
  <Modal title={`Detail ${detail.order_no}`} onClose={() => (detail = null)} maxWidth="720px">
    <div class="detail-grid">
      <div><span>Jenis pesanan</span><strong>{ORDER_TYPE_LABEL[detail.order_type] || detail.order_type}</strong></div>
      <div><span>Status</span><strong>{STATUS_META[detail.status]?.label || detail.status_label}</strong></div>
      <div><span>Tanggal</span><strong>{dateText(detail.order_date)}</strong></div>
      <div><span>Pembayaran</span><strong>{PAYMENT_LABEL[detail.payment_method] || detail.payment_method}</strong></div>
      {#if detail.private_service}
        <div><span>Layanan</span><strong>{detail.service_name}</strong></div>
        <div><span>Meja privasi</span><strong>{detail.table_name || '—'}</strong></div>
        <div><span>Maid</span><strong>{detail.maid_name || 'Belum ditugaskan'}</strong></div>
        <div><span>Total layanan</span><strong>{money(detail.service_price)}</strong></div>
      {/if}
      {#if detail.invoice_no}
        <div><span>Faktur</span><strong>{detail.invoice_no}</strong></div>
      {/if}
    </div>

    <h3 class="detail-title">Rincian pesanan</h3>
    <ul class="order-items detail-items">
      {#each detail.items as item (item.id)}
        <li><span>{item.qty}× {item.description}</span><b>{money(item.line_total)}</b></li>
      {/each}
      <li class="detail-total"><span>Total tagihan</span><b>{money(detail.total)}</b></li>
    </ul>

    {#if detail.events?.length}
      <h3 class="detail-title">Jejak audit pesanan</h3>
      <ol class="timeline">
        {#each detail.events as event (event.id)}
          <li>
            <span class="timeline-dot"></span>
            <div>
              <strong>{EVENT_LABEL[event.event] || event.event}</strong>
              <small>{timeText(event.created_at)} · {event.actor_name || 'Sistem'}{event.note ? ` — ${event.note}` : ''}</small>
            </div>
          </li>
        {/each}
      </ol>
    {/if}
  </Modal>
{/if}

{#if menuModal}
  <Modal title={menuModal.id ? 'Ubah menu' : 'Tambah menu'} onClose={() => (menuModal = null)} maxWidth="640px">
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
      <label class="cycle-field cycle-field-wide"><span>URL foto (mis. /menu/saltbread-butterplain.jpg)</span><input class="input" bind:value={menuModal.photo_url} /></label>
      <label class="cycle-field cycle-field-wide"><span><input type="checkbox" checked={menuModal.is_active} onchange={(event) => (menuModal.is_active = event.currentTarget.checked)} /> &nbsp;Menu aktif dijual</span></label>
    </div>
    <div class="modal-actions">
      <Button variant="secondary" onclick={() => (menuModal = null)}>Batal</Button>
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
      <label class="cycle-field cycle-field-wide"><span>Keahlian / catatan</span><input class="input" bind:value={maidModal.specialty} /></label>
    </div>
    <div class="modal-actions">
      <Button variant="secondary" onclick={() => (maidModal = null)}>Batal</Button>
      <Button disabled={busy} onclick={saveMaid}>{busy ? 'Menyimpan…' : 'Simpan maid'}</Button>
    </div>
  </Modal>
{/if}

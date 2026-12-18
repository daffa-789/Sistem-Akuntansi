<script>
  import Button from '../../lib/ui/Button.svelte'
  import Icon from '../../lib/Icon.svelte'
  import { money, dateText } from '../../lib/format.js'
  import { STATUS_META, ORDER_TYPE_LABEL, PAYMENT_LABEL, timeText } from '../../lib/revenue-meta.js'

  let { order, maidPicks, payPicks, availableMaids, busy, assignMaid, confirmMaid, completeService, payOrder, cancelOrder, openDetail, pickMaid, pickPayment, onReceipt } = $props()
  const meta = $derived(STATUS_META[order.status] || { label: order.status_label || order.status, tone: 'wait' })
</script>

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
      {#if order.cheki_addon}
        <li class="order-service-line">
          <span><Icon name="Sparkles" size={13} /> Tambahan Cheki · sesi foto polaroid</span>
          <b>{money(order.cheki_price || 0)}</b>
        </li>
      {/if}
    </ul>

    <div class="order-actions">
      {#if order.status === 'MENUNGGU' && order.private_service}
        <div class="inline-field">
          <select
            class="input"
            aria-label={`Pilih maid untuk ${order.order_no}`}
            value={maidPicks[order.id] ?? ''}
            onchange={(event) => pickMaid(order.id, event)}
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
      {:else if order.status === 'DITUGASKAN' || (order.status === 'MENUNGGU' && !order.private_service)}
        <div class="inline-field">
          <select
            class="input"
            aria-label={`Metode pembayaran ${order.order_no}`}
            value={payPicks[order.id] || order.payment_method}
            onchange={(event) => pickPayment(order.id, event)}
          >
            {#each Object.entries(PAYMENT_LABEL) as [value, label] (value)}
              <option value={value}>{label}</option>
            {/each}
          </select>
          <Button small disabled={busy} onclick={() => payOrder(order)}>
            <Icon name="Receipt" size={14} /> Bayar &amp; Cetak Kwitansi
          </Button>
        </div>
      {:else if order.status === 'DIBAYAR' && order.private_service && !order.service_ended_at}
        <Button small disabled={busy} onclick={() => confirmMaid(order)}>
          <Icon name="Check" size={14} /> Konfirmasi Maid Masuk
        </Button>
      {:else if order.status === 'DILAYANI'}
        <Button small disabled={busy} onclick={() => completeService(order)}>
          <Icon name="Check" size={14} /> Selesaikan Layanan
        </Button>
        <p class="order-hint">
          <Icon name="Info" size={12} /> Maid melapor ke kasir setelah layanan selesai; kasir menekan tombol ini agar meja privasi ter-uncheck, layanan selesai, dan maid kembali siap.
        </p>
      {/if}
      {#if order.invoice_no}
        <Button variant="secondary" small onclick={() => onReceipt(order)}>
          <Icon name="Printer" size={14} /> Cetak kwitansi
        </Button>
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
      {#if order.invoice_no}
        <p class="order-foot"><Icon name="CheckCircle2" size={13} /> Lunas · Faktur {order.invoice_no} · {order.payment_label}</p>
      {/if}
    {:else if order.status === 'SELESAI'}
      <p class="order-foot"><Icon name="CheckCircle2" size={13} /> Layanan selesai {timeText(order.service_ended_at)} · meja {order.table_name || '—'} sudah tersedia kembali</p>
      {#if order.invoice_no}
        <p class="order-foot"><Icon name="Receipt" size={13} /> Lunas · Faktur {order.invoice_no} · {order.payment_label}</p>
      {/if}
    {/if}
  </article>

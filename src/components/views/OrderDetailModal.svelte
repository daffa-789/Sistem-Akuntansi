<script>
  import Modal from '../../lib/ui/Modal.svelte'
  import Button from '../../lib/ui/Button.svelte'
  import Icon from '../../lib/Icon.svelte'
  import { money, dateText } from '../../lib/format.js'
  import { ORDER_TYPE_LABEL, PAYMENT_LABEL, STATUS_META, EVENT_LABEL, timeText } from '../../lib/revenue-meta.js'

  let { detail, onClose, onReceipt } = $props()
</script>

  <Modal title={`Detail ${detail.order_no}`} onClose={onClose} maxWidth="720px">
    {#snippet footer()}
      <Button variant="secondary" onclick={onClose}>Tutup</Button>
      {#if detail.invoice_no}
        <Button onclick={onReceipt}><Icon name="Printer" size={15} /> Cetak kwitansi</Button>
      {/if}
    {/snippet}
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

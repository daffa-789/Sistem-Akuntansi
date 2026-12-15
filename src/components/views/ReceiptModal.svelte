<script>
  import Modal from '../../lib/ui/Modal.svelte'
  import Button from '../../lib/ui/Button.svelte'
  import Icon from '../../lib/Icon.svelte'
  import { money, dateText } from '../../lib/format.js'
  import { ORDER_TYPE_LABEL, PAYMENT_LABEL, timeText } from '../../lib/revenue-meta.js'

  let { receipt, onClose } = $props()
</script>

  <Modal
    title={receipt.invoice_no ? `Kwitansi ${receipt.invoice_no}` : `Pesanan ${receipt.order_no}`}
    className="receipt-modal"
    onClose={onClose}
    maxWidth="480px"
  >
    {#snippet footer()}
      <Button variant="secondary" onclick={onClose}>Tutup</Button>
      <Button onclick={() => window.print()}><Icon name="Printer" size={15} /> Cetak</Button>
    {/snippet}
    <article class="receipt-paper">
      <header class="receipt-head">
        <div>
          <strong>Flaekis SIA</strong>
          <small>Flakies Kediri · Kasir &amp; Buku Besar</small>
        </div>
        <div class="receipt-title">
          <strong>{receipt.invoice_no ? 'KWITANSI' : 'PESANAN'}</strong>
          <span>{receipt.invoice_no || receipt.order_no}</span>
        </div>
      </header>

      <dl class="receipt-facts">
        {#if receipt.invoice_no}
          <div><dt>No. faktur</dt><dd>{receipt.invoice_no}</dd></div>
        {/if}
        <div>
          <dt>Tanggal</dt>
          <dd>{dateText(receipt.paid_at || receipt.order_date)}{receipt.paid_at ? ` · ${timeText(receipt.paid_at)}` : ''}</dd>
        </div>
        <div><dt>Jenis pesanan</dt><dd>{ORDER_TYPE_LABEL[receipt.order_type] || receipt.order_type || '—'}</dd></div>
        <div class="receipt-fact-wide"><dt>Metode bayar</dt><dd>{PAYMENT_LABEL[receipt.payment_method] || receipt.payment_label || receipt.payment_method || '—'}</dd></div>
        <div class="receipt-fact-wide"><dt>No. pesanan</dt><dd>{receipt.order_no}</dd></div>
      </dl>

      <table class="receipt-items">
        <thead>
          <tr>
            <th>Item</th>
            <th class="num">Qty</th>
            <th class="num">Harga</th>
            <th class="num">Jumlah</th>
          </tr>
        </thead>
        <tbody>
          {#each receipt.items || [] as item (item.id)}
            <tr>
              <td>{item.description}</td>
              <td class="num">{item.qty}</td>
              <td class="num">{money(item.unit_price)}</td>
              <td class="num">{money(item.line_total)}</td>
            </tr>
          {/each}
          {#if receipt.private_service}
            <tr class="receipt-service">
              <td colspan="3">
                <strong>{receipt.service_name || 'Layanan maid privat'}</strong>
                <small>{receipt.table_name || '—'}{receipt.maid_name ? ` · Maid ${receipt.maid_name}` : ''}</small>
              </td>
              <td class="num">{money(receipt.service_price)}</td>
            </tr>
          {/if}
          {#if receipt.cheki_addon}
            <tr class="receipt-service">
              <td colspan="3"><strong>Tambahan Cheki</strong><small>Sesi foto polaroid bersama maid</small></td>
              <td class="num">{money(receipt.cheki_price || 0)}</td>
            </tr>
          {/if}
        </tbody>
      </table>

      <div class="receipt-totals">
        <div><span>Subtotal menu</span><b>{money(receipt.subtotal_menu)}</b></div>
        {#if receipt.private_service}
          <div><span>Layanan maid privat</span><b>{money(receipt.service_price)}</b></div>
        {/if}
        {#if receipt.cheki_addon}
          <div><span>Tambahan Cheki</span><b>{money(receipt.cheki_price || 0)}</b></div>
        {/if}
        <div class="receipt-grand"><span>Total bayar</span><strong>{money(receipt.total)}</strong></div>
        <p class="receipt-tax">Sudah termasuk PPN.</p>
      </div>
    </article>
  </Modal>

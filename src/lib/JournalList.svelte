<script>
  // Daftar jurnal (dulu disalin di ketiga view) — deduplikasi hasil migrasi Svelte.
  import Icon from './Icon.svelte'
  import CycleEmpty from './CycleEmpty.svelte'
  import { money, dateText } from './format.js'

  let { entries, limit } = $props()
  const shown = $derived(limit ? entries.slice(0, limit) : entries)
</script>

<div class="cycle-journal-list">
  {#each shown as entry (entry.id || entry.voucher_no)}
    {@const lines = entry.lines || []}
    {@const debit = lines.reduce((sum, line) => sum + Number(line.debit || 0), 0)}
    <article class="cycle-journal-entry">
      <div class="cycle-journal-head">
        <div>
          <strong>{entry.description || 'Jurnal'}</strong>
          <small>{entry.voucher_no} <i>·</i> {dateText(entry.entry_date)}</small>
        </div>
        <b>{money(debit)}</b>
      </div>
      <div class="cycle-journal-lines">
        {#each lines as line, index}
          <div>
            <div class="cycle-journal-label">
              <em>{Number(line.debit || 0) > 0 ? 'Debit' : 'Kredit'}</em>
              <div>
                {line.account_name || line.account_code || '—'}
                {#if line.memo}<small>{line.memo}</small>{/if}
              </div>
            </div>
            <strong>{money(Number(line.debit || 0) || Number(line.credit || 0))}</strong>
          </div>
        {/each}
        {#if !lines.length}
          <div><span>Tidak ada rincian baris.</span><strong>—</strong></div>
        {/if}
      </div>
    </article>
  {:else}
    <CycleEmpty>Belum ada jurnal yang diposting.</CycleEmpty>
  {/each}
</div>

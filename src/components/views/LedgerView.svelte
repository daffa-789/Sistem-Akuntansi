<script>
  import { onMount, untrack } from 'svelte'
  import Button from '../../lib/ui/Button.svelte'
  import Icon from '../../lib/Icon.svelte'
  import { money, dateText, monthLabel, todayISO } from '../../lib/format.js'
  import { request } from '../../api.js'

  let { notify = () => {}, user, view = 'journal', onViewChange = () => {} } = $props()

  const LEDGER_STEPS = [
    ['journal', 'Jurnal Umum', 'BookOpen'],
    ['ledger', 'Buku Besar', 'FileText'],
    ['trial', 'Neraca Saldo', 'Calculator']
  ]
  const GROUP_LABEL = {
    ASSET: 'Aset',
    LIABILITY: 'Liabilitas',
    EQUITY: 'Ekuitas',
    REVENUE: 'Pendapatan',
    EXPENSE: 'Beban'
  }

  let accounts = $state([])
  let accountId = $state(null)
  let period = $state(todayISO().slice(0, 7))
  let journal = $state(null)
  let ledger = $state(null)
  let trial = $state(null)
  let loading = $state(true)
  let ready = $state(false)
  let busy = $state(false)
  let error = $state('')

  const periodQuery = $derived(period ? `period=${encodeURIComponent(period)}` : '')
  const selectedAccount = $derived(accounts.find((account) => account.id === accountId) || null)

  onMount(async () => {
    await loadAccounts()
    ready = true
    await refresh(view, period, accountId)
  })

  $effect(() => {
    const currentView = view
    const currentPeriod = period
    const currentAccount = accountId
    if (!ready) return
    untrack(() => {
      refresh(currentView, currentPeriod, currentAccount)
    })
  })

  async function loadAccounts() {
    try {
      const res = await request('/api/accounts')
      accounts = res.accounts || []
      if (!accountId && accounts.length) {
        accountId = (accounts.find((account) => account.code === '1120') || accounts[0]).id
      }
    } catch (err) {
      error = err?.message || 'Gagal memuat bagan akun.'
    }
  }

  async function refresh(currentView = view, currentPeriod = period, currentAccount = accountId) {
    busy = true
    try {
      if (currentView === 'journal') {
        const q = currentPeriod ? `?period=${encodeURIComponent(currentPeriod)}` : ''
        journal = await request(`/api/reports/general-journal${q}`)
      } else if (currentView === 'ledger') {
        if (!currentAccount) {
          ledger = null
        } else {
          const params = [`account_id=${currentAccount}`]
          if (currentPeriod) params.push(`period=${encodeURIComponent(currentPeriod)}`)
          ledger = await request(`/api/reports/general-ledger?${params.join('&')}`)
        }
      } else {
        const q = currentPeriod ? `?period=${encodeURIComponent(currentPeriod)}` : ''
        trial = await request(`/api/reports/trial-balance${q}`)
      }
      error = ''
    } catch (err) {
      error = err?.message || 'Gagal memuat laporan.'
    } finally {
      busy = false
      loading = false
    }
  }

  function setPeriod(value) {
    period = value
  }

  function setAccount(value) {
    accountId = Number(value) || null
  }

  function sideText(side) {
    return side === 'DEBIT' ? 'Debit' : side === 'KREDIT' ? 'Kredit' : '—'
  }

  function periodCaption() {
    return period ? `Periode ${monthLabel(period)}` : 'Seluruh periode'
  }

  function groupLabel(group) {
    return GROUP_LABEL[group] || group || '—'
  }
</script>

<div class="cycle-page">
  <header class="cycle-intro">
    <div class="cycle-intro-copy">
      <div class="cycle-kicker"><span>BUKU BESAR</span><i></i>Flakies Kediri · {user?.name || 'Akuntansi'}</div>
      <h1 class="page-title">
        {view === 'journal' ? 'Jurnal Umum' : view === 'ledger' ? 'Buku Besar' : 'Neraca Saldo'}
      </h1>
      <p class="page-copy">
        {#if view === 'journal'}
          Semua jurnal yang diposting otomatis dari pembayaran pesanan kasir. Setiap transaksi seimbang:
          debit kas, kredit pendapatan menu dan/atau layanan maid privat.
        {:else if view === 'ledger'}
          Mutasi per akun beserta saldo berjalan. Saldo awal dihitung dari jurnal sebelum periode yang dipilih,
          lalu setiap baris jurnal dipindahbukukan berurutan.
        {:else}
          Daftar saldo akhir seluruh akun per akhir periode. Total kolom debit harus sama dengan total kolom
          kredit — bukti bahwa jurnal umum dan buku besar konsisten.
        {/if}
      </p>
    </div>
    <div class="cycle-actions">
      <Button variant="secondary" small disabled={busy} onclick={() => refresh()}>
        <Icon name="RefreshCw" size={14} /> {busy ? 'Memuat…' : 'Muat ulang'}
      </Button>
    </div>
  </header>

  <nav class="ledger-steps" aria-label="Tahap pelaporan">
    {#each LEDGER_STEPS as [key, label, icon], index (key)}
      <button
        type="button"
        class={`ledger-step ${view === key ? 'active' : ''}`}
        onclick={() => onViewChange(key)}
      >
        <b>{index + 1}</b>
        <Icon name={icon} size={15} />
        <span>{label}</span>
      </button>
      {#if index < LEDGER_STEPS.length - 1}<i aria-hidden="true"></i>{/if}
    {/each}
  </nav>

  <div class="panel filter-panel ledger-toolbar">
    <div class="filter-row">
      <label class="cycle-field">
        <span>Periode laporan</span>
        <input class="input" type="month" value={period} onchange={(event) => setPeriod(event.currentTarget.value)} />
      </label>
      {#if view === 'ledger'}
        <label class="cycle-field ledger-account-select">
          <span>Akun buku besar</span>
          <select class="input" value={accountId ?? ''} onchange={(event) => setAccount(event.currentTarget.value)}>
            {#each accounts as account (account.id)}
              <option value={account.id}>{account.code} — {account.name}</option>
            {/each}
          </select>
        </label>
      {/if}
      <Button variant="secondary" small onclick={() => setPeriod('')} disabled={!period}>Semua periode</Button>
      <Button variant="secondary" small onclick={() => setPeriod(todayISO().slice(0, 7))}>Bulan ini</Button>
      <span class="ledger-caption">{periodCaption()}</span>
    </div>
  </div>

  {#if error}
    <div class="error-box" role="alert">{error}</div>
  {/if}

  {#if loading}
    <div class="loading" role="status"><div><div class="spinner"></div><div>Memuat laporan…</div></div></div>
  {:else if view === 'journal'}
    {#if journal}
      <div class="cycle-metrics">
        <article class="cycle-metric is-green">
          <div class="cycle-metric-top"><span>Total debit</span><span class="cycle-metric-icon"><Icon name="BookOpen" size={16} /></span></div>
          <strong>{money(journal.totals.debit)}</strong>
          <small>{periodCaption()}</small>
        </article>
        <article class="cycle-metric is-blue">
          <div class="cycle-metric-top"><span>Total kredit</span><span class="cycle-metric-icon"><Icon name="BookOpen" size={16} /></span></div>
          <strong>{money(journal.totals.credit)}</strong>
          <small>{periodCaption()}</small>
        </article>
        <article class="cycle-metric is-purple">
          <div class="cycle-metric-top"><span>Jumlah jurnal</span><span class="cycle-metric-icon"><Icon name="Receipt" size={16} /></span></div>
          <strong>{journal.journals.length}</strong>
          <small>Jurnal berstatus POSTED</small>
        </article>
        <article class={`cycle-metric ${journal.totals.balanced ? 'is-green' : 'is-red'}`}>
          <div class="cycle-metric-top"><span>Keseimbangan</span><span class="cycle-metric-icon"><Icon name="Calculator" size={16} /></span></div>
          <strong>{journal.totals.balanced ? 'Seimbang' : 'Tidak seimbang'}</strong>
          <small>Debit = kredit</small>
        </article>
      </div>

      {#if journal.journals.length === 0}
        <div class="panel empty-card">
          <Icon name="BookOpen" size={28} />
          <p>Belum ada jurnal pada {period ? periodCaption().toLowerCase() : 'periode ini'}.</p>
          <small>Selesaikan pembayaran pesanan di halaman Kasir; jurnal pendapatan akan muncul otomatis di sini.</small>
        </div>
      {:else}
        <section class="panel panel-tight">
          <div class="table-wrap">
            <table class="ledger-table journal-table">
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Voucher &amp; keterangan</th>
                  <th>Akun</th>
                  <th class="num">Debit</th>
                  <th class="num">Kredit</th>
                </tr>
              </thead>
              {#each journal.journals as entry (entry.id)}
                <tbody class="journal-group">
                  {#each entry.lines as line, index (line.id || `${entry.id}-${index}`)}
                    <tr>
                      {#if index === 0}
                        <td rowspan={entry.lines.length} class="j-date">
                          <strong>{dateText(entry.entry_date)}</strong>
                          <small>{entry.voucher_no}</small>
                        </td>
                        <td rowspan={entry.lines.length} class="j-desc">
                          <strong>{entry.description}</strong>
                          <small>Sumber: {entry.source} · {entry.status}</small>
                        </td>
                      {/if}
                      <td class="j-account">
                        <span class="acc-code">{line.account_code}</span>
                        <strong>{line.account_name}</strong>
                        {#if line.memo}<small>{line.memo}</small>{/if}
                      </td>
                      <td class="num t-debit">{Number(line.debit) > 0 ? money(line.debit) : '—'}</td>
                      <td class="num t-credit">{Number(line.credit) > 0 ? money(line.credit) : '—'}</td>
                    </tr>
                  {/each}
                </tbody>
              {/each}
              <tfoot>
                <tr>
                  <td colspan="3">Total {period ? periodCaption().toLowerCase() : 'seluruh periode'}</td>
                  <td class="num"><strong>{money(journal.totals.debit)}</strong></td>
                  <td class="num"><strong>{money(journal.totals.credit)}</strong></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      {/if}
    {/if}

  {:else if view === 'ledger'}
    {#if ledger}
      <div class="ledger-account-head panel">
        <div>
          <span class="acc-code">{ledger.account.code}</span>
          <h2>{ledger.account.name}</h2>
          <p>{groupLabel(ledger.account.account_group)} · saldo normal {sideText(ledger.account.normal_balance)}</p>
        </div>
        <div class="ledger-account-stats">
          <div><span>Saldo awal</span><strong>{money(Math.abs(ledger.opening_balance))} <small>{sideText(ledger.opening_side)}</small></strong></div>
          <div><span>Mutasi debit</span><strong>{money(ledger.debit_total)}</strong></div>
          <div><span>Mutasi kredit</span><strong>{money(ledger.credit_total)}</strong></div>
          <div class="is-highlight"><span>Saldo akhir</span><strong>{money(Math.abs(ledger.closing_balance))} <small>{sideText(ledger.closing_side)}</small></strong></div>
        </div>
      </div>

      <section class="panel panel-tight">
        <div class="table-wrap">
          <table class="ledger-table">
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Voucher</th>
                <th>Keterangan</th>
                <th class="num">Debit</th>
                <th class="num">Kredit</th>
                <th class="num">Saldo</th>
              </tr>
            </thead>
            <tbody>
              <tr class="row-opening">
                <td colspan="5">Saldo awal {period ? `sebelum ${monthLabel(period)}` : ''}</td>
                <td class="num">{money(Math.abs(ledger.opening_balance))} <small>{sideText(ledger.opening_side)}</small></td>
              </tr>
              {#each ledger.lines as line (line.entry_id + '-' + line.debit + '-' + line.credit + '-' + line.voucher_no)}
                <tr>
                  <td>{dateText(line.entry_date)}</td>
                  <td><span class="acc-code">{line.voucher_no}</span></td>
                  <td>
                    <strong>{line.description}</strong>
                    {#if line.memo}<small>{line.memo}</small>{/if}
                  </td>
                  <td class="num t-debit">{line.debit > 0 ? money(line.debit) : '—'}</td>
                  <td class="num t-credit">{line.credit > 0 ? money(line.credit) : '—'}</td>
                  <td class="num">
                    {money(Math.abs(line.balance))} <small>{line.balance > 0 ? 'D' : line.balance < 0 ? 'K' : '—'}</small>
                  </td>
                </tr>
              {:else}
                <tr><td colspan="6" class="cycle-empty">Tidak ada mutasi pada periode ini.</td></tr>
              {/each}
            </tbody>
            <tfoot>
              <tr>
                <td colspan="3">Mutasi periode &amp; saldo akhir</td>
                <td class="num"><strong>{money(ledger.debit_total)}</strong></td>
                <td class="num"><strong>{money(ledger.credit_total)}</strong></td>
                <td class="num"><strong>{money(Math.abs(ledger.closing_balance))} <small>{sideText(ledger.closing_side)}</small></strong></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
      <p class="ledger-footnote">
        <Icon name="Info" size={14} /> D = saldo debit, K = saldo kredit. Saldo berjalan = saldo awal + debit − kredit.
      </p>
    {:else}
      <div class="panel empty-card"><Icon name="FileText" size={28} /><p>Pilih akun buku besar terlebih dahulu.</p></div>
    {/if}

  {:else}
    {#if trial}
      <div class={`verdict boxed ${trial.balanced ? '' : 'is-off'}`}>
        <Icon name={trial.balanced ? 'CheckCircle2' : 'AlertTriangle'} size={16} />
        {#if trial.balanced}
          Seimbang — total saldo debit {money(trial.totals.debit_balance)} = total saldo kredit {money(trial.totals.credit_balance)}
        {:else}
          Tidak seimbang — selisih {money(Math.abs(trial.totals.debit_balance - trial.totals.credit_balance))}
        {/if}
        <span class="verdict-note">· {period ? `per ${dateText(trial.as_of)}` : 'seluruh transaksi'}</span>
      </div>

      <section class="panel panel-tight">
        <div class="table-wrap">
          <table class="ledger-table trial-table">
            <thead>
              <tr>
                <th>Kode</th>
                <th>Nama akun</th>
                <th class="num">Debit</th>
                <th class="num">Kredit</th>
              </tr>
            </thead>
            <tbody>
              {#each trial.rows as row (row.account_id)}
                <tr>
                  <td><span class="acc-code">{row.code}</span></td>
                  <td>
                    <strong>{row.name}</strong>
                    <small>{groupLabel(row.account_group)} · saldo normal {sideText(row.normal_balance)}</small>
                  </td>
                  <td class="num t-debit">{row.debit_balance > 0 ? money(row.debit_balance) : '—'}</td>
                  <td class="num t-credit">{row.credit_balance > 0 ? money(row.credit_balance) : '—'}</td>
                </tr>
              {/each}
            </tbody>
            <tfoot>
              <tr>
                <td colspan="2">Total saldo</td>
                <td class="num"><strong>{money(trial.totals.debit_balance)}</strong></td>
                <td class="num"><strong>{money(trial.totals.credit_balance)}</strong></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
      <p class="ledger-footnote">
        <Icon name="Info" size={14} /> Saldo akhir dihitung kumulatif dari seluruh jurnal POSTED sampai akhir periode.
        Kolom debit/kredit di atas adalah saldo akun, bukan total mutasi.
      </p>
    {/if}
  {/if}
</div>

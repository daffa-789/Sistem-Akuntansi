<script>
  import Icon from '../lib/Icon.svelte'
  import Button from '../lib/ui/Button.svelte'
  import { request } from '../api.js'

  // Dua peran yang ditampilkan: kasir untuk siklus pendapatan, administrator
  // untuk penggajian dan laporan. Peran lain tetap ada di server untuk uji
  // pemisahan tugas, tetapi tidak ditampilkan sebagai tombol.
  const DEMO_ACCOUNTS = [
    ['Kasir', 'kasir@flaekis.local', 'KASIR'],
    ['Administrator', 'admin@flaekis.local', 'ADMIN']
  ]
  const DEMO_PASSWORD = 'flaekis2026'

  let { onLogin } = $props()

  let email = $state('admin@flaekis.local')
  let password = $state('')
  let error = $state('')
  let busy = $state(false)

  async function submit(event) {
    event.preventDefault()
    busy = true
    error = ''
    try {
      const payload = await request('/api/auth/login', {
        method: 'POST',
        body: { email, password }
      })
      onLogin(payload.user)
    } catch (err) {
      error = err.message || 'Login gagal.'
    } finally {
      busy = false
    }
  }

  function choose(accountEmail) {
    email = accountEmail
    password = DEMO_PASSWORD
    error = ''
  }
</script>

<div class="login-page">
  <form class="login-card" onsubmit={submit}>
    <div class="login-brand">
      <span class="login-avatar-ring"><img src="/flakies-avatar.jpg" alt="Logo Flakies" /></span>
      <div>
        <strong>Flaekis SIA</strong>
        <small>Flakies Kediri · Kasir &amp; Buku Besar</small>
      </div>
    </div>
    <h1>Masuk ke Flaekis SIA</h1>
    <p class="login-intro">
      Catat pesanan di kasir, pilih layanan maid privat dan meja privasi, lalu lihat jurnal umum,
      buku besar, dan neraca saldo yang terbentuk otomatis.
    </p>

    <label class="cycle-field">
      <span>Email</span>
      <input
        class="input"
        type="email"
        autocomplete="username"
        required
        bind:value={email}
      />
    </label>
    <label class="cycle-field">
      <span>Kata sandi</span>
      <input
        class="input"
        type="password"
        autocomplete="current-password"
        required
        bind:value={password}
      />
    </label>

    {#if error}
      <p class="login-error" role="alert">{error}</p>
    {/if}
    <Button type="submit" disabled={busy}>
      <Icon name="LockKeyhole" size={15} /> {busy ? 'Memeriksa…' : 'Masuk'}
    </Button>

    <div class="login-demo">
      <p><Icon name="ShieldCheck" size={14} /> Akun demo — kata sandi <code>{DEMO_PASSWORD}</code></p>
      <div class="login-demo-list">
        {#each DEMO_ACCOUNTS as [label, accountEmail, role] (accountEmail)}
          <button
            type="button"
            class={email === accountEmail ? 'active' : ''}
            onclick={() => choose(accountEmail)}
            title={`Masuk sebagai ${label}`}
          >
            <Icon name="Users" size={13} /> <span>{label}</span><small>{role}</small>
          </button>
        {/each}
      </div>
    </div>
  </form>
</div>

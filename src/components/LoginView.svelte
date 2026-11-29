<script>
  import Icon from '../lib/Icon.svelte'
  import Button from '../lib/ui/Button.svelte'
  import { request } from '../api.js'

  // Sama dengan DEMO_USERS di server/auth.ts. Sandi demo dipakai bersama agar
  // pengguna bisa mencoba setiap peran dalam pemisahan tugas BAB V.pptx
  // (SDM/penggajian, penjualan, gudang, penagihan, kas, dan pengadaan).
  const DEMO_ACCOUNTS = [
    ['Administrator', 'admin@finova.local', 'ADMIN'],
    ['Bagian SDM', 'sdm@finova.local', 'SDM'],
    ['Bagian Penggajian', 'penggajian@finova.local', 'PENGGAJIAN'],
    ['Bagian Akuntansi', 'akuntansi@finova.local', 'AKUNTANSI'],
    ['Bagian Keuangan', 'keuangan@finova.local', 'KEUANGAN'],
    ['Manajer SDM', 'manajer-sdm@finova.local', 'SDM_MANAGER'],
    ['Bagian Penjualan', 'penjualan@finova.local', 'PENJUALAN'],
    ['Bagian Gudang', 'gudang@finova.local', 'GUDANG'],
    ['Bagian Pembelian', 'pembelian@finova.local', 'PEMBELIAN']
  ]
  const DEMO_PASSWORD = 'finova2026'

  let { onLogin } = $props()

  let email = $state('admin@finova.local')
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
    <div class="login-brand"><strong>Finova</strong></div>
    <h1>Masuk ke Finova</h1>
    <p class="login-intro">
      Setiap peran memiliki kewenangan berbeda sesuai pengendalian internal masing-masing modul.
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

<script>
  import { onMount } from 'svelte'
  import LoginView from './components/LoginView.svelte'
  import Workspace from './lib/Workspace.svelte'
  import PageLoading from './lib/ui/PageLoading.svelte'
  import { request } from './api.js'

  let user = $state(null)
  let checking = $state(true)

  onMount(() => {
    let alive = true
    request('/api/auth/me')
      .then((payload) => { if (alive) user = payload.user || null })
      .catch(() => { if (alive) user = null })
      .finally(() => { if (alive) checking = false })
    return () => { alive = false }
  })

  async function logout() {
    try {
      await request('/api/auth/logout', { method: 'POST' })
    } catch {
      /* sesi lokal tetap dibersihkan pada sisi klien */
    }
    user = null
  }
</script>

{#if checking}
  <PageLoading message="Memeriksa sesi pengguna…" />
{:else if !user}
  <LoginView onLogin={(nextUser) => { user = nextUser }} />
{:else}
  <Workspace {user} onLogout={logout} />
{/if}

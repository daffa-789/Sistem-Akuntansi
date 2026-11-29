<script>
  import { onDestroy, onMount } from 'svelte'
  import AppShell from '../components/layout/AppShell.svelte'
  import PayrollCycleView from '../components/views/PayrollCycleView.svelte'
  import RevenueCycleView from '../components/views/RevenueCycleView.svelte'
  import ExpenditureCycleView from '../components/views/ExpenditureCycleView.svelte'
  import PageLoading from './ui/PageLoading.svelte'
  import ErrorNotice from './ui/ErrorNotice.svelte'
  import { request } from '../api.js'

  let { user, onLogout } = $props()

  let toast = $state(null)
  let page = $state('payroll')
  // Tab aktif disimpan per modul: sidebar dan tab dalam halaman tetap sinkron.
  let viewsByPage = $state({
    payroll: 'summary',
    revenue: 'summary',
    expenditure: 'summary'
  })
  let companyState = $state({ loading: true, data: null, error: '' })
  let toastTimer

  onMount(async () => {
    try {
      companyState.data = await request('/company')
    } catch (error) {
      companyState.error = error?.message || 'Gagal memuat data perusahaan.'
    } finally {
      companyState.loading = false
    }
  })

  onDestroy(() => {
    if (toastTimer) window.clearTimeout(toastTimer)
  })

  function notify(message, isError = false) {
    toast = { message, error: isError }
    if (toastTimer) window.clearTimeout(toastTimer)
    toastTimer = window.setTimeout(() => { toast = null }, 4000)
  }

  function navigate(nextPage, nextView) {
    page = nextPage
    if (nextView) {
      viewsByPage = { ...viewsByPage, [nextPage]: nextView }
    }
  }

  const activeView = $derived(viewsByPage[page] || 'summary')
</script>

<AppShell {user} {onLogout} {page} view={activeView} onNavigate={navigate}>
  {#if companyState.loading}
    <PageLoading message="Menyiapkan data akuntansi…" />
  {:else if companyState.error}
    <ErrorNotice error={companyState.error} />
  {:else if page === 'revenue'}
    <RevenueCycleView {notify} {user} view={activeView} onViewChange={(nextView) => navigate(page, nextView)} />
  {:else if page === 'expenditure'}
    <ExpenditureCycleView {notify} {user} view={activeView} onViewChange={(nextView) => navigate(page, nextView)} />
  {:else}
    <PayrollCycleView {notify} {user} view={activeView} onViewChange={(nextView) => navigate(page, nextView)} />
  {/if}

  {#if toast}
    <div
      class={`toast ${toast.error ? 'error' : ''}`}
      role="status"
      aria-live="polite"
    >
      {toast.message}
    </div>
  {/if}
</AppShell>

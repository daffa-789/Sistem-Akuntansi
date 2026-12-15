<script>
  import Icon from '../../lib/Icon.svelte'
  import { MODULES, NAV_MODULES } from '../../lib/views.js'

  let {
    user,
    onLogout,
    page = 'revenue',
    view = 'kasir',
    onNavigate = () => {},
    children
  } = $props()

  // Semua modul terbuka sebagai dropdown; sub-menu berasal dari views.js.
  let expanded = $state({ revenue: true, payroll: true, ledger: true })
  // Di layar sempit sidebar menjadi laci; sidebar tetap satu-satunya navigasi.
  let navOpen = $state(false)

  function toggleModule(moduleKey) {
    if (page !== moduleKey) {
      onNavigate(moduleKey, MODULES[moduleKey].views[0][0])
      expanded = { ...expanded, [moduleKey]: true }
      return
    }
    expanded = { ...expanded, [moduleKey]: !expanded[moduleKey] }
  }

  function go(moduleKey, viewKey) {
    onNavigate(moduleKey, viewKey)
    navOpen = false
  }
</script>

<div class="app-shell">
  <aside id="app-sidebar" class="sidebar" class:is-open={navOpen} aria-label="Menu Aplikasi">
    <div class="brand">
      <span class="brand-avatar"><img src="/flakies-avatar.jpg" alt="Logo Flakies" /></span>
      <span class="brand-copy">
        <strong>Flaekis SIA</strong>
        <small>Flakies Kediri</small>
      </span>
    </div>
    <div class="sidebar-nav">
      {#each NAV_MODULES as moduleKey (moduleKey)}
        {@const module = MODULES[moduleKey]}
        {@const isOpen = Boolean(expanded[moduleKey])}
        <div class="nav-list">
          <button
            type="button"
            class={`nav-item nav-module ${page === moduleKey ? 'active' : ''}`}
            aria-current={page === moduleKey ? 'page' : undefined}
            aria-expanded={isOpen}
            onclick={() => toggleModule(moduleKey)}
          >
            <Icon name={module.icon} aria-hidden="true" />
            <span>{module.title}</span>
            <Icon
              name="ChevronDown"
              size={14}
              aria-hidden="true"
              class={`nav-chevron ${isOpen ? 'is-open' : ''}`}
            />
          </button>
          {#if isOpen}
            <div class="nav-sub">
              {#each module.views as [viewKey, label, viewIcon] (viewKey)}
                <button
                  type="button"
                  class={`nav-sub-item ${page === moduleKey && view === viewKey ? 'active' : ''}`}
                  onclick={() => go(moduleKey, viewKey)}
                >
                  {#if viewIcon}
                    <Icon name={viewIcon} size={13} aria-hidden="true" />
                  {/if}
                  <span>{label}</span>
                </button>
              {/each}
            </div>
          {/if}
        </div>
      {/each}
      <p class="sidebar-note">Kasir · Layanan Maid Privat · Penggajian · Jurnal Umum · Buku Besar · Neraca Saldo</p>
    </div>
    {#if user}
      <div class="user-panel">
        <span class="user-panel-name">{user.name}</span>
        <span class="user-panel-role">{user.role}</span>
        <button type="button" class="user-logout" onclick={onLogout} title="Keluar">
          <Icon name="LogOut" size={14} aria-hidden="true" /> Keluar
        </button>
      </div>
    {/if}
  </aside>

  {#if navOpen}
    <button type="button" class="nav-scrim" aria-label="Tutup menu" onclick={() => (navOpen = false)}></button>
  {/if}

  <main class="main">
    <div class="mobile-bar">
      <button
        type="button"
        class="mobile-menu"
        aria-expanded={navOpen}
        aria-controls="app-sidebar"
        onclick={() => (navOpen = !navOpen)}
      >
        <Icon name="Menu" size={16} aria-hidden="true" />
        <span>Menu</span>
      </button>
      <span class="mobile-title">{MODULES[page]?.title}</span>
    </div>
    <div class="content">{@render children?.()}</div>
  </main>
</div>

<script>
  import Icon from '../../lib/Icon.svelte'
  import { MODULES, NAV_MODULES } from '../../lib/views.js'

  let {
    user,
    onLogout,
    page = 'payroll',
    view = 'summary',
    onNavigate = () => {},
    children
  } = $props()

  // Tombol induk sidebar yang bisa dibuka (dropdown) menampilkan
  // bagian-bagian siklusnya langsung dari BAB V.pptx.
  let expanded = $state({ payroll: true })

  function toggleModule(moduleKey) {
    if (page !== moduleKey) {
      onNavigate(moduleKey, 'summary')
      expanded = { ...expanded, [moduleKey]: true }
      return
    }
    expanded = { ...expanded, [moduleKey]: !expanded[moduleKey] }
  }
</script>

<div class="app-shell">
  <aside class="sidebar" aria-label="Menu Aplikasi">
    <div class="brand">
      <span class="brand-copy"><strong>Finova</strong></span>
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
                  onclick={() => onNavigate(moduleKey, viewKey)}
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

  <main class="main">
    <div class="content">{@render children?.()}</div>
  </main>
</div>

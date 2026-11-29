<script module>
  // Stack modul bersama: hanya modul paling atas yang menangkap Escape.
  const openStack = []
  let counter = 0

  const FOCUSABLE = 'a[href],button:not([disabled]),input:not([type=hidden]),select:not([disabled]),textarea,[tabindex]:not([tabindex="-1"])'
</script>

<script>
  import Icon from '../Icon.svelte'

  let {
    title,
    onClose,
    footer,
    maxWidth = '880px',
    className = '',
    dirty = false,
    closeMessage = 'Buang perubahan yang belum disimpan?',
    children
  } = $props()

  const id = ++counter
  const titleId = `modal-title-${id}`
  let dialog = $state(null)

  const attemptClose = () => {
    if (dirty && !window.confirm(closeMessage)) return
    onClose?.()
  }

  const visibleFocusables = () =>
    dialog
      ? Array.from(dialog.querySelectorAll(FOCUSABLE)).filter((el) => el.offsetParent !== null)
      : []

  function handleKeyDown(event) {
    if (openStack[openStack.length - 1] !== id) return
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopImmediatePropagation()
      attemptClose()
      return
    }
    if (event.key !== 'Tab') return
    const items = visibleFocusables()
    if (!items.length) return
    const first = items[0]
    const last = items[items.length - 1]
    const active = document.activeElement
    if (event.shiftKey && (active === first || !dialog?.contains(active))) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && active === last) {
      event.preventDefault()
      first.focus()
    }
  }

  $effect(() => {
    openStack.push(id)
    const previouslyFocused = document.activeElement
    const focusables = visibleFocusables()
    ;(focusables.find((el) => el.hasAttribute('data-autofocus')) || focusables[0] || dialog)?.focus()
    return () => {
      const index = openStack.indexOf(id)
      if (index >= 0) openStack.splice(index, 1)
      previouslyFocused?.focus?.()
    }
  })
</script>

<svelte:window onkeydowncapture={handleKeyDown} />

<div
  class="modal-backdrop"
  role="dialog"
  tabindex="-1"
  aria-modal="true"
  aria-labelledby={titleId}
  onmousedown={(event) => {
    if (event.target === event.currentTarget) attemptClose()
  }}
>
  <div
    class={`modal ${className}`.trim()}
    style={`max-width: ${maxWidth}`}
    role="presentation"
    tabindex="-1"
    bind:this={dialog}
    onmousedown={(event) => event.stopPropagation()}
  >
    <div class="modal-head">
      <h2 id={titleId}>{title}</h2>
      <button
        type="button"
        class="icon-button"
        onclick={attemptClose}
        aria-label="Tutup jendela"
        title="Tutup (Esc)"
      >
        <Icon name="X" size={18} />
      </button>
    </div>
    <div class="modal-body">{@render children?.()}</div>
    {#if footer}
      <div class="modal-foot">{@render footer()}</div>
    {/if}
  </div>
</div>

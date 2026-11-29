<script>
  import Icon from './Icon.svelte'

  let { value, items, onChange, label = 'Bagian siklus' } = $props()
</script>

<div class="cycle-tabs" role="tablist" aria-label={label}>
  {#each items as [key, title, icon] (key)}
    <button
      type="button"
      role="tab"
      aria-selected={value === key}
      class={value === key ? 'is-active' : ''}
      onclick={() => onChange(key)}
    >
      {#if icon}
        <Icon name={icon} size={15} aria-hidden="true" />
      {/if}
      <span>{title}</span>
    </button>
  {/each}
</div>

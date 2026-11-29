<script>
  import Icon from './Icon.svelte'
  import { money, numberId } from './format.js'

  let { label, value, note, icon, tone = '', format = 'currency' } = $props()
</script>

<article class={'cycle-metric ' + tone}>
  <div class="cycle-metric-top">
    <span>{label}</span>
    {#if icon}
      <span class="cycle-metric-icon"><Icon name={icon} size={17} aria-hidden="true" /></span>
    {/if}
  </div>
  <strong>{typeof value === 'number' ? (format === 'number' ? numberId(value) : money(value)) : value}</strong>
  <small>{note}</small>
</article>

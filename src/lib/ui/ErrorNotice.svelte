<script>
  import Icon from '../Icon.svelte'
  let { error } = $props()
</script>

{#if error}
  <div class="error-box" role="alert" aria-live="assertive">
    <Icon name="AlertTriangle" size={16} style="vertical-align: middle; margin-right: 6px;" aria-hidden="true" />
    <span>{error}</span>
  </div>
{/if}

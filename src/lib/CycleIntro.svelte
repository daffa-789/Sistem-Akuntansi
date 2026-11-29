<script>
  let {
    number,
    title,
    description,
    actions,
    companyName = 'PT Arunika Persenjataan (Fiktif)'
  } = $props()
</script>

<header class="cycle-intro">
  <div class="cycle-intro-copy">
    <div class="cycle-kicker"><span>SIKLUS {number}</span><i />{companyName}</div>
    <h1 class="page-title">{title}</h1>
    <p class="page-copy">{description}</p>
  </div>
  {#if actions}
    <div class="cycle-actions">{@render actions()}</div>
  {/if}
</header>

<script>
  let { message = 'Memuat data…' } = $props()
</script>

<div class="loading" role="status" aria-live="polite">
  <div>
    <div class="spinner" aria-hidden="true"></div>
    <div>{message}</div>
  </div>
</div>

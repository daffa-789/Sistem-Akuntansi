<script>
  let { status, label } = $props()
  const labels = {
    paid: 'Lunas',
    partial: 'Sebagian',
    open: 'Belum dibayar',
    overdue: 'Terlambat',
    hold: 'Menunggu proses',
    planned: 'Direncanakan',
    progress: 'Dalam proses',
    complete: 'Selesai'
  }
</script>

<span class={'cycle-status cycle-status-' + status}>{label || labels[status] || status}</span>

<script>
  import { ICONS } from './icons.js'

  // Pengganti komponen ikon lucide-react: merender data path yang di-vendor.
  let { name, size = 16, ...rest } = $props()

  function clean(attrs) {
    const { key, ...rest2 } = attrs
    return rest2
  }
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  {...rest}
>
  {#each ICONS[name] ?? [] as [tag, attrs]}
    <svelte:element this={tag} {...clean(attrs)} />
  {/each}
</svg>

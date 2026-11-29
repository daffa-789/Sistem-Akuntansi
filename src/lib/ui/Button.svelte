<script>
  let { variant = 'primary', small = false, type = 'button', disabled = false, class: cls = '', children, ...rest } = $props()
</script>

<button
  {type}
  {disabled}
  class={`button ${variant} ${small ? 'small' : ''} ${cls}`.trim()}
  {...rest}
>
  {@render children?.()}
</button>

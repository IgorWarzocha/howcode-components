/** A same-control dwell, never a spatial subtarget, arms grouping. */
export function createGroupHover(eligible: (tab: HTMLElement) => boolean) {
  let target: HTMLElement | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  let armed = false
  const hint = document.createElement('div')
  hint.className = 'workspace-group-preview'
  hint.textContent = 'Release to group'
  hint.setAttribute('role', 'status')
  const clear = () => {
    if (timer !== null) clearTimeout(timer)
    timer = null
    target?.removeAttribute('data-group-preview')
    target = null
    armed = false
    hint.remove()
  }
  return {
    update(tab: HTMLElement | undefined) {
      const next = tab && eligible(tab) ? tab : null
      if (next === target) return
      clear()
      if (!next) return
      target = next
      timer = setTimeout(() => {
        timer = null
        if (!target?.isConnected) return clear()
        armed = true
        target.setAttribute('data-group-preview', '')
        const bounds = target.getBoundingClientRect()
        hint.style.left = `${Math.max(0, Math.min(window.innerWidth - 150, bounds.left))}px`
        hint.style.top = `${bounds.bottom + 4}px`
        document.body.append(hint)
      }, 500)
    },
    target: () => (armed ? target?.dataset.workspaceTab : undefined),
    clear,
  }
}

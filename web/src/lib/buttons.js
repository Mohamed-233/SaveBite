// Pointer-aware buttons: the hover fill grows from the point where the pointer
// entered and shrinks back toward where it left; primary buttons lean a little
// toward the pointer. One delegated listener serves every button on the site.
const SEL = '.btn, .btn-dark, .btn-coral, .btn-light, .btn-ghost'
const MAGNETIC = '.btn-coral, .btn-dark'

function place(el, e) {
  const r = el.getBoundingClientRect()
  el.style.setProperty('--x', e.clientX - r.left + 'px')
  el.style.setProperty('--y', e.clientY - r.top + 'px')
  el.style.setProperty('--d', Math.ceil(Math.hypot(r.width, r.height) * 2.1) + 'px')
}

export function installButtons() {
  const fine = matchMedia('(pointer: fine)')
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  document.addEventListener('pointerover', (e) => {
    const el = e.target.closest?.(SEL)
    if (el && !el.contains(e.relatedTarget)) place(el, e)
  })
  document.addEventListener('pointerout', (e) => {
    const el = e.target.closest?.(SEL)
    if (!el || el.contains(e.relatedTarget)) return
    place(el, e)
    if (el.matches(MAGNETIC)) el.style.translate = ''
  })
  document.addEventListener('pointermove', (e) => {
    if (!fine.matches || still.matches) return
    const el = e.target.closest?.(MAGNETIC)
    if (!el || el.disabled || el.closest('li')) return
    const r = el.getBoundingClientRect()
    el.style.translate = `${(e.clientX - r.left - r.width / 2) * 0.16}px ${(e.clientY - r.top - r.height / 2) * 0.28}px`
  }, { passive: true })
}

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { highlight, search } from '../lib/search.js'

export function Mark({ text, query }) {
  const [a, b, c] = highlight(text, query)
  return <bdi>{a}{b && <mark className="bg-transparent text-coral font-bold">{b}</mark>}{c}</bdi>
}

/**
 * Type-ahead search over a list. Suggestions appear from the first letter,
 * names that start with what you typed come first, then close spellings.
 */
export default function SearchBox({
  items, fields, onPick, value, onChange, label, placeholder, sub, disabled, autoFocus,
  limit = 8, openOnFocus = true, emptyText = 'مفيش نتايج.', badge,
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const box = useRef(null)
  const listRef = useRef(null)

  const results = useMemo(() => (items ? search(items, value, fields, { limit }) : []), [items, value, fields, limit])
  const firstSimilar = results.findIndex((r) => r.similar)

  useEffect(() => { setActive(0) }, [value])
  useEffect(() => {
    const close = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false) }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])
  useEffect(() => { listRef.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' }) }, [active])

  const pick = (r) => { if (!r) return; onPick(r.item); setOpen(false) }
  const key = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, results.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
    else if (e.key === 'Enter' && open && results.length) { e.preventDefault(); pick(results[active]) }
    else if (e.key === 'Escape') setOpen(false)
  }
  const show = open && !disabled && (value.trim() || openOnFocus) && items

  return (
    <div className="relative" ref={box}>
      {label && <label htmlFor={id} className="block text-sm font-semibold mb-2">{label}</label>}
      <div className="relative">
        <svg className="absolute top-1/2 -translate-y-1/2 start-4 text-mute pointer-events-none" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input
          id={id} className="input ps-12 pe-12" role="combobox" aria-expanded={!!show} aria-controls={id + '-list'} aria-autocomplete="list"
          aria-activedescendant={show && results[active] ? `${id}-o${active}` : undefined}
          autoComplete="off" spellCheck={false} disabled={disabled} autoFocus={autoFocus} placeholder={placeholder} value={value}
          onChange={(e) => { onChange(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)} onKeyDown={key}
        />
        {value && !disabled && (
          <button type="button" aria-label="مسح" onClick={() => { onChange(''); setOpen(true) }}
            className="absolute top-1/2 -translate-y-1/2 end-2 size-9 grid place-items-center rounded-xl text-mute hover:text-ink hover:bg-ink/5 transition">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        )}
      </div>
      <AnimatePresence>
        {show && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4, transition: { duration: 0.12 } }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="absolute z-30 inset-x-0 top-full mt-2 panel p-1.5 shadow-[0_20px_50px_-20px_rgba(20,30,30,.35)] origin-top"
          >
            {!results.length && <p className="px-4 py-5 text-soft text-center">{emptyText}</p>}
            <ul id={id + '-list'} role="listbox" ref={listRef} className="max-h-80 overflow-y-auto overscroll-contain">
              {results.map((r, i) => (
                <li key={i} role="presentation">
                  {i === firstSimilar && <div className="px-3 pt-3 pb-1 text-xs font-semibold text-mute">{firstSimilar === 0 ? 'أقرب الأسماء:' : 'أسماء قريبة:'}</div>}
                  <button
                    type="button" role="option" id={`${id}-o${i}`} data-i={i} aria-selected={i === active}
                    onPointerMove={() => setActive(i)} onClick={() => pick(r)}
                    className={'w-full text-start rounded-xl px-3 py-2.5 flex items-center gap-3 transition-colors ' + (i === active ? 'bg-ink/[.05]' : '')}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold truncate">{r.similar ? <bdi>{fields(r.item)[0]}</bdi> : <Mark text={fields(r.item)[0]} query={value} />}</span>
                      {sub && <span className="block text-sm text-mute truncate">{sub(r.item)}</span>}
                    </span>
                    {badge && badge(r.item)}
                    <svg className={'shrink-0 text-mute transition-opacity ' + (i === active ? 'opacity-100' : 'opacity-0')} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
                  </button>
                </li>
              ))}
            </ul>
            {!!results.length && <div className="px-3 pt-2 pb-1 text-[12px] text-mute border-t border-line mt-1">{results.length.toLocaleString('ar-EG-u-nu-latn')} من {items.length.toLocaleString('ar-EG-u-nu-latn')}</div>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

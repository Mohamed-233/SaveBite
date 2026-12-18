import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { api } from '../lib/api.js'

const ago = (t) => {
  const m = Math.round((Date.now() / 1000 - t) / 60)
  if (m < 1) return 'دلوقتي'
  if (m < 60) return `من ${m.toLocaleString('ar-EG-u-nu-latn')} دقيقة`
  const h = Math.round(m / 60)
  if (h < 24) return `من ${h.toLocaleString('ar-EG-u-nu-latn')} ساعة`
  return new Date(t * 1000).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short' })
}

// Messages for this account: a reservation for your charity, a delivery on its way,
// an account waiting for approval. Checks again every half minute while the tab is open.
export default function Bell({ align = 'start' }) {
  const [data, setData] = useState({ items: [], unread: 0 })
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  const nav = useNavigate()
  useEffect(() => {
    let dead = false
    const load = () => document.visibilityState === 'visible' && api.get('/notifications').then((d) => !dead && setData(d)).catch(() => {})
    load()
    const t = setInterval(load, 30000)
    addEventListener('visibilitychange', load)
    return () => { dead = true; clearInterval(t); removeEventListener('visibilitychange', load) }
  }, [])
  useEffect(() => {
    if (!open) return
    const out = (e) => box.current && !box.current.contains(e.target) && setOpen(false)
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    addEventListener('pointerdown', out); addEventListener('keydown', esc)
    return () => { removeEventListener('pointerdown', out); removeEventListener('keydown', esc) }
  }, [open])
  const toggle = () => {
    setOpen(!open)
    if (!open && data.unread) { api.post('/notifications/read').catch(() => {}); setTimeout(() => setData((d) => ({ ...d, unread: 0 })), 1200) }
  }
  return (
    <div ref={box} className="relative">
      <button onClick={toggle} aria-expanded={open} aria-haspopup="true"
        aria-label={data.unread ? `الإشعارات، ${data.unread} جديد` : 'الإشعارات'}
        className="relative size-10 grid place-items-center rounded-full bg-white border border-line shadow-sm hover:bg-sand text-ink transition">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20.5a2.2 2.2 0 0 0 4 0" /></svg>
        <AnimatePresence>
          {!!data.unread && (
            <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }}
              className="absolute top-1 end-1 min-w-[18px] h-[18px] px-1 rounded-full bg-coral text-white text-[11px] font-bold grid place-items-center">
              {data.unread > 9 ? '9+' : data.unread}
            </motion.span>
          )}
        </AnimatePresence>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.2 }}
            className={'absolute z-50 top-12 w-[min(360px,calc(100vw-2rem))] rounded-3xl bg-white border border-line shadow-[0_24px_60px_-20px_#1b242755] overflow-hidden ' + (align === 'end' ? 'end-0' : 'start-0')}>
            <div className="px-5 py-4 font-bold border-b border-line">الإشعارات</div>
            {!data.items.length ? <p className="px-5 py-8 text-soft text-center">مفيش إشعارات لسه.</p> : (
              <ul className="max-h-[60vh] overflow-y-auto divide-y divide-line">
                {data.items.map((x) => (
                  <li key={x.id}>
                    <button className={'w-full text-start px-5 py-3.5 hover:bg-paper transition ' + (x.link ? '' : 'cursor-default')}
                      onClick={() => { if (x.link) { setOpen(false); nav(x.link) } }}>
                      <span className="flex gap-3">
                        <span className={'mt-2 size-2 rounded-full shrink-0 ' + (x.read ? 'bg-transparent' : 'bg-coral')} />
                        <span className="min-w-0"><span className="block text-[15px] leading-relaxed">{x.text}</span><span className="block text-[13px] text-soft mt-0.5">{ago(x.created_at)}</span></span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

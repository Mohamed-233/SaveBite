import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'

export function Logo({ size = 30, label = true, light = false }) {
  return (
    <span className="inline-flex items-center gap-2.5 font-bold text-[19px]">
      <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
        <path d="M8 24h32c-2 11-8 16-16 16S10 35 8 24Z" fill={light ? '#fff' : '#1b2427'} />
        <path d="M26 20c-2-9 3-13 13-13-1 10-6 14-13 13Z" fill="#e4572e" />
      </svg>
      {label && <span>SaveBite</span>}
    </span>
  )
}

export function Spinner({ className = '' }) {
  return <span className={'inline-block size-5 rounded-full border-2 border-current border-t-transparent animate-spin ' + className} aria-hidden="true" />
}

export function Notice({ tone = 'info', children }) {
  const tones = {
    info: 'bg-sky/8 text-sky border-sky/15',
    error: 'bg-coral/8 text-coral-dark border-coral/20',
    ok: 'bg-mint/10 text-mint border-mint/20',
  }
  return (
    <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} role={tone === 'error' ? 'alert' : 'status'}
      className={'rounded-2xl border px-4 py-3 text-[15px] font-medium ' + tones[tone]}>{children}</motion.div>
  )
}

export function Empty({ title, children, action }) {
  return (
    <div className="panel p-10 text-center grid justify-items-center gap-3">
      <svg width="56" height="56" viewBox="0 0 48 48" fill="none" aria-hidden="true" className="text-mute">
        <path d="M8 24h32c-2 11-8 16-16 16S10 35 8 24Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        <path d="M26 20c-2-9 3-13 13-13-1 10-6 14-13 13Z" stroke="#e4572e" strokeWidth="2" strokeLinejoin="round" />
      </svg>
      <h3 className="text-xl font-bold">{title}</h3>
      {children && <p className="text-soft max-w-md">{children}</p>}
      {action}
    </div>
  )
}

export const PHASE = {
  pending: { label: 'اتحجز', cls: 'bg-amber/15 text-[#9a6206]' },
  in_transit: { label: 'في الطريق', cls: 'bg-coral/12 text-coral-dark' },
  delivered: { label: 'اتسلّم', cls: 'bg-mint/12 text-mint' },
  cancelled: { label: 'اتلغى', cls: 'bg-ink/8 text-soft' },
}
export const DSTATUS = {
  available: { label: 'متاح', cls: 'bg-mint/12 text-mint' },
  reserved: { label: 'محجوز بالكامل', cls: 'bg-amber/15 text-[#9a6206]' },
  expired: { label: 'انتهى ميعاده', cls: 'bg-ink/8 text-soft' },
}

// a staggered entrance for lists of cards
export const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.06 } } }
export const rise = { hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] } } }

export const FOOD_PHOTO = { cooked: 'cooked', bakery: 'bakery', produce: 'produce', packaged: 'packaged', other: 'plate' }
export const foodPhoto = (cat) => `/img/${FOOD_PHOTO[cat] || 'plate'}-sm.webp`

export function PageHead({ kicker, title, children, action, photo }) {
  return (
    <header className="ph-top flex flex-wrap items-end justify-between gap-6 mb-10">
      <div className="max-w-2xl flex items-end gap-5">
        {photo && <motion.img initial={{ opacity: 0, scale: 0.9, rotate: -4 }} animate={{ opacity: 1, scale: 1, rotate: -3 }} transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          src={photo} alt="" className="hidden sm:block size-24 rounded-3xl object-cover shadow-[0_18px_40px_-14px_#1b242766] ring-4 ring-white shrink-0" />}
        <div className="min-w-0">
        {kicker && <div className="flex items-center gap-2.5 text-sm font-semibold text-coral mb-3"><span className="w-5 h-[1.5px] bg-current" />{kicker}</div>}
        <h1 className="h-serif text-[clamp(32px,4vw,48px)] leading-tight">{title}</h1>
        {children && <p className="text-soft text-lg mt-3">{children}</p>}
        </div>
      </div>
      {action}
    </header>
  )
}

// a number that counts up when it first appears
export function CountUp({ value, duration = 1.1 }) {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setShown(value); return }
    let raf = 0; const t0 = performance.now(), from = 0
    const tick = (now) => {
      const k = Math.min((now - t0) / (duration * 1000), 1), e = 1 - Math.pow(1 - k, 4)
      setShown(Math.round(from + (value - from) * e)); if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf)
  }, [value, duration])
  return <span className="tabular-nums">{shown.toLocaleString('ar-EG-u-nu-latn')}</span>
}

export function Tabs({ value, onChange, items, id = 'tabs' }) {
  return (
    <div role="tablist" className="inline-flex gap-1 p-1 rounded-full bg-ink/5">
      {items.map(([k, label]) => (
        <button key={k} role="tab" aria-selected={value === k} onClick={() => onChange(k)}
          className={'relative px-5 h-10 rounded-full text-[15px] font-medium transition-colors ' + (value === k ? 'text-ink' : 'text-soft hover:text-ink')}>
          {value === k && <motion.span layoutId={id + '-pill'} className="absolute inset-0 rounded-full bg-white shadow-sm" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
          <span className="relative">{label}</span>
        </button>
      ))}
    </div>
  )
}

export function Bar({ value, max = 100, tone = 'bg-coral', delay = 0 }) {
  return (
    <div className="h-2 rounded-full bg-ink/8 overflow-hidden">
      <motion.div className={'h-full rounded-full ' + tone} initial={{ width: 0 }} animate={{ width: Math.max(0, Math.min(100, (value / max) * 100)) + '%' }}
        transition={{ duration: 1.1, delay, ease: [0.16, 1, 0.3, 1] }} />
    </div>
  )
}

// ---------- loading placeholders ----------
export function Skel({ className = '' }) {
  return <span aria-hidden="true" className={'skel block rounded-xl ' + className} />
}
// A grid of grey cards shaped like the content that is coming.
export function SkelCards({ n = 4, cols = 'md:grid-cols-2', h = 'h-44', label = 'بيحمّل…' }) {
  return (
    <div role="status" aria-label={label} className={'grid grid-cols-[minmax(0,1fr)] gap-4 ' + cols}>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className={'panel p-6 grid content-start gap-4 ' + h} style={{ animationDelay: i * 80 + 'ms' }}>
          <div className="flex gap-4 items-center"><Skel className="size-12 rounded-2xl" /><div className="grid gap-2 flex-1"><Skel className="h-3 w-1/3" /><Skel className="h-5 w-2/3" /></div></div>
          <Skel className="h-8 w-1/4" /><Skel className="h-2 w-full rounded-full" />
        </div>
      ))}
    </div>
  )
}

// ---------- toasts ----------
// toast('اتسجّل التبرع') from anywhere; <Toaster /> shows them at the bottom.
export function toast(text, tone = 'ok') { dispatchEvent(new CustomEvent('sb-toast', { detail: { text, tone, id: Math.random() } })) }
export function Toaster() {
  const [items, setItems] = useState([])
  useEffect(() => {
    const on = (e) => {
      const t = e.detail
      setItems((x) => [...x.slice(-2), t])
      setTimeout(() => setItems((x) => x.filter((y) => y.id !== t.id)), 3800)
    }
    addEventListener('sb-toast', on); return () => removeEventListener('sb-toast', on)
  }, [])
  return (
    <div className="fixed z-[70] bottom-6 inset-x-0 grid justify-items-center gap-2 pointer-events-none px-4" role="status" aria-live="polite">
      <AnimatePresence initial={false}>
        {items.map((t) => (
          <motion.div key={t.id} layout initial={{ opacity: 0, y: 24, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: 0.96, transition: { duration: 0.2 } }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="pointer-events-auto flex items-center gap-3 rounded-full bg-ink text-white ps-2 pe-5 py-2 shadow-[0_18px_50px_-12px_#1b242799] text-[15px] font-medium max-w-[92vw]">
            <span className={'size-8 rounded-full grid place-items-center shrink-0 ' + (t.tone === 'ok' ? 'bg-mint' : 'bg-coral')}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{t.tone === 'ok' ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : <path d="M12 7v6M12 17h.01" />}</svg>
            </span>
            <span className="truncate">{t.text}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

import { Suspense, useEffect, useMemo, useState } from 'react'
import PHOTOS from '../lib/photos.json'
import { NavLink, useLocation, useNavigate, useOutlet } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { useAuth } from '../lib/auth.jsx'
import { Logo, Spinner } from './ui.jsx'
import Bell from './Bell.jsx'

const I = {
  home: 'M3 11.5 12 4l9 7.5M5.5 10v10h13V10',
  plus: 'M12 5v14M5 12h14',
  route: 'M6 19a2 2 0 1 0 0-.01M18 7a2 2 0 1 0 0-.01M6 17V9a3 3 0 0 1 3-3h3M18 9v6a3 3 0 0 1-3 3h-3',
  admin: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0',
  out: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z',
}
const Icon = ({ d }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
)

// The photo behind the top of each page. Each page has a few, and a new one is picked on every visit.
// A page can ask for another set (the donation page picks by food type) with an 'sb-photo' event.
const PAGE = [
  [/^\/app\/donate/, 'donate'], [/^\/app\/donations/, 'other'], [/^\/app\/reservations\/./, 'route'],
  [/^\/app\/reservations/, 'reservations'], [/^\/app\/admin/, 'admin'], [/^\/app\/account/, 'account'], [/^\/app\/needs/, 'reservations'], [/./, 'home'],
]
const pick = (set) => { const l = PHOTOS[set] || PHOTOS.home; return '/img/bg/' + l[Math.floor(Math.random() * l.length)] + '.webp' }

function usePagePhoto(path) {
  const [asked, setAsked] = useState(null)
  useEffect(() => {
    const on = (e) => setAsked({ path: e.detail.path, src: pick(e.detail.set) })
    window.addEventListener('sb-photo', on); return () => window.removeEventListener('sb-photo', on)
  }, [])
  const base = useMemo(() => pick(PAGE.find(([re]) => re.test(path))[1]), [path])
  return asked?.path === path ? asked.src : base
}

function PhotoBand({ src }) {
  return (
    <div className="photo-band" aria-hidden="true">
      <AnimatePresence initial={false}>
        <motion.div key={src} className="photo-band-img" style={{ backgroundImage: `url(${src})` }}
          initial={{ opacity: 0, scale: 1.08 }} animate={{ opacity: 1, scale: 1, transition: { opacity: { duration: 0.9 }, scale: { duration: 6, ease: [0.16, 1, 0.3, 1] } } }}
          exit={{ opacity: 0, transition: { duration: 0.9 } }} />
      </AnimatePresence>
      <div className="photo-band-shade" />
    </div>
  )
}

// Keep the page that is leaving frozen while it animates out.
function FrozenOutlet() {
  const outlet = useOutlet()
  const [frozen] = useState(outlet)
  return frozen
}

export default function Shell() {
  const { me: user, logout } = useAuth()
  const nav = useNavigate()
  const loc = useLocation()
  const [open, setOpen] = useState(false)
  const photo = usePagePhoto(loc.pathname)
  const links = user.role === 'charity' ? [
    ['/app', 'الرئيسية', I.home, true],
    ['/app/needs', 'احتياجاتنا', I.heart],
    ['/app/reservations', 'الأكل الجاي', I.route],
    ['/app/account', 'حسابي', I.user],
  ] : [
    ['/app', 'الرئيسية', I.home, true],
    ['/app/donate', 'تبرع جديد', I.plus],
    ['/app/reservations', 'الحجوزات', I.route],
    ...(user.role === 'admin' ? [['/app/admin', 'الإدارة', I.admin]] : []),
    ['/app/account', 'حسابي', I.user],
  ]
  const roleName = { admin: 'مدير المنصة', charity: 'حساب جمعية' }[user.role] || 'حساب مطعم'
  const out = async () => { nav('/', { replace: true }); await logout() }
  const item = ({ isActive }) =>
    'relative flex items-center gap-3 rounded-2xl px-4 h-12 text-[15px] font-medium transition-colors ' +
    (isActive ? 'text-ink' : 'text-soft hover:text-ink hover:bg-ink/4')
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside className="hidden lg:flex flex-col gap-2 sticky top-0 z-40 h-screen border-l border-line bg-white/60 backdrop-blur px-4 py-6">
        <div className="flex items-center justify-between px-3 mb-6">
          <NavLink to="/" aria-label="SaveBite، الصفحة الرئيسية"><Logo /></NavLink>
          <Bell />
        </div>
        <nav className="grid gap-1" aria-label="التنقل">
          {links.map(([to, label, d, end]) => (
            <NavLink key={to} to={to} end={end} className={item}>
              {({ isActive }) => (<>
                {isActive && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-2xl bg-sand" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                <span className="relative"><Icon d={d} /></span><span className="relative">{label}</span>
              </>)}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto grid gap-3 border-t border-line pt-4">
          <div className="px-3">
            <div className="font-semibold">{user.display_name}</div>
            <div className="text-sm text-soft">{roleName}</div>
          </div>
          <button className="btn-ghost justify-start" onClick={out}><Icon d={I.out} />تسجيل الخروج</button>
        </div>
      </aside>

      <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 h-16 bg-paper/90 backdrop-blur border-b border-line">
        <NavLink to="/app" aria-label="SaveBite، الرئيسية"><Logo size={26} /></NavLink>
        <div className="flex items-center gap-2">
        <Bell align="end" />
        <button className="btn-light min-h-10 px-4" aria-expanded={open} onClick={() => setOpen(!open)}>القائمة</button>
        </div>
      </header>
      <AnimatePresence>
        {open && (
          <motion.nav initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
            aria-label="القائمة" className="lg:hidden fixed top-16 inset-x-0 z-30 bg-paper border-b border-line p-3 grid gap-1" onClick={() => setOpen(false)}>
            {links.map(([to, label, d, end]) => <NavLink key={to} to={to} end={end} className={item}><Icon d={d} />{label}</NavLink>)}
            <button className="btn-ghost justify-start" onClick={out}><Icon d={I.out} />تسجيل الخروج</button>
          </motion.nav>
        )}
      </AnimatePresence>

      <div className="relative isolate min-w-0 on-photo">
      <PhotoBand src={photo} />
      <main className="min-w-0 px-4 sm:px-8 lg:px-12 py-8 lg:py-12 max-w-[1240px] w-full">
        <AnimatePresence mode="wait">
          <motion.div key={loc.pathname}
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.55, ease: [0.16, 1, 0.3, 1] } }}
            exit={{ opacity: 0, y: -8, transition: { duration: 0.2 } }}>
            <Suspense fallback={<div className="py-24 grid place-items-center text-soft"><Spinner /></div>}><FrozenOutlet /></Suspense>
          </motion.div>
        </AnimatePresence>
      </main>
      </div>
    </div>
  )
}

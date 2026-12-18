import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { useAuth } from './lib/auth.jsx'
import Shell from './components/Shell.jsx'
import { Spinner, Toaster } from './components/ui.jsx'

const Landing = lazy(() => import('./pages/Landing.jsx'))
const Auth = lazy(() => import('./pages/Auth.jsx'))
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'))
const Donate = lazy(() => import('./pages/Donate.jsx'))
const Donation = lazy(() => import('./pages/Donation.jsx'))
const Reservations = lazy(() => import('./pages/Reservations.jsx'))
const RouteView = lazy(() => import('./pages/RouteView.jsx'))
const Admin = lazy(() => import('./pages/Admin.jsx'))
const Account = lazy(() => import('./pages/Account.jsx'))
const OwnNeeds = lazy(() => import('./pages/OwnNeeds.jsx'))
const NotFound = lazy(() => import('./pages/NotFound.jsx'))

function Loading() {
  return <div className="min-h-[60vh] grid place-items-center text-soft"><Spinner /></div>
}

// Curtain between top-level sections: the next page fades up under a sweep.
function Page({ children }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24, filter: 'blur(6px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: 0.15 } }}
      exit={{ opacity: 0, y: -12, filter: 'blur(4px)', transition: { duration: 0.35, ease: [0.7, 0, 0.84, 0] } }}
    >
      {children}
      <motion.div aria-hidden="true" className="fixed inset-0 z-[60] bg-ink pointer-events-none origin-top"
        initial={{ scaleY: 1 }} animate={{ scaleY: 0, transition: { duration: 0.6, ease: [0.76, 0, 0.24, 1] } }}
        exit={{ scaleY: 0 }} style={{ transformOrigin: 'top' }} />
    </motion.div>
  )
}

function Private({ children, admin = false, roles = null }) {
  const { user, me } = useAuth()
  const loc = useLocation()
  if (user === undefined) return <Loading />
  // A page that is animating out after sign-out keeps its content until it is gone.
  // With nobody signed in at all (a link opened while signed out), there is nothing to keep.
  if (!user) return window.location.pathname.startsWith('/app') ? <Navigate to="/login" replace state={{ from: loc.pathname }} /> : (me ? children : null)
  if (admin && user.role !== 'admin') return <Navigate to="/app" replace />
  if (roles && !roles.includes(user.role)) return <Navigate to="/app" replace />
  return children
}

// The browser tab says where you are.
function titleFor(path) {
  const m = (re) => path.match(re)?.[1]
  const name = path === '/' ? 'فائض المطاعم يوصل لأصحابه'
    : path === '/login' ? 'تسجيل الدخول'
    : path === '/register' ? 'سجّل مطعمك'
    : path === '/app' ? 'الرئيسية'
    : path === '/app/donate' ? 'تبرع جديد'
    : m(/^\/app\/donations\/(\d+)$/) ? 'تبرع #' + m(/^\/app\/donations\/(\d+)$/)
    : path === '/app/reservations' ? 'التوصيلات'
    : m(/^\/app\/reservations\/(\d+)$/) ? 'حجز #' + m(/^\/app\/reservations\/(\d+)$/)
    : path === '/app/admin' ? 'الإدارة'
    : path === '/app/account' ? 'حسابي'
    : path === '/app/needs' ? 'احتياجاتنا'
    : 'الصفحة مش موجودة'
  return path === '/' ? 'SaveBite · ' + name : name + ' · SaveBite'
}

export default function App() {
  const loc = useLocation()
  useEffect(() => { document.title = titleFor(loc.pathname.replace(/\/$/, '') || '/') }, [loc.pathname])
  const section = loc.pathname.startsWith('/app') ? 'app' : ['/login', '/register'].includes(loc.pathname) ? 'auth' : loc.pathname
  return (
    <Suspense fallback={<Loading />}>
      <AnimatePresence mode="wait">
        <Routes location={loc} key={section}>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Page><Auth mode="login" /></Page>} />
          <Route path="/register" element={<Page><Auth mode="register" /></Page>} />
          <Route path="/app" element={<Private><Page><Shell /></Page></Private>}>
            <Route index element={<Dashboard />} />
            <Route path="donate" element={<Private roles={['admin', 'restaurant']}><Donate /></Private>} />
            <Route path="donations/:id" element={<Private roles={['admin', 'restaurant']}><Donation /></Private>} />
            <Route path="needs" element={<Private roles={['charity']}><OwnNeeds /></Private>} />
            <Route path="reservations" element={<Reservations />} />
            <Route path="reservations/:id" element={<RouteView />} />
            <Route path="admin" element={<Private admin><Admin /></Private>} />
            <Route path="account" element={<Account />} />
            <Route path="*" element={<NotFound inApp />} />
          </Route>
          <Route path="*" element={<Page><NotFound /></Page>} />
        </Routes>
      </AnimatePresence>
      <Toaster />
    </Suspense>
  )
}

import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { Logo } from '../components/ui.jsx'

// Shown for any address the site doesn't know.
export default function NotFound({ inApp = false }) {
  const ease = [0.16, 1, 0.3, 1]
  return (
    <div className={(inApp ? 'min-h-[70vh]' : 'min-h-screen bg-paper') + ' grid place-items-center px-6 py-16'}>
      <div className="text-center grid justify-items-center gap-6 max-w-lg">
        {!inApp && <Link to="/" aria-label="الرئيسية"><Logo /></Link>}
        <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, ease }}
          className="h-serif text-[clamp(96px,18vw,180px)] leading-none text-ink/90 select-none" aria-hidden="true">
          4<motion.span className="inline-block text-coral" animate={{ rotate: [0, -8, 8, 0] }} transition={{ duration: 2.4, repeat: Infinity, repeatDelay: 1.6, ease: 'easeInOut' }}>0</motion.span>4
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease, delay: 0.15 }} className="grid gap-3">
          <h1 className="text-2xl font-bold">الصفحة دي مش موجودة</h1>
          <p className="text-soft text-lg">ممكن اللينك اتكتب غلط أو الصفحة اتشالت.</p>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease, delay: 0.3 }} className="flex flex-wrap gap-3 justify-center">
          <Link to={inApp ? '/app' : '/'} className="btn-dark">{inApp ? 'لوحة التحكم' : 'الرئيسية'}</Link>
          {!inApp && <Link to="/login" className="btn-light">تسجيل الدخول</Link>}
        </motion.div>
      </div>
    </div>
  )
}

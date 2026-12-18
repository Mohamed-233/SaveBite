import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { motion } from 'motion/react'
import { CountUp, Notice, PageHead, Skel, Spinner, rise, stagger, toast } from '../components/ui.jsx'
import { fmtDate } from '../lib/api.js'

export default function Account() {
  const { me: user, setUser } = useAuth()
  const nav = useNavigate()
  const [f, setF] = useState({ old: '', new: '', confirm: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const [sum, setSum] = useState(null)
  useEffect(() => { api.get('/summary').then(setSum).catch(() => setSum({})) }, [])

  const submit = async (e) => {
    e.preventDefault(); setError('')
    if (f.new !== f.confirm) { setError('كلمتين المرور الجديدة مش زي بعض.'); return }
    setBusy(true)
    try { await api.post('/password', { old: f.old, new: f.new }); toast('اتغيرت كلمة المرور. ادخل بالكلمة الجديدة'); setUser(null); nav('/login', { replace: true }) }
    catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  return (
    <>
      <PageHead kicker="حسابي" title={user.display_name}>{user.role === 'admin' ? 'حساب مدير المنصة' : 'حساب مطعم'} · <span dir="ltr">{user.username}</span></PageHead>
      <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-6 items-start">
      <section className="grid gap-4">
        <div className="relative overflow-hidden rounded-[28px] h-44 isolate">
          <img src="/img/volunteers-sm.webp" alt="" className="absolute inset-0 size-full object-cover -z-10" />
          <span className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,#101718e6,#10171826)]" />
          <div className="absolute bottom-5 inset-x-6 text-white">
            <div className="text-sm text-white/80">{user.role === 'admin' ? 'على المنصة كلها' : 'من مطبخك'}</div>
            <div className="h-serif text-3xl">{sum?.delivered ? <><CountUp value={sum.delivered} /> وجبة وصلت لأصحابها</> : 'أول وجبة هتوصل قريب'}</div>
          </div>
        </div>
        <motion.div variants={stagger} initial="hidden" animate="show" className="grid grid-cols-2 gap-4">
          {[['تبرعات', sum?.donations], ['حجوزات شغالة', sum?.active_reservations], ['وجبات متاحة دلوقتي', sum?.available_meals], ['وجبات اتسلّمت', sum?.delivered]].map(([l, v]) => (
            <motion.div key={l} variants={rise} className="panel p-5">
              {sum ? <div className="text-3xl font-bold leading-none"><CountUp value={v || 0} /></div> : <Skel className="h-8 w-16" />}
              <div className="text-soft mt-2 text-[15px]">{l}</div>
            </motion.div>
          ))}
        </motion.div>
        {user.created_at && <p className="text-sm text-mute">عضو من {fmtDate(user.created_at)}</p>}
      </section>
      <form onSubmit={submit} className="panel p-6 sm:p-8 grid gap-5">
        <div><h2 className="text-xl font-bold">تغيير كلمة المرور</h2><p className="text-soft mt-1">بعد التغيير هتخرج من كل الأجهزة، وتدخل تاني بالكلمة الجديدة.</p></div>
        {error && <Notice tone="error">{error}</Notice>}
        <label className="field"><span>كلمة المرور الحالية</span><input className="input" dir="ltr" type="password" autoComplete="current-password" required value={f.old} onChange={set('old')} /></label>
        <label className="field"><span>كلمة المرور الجديدة</span><input className="input" dir="ltr" type="password" autoComplete="new-password" required value={f.new} onChange={set('new')} /></label>
        <label className="field"><span>أكّد الكلمة الجديدة</span><input className="input" dir="ltr" type="password" autoComplete="new-password" required value={f.confirm} onChange={set('confirm')} /></label>
        <div className="flex justify-end"><button className="btn-dark" disabled={busy}>{busy ? <Spinner /> : 'غيّر كلمة المرور'}</button></div>
      </form>
      </div>
    </>
  )
}

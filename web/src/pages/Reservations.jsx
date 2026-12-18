import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { api, fmtDate, token } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { Empty, Notice, PageHead, PHASE, Spinner, Tabs, rise, stagger, SkelCards, toast } from '../components/ui.jsx'

const n = (v) => Number(v || 0).toLocaleString('ar-EG-u-nu-latn')
const ACTIONS = {
  pending: [['start', 'بدأ التوصيل', 'btn-dark'], ['cancel', 'إلغاء', 'btn-ghost']],
  in_transit: [['deliver', 'اتسلّم', 'btn-coral'], ['cancel', 'إلغاء', 'btn-ghost']],
}
const ASK = { cancel: 'متأكد إنك عايز تلغي الحجز؟ الكمية هترجع للتبرع.', deliver: 'الجهة استلمت الأكل فعلًا؟', start: null }

// Buttons that move a reservation to its next step; asks before the ones that matter.
const DONE_TEXT = { start: 'العربية طلعت، الحجز بقى في الطريق', deliver: 'اتسلّم الأكل للجهة', cancel: 'اتلغى الحجز والوجبات رجعت متاحة' }

export function Actions({ r, onDone, size = '' }) {
  const [ask, setAsk] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (action) => {
    setBusy(true); setError('')
    try { onDone(await api.post(`/reservations/${r.id}/transition`, { action, revision: r.revision, token: token(), confirmed: true })); setAsk(null); toast(DONE_TEXT[action] || 'اتحدّث الحجز') }
    catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  const { me } = useAuth()
  // a charity only confirms that the food arrived
  const list = me?.role === 'charity' ? (r.phase === 'in_transit' ? [['deliver', 'الأكل وصلنا', 'btn-coral']] : null) : ACTIONS[r.phase]
  if (!list) return null
  return (
    <div className="grid gap-3">
      {error && <Notice tone="error">{error}</Notice>}
      {ask ? (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl bg-sand/70 p-4 grid gap-3">
          <p className="font-medium">{ASK[ask]}</p>
          <div className="flex gap-2">
            <button className={ask === 'cancel' ? 'btn-light' : 'btn-coral'} disabled={busy} onClick={() => run(ask)}>{busy ? <Spinner /> : 'أيوه'}</button>
            <button className="btn-ghost" onClick={() => setAsk(null)}>لأ</button>
          </div>
        </motion.div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {list.map(([a, label, cls]) => (
            <button key={a} className={cls + ' ' + size} disabled={busy} onClick={() => (ASK[a] ? setAsk(a) : run(a))}>{busy && !ASK[a] ? <Spinner /> : label}</button>
          ))}
        </div>
      )}
    </div>
  )
}

export function Timeline({ r }) {
  const cancelled = r.phase === 'cancelled'
  const steps = cancelled
    ? [['اتحجز', r.created_at], ['اتلغى', r.cancelled_at]]
    : [['اتحجز', r.created_at], ['في الطريق', r.started_at], ['اتسلّم', r.delivered_at]]
  return (
    <ol className="grid">
      {steps.map(([label, at], i) => {
        const done = !!at, now = !done && (i === 0 || !!steps[i - 1][1])
        return (
          <li key={label} className="grid grid-cols-[22px_minmax(0,1fr)] gap-3 pb-5 last:pb-0 relative">
            {i < steps.length - 1 && <span className="absolute right-[10px] top-6 bottom-0 w-0.5 bg-line" />}
            <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.15 + i * 0.12, type: 'spring', stiffness: 400, damping: 20 }}
              className={'relative z-10 size-[22px] rounded-full border-2 ' + (done ? (cancelled && i ? 'bg-ink border-ink' : 'bg-mint border-mint') : now ? 'bg-white border-amber shadow-[0_0_0_6px_#f0a02a2b]' : 'bg-white border-line')} />
            <span><span className="font-semibold">{label}</span><span className="block text-sm text-soft">{at ? fmtDate(at) : now ? 'دلوقتي' : 'في الانتظار'}</span></span>
          </li>
        )
      })}
    </ol>
  )
}

export default function Reservations() {
  const { me } = useAuth()
  const charity = me?.role === 'charity'
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('open')
  useEffect(() => { api.get('/reservations').then(setRows).catch((e) => setError(e.message)) }, [])
  const update = (r) => setRows((all) => all.map((x) => (x.id === r.id ? r : x)))
  const shown = (rows || []).filter((r) => (tab === 'open' ? ['pending', 'in_transit'].includes(r.phase) : !['pending', 'in_transit'].includes(r.phase)))
  const open = (rows || []).filter((r) => ['pending', 'in_transit'].includes(r.phase)).length

  return (
    <>
      <PageHead kicker="الحجوزات" title={charity ? 'الأكل الجاي لكم' : 'التوصيلات'}>{charity ? 'كل أكل اتحجز لجمعيتكم. لما يوصل، دوسوا «الأكل وصلنا».' : 'كل حجز بيمشي من «اتحجز» لـ«في الطريق» لـ«اتسلّم». افتح أي حجز عشان تشوف الطريق على الخريطة.'}</PageHead>
      {error && <Notice tone="error">{error}</Notice>}
      {!rows && !error && <SkelCards n={3} cols="" h="h-36" />}
      {rows && (
        <>
          <div className="mb-6"><Tabs id="res" value={tab} onChange={setTab} items={[['open', `شغالة (${n(open)})`], ['closed', 'منتهية']]} /></div>
          {!shown.length && <Empty title={tab === 'open' ? 'مفيش حجوزات شغالة' : 'مفيش حجوزات منتهية لسه'}>{charity ? 'لما مطعم يحجز لكم أكل، هيظهر هنا وهيوصلكم إشعار.' : 'الحجز بيتعمل من صفحة التبرع، من قائمة الجهات المقترحة.'}</Empty>}
          <motion.ul key={tab} variants={stagger} initial="hidden" animate="show" className="grid gap-4">
            {shown.map((r) => (
              <motion.li key={r.id} variants={rise} className="panel p-6 grid md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] gap-6 items-center">
                <div className="min-w-0">
                  <div className="flex items-center gap-3 mb-2"><span className={'chip ' + PHASE[r.phase].cls}>{PHASE[r.phase].label}</span><span className="text-sm text-soft">حجز #{n(r.id)}</span></div>
                  <h2 className="text-xl font-bold">{n(r.quantity)} وجبة {r.food_type}</h2>
                  <div className="text-soft mt-1 flex items-center gap-2 flex-wrap">
                    <bdi>{r.donor_name}</bdi>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-label="إلى"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
                    <bdi className="font-semibold text-ink">{r.recipient_name}</bdi>
                  </div>
                </div>
                <Actions r={r} onDone={update} />
                <Link to={'/app/reservations/' + r.id} className="btn-light">{r.phase === 'cancelled' ? 'التفاصيل' : 'الطريق'}</Link>
              </motion.li>
            ))}
          </motion.ul>
        </>
      )}
    </>
  )
}

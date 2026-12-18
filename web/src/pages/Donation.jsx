import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { api, fmtDate, token } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import CityPanel from '../components/CityPanel.jsx'
import { foodPhoto, Bar, Empty, Notice, PageHead, PHASE, Spinner, rise, stagger, Skel, SkelCards, toast } from '../components/ui.jsx'

const FACTORS = [['urgency', 'الاستعجال', 50], ['deadline', 'قرب الميعاد', 20], ['people', 'عدد الأفراد', 15], ['meals', 'الوجبات المطلوبة', 10], ['distance', 'المسافة', 5]]
const n = (v) => Number(v || 0).toLocaleString('ar-EG-u-nu-latn')

function Candidate({ item, rank, donation, onReserved, onSelect, active }) {
  const [open, setOpen] = useState(false)
  const [qty, setQty] = useState(item.proposed_meals)
  const [ok, setOk] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [tok] = useState(token)
  const score = Math.round(item.score)

  const reserve = async () => {
    setBusy(true); setError('')
    try {
      const r = await api.post('/reservations', {
        donation_id: donation.id, need_id: item.need_id, quantity: Number(qty), need_revision: item.need_revision,
        expected_available: donation.remaining_quantity, food_category: donation.food_category, token: tok, confirmed: ok,
      })
      onReserved(r)
      toast(`اتحجز ${n(qty)} وجبة`)
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  return (
    <motion.li variants={rise} layout onMouseEnter={() => onSelect(item.need_id)} onFocus={() => onSelect(item.need_id)}
      className={'panel overflow-hidden transition-shadow duration-300 ' + (active ? 'ring-2 ring-coral/50 shadow-[0_20px_50px_-20px_#e4572e55]' : rank === 0 ? 'ring-2 ring-mint/40' : '')}>
      <div className="p-6 grid grid-cols-[auto_minmax(0,1fr)_auto] gap-5 items-center">
        <div className="relative size-16 grid place-items-center">
          <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90" aria-hidden="true">
            <circle cx="18" cy="18" r="15.5" fill="none" stroke="#1b242712" strokeWidth="3" />
            <motion.circle cx="18" cy="18" r="15.5" fill="none" stroke={rank === 0 ? '#2a9d82' : '#e4572e'} strokeWidth="3" strokeLinecap="round"
              strokeDasharray="97.4" initial={{ strokeDashoffset: 97.4 }} animate={{ strokeDashoffset: 97.4 * (1 - score / 100) }} transition={{ duration: 1.2, delay: 0.2 + rank * 0.08, ease: [0.16, 1, 0.3, 1] }} />
          </svg>
          <span className="text-xl font-bold">{n(score)}</span>
        </div>
        <div className="min-w-0">
          {rank === 0 && <div className="text-xs font-semibold text-mint mb-1">الأنسب دلوقتي</div>}
          <h3 className="text-lg font-bold truncate">{item.name}</h3>
          <div className="text-sm text-soft mt-1 flex flex-wrap gap-x-3">
            <span>{item.urgency_label}</span><span>{n(item.people)} فرد</span><span>محتاجين {n(item.requested)} وجبة</span><span>{item.distance_km.toLocaleString('ar-EG-u-nu-latn', { maximumFractionDigits: 1 })} كم</span>
          </div>
        </div>
        <button className={open ? 'btn-light' : 'btn-dark'} onClick={() => setOpen(!open)} aria-expanded={open}>{open ? 'إخفاء' : 'احجز'}</button>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}>
            <div className="border-t border-line p-6 grid lg:grid-cols-2 gap-8 bg-paper/60">
              <div>
                <h4 className="text-sm font-semibold text-soft mb-4">ليه الجهة دي؟</h4>
                <div className="grid gap-3">
                  {FACTORS.map(([k, label, max], i) => (
                    <div key={k} className="grid grid-cols-[110px_minmax(0,1fr)_44px] gap-3 items-center text-sm">
                      <span>{label}</span><Bar value={item.factors[k]} max={max} delay={i * 0.05} /><span className="font-semibold tabular-nums text-end">{n(Math.round(item.factors[k] * 10) / 10)}</span>
                    </div>
                  ))}
                </div>
                <p className="text-sm text-soft mt-4">مطلوب قبل {fmtDate(item.needed_by)}{item.dietary_notes ? ' · ' + item.dietary_notes : ''}</p>
              </div>
              <div className="grid gap-4 content-start">
                {error && <Notice tone="error">{error}</Notice>}
                <label className="field"><span>عدد الوجبات للجهة دي</span>
                  <input className="input text-lg font-bold" type="number" min="1" max={Math.min(donation.remaining_quantity, item.requested)} value={qty} onChange={(e) => setQty(e.target.value)} />
                </label>
                <label className="flex gap-3 items-start cursor-pointer text-[15px]">
                  <input type="checkbox" className="mt-1.5 size-5 accent-coral" checked={ok} onChange={(e) => setOk(e.target.checked)} />
                  <span>راجعت قيود الأكل واتفقت مع الجهة على الاستلام.</span>
                </label>
                <button className="btn-coral" disabled={!ok || busy || !(qty > 0)} onClick={reserve}>{busy ? <Spinner /> : `احجز ${n(qty)} وجبة`}</button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  )
}

export default function Donation() {
  const { id } = useParams()
  const nav = useNavigate()
  const { meta } = useAuth()
  const [data, setData] = useState(null)
  const [res, setRes] = useState([])
  const [error, setError] = useState('')
  const [sel, setSel] = useState(null)

  const load = useCallback(() => {
    setError('')
    Promise.all([api.get(`/donations/${id}/recommendations`), api.get('/reservations')])
      .then(([d, r]) => { setData(d); setRes(r.filter((x) => String(x.donation_id) === String(id))) })
      .catch((e) => setError(e.message))
  }, [id])
  useEffect(load, [load])
  // ask the page frame for a background photo that matches this food type
  const cat = data?.donation?.food_category
  useEffect(() => { if (cat) window.dispatchEvent(new CustomEvent('sb-photo', { detail: { set: cat, path: location.pathname } })) }, [cat])

  if (error && !data) return <div className="grid gap-6 justify-items-start"><Notice tone="error">{error}</Notice><Link to="/app" className="btn-light">ارجع للتبرعات</Link></div>
  if (!data) return <div className="grid gap-8"><div className="flex gap-5 items-end"><Skel className="size-24 rounded-3xl" /><div className="grid gap-3 flex-1"><Skel className="h-4 w-40" /><Skel className="h-10 w-72 max-w-full" /></div></div><div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-5"><Skel className="h-64 rounded-[28px]" /><Skel className="h-64 rounded-[28px]" /></div><SkelCards n={3} cols="" h="h-28" /></div>
  const d = data.donation
  const used = d.original_quantity - d.remaining_quantity

  return (
    <>
      <Link to="/app" className="btn-ghost ph-top -ms-4 mb-4">→ كل التبرعات</Link>
      <PageHead photo={d.has_photo ? `/api/donations/${d.id}/photo` : foodPhoto(d.food_category)} kicker={<>تبرع #{n(d.id)} · <bdi>{d.pickup_place_name || d.donor_name}</bdi></>} title={d.food_type}>
        آخر استلام {fmtDate(d.pickup_deadline)} · {meta?.food_types?.[d.food_category]?.replace(/\s*\(.*\)/, '') || ''}
      </PageHead>

      <div className="grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_340px] gap-8 items-start">
        <section>
          {d.latitude && (
            <CityPanel className="h-[clamp(300px,44vh,460px)] rounded-[28px] border border-line mb-8"
              markers={[
                { id: 'src', lat: d.latitude, lon: d.longitude, color: '#f0a02a', size: 1.3, label: d.pickup_place_name || d.donor_name, sub: n(d.remaining_quantity) + ' وجبة' },
                ...data.items.filter((it) => it.latitude).map((it, i) => ({ id: it.need_id, lat: it.latitude, lon: it.longitude, color: '#2a9d82', label: it.need_id === (sel ?? data.items[0]?.need_id) ? it.name : null, sub: n(Math.round(it.score)) + ' نقطة' })),
              ]}
              arcs={d.remaining_quantity > 0 ? { from: { lat: d.latitude, lon: d.longitude }, to: data.items.filter((it) => it.latitude).map((it) => ({ id: it.need_id, lat: it.latitude, lon: it.longitude })), selected: sel ?? data.items[0]?.need_id } : null}
              onPick={(id) => id !== 'src' && setSel(id)}
              focus="fit" />
          )}
          <h2 className="text-2xl font-bold mb-2">الجهات المقترحة</h2>
          <p className="text-soft mb-6">مترتبة بنقط من 100 على حسب الاستعجال والميعاد وعدد الأفراد والمسافة. افتح أي جهة عشان تشوف السبب.</p>
          {d.remaining_quantity <= 0 && <Notice tone="ok">التبرع ده اتحجز بالكامل.</Notice>}
          {d.remaining_quantity > 0 && !data.items.length && <Empty title="مفيش جهة مناسبة دلوقتي">{data.reason}</Empty>}
          <motion.ul variants={stagger} initial="hidden" animate="show" className="grid gap-4">
            {d.remaining_quantity > 0 && data.items.map((it, i) => (
              <Candidate key={it.need_id} item={it} rank={i} donation={d} active={(sel ?? data.items[0]?.need_id) === it.need_id} onSelect={setSel} onReserved={(r) => nav('/app/reservations/' + r.id)} />
            ))}
          </motion.ul>
        </section>

        <aside className="grid gap-4 lg:sticky lg:top-8">
          <div className="panel p-6">
            <div className="text-sm text-soft">المتبقي</div>
            <div className="text-5xl font-bold mt-1">{n(d.remaining_quantity)}<span className="text-lg text-soft font-medium"> / {n(d.original_quantity)}</span></div>
            <div className="mt-4"><Bar value={used} max={d.original_quantity} tone="bg-mint" /></div>
            <div className="text-sm text-soft mt-4 border-t border-line pt-4"><bdi>{d.address}</bdi></div>
          </div>
          {!!res.length && (
            <div className="panel p-6">
              <h3 className="font-bold mb-4">حجوزات التبرع ده</h3>
              <ul className="grid gap-3">
                {res.map((r) => (
                  <li key={r.id}>
                    <Link to={'/app/reservations/' + r.id} className="flex items-center justify-between gap-3 rounded-2xl px-3 py-2 -mx-3 hover:bg-ink/4 transition">
                      <span className="min-w-0"><bdi className="block font-semibold truncate">{r.recipient_name}</bdi><span className="text-sm text-soft">{n(r.quantity)} وجبة</span></span>
                      <span className={'chip ' + PHASE[r.phase].cls}>{PHASE[r.phase].label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </>
  )
}

import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import { api, fmtDate } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import CityPanel from '../components/CityPanel.jsx'
import { CountUp, DSTATUS, PHASE, Empty, Notice, PageHead, Spinner, rise, stagger, foodPhoto, Skel, SkelCards } from '../components/ui.jsx'

const hello = () => { const h = new Date().getHours(); return h < 12 ? 'صباح الخير' : 'مساء الخير' }

// What a charity sees first: food on its way to them, what was delivered, and what they still need.
function CharityHome({ user }) {
  const [sum, setSum] = useState(null)
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    Promise.all([api.get('/summary'), api.get('/reservations')])
      .then(([s, a]) => { setSum(s); setRows(a) })
      .catch((e) => setError(e.message))
  }, [])
  const coming = (rows || []).filter((r) => r.phase === 'pending' || r.phase === 'in_transit')
  const stats = sum && [
    ['وجبات جاية لكم', sum.incoming, 'text-coral'],
    ['عربيات في الطريق', sum.on_the_way, 'text-sky'],
    ['وجبات وصلتكم', sum.delivered, 'text-mint'],
    ['لسه محتاجين', sum.still_needed, 'text-ink'],
  ]
  return (
    <>
      <PageHead kicker={hello()} title={user.display_name}
        action={<Link to="/app/needs" className="btn-coral">{sum && !sum.has_need ? 'سجّل احتياجكم' : 'عدّل احتياجكم'}</Link>}>
        هنا الأكل اللي جاي لكم، وتقدروا تأكدوا استلامه أول ما يوصل.
      </PageHead>
      {error && <Notice tone="error">{error}</Notice>}
      {!sum && !error && <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">{[0, 1, 2, 3].map((i) => <div key={i} className="panel p-7 grid gap-4"><Skel className="h-10 w-20" /><Skel className="h-4 w-32" /></div>)}</div>}
      {stats && (
        <motion.div variants={stagger} initial="hidden" animate="show" className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-14">
          {stats.map(([label, v, tone]) => (
            <motion.div key={label} variants={rise} className="panel p-6 sm:p-7">
              <div className={'text-[clamp(30px,3.4vw,44px)] font-bold leading-none ' + tone}><CountUp value={v} /></div>
              <div className="text-soft mt-3 text-[15px]">{label}</div>
            </motion.div>
          ))}
        </motion.div>
      )}
      {sum && !sum.has_need && (
        <Notice>لسه ما سجلتوش احتياجكم، فمحدش من المطاعم هيشوفكم في الترشيحات. <Link to="/app/needs" className="underline font-semibold">سجّلوه دلوقتي</Link>.</Notice>
      )}
      {rows && (
        <section className="mt-10">
          <h2 className="text-2xl font-bold mb-6">الأكل الجاي</h2>
          {!coming.length ? (
            <Empty title="مفيش أكل جاي دلوقتي">أول ما مطعم يحجز لكم تبرع هيظهر هنا، وهيوصلكم إشعار.</Empty>
          ) : (
            <motion.ul variants={stagger} initial="hidden" animate="show" className="grid md:grid-cols-2 gap-4">
              {coming.map((r) => {
                const ph = PHASE[r.phase] || PHASE.pending
                return (
                  <motion.li key={r.id} variants={rise}>
                    <Link to={'/app/reservations/' + r.id} className="panel block p-6 transition hover:-translate-y-1 duration-500">
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <div className="text-sm text-soft mb-1 truncate">من <bdi>{r.donor_name}</bdi></div>
                          <h3 className="text-xl font-bold truncate">{r.food_type}</h3>
                        </div>
                        <span className={'chip shrink-0 ' + ph.cls}>{ph.label}</span>
                      </div>
                      <div className="mt-5 text-3xl font-bold">{r.quantity.toLocaleString('ar-EG-u-nu-latn')}<span className="text-base font-medium text-soft"> وجبة</span></div>
                    </Link>
                  </motion.li>
                )
              })}
            </motion.ul>
          )}
        </section>
      )}
    </>
  )
}

export default function Dashboard() {
  const { me } = useAuth()
  return me.role === 'charity' ? <CharityHome user={me} /> : <DonorHome />
}

function DonorHome() {
  const { me: user, meta } = useAuth()
  const nav = useNavigate()
  const [sum, setSum] = useState(null)
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')
  const [needs, setNeeds] = useState([])

  useEffect(() => {
    Promise.all([api.get('/summary'), api.get('/donations')])
      .then(([s, d]) => { setSum(s); setRows(d) })
      .catch((e) => setError(e.message))
    api.get('/needs').then(setNeeds).catch(() => {})
  }, [])

  const admin = user.role === 'admin'
  const stats = sum && [
    ['وجبات متاحة دلوقتي', sum.available_meals, 'text-mint'],
    ['وجبات مطلوبة للجهات', sum.needed_meals, 'text-coral'],
    ['حجوزات شغالة', sum.active_reservations, 'text-sky'],
    ['وجبات اتسلّمت', sum.delivered, 'text-ink'],
  ]
  const shown = (rows || []).filter((r) => filter === 'all' || r.display_status === filter)

  return (
    <>
      <PageHead kicker={hello()} title={user.display_name}
        action={<Link to="/app/donate" className="btn-coral">تبرع جديد <span aria-hidden="true">+</span></Link>}>
        {admin ? 'دي الصورة كاملة لكل التبرعات والحجوزات على المنصة.' : 'هنا تبرعاتك وحالة كل واحد فيهم.'}
      </PageHead>

      {error && <Notice tone="error">{error}</Notice>}
      {!sum && !error && <div className="grid gap-10"><div className="grid grid-cols-2 xl:grid-cols-4 gap-4">{[0, 1, 2, 3].map((i) => <div key={i} className="panel p-7 grid gap-4"><Skel className="h-10 w-20" /><Skel className="h-4 w-32" /></div>)}</div><Skel className="h-[340px] rounded-[28px]" /><SkelCards n={4} /></div>}

      {stats && (
        <motion.div variants={stagger} initial="hidden" animate="show" className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-14">
          {stats.map(([label, v, tone]) => (
            <motion.div key={label} variants={rise} className="panel p-6 sm:p-7">
              <div className={'text-[clamp(30px,3.4vw,44px)] font-bold leading-none ' + tone}><CountUp value={v} /></div>
              <div className="text-soft mt-3 text-[15px]">{label}</div>
            </motion.div>
          ))}
        </motion.div>
      )}

      {rows && (
        <motion.section initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, delay: 0.2, ease: [0.16, 1, 0.3, 1] }} className="mb-14">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
            <div><h2 className="text-2xl font-bold">الخريطة دلوقتي</h2><p className="text-soft mt-1">التبرعات المتاحة والجهات اللي محتاجة، على مباني مدينة نصر الحقيقية.</p></div>
            <div className="flex gap-4 text-sm text-soft">
              <span className="flex items-center gap-2"><i className="size-2.5 rounded-full bg-amber" />تبرع متاح</span>
              <span className="flex items-center gap-2"><i className="size-2.5 rounded-full bg-mint" />جهة محتاجة</span>
            </div>
          </div>
          <CityPanel className="h-[clamp(320px,52vh,540px)] rounded-[28px] border border-line"
            markers={[
              ...rows.filter((r) => r.display_status === 'available' && r.remaining_quantity > 0 && r.latitude).map((r) => ({ id: 'd' + r.id, lat: r.latitude, lon: r.longitude, color: '#f0a02a', size: 1.2, label: (r.pickup_place_name || r.donor_name), sub: r.remaining_quantity.toLocaleString('ar-EG-u-nu-latn') + ' وجبة' })),
              ...needs.filter((x) => (x.effective_status || 'active') === 'active').map((x) => ({ id: 'n' + x.id, lat: x.latitude, lon: x.longitude, color: '#2a9d82' })),
            ]}
            onPick={(id) => id.startsWith('d') && nav('/app/donations/' + id.slice(1))}
            focus="fit" />
        </motion.section>
      )}

      {rows && (
        <section>
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <h2 className="text-2xl font-bold">{admin ? 'كل التبرعات' : 'تبرعاتك'}</h2>
            <div className="flex gap-2 flex-wrap">
              {[['all', 'الكل'], ['available', 'متاح'], ['reserved', 'محجوز'], ['expired', 'انتهى']].map(([k, l]) => (
                <button key={k} onClick={() => setFilter(k)} className={'chip px-4 py-2 text-sm transition ' + (filter === k ? 'bg-ink text-white' : 'bg-white border border-line text-soft hover:text-ink')}>{l}</button>
              ))}
            </div>
          </div>

          {!rows.length && (
            <Empty title="لسه مفيش تبرعات" action={<Link to="/app/donate" className="btn-dark mt-2">سجّل أول تبرع</Link>}>
              أول ما تسجّل تبرع هيظهر هنا، ومعاه الجهات المقترحة.
            </Empty>
          )}
          {!!rows.length && !shown.length && <p className="text-soft py-10 text-center">مفيش تبرعات بالحالة دي.</p>}

          <motion.ul key={filter} variants={stagger} initial="hidden" animate="show" className="grid grid-cols-[minmax(0,1fr)] md:grid-cols-2 gap-4">
            {shown.map((r) => {
              const st = DSTATUS[r.display_status] || DSTATUS.available
              const used = r.original_quantity - r.remaining_quantity
              return (
                <motion.li key={r.id} variants={rise}>
                  <Link to={'/app/donations/' + r.id} className="panel group block p-6 transition hover:-translate-y-1 hover:shadow-[0_24px_60px_#1b24271a] duration-500">
                    <div className="flex items-start justify-between gap-4">
                      <img src={foodPhoto(r.food_category)} alt="" loading="lazy" className="size-14 rounded-2xl object-cover shrink-0 transition duration-500 group-hover:scale-105 group-hover:-rotate-3" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm text-mute mb-1 truncate">#{r.id} · <bdi>{r.pickup_place_name || r.donor_name}</bdi></div>
                        <h3 className="text-xl font-bold truncate">{r.food_type}</h3>
                      </div>
                      <span className={'chip shrink-0 ' + st.cls}>{st.label}</span>
                    </div>
                    <div className="mt-6 flex items-end justify-between gap-4">
                      <div>
                        <div className="text-3xl font-bold leading-none">{r.remaining_quantity.toLocaleString('ar-EG-u-nu-latn')}<span className="text-base font-medium text-soft"> / {r.original_quantity.toLocaleString('ar-EG-u-nu-latn')} وجبة</span></div>
                        <div className="text-sm text-soft mt-2">آخر استلام {fmtDate(r.pickup_deadline)}</div>
                      </div>
                      <span className="size-11 rounded-full border border-line grid place-items-center transition group-hover:bg-ink group-hover:text-white group-hover:border-ink" aria-hidden="true">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
                      </span>
                    </div>
                    <div className="mt-5 h-1.5 rounded-full bg-ink/8 overflow-hidden">
                      <motion.div className="h-full bg-mint rounded-full" initial={{ width: 0 }} animate={{ width: (used / r.original_quantity) * 100 + '%' }} transition={{ duration: 1.2, delay: 0.3, ease: [0.16, 1, 0.3, 1] }} />
                    </div>
                    <div className="text-xs text-mute mt-2">{used ? `اتحجز ${used.toLocaleString('ar-EG-u-nu-latn')} وجبة` : 'لسه ما اتحجزش'}{r.food_category && meta?.food_types?.[r.food_category] ? ' · ' + meta.food_types[r.food_category] : ''}</div>
                  </Link>
                </motion.li>
              )
            })}
          </motion.ul>
        </section>
      )}
    </>
  )
}

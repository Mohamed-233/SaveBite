import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import * as THREE from 'three'
import { api } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { loadCity, createCity, toXZ, at } from '../lib/city.js'
import { Notice, PHASE, Spinner, Skel } from '../components/ui.jsx'
import { Actions, Timeline } from './Reservations.jsx'

const n = (v) => Number(v || 0).toLocaleString('ar-EG-u-nu-latn')
const km = (m) => (m / 1000).toLocaleString('ar-EG-u-nu-latn', { maximumFractionDigits: 1 })
const NAMES = ['الأقصر', 'بديل 1', 'بديل 2']

const AVG_MS = 25 / 3.6 // average city delivery speed, 25 km/h
const SPEEDS = [1, 10, 30]
const smooth = (x) => x * x * (3 - 2 * x)
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// A small film of the delivery: an overview of the route, then the camera drops
// behind the van and follows it street by street, pulling out now and then to
// show where it is, and rises again when it arrives.
function useRouteScene(canvas, routes, pick, ctl, onTick) {
  const engine = useRef(null)
  const [ready, setReady] = useState(false)
  const flats = useRef([])
  useEffect(() => {
    if (!routes) return
    let dead = false, off = null
    loadCity().then((city) => {
      if (dead) return
      const e = createCity(canvas.current, city, { quality: 'high' })
      engine.current = e
      flats.current = routes.map((r) => r.coordinates.flatMap(([lat, lon]) => toXZ(lat, lon)))
      const cam = new THREE.Vector3(-4600, 2500, 5000), look = new THREE.Vector3()
      const want = new THREE.Vector3(), wantLook = new THREE.Vector3(), over = new THREE.Vector3(), overLook = new THREE.Vector3()
      const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
      const sim = { s: 0, v: 0, phase: 'overview', since: 0, info: null, metres: 1, tick: 0 }

      e.frameRoute = (i) => {
        e.setRoutes(flats.current, i)
        const R = e.route(), f = R.p
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
        for (let k = 0; k < f.length; k += 2) { x0 = Math.min(x0, f[k]); x1 = Math.max(x1, f[k]); z0 = Math.min(z0, f[k + 1]); z1 = Math.max(z1, f[k + 1]) }
        const span = Math.max(x1 - x0, z1 - z0, 600)
        overLook.set((x0 + x1) / 2, 0, (z0 + z1) / 2)
        over.copy(overLook).add(new THREE.Vector3(-0.5, 0.8, 0.95).multiplyScalar(span * 0.85 + 350))
        sim.info = R; sim.metres = routes[i].distance_m / R.L
        e.restart()
      }
      e.restart = () => { sim.s = 0; sim.v = 0; sim.phase = 'overview'; sim.since = 0; e.setVan(0); e.setDrawn(0) }

      let lastT = null
      off = e.onFrame((t) => {
        const dt = lastT === null ? 0 : Math.min(t - lastT, 0.05); lastT = t
        const R = sim.info; if (!R) return
        const st = ctl.current
        sim.since += dt

        // move the van
        if (sim.phase === 'overview' && sim.since > (st.mode === 'top' ? 0.6 : 2.4)) { sim.phase = 'drive'; sim.since = 0 }
        if (sim.phase === 'drive' && st.playing) {
          at(R.p, R.d, sim.s, a); at(R.p, R.d, Math.min(sim.s + 12, R.L), b); at(R.p, R.d, Math.min(sim.s + 40, R.L), c)
          const h1 = Math.atan2(b.z - a.z, b.x - a.x), h2 = Math.atan2(c.z - b.z, c.x - b.x)
          const turn = Math.abs(Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1)))
          const target = (AVG_MS / sim.metres) * (turn > 0.6 ? 0.45 : turn > 0.3 ? 0.7 : 1.15) * st.speed
          sim.v += (target - sim.v) * Math.min(dt * 1.5, 1)
          sim.s = Math.min(sim.s + sim.v * dt, R.L)
          if (sim.s >= R.L) { sim.phase = 'arrived'; sim.since = 0 }
        }
        if (sim.phase === 'arrived' && sim.since > 6 && st.loop) e.restart()
        const k = sim.s / R.L
        e.setVan(k); e.setDrawn(k)

        // the camera
        at(R.p, R.d, sim.s, a)
        at(R.p, R.d, Math.min(sim.s + 25, R.L), b)
        const hx = b.x - a.x, hz = b.z - a.z, hl = Math.hypot(hx, hz) || 1
        let rate = 1.6
        if (st.mode === 'top' || sim.phase === 'overview' && sim.since < 1.2) { want.copy(over); wantLook.copy(overLook); rate = 1.4 }
        else if (sim.phase === 'arrived') {
          const ang = sim.since * 0.18
          want.set(a.x + Math.cos(ang) * 420, 420, a.z + Math.sin(ang) * 420); wantLook.copy(a); rate = 1.1
        } else {
          // close chase most of the time, a pull-out every 14 seconds
          const cyc = (sim.since % 14) / 14
          const out = sim.phase === 'drive' ? smooth(Math.min(Math.max((cyc - 0.62) / 0.12, 0), 1)) * smooth(Math.min(Math.max((0.98 - cyc) / 0.1, 0), 1)) : 0
          const side = Math.sin(t * 0.22) * 0.6
          const D = 150 + out * 520, H = 175 + out * 700
          const bx = -hx / hl, bz = -hz / hl
          const ox = bx * Math.cos(side) - bz * Math.sin(side), oz = bx * Math.sin(side) + bz * Math.cos(side)
          want.set(a.x + ox * D, H, a.z + oz * D)
          wantLook.set(a.x + hx / hl * (20 + out * 60), 4, a.z + hz / hl * (20 + out * 60))
          rate = sim.phase === 'overview' ? 1.1 : 2.2
        }
        const f1 = 1 - Math.exp(-dt * rate), f2 = 1 - Math.exp(-dt * rate * 1.8)
        cam.lerp(want, f1); look.lerp(wantLook, f2)
        e.lookFrom(cam, look)

        if ((sim.tick += dt) > 0.2) { sim.tick = 0; onTick.current?.({ metres: sim.s * sim.metres, total: R.L * sim.metres, phase: sim.phase, kmh: sim.v * sim.metres * 3.6 / (st.speed || 1) }) }
      })
      e.frameRoute(pick)
      setReady(true)
    }).catch(() => setReady(true))
    return () => { dead = true; off?.(); engine.current?.destroy(); engine.current = null }
  }, [routes]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { engine.current?.frameRoute?.(pick) }, [pick])
  return { ready, restart: () => engine.current?.restart?.() }
}

const Icon = ({ d, size = 18 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
const mins = (sec) => { const m = Math.max(1, Math.round(sec / 60)); return m.toLocaleString('ar-EG-u-nu-latn') + (m === 1 ? ' دقيقة' : m <= 10 ? ' دقايق' : ' دقيقة') }

function Hud({ hud, route, ctl, setCtl, restart }) {
  if (!hud || !route) return null
  const left = Math.max(hud.total - hud.metres, 0)
  let acc = 0, street = ''
  for (const d of route.directions) { acc += d.distance_m; if (acc >= hud.metres) { street = d.street; break } }
  const arrived = hud.phase === 'arrived'
  return (
    <div className="absolute bottom-4 inset-x-4 grid gap-2 sm:flex sm:items-end sm:justify-between">
      <div className="rounded-2xl bg-white/92 backdrop-blur px-4 py-3 shadow-sm min-w-0 sm:max-w-[60%]">
        <div className="text-[13px] text-mute">{arrived ? 'وصلت' : hud.phase === 'overview' ? 'الطريق' : 'العربية دلوقتي في'}</div>
        <div className="font-bold truncate">{arrived ? 'الأكل اتسلّم للجهة' : street || 'شوارع مدينة نصر'}</div>
        <div className="mt-2 h-1.5 rounded-full bg-ink/8 overflow-hidden"><div className="h-full bg-coral rounded-full" style={{ width: (hud.metres / hud.total * 100) + '%' }} /></div>
        <div className="mt-1.5 text-[13px] text-soft flex gap-3 tabular-nums">
          <span>فاضل {km(left)} كم</span>
          <span>حوالي {mins(left / AVG_MS)}</span>
          {hud.phase === 'drive' && <span>{n(Math.round(hud.kmh))} كم/س</span>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 rounded-full bg-white/92 backdrop-blur p-1.5 shadow-sm self-end">
        <button onClick={() => setCtl({ playing: !ctl.playing })} aria-label={ctl.playing ? 'إيقاف' : 'تشغيل'} className="size-9 grid place-items-center rounded-full bg-ink text-white">
          {ctl.playing ? <Icon d="M9 5v14M15 5v14" /> : <Icon d="M8 5l11 7-11 7z" />}
        </button>
        <button onClick={restart} aria-label="من الأول" className="size-9 grid place-items-center rounded-full hover:bg-ink/6"><Icon d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5" /></button>
        <span className="w-px h-6 bg-line mx-0.5" />
        {SPEEDS.map((x) => (
          <button key={x} onClick={() => setCtl({ speed: x })} aria-pressed={ctl.speed === x}
            className={'h-9 px-3 rounded-full text-sm font-semibold transition ' + (ctl.speed === x ? 'bg-ink text-white' : 'hover:bg-ink/6 text-soft')}>
            {x === 1 ? 'السرعة الحقيقية' : '×' + x.toLocaleString('ar-EG-u-nu-latn')}
          </button>
        ))}
        <span className="w-px h-6 bg-line mx-0.5" />
        <button onClick={() => setCtl({ mode: ctl.mode === 'chase' ? 'top' : 'chase' })} className="h-9 px-3 rounded-full text-sm font-semibold hover:bg-ink/6">
          {ctl.mode === 'chase' ? 'من فوق' : 'تابع العربية'}
        </button>
      </div>
    </div>
  )
}

export default function RouteView() {
  const { id } = useParams()
  const charity = useAuth().me.role === 'charity'
  const canvas = useRef(null)
  const [data, setData] = useState(null)
  const [res, setRes] = useState(null)
  const [error, setError] = useState('')
  const [pick, setPick] = useState(0)

  useEffect(() => {
    api.get('/reservations').then((all) => {
      const r = all.find((x) => String(x.id) === String(id))
      if (!r) throw new Error('الحجز ده مش موجود أو مش من حجوزاتك.')
      setRes(r)
      if (r.phase === 'cancelled') return
      return api.get(`/reservations/${id}/routes`).then(setData)
    }).catch((e) => setError(e.message))
  }, [id])
  const [ctl, setCtlState] = useState(() => ({ playing: !reduceMotion(), speed: 30, mode: reduceMotion() ? 'top' : 'chase', loop: true }))
  const ctlRef = useRef(ctl); ctlRef.current = ctl
  const setCtl = (x) => setCtlState((c) => ({ ...c, ...x }))
  const [hud, setHud] = useState(null)
  const tick = useRef(setHud); tick.current = setHud
  const { ready, restart } = useRouteScene(canvas, data?.routes, pick, ctlRef, tick)
  const route = data?.routes?.[pick]

  if (error && !res) return <div className="grid gap-6 justify-items-start"><Notice tone="error">{error}</Notice><Link to="/app/reservations" className="btn-light">ارجع للحجوزات</Link></div>
  if (!res) return <div className="grid gap-6"><Skel className="h-4 w-40" /><Skel className="h-12 w-[28rem] max-w-full" /><div className="grid xl:grid-cols-[minmax(0,1fr)_360px] gap-6"><Skel className="h-[62vh] rounded-[28px]" /><Skel className="h-80 rounded-[28px]" /></div></div>

  return (
    <>
      <Link to="/app/reservations" className="btn-ghost ph-top -ms-4 mb-4">→ {charity ? 'الأكل الجاي' : 'كل الحجوزات'}</Link>
      <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
        <div className="ph-top">
          <div className="flex items-center gap-3 mb-3"><span className={'chip ' + PHASE[res.phase].cls}>{PHASE[res.phase].label}</span><span className="text-sm text-mute">حجز #{n(res.id)}</span></div>
          <h1 className="h-serif text-[clamp(28px,3.4vw,42px)] leading-tight"><bdi>{res.donor_name}</bdi> <span className="text-coral">←</span> <bdi>{res.recipient_name}</bdi></h1>
          <p className="text-soft mt-2">{n(res.quantity)} وجبة {res.food_type}</p>
        </div>
        {/* the restaurant's own picture of the food, when they added one */}
        {res.has_photo && <img src={`/api/donations/${res.donation_id}/photo`} alt={'صورة الأكل: ' + res.food_type} loading="lazy"
          className="ph-top h-24 w-32 rounded-2xl object-cover ring-1 ring-line" onError={(e) => { e.currentTarget.style.display = 'none' }} />}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
        <section className="relative rounded-[28px] overflow-hidden border border-line h-[62vh] xl:h-[calc(100vh-260px)] min-h-[380px] bg-[linear-gradient(#7fa9d3,#f7dfc4_55%,#efd6bb)]">
          {res.phase === 'cancelled' ? (
            <div className="absolute inset-0 grid place-items-center text-soft p-8 text-center">الحجز ده اتلغى، فمفيش طريق.</div>
          ) : (
            <>
              <canvas ref={canvas} className="size-full block" role="img" aria-label="الطريق من المطعم للجهة على مجسم مدينة نصر" />
              <AnimatePresence>{(!ready || !data) && !error && (
                <motion.div exit={{ opacity: 0 }} className="absolute inset-0 grid place-items-center bg-paper/40 backdrop-blur-sm text-soft"><div className="grid justify-items-center gap-3"><Spinner /><span className="text-sm">بنحسب أقصر طريق على شوارع مدينة نصر…</span></div></motion.div>
              )}</AnimatePresence>
              {error && <div className="absolute inset-x-4 top-4"><Notice tone="error">{error}</Notice></div>}
              {data && (
                <div className="absolute top-4 inset-x-4 flex flex-wrap gap-2">
                  {data.routes.map((r, i) => (
                    <button key={i} onClick={() => setPick(i)} aria-pressed={pick === i}
                      className={'rounded-full px-4 h-11 text-sm font-semibold backdrop-blur transition shadow-sm ' + (pick === i ? 'bg-ink text-white' : 'bg-white/85 text-ink hover:bg-white')}>
                      {NAMES[i]} · {km(r.distance_m)} كم
                    </button>
                  ))}
                </div>
              )}
              <div className="absolute top-[68px] inset-x-4 hidden md:flex flex-wrap gap-2 text-[13px] pointer-events-none">
                <span className="rounded-full bg-white/85 backdrop-blur px-3 py-1 flex items-center gap-2"><i className="size-2.5 rounded-full bg-amber" /><bdi>{res.donor_name}</bdi></span>
                <span className="rounded-full bg-white/85 backdrop-blur px-3 py-1 flex items-center gap-2"><i className="size-2.5 rounded-full bg-mint" /><bdi>{res.recipient_name}</bdi></span>
              </div>
              {ready && <Hud hud={hud} route={route} ctl={ctl} setCtl={setCtl} restart={restart} />}
            </>
          )}
        </section>

        <aside className="grid gap-4">
          <div className="panel p-6">
            <h2 className="font-bold mb-5">حالة التوصيل</h2>
            <Timeline r={res} />
            <div className="mt-6"><Actions r={res} onDone={setRes} size="flex-1" /></div>
          </div>
          {route && (
            <div className="panel p-6">
              <div className="flex items-baseline justify-between mb-4">
                <h2 className="font-bold">الاتجاهات</h2>
                <span className="text-sm text-soft">{km(route.distance_m)} كم</span>
              </div>
              <AnimatePresence mode="wait">
                <motion.ol key={pick} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="grid gap-1 max-h-[360px] overflow-y-auto -me-2 pe-2" tabIndex={0} role="region" aria-label="خطوات الطريق">
                  {route.directions.map((s, i) => (
                    <motion.li key={i} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.03 * i }}
                      className="grid grid-cols-[28px_minmax(0,1fr)_auto] gap-3 items-start py-2.5 border-b border-line last:border-0 text-[15px]">
                      <span className="size-7 rounded-full bg-sand text-xs font-bold grid place-items-center">{n(i + 1)}</span>
                      <span>{s.action} <b>{s.street}</b></span>
                      <span className="text-sm text-soft tabular-nums">{s.distance_m >= 1000 ? km(s.distance_m) + ' كم' : n(Math.round(s.distance_m)) + ' م'}</span>
                    </motion.li>
                  ))}
                  {!route.directions.length && <li className="text-soft">مفيش اتجاهات تفصيلية للطريق ده.</li>}
                </motion.ol>
              </AnimatePresence>
            </div>
          )}
        </aside>
      </div>
    </>
  )
}

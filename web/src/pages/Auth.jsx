import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion, useAnimationControls } from 'motion/react'
import * as THREE from 'three'
import { api } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { loadCity, createCity } from '../lib/city.js'
import { Logo, Spinner } from '../components/ui.jsx'
import { Mark } from '../components/SearchBox.jsx'
import { search } from '../lib/search.js'

const EASE = [0.16, 1, 0.3, 1]
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// The real city turns slowly behind everything; it fades in once it is drawn.
function CityBackdrop() {
  const ref = useRef(null)
  const [on, setOn] = useState(false)
  useEffect(() => {
    let engine = null, dead = false
    loadCity().then((city) => {
      if (dead) return
      engine = createCity(ref.current, city, { quality: 'low' })
      engine.orbitAround(new THREE.Vector3(-300, 0, -150), 2700, 1350, 0.022)
      setTimeout(() => !dead && setOn(true), 250)
    }).catch(() => {})
    return () => { dead = true; engine?.destroy() }
  }, [])
  return (
    <div className="absolute inset-0 overflow-hidden bg-[linear-gradient(#7fa9d3,#f7dfc4_55%,#efd6bb)]">
      <canvas ref={ref} aria-hidden="true" className={'size-full block transition-opacity duration-[1.8s] ' + (on ? 'opacity-100' : 'opacity-0')} />
    </div>
  )
}

const ICONS = {
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0',
  store: 'M3 10h18l-1.5-5h-15zM5 10v10h14V10M9 20v-5h6v5',
  lock: 'M6 11h12v10H6zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11',
  eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  eyeOff: 'M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2',
  check: 'M5 12.5l4.5 4.5L19 7.5',
}
const Svg = ({ d, className = '' }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}><path d={d} /></svg>
)

// Input with a label that floats up, an icon, and an optional trailing control.
function Field({ id, label, icon, hint, invalid, trailing, onFocus, onBlur, ...props }) {
  const [focus, setFocus] = useState(false)
  const up = focus || !!props.value
  return (
    <div>
      <div className={'relative rounded-2xl bg-white border transition-[border-color,box-shadow] duration-300 ' +
        (invalid ? 'border-coral shadow-[0_0_0_4px_#e4572e1a]' : focus ? 'border-ink shadow-[0_0_0_4px_#1b24270d]' : 'border-line hover:border-ink/25')}>
        <span className={'absolute top-1/2 -translate-y-1/2 start-4 transition-colors duration-300 ' + (focus ? 'text-ink' : 'text-mute')}><Svg d={ICONS[icon]} /></span>
        <label htmlFor={id} className={'absolute start-12 pointer-events-none origin-[right_center] transition-all duration-300 ease-[cubic-bezier(.16,1,.3,1)] ' +
          (up ? 'top-2.5 text-xs font-semibold text-soft' : 'top-1/2 -translate-y-1/2 text-[15px] text-mute')}>{label}</label>
        <input id={id} {...props} onFocus={(e) => { setFocus(true); onFocus?.(e) }} onBlur={(e) => { setFocus(false); onBlur?.(e) }} aria-invalid={invalid || undefined}
          className="w-full h-[60px] bg-transparent outline-none rounded-2xl ps-12 pe-12 pt-5 text-[16px]" />
        {trailing && <span className="absolute top-1/2 -translate-y-1/2 end-2">{trailing}</span>}
      </div>
      <AnimatePresence initial={false}>
        {hint && (
          <motion.p initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            className={'text-[13px] px-1 overflow-hidden ' + (invalid ? 'text-coral-dark' : 'text-soft')}><span className="block pt-1.5">{hint}</span></motion.p>
        )}
      </AnimatePresence>
    </div>
  )
}

const LATIN = { ا: 'a', أ: 'a', إ: 'e', آ: 'a', ب: 'b', ت: 't', ث: 'th', ج: 'g', ح: 'h', خ: 'kh', د: 'd', ذ: 'z', ر: 'r', ز: 'z', س: 's', ش: 'sh', ص: 's', ض: 'd', ط: 't', ظ: 'z', ع: 'a', غ: 'gh', ف: 'f', ق: 'k', ك: 'k', ل: 'l', م: 'm', ن: 'n', ه: 'h', ة: 'a', و: 'o', ؤ: 'o', ي: 'y', ى: 'a', ئ: 'e', ء: '' }
// A username suggestion from the restaurant's name: "بيتزا هت" -> "beytza.ht" style.
function suggestUsername(name) {
  let u = ''
  for (const c of name.trim().toLowerCase()) u += c in LATIN ? LATIN[c] : /[a-z0-9]/.test(c) ? c : /[٠-٩]/.test(c) ? String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)) : /\s|-/.test(c) ? '.' : ''
  u = u.replace(/\.+/g, '.').replace(/^[._-]+|[._-]+$/g, '').slice(0, 30)
  return u.length >= 3 ? u : ''
}
const NAME_FIELDS = (p) => [p.name, p.address]

function strength(pw) {
  if (!pw) return 0
  let s = pw.length >= 12 ? 1 : 0
  if (pw.length >= 16) s++
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++
  return Math.max(pw.length >= 12 ? 1 : 0, Math.min(s, 4))
}
const STRENGTH = [['', ''], ['مقبولة', 'bg-amber'], ['كويسة', 'bg-amber'], ['قوية', 'bg-mint'], ['قوية جدًا', 'bg-mint']]

// No mail server: the request reaches the administrator, who sets a new password and tells you.
function Forgot({ initial, onClose }) {
  const [u, setU] = useState(initial || '')
  const [note, setNote] = useState('')
  const [state, setState] = useState('') // '', 'busy', 'sent', or an error
  const send = async (e) => {
    e.preventDefault(); if (!u.trim()) return
    setState('busy')
    try { await api.post('/password-reset-request', { username: u.trim(), note }); setState('sent') } catch (err) { setState(err.message) }
  }
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [onClose])
  return (
    <motion.div className="fixed inset-0 z-50 grid place-items-center p-4 bg-ink/40 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div role="dialog" aria-modal="true" aria-labelledby="fg-t" initial={{ y: 20, scale: 0.97 }} animate={{ y: 0, scale: 1 }} exit={{ y: 10, scale: 0.98 }} transition={{ duration: 0.35, ease: EASE }}
        className="w-full max-w-md rounded-[28px] bg-paper p-7 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 id="fg-t" className="text-xl font-bold">نسيت كلمة المرور؟</h2>
        {state === 'sent' ? (<>
          <p className="text-soft mt-3">طلبك وصل للإدارة. هيحطوا لك كلمة مرور جديدة ويبلغوك بيها.</p>
          <button className="btn-dark mt-6 w-full" onClick={onClose}>تمام</button>
        </>) : (
          <form onSubmit={send} className="grid gap-4 mt-3">
            <p className="text-soft">ابعت اسم المستخدم، والإدارة هتعمل لك كلمة مرور جديدة.</p>
            <label className="field"><span>اسم المستخدم</span><input className="input" dir="ltr" autoFocus value={u} onChange={(e) => setU(e.target.value)} maxLength={60} /></label>
            <label className="field"><span>إزاي نوصلك؟ (رقم تليفون مثلًا، اختياري)</span><input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} /></label>
            {state && state !== 'busy' && <p role="alert" className="text-coral-dark text-sm">{state}</p>}
            <div className="flex gap-2 justify-end"><button type="button" className="btn-ghost" onClick={onClose}>إلغاء</button><button className="btn-dark" disabled={state === 'busy' || !u.trim()}>{state === 'busy' ? <Spinner /> : 'ابعت الطلب'}</button></div>
          </form>
        )}
      </motion.div>
    </motion.div>
  )
}

export default function Auth({ mode }) {
  const { user, login, meta } = useAuth()
  const nav = useNavigate()
  const loc = useLocation()
  const register = mode === 'register'
  const back = loc.state?.from || '/app'
  const [f, setF] = useState({ username: '', display_name: '', password: '', confirm: '' })
  const [kind, setKind] = useState('restaurant') // or 'charity'
  const charity = register && kind === 'charity'
  const [pending, setPending] = useState(false)
  const [forgot, setForgot] = useState(false)
  const [show, setShow] = useState(false)
  const [caps, setCaps] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  const [touched, setTouched] = useState(false)
  const [catalogues, setCatalogues] = useState({})
  const catalogue = catalogues[kind] || null
  const [nameOpen, setNameOpen] = useState(false)
  const [nameActive, setNameActive] = useState(0)
  const [autoUser, setAutoUser] = useState('')
  useEffect(() => {
    if (register && !catalogue) api.get(kind === 'charity' ? '/charities' : '/restaurants').then((l) => setCatalogues((c) => ({ ...c, [kind]: l }))).catch(() => setCatalogues((c) => ({ ...c, [kind]: [] })))
  }, [register, kind]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setF((x) => ({ ...x, display_name: '' })) }, [kind])
  const nameHits = useMemo(() => (catalogue && f.display_name.trim() ? search(catalogue, f.display_name, NAME_FIELDS, { limit: 6 }) : []), [catalogue, f.display_name])
  const exact = catalogue?.find((p) => p.name.trim() === f.display_name.trim())
  const pickName = (p) => {
    const u = suggestUsername(p.name)
    setF((x) => ({ ...x, display_name: p.name, username: !x.username || x.username === autoUser ? u : x.username }))
    if (!f.username || f.username === autoUser) setAutoUser(u)
    setNameOpen(false)
  }
  const nameKey = (e) => {
    if (!nameOpen || !nameHits.length) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setNameActive((a) => Math.min(a + 1, nameHits.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setNameActive((a) => Math.max(a - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); pickName(nameHits[nameActive].item) }
    else if (e.key === 'Escape') setNameOpen(false)
  }
  const shake = useAnimationControls()

  useEffect(() => { if (user && !done) nav(back, { replace: true }) }, [user]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setError(''); setTouched(false) }, [mode])
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const onKey = (e) => setCaps(e.getModifierState?.('CapsLock'))

  const userOk = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{2,49}$/.test(f.username.trim())
  const pwScore = useMemo(() => strength(f.password), [f.password])
  const problems = register && touched ? {
    username: f.username && !userOk ? 'من 3 لـ 50 حرف إنجليزي أو رقم، وممكن . _ -' : '',
    display_name: !f.display_name.trim() ? (charity ? 'اختار الجمعية من القايمة' : 'اكتب اسم المطعم') : charity && !exact ? 'اختار الجمعية من القايمة' : '',
    password: f.password.length < 12 ? 'كلمة المرور لازم تكون 12 حرف على الأقل' : '',
    confirm: f.confirm && f.confirm !== f.password ? 'مش زي كلمة المرور' : '',
  } : {}

  const fail = (msg) => { setError(msg); if (!reduce()) shake.start({ x: [0, -10, 9, -6, 4, 0], transition: { duration: 0.5 } }) }
  const submit = async (e) => {
    e.preventDefault(); setTouched(true); setError('')
    if (register && (!userOk || f.password.length < 12 || f.password !== f.confirm || !f.display_name.trim() || (charity && !exact))) { fail('راجع الخانات اللي باللون الأحمر.'); return }
    setBusy(true)
    try {
      if (register) {
        await api.post('/register', { username: f.username.trim(), display_name: f.display_name.trim(), password: f.password, kind, place_id: charity ? exact.id : null })
        setPending(true); return // the administrator approves new accounts first
      }
      setDone(true)
      await login(f.username.trim(), f.password)
      setTimeout(() => nav(back, { replace: true }), reduce() ? 0 : 650)
    } catch (err) { setDone(false); fail(err.message) } finally { setBusy(false) }
  }

  const eye = (
    <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'} aria-pressed={show}
      className="size-10 grid place-items-center rounded-xl text-mute hover:text-ink hover:bg-ink/5 transition">
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={show ? 'off' : 'on'} initial={{ opacity: 0, scale: 0.6, rotate: -20 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} exit={{ opacity: 0, scale: 0.6, rotate: 20 }} transition={{ duration: 0.2 }}>
          <Svg d={show ? ICONS.eyeOff : ICONS.eye} />
        </motion.span>
      </AnimatePresence>
    </button>
  )

  const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.07, delayChildren: 0.25 } } }
  const rise = { hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: EASE } } }

  return (
    <div className="relative min-h-screen overflow-hidden bg-ink">
      <div className="fixed inset-0"><CityBackdrop /></div>
      <div className="fixed inset-0 bg-[linear-gradient(90deg,#1b2427cc_0%,#1b242755_40%,transparent_70%)] lg:bg-[linear-gradient(270deg,transparent_40%,#1b2427b3_100%)] pointer-events-none" />
      <div className="fixed inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-ink/70 to-transparent pointer-events-none" />

      <div className="relative min-h-screen grid lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] items-start">
        {/* form */}
        <section className="flex flex-col min-h-screen p-4 sm:p-6 lg:p-8">
          <motion.div initial={{ opacity: 0, y: 30, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.9, ease: EASE }}
            className="flex-1 flex flex-col rounded-[32px] bg-paper/[.94] backdrop-blur-xl border border-white/60 shadow-[0_40px_120px_-30px_#0008] px-6 sm:px-12 py-8 sm:py-10">
            <div className="flex items-center justify-between">
              <Link to="/" aria-label="SaveBite، الصفحة الرئيسية"><Logo /></Link>
              <Link to="/" className="text-sm text-soft hover:text-ink transition">الرئيسية ←</Link>
            </div>

            <div className="flex-1 grid content-center py-10">
              <div role="tablist" aria-label="نوع الدخول" className="relative grid grid-cols-2 p-1 rounded-full bg-ink/[.06] mb-10 w-full max-w-[320px]">
                {[['login', 'دخول', '/login'], ['register', 'حساب جديد', '/register']].map(([k, label, to]) => (
                  <Link key={k} to={to} replace role="tab" aria-selected={mode === k}
                    className={'relative h-11 grid place-items-center rounded-full text-[15px] font-semibold transition-colors duration-300 ' + (mode === k ? 'text-white' : 'text-soft hover:text-ink')}>
                    {mode === k && <motion.span layoutId="auth-tab" className="absolute inset-0 rounded-full bg-ink" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />}
                    <span className="relative">{label}</span>
                  </Link>
                ))}
              </div>

              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={mode} initial={{ opacity: 0, y: 12, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: 0.55, ease: EASE } }} exit={{ opacity: 0, y: -8, filter: 'blur(4px)', transition: { duration: 0.18 } }}>
                  <h1 className="h-serif text-[clamp(34px,4vw,48px)] leading-[1.15]">{register ? (charity ? 'سجّل جمعيتك.' : 'سجّل مطعمك في دقيقة.') : 'أهلًا بيك تاني.'}</h1>
                  <p className="text-soft text-[17px] mt-3 mb-8">{register ? (charity ? 'تابعوا الأكل اللي جايلكم، وأكّدوا الاستلام بنفسكم.' : 'حساب واحد للمطعم، وبعدها أي تبرع بياخد أقل من دقيقة.') : 'ادخل بحسابك عشان تسجّل تبرع أو تتابع توصيلاتك.'}</p>
                </motion.div>
              </AnimatePresence>

              <AnimatePresence>
                {meta && !meta.has_admin && (
                  <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mb-5 rounded-2xl bg-sky/8 text-sky px-4 py-3 text-[15px] font-medium">مفيش حساب إدارة لسه. شغّل SETUP_ADMIN.bat على الجهاز الأول.</motion.p>
                )}
                {error && (
                  <motion.div key="err" role="alert" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                    <div className="mb-5 flex items-start gap-3 rounded-2xl bg-coral/8 border border-coral/20 text-coral-dark px-4 py-3 text-[15px] font-medium">
                      <span className="mt-1 size-2 rounded-full bg-coral shrink-0" />{error}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {pending ? (
                <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE }} role="status" className="rounded-3xl bg-mint/10 border border-mint/30 p-6">
                  <div className="size-12 rounded-2xl bg-mint text-white grid place-items-center mb-4"><Svg d={ICONS.check} /></div>
                  <h2 className="text-xl font-bold">الحساب اتسجّل.</h2>
                  <p className="text-soft mt-2">الإدارة هتراجع الحساب وتوافق عليه. بعد الموافقة ادخل باسم المستخدم <bdi dir="ltr" className="font-semibold text-ink">{f.username.trim()}</bdi> وكلمة المرور اللي اخترتها.</p>
                  <Link to="/login" replace className="btn-dark mt-5">صفحة الدخول</Link>
                </motion.div>
              ) : (
              <motion.form animate={shake} onSubmit={submit} noValidate className="grid gap-4">
                <AnimatePresence initial={false}>
                  {register && (
                    <motion.div key="dn" initial={{ height: 0, opacity: 0, overflow: 'hidden' }} animate={{ height: 'auto', opacity: 1, transitionEnd: { overflow: 'visible' } }} exit={{ height: 0, opacity: 0, overflow: 'hidden' }} transition={{ duration: 0.45, ease: EASE }} className="relative z-20 -m-1 p-1">
                      <div role="radiogroup" aria-label="نوع الحساب" className="grid grid-cols-2 gap-2 mb-4">
                        {[['restaurant', 'مطعم', 'عندي أكل زيادة'], ['charity', 'جمعية أو دار رعاية', 'بستقبل أكل']].map(([k, t, d]) => (
                          <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}
                            className={'rounded-2xl border px-4 py-3 text-start transition-colors duration-300 ' + (kind === k ? 'border-ink bg-white shadow-[0_0_0_4px_#1b24270d]' : 'border-line hover:border-ink/25')}>
                            <span className="block font-semibold">{t}</span><span className="block text-[13px] text-soft">{d}</span>
                          </button>
                        ))}
                      </div>
                      <div className="relative">
                        <Field id="dn" icon="store" label={charity ? 'اسم الجمعية' : 'اسم المطعم'} value={f.display_name} maxLength={meta?.limits?.name || 100} autoComplete="off"
                          role="combobox" aria-expanded={nameOpen && !!nameHits.length} aria-controls="dn-list"
                          onChange={(e) => { set('display_name')(e); setNameOpen(true); setNameActive(0) }} onFocus={() => setNameOpen(true)} onBlur={() => setTimeout(() => setNameOpen(false), 120)} onKeyDown={nameKey}
                          invalid={!!problems.display_name} hint={problems.display_name || (exact ? '✓ موجود في دليل مدينة نصر' : charity && f.display_name.trim() && catalogue && !nameHits.length ? 'مش لاقيين الاسم ده. لو جمعيتكم مش في القايمة، كلّموا الإدارة.' : '')} />
                        <AnimatePresence>
                          {nameOpen && !exact && !!nameHits.length && (
                            <motion.ul id="dn-list" role="listbox" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4, transition: { duration: 0.12 } }} transition={{ duration: 0.22, ease: EASE }}
                              className="absolute z-30 inset-x-0 top-[64px] rounded-2xl bg-white border border-line p-1.5 shadow-[0_20px_50px_-20px_rgba(20,30,30,.35)] max-h-72 overflow-y-auto">
                              {nameHits[0].similar && <li className="px-3 pt-2 pb-1 text-xs font-semibold text-mute">أقرب الأسماء:</li>}
                              {nameHits.map((r, i) => (
                                <li key={r.item.id} role="option" aria-selected={i === nameActive}>
                                  <button type="button" onPointerDown={(e) => e.preventDefault()} onPointerMove={() => setNameActive(i)} onClick={() => pickName(r.item)}
                                    className={'w-full text-start rounded-xl px-3 py-2 transition-colors ' + (i === nameActive ? 'bg-ink/[.05]' : '')}>
                                    <span className="block font-semibold truncate">{r.similar ? <bdi>{r.item.name}</bdi> : <Mark text={r.item.name} query={f.display_name} />}</span>
                                    <span className="block text-[13px] text-mute truncate">{r.item.address || 'مدينة نصر'}</span>
                                  </button>
                                </li>
                              ))}
                            </motion.ul>
                          )}
                        </AnimatePresence>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
                <Field id="u" icon="user" label="اسم المستخدم" dir="ltr" autoComplete="username" autoCapitalize="none" spellCheck={false}
                  value={f.username} onChange={set('username')} invalid={!!problems.username} hint={problems.username || (register && f.username && f.username === autoUser ? (charity ? 'من اسم الجمعية، وتقدر تغيّره' : 'من اسم المطعم، وتقدر تغيّره') : '')} />
                <Field id="p" icon="lock" label="كلمة المرور" dir="ltr" type={show ? 'text' : 'password'} autoComplete={register ? 'new-password' : 'current-password'}
                  value={f.password} onChange={set('password')} onKeyUp={onKey} trailing={eye}
                  invalid={!!problems.password} hint={problems.password || (caps ? 'زرار Caps Lock شغال' : '')} />
                <AnimatePresence initial={false}>
                  {register && (
                    <motion.div key="cf" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.45, ease: EASE }} className="overflow-hidden -m-1 p-1 grid gap-4">
                      <div className="grid grid-cols-[repeat(4,minmax(0,1fr))_auto] gap-1.5 items-center px-1" aria-live="polite">
                        {[1, 2, 3, 4].map((i) => (
                          <span key={i} className="h-1.5 rounded-full bg-ink/10 overflow-hidden">
                            <motion.span className={'block h-full rounded-full ' + (STRENGTH[pwScore][1] || 'bg-ink/10')} initial={false} animate={{ width: pwScore >= i ? '100%' : '0%' }} transition={{ duration: 0.4, ease: EASE }} />
                          </span>
                        ))}
                        <span className="text-[13px] text-soft ms-2 min-w-14 text-end">{f.password ? (STRENGTH[pwScore][0] || `${f.password.length}/12`) : 'قوة الكلمة'}</span>
                      </div>
                      <Field id="c" icon="lock" label="أكّد كلمة المرور" dir="ltr" type={show ? 'text' : 'password'} autoComplete="new-password"
                        value={f.confirm} onChange={set('confirm')} invalid={!!problems.confirm} hint={problems.confirm}
                        trailing={f.confirm && f.confirm === f.password ? <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="size-10 grid place-items-center text-mint"><Svg d={ICONS.check} /></motion.span> : null} />
                    </motion.div>
                  )}
                </AnimatePresence>

                {!register && <div className="flex justify-end -mt-1"><button type="button" onClick={() => setForgot(true)} className="text-sm text-soft hover:text-ink underline-offset-4 hover:underline">نسيت كلمة المرور؟</button></div>}

                <button className={(done ? 'btn bg-mint text-white' : 'btn-dark') + ' mt-3 h-14 text-base'} disabled={busy || done}>
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span key={done ? 'done' : busy ? 'busy' : mode} className="flex items-center gap-2.5"
                      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.22 }}>
                      {done ? <><Svg d={ICONS.check} />أهلًا بيك</> : busy ? <Spinner /> : <>{register ? 'إنشاء الحساب' : 'دخول'}<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" /></svg></>}
                    </motion.span>
                  </AnimatePresence>
                </button>
              </motion.form>
              )}

              {!pending && <p className="mt-7 text-soft text-[15px]">
                {register ? 'عندك حساب بالفعل؟ ' : 'مطعمك لسه مش على SaveBite؟ '}
                <Link to={register ? '/login' : '/register'} replace className="font-semibold text-ink bg-[linear-gradient(var(--color-coral),var(--color-coral))] bg-no-repeat bg-[length:100%_2px] bg-bottom hover:bg-[length:0%_2px] transition-[background-size] duration-500">
                  {register ? 'ادخل من هنا' : 'سجّل مطعمك أو جمعيتك'}
                </Link>
              </p>}
            </div>

            <AnimatePresence>{forgot && <Forgot initial={f.username} onClose={() => setForgot(false)} />}</AnimatePresence>
            <p className="text-[13px] text-soft">بياناتك محفوظة على الجهاز اللي شغّال عليه SaveBite، وكلمة المرور متشفرة.</p>
          </motion.div>
        </section>

        {/* story over the city */}
        <aside className="hidden lg:flex flex-col justify-end sticky top-0 h-screen p-14 xl:p-20 text-white pointer-events-none">
          <motion.div variants={stagger} initial="hidden" animate="show" className="max-w-xl">
            <motion.div variants={rise} className="flex items-center gap-2.5 text-sm font-semibold text-white/80 mb-5"><span className="w-6 h-[1.5px] bg-coral" />مدينة نصر · القاهرة</motion.div>
            <motion.h2 variants={rise} className="h-serif text-[clamp(40px,4.4vw,64px)] leading-[1.15] [text-shadow:0_4px_40px_#0006]">كل وجبة زيادة<br />ليها عنوان.</motion.h2>
            <motion.div variants={rise} className="mt-10 grid grid-cols-3 gap-3">
              {[['1,307', 'مطعم في الكتالوج'], ['73', 'جمعية ودار رعاية'], ['29 ألف', 'مبنى على الخريطة']].map(([v, l]) => (
                <div key={l} className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 px-5 py-4">
                  <div className="text-2xl font-bold">{v}</div><div className="text-sm text-white/75 mt-1">{l}</div>
                </div>
              ))}
            </motion.div>
          </motion.div>
        </aside>
      </div>
    </div>
  )
}

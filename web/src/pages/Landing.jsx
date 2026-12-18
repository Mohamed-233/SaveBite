import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import * as THREE from 'three'
import Lenis from 'lenis'
import { useAuth } from '../lib/auth.jsx'
import { api } from '../lib/api.js'
import { loadCity, createCity, measure, at } from '../lib/city.js'
import '../styles/landing.css'

const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const LogoMark = ({ size = 30 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true"><path d="M8 24h32c-2 11-8 16-16 16S10 35 8 24Z" fill="#1b2427" /><path d="M26 20c-2-9 3-13 13-13-1 10-6 14-13 13Z" fill="#e4572e" /></svg>
)
const Words = ({ text }) => text.split(' ').map((w, i, a) => (
  <span key={i}><span className="w"><span style={{ transitionDelay: i * 0.06 + 's' }}>{w}</span></span>{i < a.length - 1 ? ' ' : ''}</span>
))

const CHAPTERS = [
  { k: 'المطعم', pos: 'bot', h: 'الأكل الزيادة بيتسجّل قبل ما المطعم يقفل.', p: 'نوع الأكل، وعدد الوجبات، وآخر ميعاد للاستلام. والموقع بيتاخد على طول من كتالوج فيه أكتر من 1,300 مطعم.', chips: [['أقل من دقيقة', 'وقت تسجيل التبرع'], ['5 أنواع', 'مطهي، مخبوزات، خضار…']] },
  { k: 'الترشيح', pos: 'mid left', h: '73 جمعية ودار رعاية، مترتبين على حسب الأحوج.', p: 'الترتيب بيعتمد على الاستعجال وميعاد الاحتياج وعدد الأفراد والمسافة. النظام بيرشّح، والقرار في الآخر بتاعك.' },
  { k: 'الطريق', pos: 'bot', h: 'أقصر طريق، على شوارع حقيقية.', p: 'خوارزمية A* بتدوّر على حوالي 11 ألف شارع في مدينة نصر وبتراعي الاتجاه الواحد وممنوعات اللف، وبتقترح طريقين كمان بدال.', chips: [['ROUTE', 'طول الطريق ده'], ['3 طرق', 'لكل توصيلة']] },
  { k: 'التسليم', pos: 'top left', h: 'وصل، واتسجّل.', p: 'الحجز بيتقفل، والكمية بتتخصم من التبرع، والجمعية بتستلم. وكل خطوة بتتسجّل بوقتها.' },
]
const WHO = [
  { t: 'للمطاعم', p: 'سجّل الفائض في خطوات قليلة وتابع حالته لحد ما يتسلّم.', bg: '#fdecd2', c: '#b06d08', d: 'M3 11h18M5 11a7 7 0 0 1 14 0M12 4V3M4 15h16l-1 4H5z', li: ['اختيار المطعم من الكتالوج بالموقع', 'ترشيح فوري لأنسب جهة', 'متابعة الحجز والتوصيل'] },
  { t: 'للجمعيات', p: 'احتياجك بيتسجّل مرة، والتبرعات المناسبة بتوصلك.', bg: '#d9f1ea', c: '#1f7a65', d: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z', li: ['عدد الأفراد ونوع الأكل المقبول', 'درجة الاستعجال وميعاد الاحتياج', 'ملاحظات الحساسية والأكل الخاص'] },
  { t: 'للإدارة', p: 'صورة كاملة لكل التبرعات والحجوزات والحسابات.', bg: '#e4e9f5', c: '#3b5294', d: 'M4 20V10M10 20V4M16 20v-7M22 20H2', li: ['إدارة حسابات المطاعم', 'تحديث احتياجات الجهات', 'نسخة احتياطية قبل أي مسح'] },
]
const WEIGHTS = [['الاستعجال', 50], ['قرب الميعاد', 20], ['عدد الأفراد', 15], ['الوجبات المطلوبة', 10], ['المسافة', 5]]
const FAQ = [
  ['مين يقدر يسجّل تبرع؟', 'أي مطعم عنده حساب على SaveBite. الحساب بيتعمل مرة واحدة باسم مستخدم وكلمة مرور.'],
  ['إيه أنواع الأكل اللي ينفع تتبرع بيها؟', 'وجبات مطهية، ومخبوزات، وخضار وفاكهة، ومواد غذائية معبأة. أي نوع تاني بيتراجع يدوي قبل ما يترشح لجهة.'],
  ['الطريق بيتحسب إزاي؟', 'بخوارزمية A* على شبكة شوارع مدينة نصر من OpenStreetMap، وبتراعي الشوارع الاتجاه الواحد وممنوعات اللف، ومعاها طريقين بدال.'],
  ['ينفع أحجز لأكتر من جهة من نفس التبرع؟', 'أيوه. التبرع بيتقسم، وكل حجز بيخصم الكمية بتاعته بس، والباقي بيفضل متاح.'],
  ['لو الحجز اتلغى بيحصل إيه؟', 'الكمية بترجع للتبرع على طول، ولو ميعاد الاستلام لسه ما فاتش بيرجع متاح لجهة تانية.'],
]
const STEPS = ['البداية', 'المطعم', 'الترشيح', 'الطريق', 'التسليم']


function ContactForm() {
  const [f, setF] = useState({ name: '', reach: '', message: '' })
  const [state, setState] = useState({ busy: false, done: false, error: '' })
  const send = async (e) => {
    e.preventDefault()
    setState({ busy: true, done: false, error: '' })
    try { await api.post('/contact', f); setState({ busy: false, done: true, error: '' }); setF({ name: '', reach: '', message: '' }) }
    catch (err) { setState({ busy: false, done: false, error: err.message }) }
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  return (
    <form className="contact card rv d1" id="contact" onSubmit={send}>
      <h3>تواصل معانا</h3>
      <label><span>اسمك</span><input required maxLength={80} value={f.name} onChange={set('name')} autoComplete="name" /></label>
      <label><span>رقم موبايل أو إيميل</span><input required maxLength={120} value={f.reach} onChange={set('reach')} dir="auto" /></label>
      <label><span>رسالتك</span><textarea required minLength={5} maxLength={1000} rows={4} value={f.message} onChange={set('message')} /></label>
      {state.error && <p className="err" role="alert">{state.error}</p>}
      {state.done && <p className="ok" role="status">وصلتنا رسالتك، وهنرد عليك قريب.</p>}
      <button className="btn main mag" disabled={state.busy}>{state.busy ? 'بيتبعت…' : 'ابعت'}</button>
    </form>
  )
}

export default function Landing() {
  const { user } = useAuth()
  const nav = useNavigate()
  const root = useRef(null)
  const canvas = useRef(null)
  const [progress, setProgress] = useState(0)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [route, setRoute] = useState(null)
  const lenisRef = useRef(null)

  // smooth scroll + reveal-on-view + magnetic buttons
  useEffect(() => {
    const el = root.current
    let lenis = null, raf = 0
    if (!reduce()) {
      lenis = new Lenis({ duration: 1.25, smoothWheel: true })
      lenisRef.current = lenis
      // photos drift a little slower than the page (parallax)
      const pics = [...el.querySelectorAll('.ph img')]
      const loop = (t) => {
        lenis.raf(t)
        for (const img of pics) {
          const r = img.parentElement.getBoundingClientRect()
          if (r.bottom < 0 || r.top > innerHeight) continue
          const k = (r.top + r.height / 2 - innerHeight / 2) / innerHeight
          img.style.transform = `translateY(${(k * -8).toFixed(2)}%) scale(1.14)`
        }
        raf = requestAnimationFrame(loop)
      }
      raf = requestAnimationFrame(loop)
    }
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('vis'); io.unobserve(e.target) } }), { threshold: 0.2 })
    el.querySelectorAll('.rv').forEach((n) => io.observe(n))
    const offs = []
    if (!reduce() && matchMedia('(pointer:fine)').matches) {
      el.querySelectorAll('.mag').forEach((b) => {
        const mv = (e) => { const r = b.getBoundingClientRect(); b.style.translate = ((e.clientX - r.left - r.width / 2) * 0.18) + 'px ' + ((e.clientY - r.top - r.height / 2) * 0.3) + 'px' }
        const lv = () => { b.style.translate = '0 0' }
        b.addEventListener('pointermove', mv); b.addEventListener('pointerleave', lv)
        offs.push(() => { b.removeEventListener('pointermove', mv); b.removeEventListener('pointerleave', lv) })
      })
    }
    return () => { cancelAnimationFrame(raf); lenis?.destroy(); lenisRef.current = null; io.disconnect(); offs.forEach((f) => f()) }
  }, [])

  // the 3D flight
  useEffect(() => {
    let engine = null, dead = false, off = null
    const el = root.current
    loadCity(setProgress).then((city) => {
      if (dead) return
      engine = createCity(canvas.current, city)
      const hero = city.routes[Math.min(10, city.routes.length - 1)]
      const d = measure(hero.p), L = d[d.length - 1]
      setRoute({ km: (hero.d / 1000).toFixed(1), from: hero.rn, to: hero.cn })
      engine.setRoutes([hero.p], 0)
      engine.showCharities(city.char)
      const q = (k) => at(hero.p, d, L * k, new THREE.Vector3())
      const hs = q(0), he = q(1), mid = q(0.5)
      const V = (x, y, z) => new THREE.Vector3(x, y, z)
      const camCurve = new THREE.CatmullRomCurve3([
        mid.clone().add(V(-4600, 2500, 5000)), hs.clone().add(V(-900, 560, 1050)), q(0.25).add(V(-1700, 1500, 2000)),
        q(0.6).add(V(-700, 500, 820)), he.clone().add(V(420, 420, 700)), mid.clone().add(V(-1600, 3600, 4200)),
      ], false, 'centripetal')
      const lookCurve = new THREE.CatmullRomCurve3([mid.clone(), hs.clone(), mid.clone(), q(0.78), he.clone(), mid.clone()], false, 'centripetal')

      const chapters = [...el.querySelectorAll('.ch')], steps = [...el.querySelectorAll('.steps span')]
      const hud = el.querySelector('.hud'), bar = el.querySelector('.prog'), navEl = el.querySelector('.lpnav'), page = el.querySelector('.page')
      const l1 = el.querySelector('#l1'), l2 = el.querySelector('#l2')
      const cp = new THREE.Vector3(), lp = new THREE.Vector3(), pv = new THREE.Vector3()
      const label = (node, pin, show) => {
        pin.userData.head.getWorldPosition(pv); pv.project(engine.camera)
        const x = (pv.x + 1) / 2 * innerWidth, y = (1 - pv.y) / 2 * innerHeight
        // never let a label sit on top of the chapter's text card
        const card = el.querySelector('.ch.on .txt>div')?.getBoundingClientRect()
        const hit = card && x > card.left - 120 && x < card.right + 120 && y > card.top - 20 && y < card.bottom + 90
        const vis = show && !hit && pv.z < 1 && Math.abs(pv.x) < 1.05 && Math.abs(pv.y) < 1.05
        node.classList.toggle('on', vis)
        const half = node.offsetWidth / 2 + 10
        if (vis) node.style.translate = Math.min(Math.max(x, half), innerWidth - half) + 'px ' + y + 'px'
      }
      const target = () => {
        const first = chapters[0].offsetTop, lastC = chapters[chapters.length - 1]
        const span = lastC.offsetTop + lastC.offsetHeight - innerHeight - first
        return Math.min(Math.max((scrollY - first) / span, 0), 1)
      }
      let u = 0
      off = engine.onFrame(() => {
        const goal = target(); u = reduce() ? goal : u + (goal - u) * 0.06
        camCurve.getPoint(u, cp); lookCurve.getPoint(u, lp); engine.lookFrom(cp, lp)
        engine.setDrawn(Math.min(Math.max((u - 0.2) / 0.56, 0), 1))
        const ci = Math.min(Math.round(u * 4), 4)
        chapters.forEach((c, i) => c.classList.toggle('on', i === ci)); steps.forEach((s, i) => s.classList.toggle('on', i === ci))
        const top = page.getBoundingClientRect().top
        hud.style.opacity = top < innerHeight * 0.9 ? 0 : 1
        label(l1, engine.pinA, (ci === 1 || ci === 3) && top > innerHeight * 0.5)
        label(l2, engine.pinB, ci >= 3 && top > innerHeight * 0.5)
        navEl.classList.toggle('solid', top < 80)
        bar.style.transform = 'scaleX(' + (scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)) + ')'
      })
      // stop drawing once the city is scrolled out of view
      const vis = new IntersectionObserver(([e]) => { if (e.isIntersecting) engine.resume(); else engine.pause() })
      vis.observe(el.querySelector('.flight'))
      const prevOff = off; off = () => { prevOff(); vis.disconnect() }
      setTimeout(() => !dead && setReady(true), reduce() ? 0 : 600)
    }).catch(() => { if (!dead) { setFailed(true); setReady(true) } })
    return () => { dead = true; off?.(); engine?.destroy() }
  }, [])

  const go = (e, id) => {
    const t = root.current.querySelector(id); if (!t) return
    e.preventDefault(); lenisRef.current ? lenisRef.current.scrollTo(t) : t.scrollIntoView({ behavior: 'smooth' })
  }
  const primary = user ? ['/app', 'افتح لوحتك'] : ['/register', 'سجّل مطعمك']

  return (
    <div className="lp" ref={root}>
      <div className="prog" id="prog" />
      <canvas id="gl" ref={canvas} role="img" aria-label="مجسم ثلاثي الأبعاد لمدينة نصر بمبانيها وشوارعها الحقيقية، ومسار توصيل من مطعم لجمعية" style={failed ? { background: 'linear-gradient(#7fa9d3,#f7dfc4 55%,#efd6bb)' } : undefined} />
      <div id="load" className={ready ? 'done' : ''} aria-hidden={ready}>
        <div className="in">
          <svg width="76" height="76" viewBox="0 0 48 48" fill="none" aria-hidden="true"><path d="M8 24h32c-2 11-8 16-16 16S10 35 8 24Z" stroke="#1b2427" strokeWidth="2.2" strokeLinejoin="round" /><path d="M26 20c-2-9 3-13 13-13-1 10-6 14-13 13Z" stroke="#e4572e" strokeWidth="2.2" strokeLinejoin="round" /></svg>
          <div className="ln"><b style={{ transform: `scaleX(${progress})` }} /></div>
          <div className="pc">بنجهّز مدينة نصر · {Math.round(progress * 100)}%</div>
        </div>
      </div>

      <nav className="lpnav">
        <a className="logo" href="#c0" onClick={(e) => go(e, '#c0')}><LogoMark />SaveBite</a>
        <div className="links">
          {[['#c1', 'الرحلة'], ['#who', 'لمين'], ['#how', 'الترشيح'], ['#faq', 'أسئلة'], ['#about', 'عن المشروع']].map(([h, t]) => <a key={h} href={h} onClick={(e) => go(e, h)}>{t}</a>)}
        </div>
        <div className="row">
          {!user && <Link className="btn mag" to="/login">دخول</Link>}
          <Link className="btn main mag" to={primary[0]}>{primary[1]}</Link>
        </div>
      </nav>
      <div className="lbl" id="l1"><i style={{ background: '#f0a02a' }} /><div>{route?.from || 'المطعم'}<small>مطعم · نقطة الاستلام</small></div></div>
      <div className="lbl" id="l2"><i style={{ background: '#2a9d82' }} /><div>{route?.to || 'الجمعية'}<small>جهة الاستلام</small></div></div>
      <div className="hud" aria-hidden="true">
        <div className="steps">{STEPS.map((s, i) => <span key={s} className={i ? '' : 'on'}>{s}</span>)}</div>
        <div className="scroll"><i />انزل</div>
      </div>

      <main>
        <div className="flight">
          <section className="ch on" id="c0"><div className="txt top"><div>
            <div className="k">مدينة نصر · القاهرة</div>
            <h1><Words text="كل وجبة زيادة" /><br /><Words text="ليها عنوان." /></h1>
            <p>SaveBite بيوصّل فائض المطاعم للجمعيات ودور الرعاية في نفس اليوم. انزل معانا في رحلة قصيرة فوق مدينة نصر وشوف إزاي.</p>
            <div className="row">
              <a className="btn main mag" href="#c1" onClick={(e) => go(e, '#c1')}>ابدأ الرحلة <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6" /></svg></a>
              <a className="btn mag" href="#who" onClick={(e) => go(e, '#who')}>المنصة لمين؟</a>
            </div>
          </div></div></section>
          {CHAPTERS.map((c, i) => (
            <section className="ch" id={'c' + (i + 1)} key={c.k}><div className={'txt ' + c.pos}><div>
              <div className="k">{c.k}</div>
              <h2>{c.h}</h2>
              <p>{c.p}</p>
              {c.chips && <div className="chips">{c.chips.map(([b, s]) => <div className="chip" key={s}><b>{b === 'ROUTE' ? (route ? route.km + ' كم' : '…') : b}</b>{s}</div>)}</div>}
            </div></div></section>
          ))}
        </div>

        <div className="page">
          <section className="wrap" id="who">
            <div className="head rv"><h2>منصة واحدة، وتلات أطراف.</h2><p>كل طرف بيشوف اللي يخصّه بس. المطعم بيشوف تبرعاته، والجمعية احتياجها، والإدارة الصورة كلها.</p></div>
            <div className="who">
              {WHO.map((w, i) => (
                <article className={'card rv' + (i ? ' d' + i : '')} key={w.t}>
                  <div className="ico" style={{ background: w.bg, color: w.c }}><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={w.d} /></svg></div>
                  <h3>{w.t}</h3><p>{w.p}</p>
                  <ul style={{ color: w.c }}>{w.li.map((l) => <li key={l}><span style={{ color: 'var(--ink)' }}>{l}</span></li>)}</ul>
                </article>
              ))}
            </div>
          </section>

          <section className="wrap" id="food">
            <div className="head rv"><h2>أكل حقيقي، مش أرقام.</h2><p>وجبات مطهية، ومخبوزات، وخضار وفاكهة، فاضلة من مطابخ مدينة نصر. بدل ما تترمي، بتوصل لناس محتاجاها في نفس اليوم.</p></div>
            <div className="food">
              <figure className="ph big rv"><img src="/img/volunteers.webp" alt="متطوعين بيشيلوا كراتين أكل من عربية" loading="lazy" decoding="async" />
                <figcaption><b>في نفس اليوم</b><span>من مطبخ المطعم لباب الجمعية</span></figcaption></figure>
              {[['cooked', 'وجبات مطهية', 'أطباق أرز وفراخ وخضار'], ['bakery', 'مخبوزات', 'عيش وفينو ومعجنات'], ['produce', 'خضار وفاكهة', 'فاضل اليوم من السوق'], ['grill', 'مشويات', 'كفتة وفراخ مشوية']].map(([k, t, d], i) => (
                <figure className={'ph rv d' + (i % 3)} key={k}><img src={`/img/${k}.webp`} alt={t} loading="lazy" decoding="async" />
                  <figcaption><b>{t}</b><span>{d}</span></figcaption></figure>
              ))}
            </div>
          </section>

          <section className="wrap" id="how">
            <div className="head rv"><h2>الترشيح مش سحر.</h2><p>كل جهة بتاخد نقط من 100 بأوزان ثابتة وواضحة، وبتشوف سبب الترتيب قبل ما تحجز.</p></div>
            <div className="wts rv">
              {WEIGHTS.map(([n, v]) => <div className="wt" key={n}><span>{n}</span><div className="t"><b style={{ '--v': v * 2 + '%' }} /></div><span>{v}</span></div>)}
            </div>
          </section>

          <section className="wrap faq" id="faq">
            <div className="rv"><h2>أسئلة بتتسأل كتير.</h2></div>
            <div className="rv d1">{FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
          </section>

          <section className="wrap about" id="about">
            <div className="rv">
              <h2>عن المشروع.</h2>
              <p>SaveBite مشروع تخرج بيحاول يحل مشكلة بسيطة: أكل كويس بيترمي آخر اليوم، وجنبه في نفس الحي ناس محتاجاه. المنصة بتوصل الاتنين ببعض في نفس اليوم، من غير وسيط ومن غير فلوس.</p>
              <p>البداية في مدينة نصر، على شوارعها ومبانيها الحقيقية. ولو انت جمعية أو مطعم وعايز تنضم أو عندك سؤال، ابعتلنا.</p>
            </div>
            <ContactForm />
          </section>

          <section className="cta rv" id="join">
            <div><h2>عندك أكل زيادة النهارده؟</h2><p>سجّل مطعمك مرة واحدة، وبعدها التبرع بياخد أقل من دقيقة.</p></div>
            <div className="row">
              <button className="btn main mag" onClick={() => nav(primary[0])}>{primary[1]}</button>
              {!user && <button className="btn mag" onClick={() => nav('/login')}>تسجيل الدخول</button>}
            </div>
          </section>
          <footer className="lpfoot"><span>SaveBite · مدينة نصر، القاهرة · <a href="#about" onClick={(e) => go(e, '#about')}>عن المشروع</a> · <a href="#contact" onClick={(e) => go(e, '#about')}>تواصل معانا</a></span><span>الشوارع © OpenStreetMap contributors · المباني والحدائق © Overture Maps Foundation</span></footer>
        </div>
      </main>
    </div>
  )
}

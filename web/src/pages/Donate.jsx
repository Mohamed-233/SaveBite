import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { search } from '../lib/search.js'
import { Mark } from '../components/SearchBox.jsx'
import { api, fmtDate } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import CityPanel from '../components/CityPanel.jsx'
import { Notice, PageHead, Spinner, foodPhoto, Skel, toast } from '../components/ui.jsx'

const pad = (n) => String(n).padStart(2, '0')
const localValue = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
const STEPS = ['المطعم', 'التبرع', 'المراجعة']

const PLACE_FIELDS = (p) => [p.name, p.address]


// Shrinks a picture on the phone before sending it: at most 1280px on the long side, as a JPEG.
function shrink(file) {
  return new Promise((ok, fail) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const k = Math.min(1, 1280 / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      ok(c.toDataURL('image/jpeg', 0.82))
    }
    img.onerror = () => { URL.revokeObjectURL(url); fail(new Error('bad image')) }
    img.src = url
  })
}

export default function Donate() {
  const { meta } = useAuth()
  const nav = useNavigate()
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [list, setList] = useState(null)
  const [q, setQ] = useState('')
  const [place, setPlace] = useState(null)
  const [f, setF] = useState(() => ({ food_category: 'cooked', meals: 20, description: '', deadline: localValue(new Date(Date.now() + 3 * 3600e3)), address: '' }))
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [pic, setPic] = useState(null)
  const [picErr, setPicErr] = useState('')

  useEffect(() => { api.get('/restaurants').then(setList).catch((e) => setError(e.message)) }, [])

  const matches = useMemo(() => {
    if (!list) return []
    return search(list, q, PLACE_FIELDS, { limit: 40 }).map((r) => ({ ...r.item, similar: r.similar }))
  }, [list, q])
  const firstSimilar = matches.findIndex((p) => p.similar)

  const go = (n) => { setError(''); setDir(n > step ? 1 : -1); setStep(n) }
  const limits = meta?.limits || { min_meals: 1, max_meals: 10000 }
  const step2ok = f.meals >= limits.min_meals && f.meals <= limits.max_meals && f.deadline && new Date(f.deadline) > new Date() && new Date(f.deadline) < new Date(Date.now() + (limits.max_pickup_days || 7) * 864e5) && (f.food_category !== 'other' || f.description.trim())

  const submit = async () => {
    setBusy(true); setError('')
    try {
      const { id } = await api.post('/donations', { place_id: place.id, ...f, meals: Number(f.meals), confirmed })
      let note = 'اتسجّل التبرع، ودي الجهات المقترحة'
      if (pic) await api.post(`/donations/${id}/photo`, { data: pic }).catch(() => { note = 'اتسجّل التبرع، بس الصورة ما اترفعتش' })
      toast(note)
      nav('/app/donations/' + id)
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  const slide = {
    enter: (d) => ({ opacity: 0, x: d * -40 }), center: { opacity: 1, x: 0, transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] } },
    exit: (d) => ({ opacity: 0, x: d * 40, transition: { duration: 0.22 } }),
  }

  return (
    <>
      <PageHead kicker="تبرع جديد" title="عندك أكل زيادة؟">تلات خطوات قصيرة، وبعدها هنرشّح لك أنسب جهة.</PageHead>

      <ol className="flex items-center gap-3 mb-10" aria-label="الخطوات">
        {STEPS.map((s, i) => (
          <li key={s} className="flex items-center gap-3 flex-1 last:flex-none">
            <button disabled={i > step} onClick={() => go(i)} aria-current={i === step ? 'step' : undefined}
              className={'flex items-center gap-2.5 font-semibold text-[15px] transition-colors ' + (i <= step ? 'text-ink' : 'text-mute')}>
              <span className={'size-9 rounded-full grid place-items-center text-sm transition-all duration-500 ' + (i < step ? 'bg-mint text-white' : i === step ? 'bg-ink text-white scale-110' : 'bg-ink/6')}>
                {i < step ? '✓' : (i + 1).toLocaleString('ar-EG-u-nu-latn')}
              </span>{s}
            </button>
            {i < STEPS.length - 1 && <span className="flex-1 h-px bg-line relative overflow-hidden"><motion.span className="absolute inset-0 bg-ink origin-right" animate={{ scaleX: i < step ? 1 : 0 }} transition={{ duration: 0.6 }} /></span>}
          </li>
        ))}
      </ol>

      {error && <div className="mb-6"><Notice tone="error">{error}</Notice></div>}

      <div className="relative">
        <AnimatePresence mode="wait" custom={dir}>
          <motion.div key={step} custom={dir} variants={slide} initial="enter" animate="center" exit="exit">
            {step === 0 && (
              <div className="grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-5 items-start">
              <div className="panel p-6 sm:p-8">
                <label className="field mb-5"><span>دوّر على المطعم أو الفرع</span>
                  <span className="relative block">
                    <svg className="absolute top-1/2 -translate-y-1/2 start-4 text-mute pointer-events-none" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
                    <input className="input text-lg ps-12" autoFocus autoComplete="off" spellCheck={false} placeholder="اسم المطعم أو الشارع" value={q}
                      onChange={(e) => setQ(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && matches[0]) { e.preventDefault(); setPlace(matches[0]) } }} />
                  </span>
                </label>
                {!list && <div className="grid sm:grid-cols-2 gap-2">{Array.from({ length: 8 }, (_, i) => <Skel key={i} className="h-[72px] rounded-2xl" />)}</div>}
                {list && <p className="text-sm text-mute mb-3">{!matches.length ? 'مفيش مطعم بالاسم ده.' : firstSimilar === 0 ? 'أقرب الأسماء:' : q.trim() ? `${matches.length.toLocaleString('ar-EG-u-nu-latn')} نتيجة` : `${list.length.toLocaleString('ar-EG-u-nu-latn')} مطعم في مدينة نصر`}</p>}
                <ul className="grid grid-cols-[minmax(0,1fr)] sm:grid-cols-2 gap-2 max-h-[440px] overflow-y-auto pe-1 -me-1">
                  {matches.map((p, i) => {
                    const on = place?.id === p.id
                    return (
                      <li key={p.id} className="contents">
                        {i === firstSimilar && i > 0 && <div className="sm:col-span-2 pt-3 text-xs font-semibold text-mute">أسماء قريبة:</div>}
                        <div>
                        <button onClick={() => setPlace(p)} aria-pressed={on}
                          className={'w-full text-start rounded-2xl border px-4 py-3 transition ' + (on ? 'border-ink bg-ink text-white' : 'border-line hover:border-ink/30 bg-white')}>
                          <span className="block font-semibold truncate">{p.similar || on ? <bdi>{p.name}</bdi> : <Mark text={p.name} query={q} />}</span>
                          <div className={'text-sm truncate ' + (on ? 'text-white/70' : 'text-mute')}>{p.address || 'مدينة نصر'}</div>
                        </button>
                        </div>
                      </li>
                    )
                  })}
                </ul>
                <div className="flex justify-end mt-6"><button className="btn-dark" disabled={!place} onClick={() => go(1)}>التالي</button></div>
              </div>
              <CityPanel className="h-[300px] lg:h-[620px] rounded-[28px] border border-line lg:sticky lg:top-8"
                markers={place ? [{ id: place.id, lat: place.lat, lon: place.lon, color: '#f0a02a', size: 1.3, label: place.name }] : matches.slice(0, 12).filter((p) => p.lat).map((p) => ({ id: p.id, lat: p.lat, lon: p.lon, color: '#f0a02a', size: 0.8 }))}
                focus={place ? { lat: place.lat, lon: place.lon, dist: 0.7 } : (q.trim() && matches.length ? 'fit' : null)}
                onPick={(id) => setPlace(list.find((p) => p.id === id))} />
              </div>
            )}

            {step === 1 && (
              <div className="panel p-6 sm:p-8 grid gap-7">
                <fieldset>
                  <legend className="text-sm font-semibold mb-3">نوع الأكل</legend>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    {/* photo tiles: the picture fills the card, the label sits on a soft gradient */}
                    {Object.entries(meta?.food_types || {}).map(([k, label]) => {
                      const on = f.food_category === k
                      return (
                        <button key={k} type="button" aria-pressed={on} onClick={() => setF({ ...f, food_category: k })}
                          className={'group relative h-32 rounded-2xl overflow-hidden text-start isolate transition duration-300 ' + (on ? 'ring-[3px] ring-coral ring-offset-2 ring-offset-paper' : 'ring-1 ring-line hover:ring-ink/30')}>
                          <img src={foodPhoto(k)} alt="" loading="lazy" className={'absolute inset-0 size-full object-cover -z-10 transition duration-700 group-hover:scale-110 ' + (on ? 'scale-105' : '')} />
                          <span className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,#101718e6,#10171833_60%,transparent)]" />
                          <span className={'absolute top-2.5 end-2.5 size-6 rounded-full grid place-items-center text-xs font-bold transition duration-300 ' + (on ? 'bg-coral text-white scale-100' : 'bg-white/80 text-transparent scale-75')}>✓</span>
                          <div className="absolute bottom-3 inset-x-3 font-semibold text-[15px] leading-snug text-white">{label.replace(/\s*\(.*\)/, '')}</div>
                        </button>
                      )
                    })}
                  </div>
                </fieldset>
                <div className="grid sm:grid-cols-2 gap-5">
                  <label className="field"><span>عدد الوجبات</span>
                    <div className="flex items-center gap-2">
                      <button type="button" className="btn-light size-12 px-0" onClick={() => setF({ ...f, meals: Math.max(limits.min_meals, Number(f.meals) - 5) })} aria-label="أقل">−</button>
                      <input className="input text-center text-xl font-bold" type="number" min={limits.min_meals} max={limits.max_meals} value={f.meals} onChange={(e) => setF({ ...f, meals: e.target.value })} />
                      <button type="button" className="btn-light size-12 px-0" onClick={() => setF({ ...f, meals: Math.min(limits.max_meals, Number(f.meals) + 5) })} aria-label="أكتر">+</button>
                    </div>
                  </label>
                  <label className="field"><span>آخر ميعاد للاستلام</span>
                    <input className="input" type="datetime-local" value={f.deadline} min={localValue(new Date())} max={localValue(new Date(Date.now() + (limits.max_pickup_days || 7) * 864e5))} onChange={(e) => setF({ ...f, deadline: e.target.value })} />
                    {f.deadline && (new Date(f.deadline) <= new Date() ? <small className="text-coral-dark">الميعاد ده فات.</small>
                      : new Date(f.deadline) > new Date(Date.now() + (limits.max_pickup_days || 7) * 864e5) ? <small className="text-coral-dark">خلّيه خلال {limits.max_pickup_days || 7} أيام بالكتير.</small> : null)}
                  </label>
                </div>
                <label className="field"><span>وصف الأكل {f.food_category === 'other' ? '(مطلوب)' : '(اختياري)'}</span>
                  <input className="input" placeholder="مثلًا: أرز وفراخ مشوية" maxLength={limits.name || 100} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
                </label>
                <div className="field"><span>صورة للأكل (اختياري)</span>
                  <div className="flex items-center gap-4">
                    {pic ? <img src={pic} alt="صورة الأكل" className="size-20 rounded-2xl object-cover ring-1 ring-line" />
                      : <span className="size-20 rounded-2xl border-2 border-dashed border-line grid place-items-center text-soft" aria-hidden="true">
                          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" /></svg>
                        </span>}
                    <div className="grid gap-2">
                      <label className="btn-light cursor-pointer w-fit">{pic ? 'غيّر الصورة' : 'اختار صورة'}
                        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only"
                          onChange={async (e) => { const file = e.target.files?.[0]; e.target.value = ''; if (!file) return; setPicErr(''); try { setPic(await shrink(file)) } catch { setPicErr('الصورة دي مش هتنفع، جرب صورة JPG أو PNG.') } }} />
                      </label>
                      {pic && <button type="button" className="text-sm text-soft underline w-fit" onClick={() => setPic(null)}>شيل الصورة</button>}
                      {picErr && <small className="text-coral-dark">{picErr}</small>}
                    </div>
                  </div>
                  <small className="text-soft">الجمعية بتشوفها لما تحجز التبرع، فبتعرف شكل الأكل قبل ما توصل.</small>
                </div>
                <label className="field"><span>عنوان الاستلام (لو مختلف عن عنوان الفرع)</span>
                  <input className="input" placeholder={place?.address || ''} maxLength={limits.address || 300} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
                </label>
                <div className="flex justify-between">
                  <button className="btn-ghost" onClick={() => go(0)}>رجوع</button>
                  <button className="btn-dark" disabled={!step2ok} onClick={() => go(2)}>راجع التبرع</button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-5">
                <div className="panel p-6 sm:p-8">
                  <h2 className="text-sm font-semibold text-soft mb-5">ملخص التبرع</h2>
                  <div className="h-serif text-3xl sm:text-4xl leading-snug mb-6">
                    {Number(f.meals).toLocaleString('ar-EG-u-nu-latn')} وجبة {f.description || (meta?.food_types?.[f.food_category] || '').replace(/\s*\(.*\)/, '')}
                  </div>
                  <dl className="grid gap-3 text-[15px]">
                    {[['المطعم', place?.name], ['الاستلام من', f.address || place?.address || place?.name], ['آخر ميعاد', fmtDate(f.deadline)]].map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-6 border-t border-line pt-3"><dt className="text-soft">{k}</dt><dd className="font-semibold text-end">{v}</dd></div>
                    ))}
                  </dl>
                </div>
                <div className="panel p-6 sm:p-8 flex flex-col">
                  <label className="flex gap-3 items-start cursor-pointer">
                    <input type="checkbox" className="mt-1.5 size-5 accent-coral" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
                    <span>راجعت مكان الاستلام والكمية والميعاد، والأكل صالح ومحفوظ كويس لحد الاستلام.</span>
                  </label>
                  <div className="mt-auto pt-8 flex justify-between gap-3">
                    <button className="btn-ghost" onClick={() => go(1)}>تعديل</button>
                    <button className="btn-coral flex-1" disabled={!confirmed || busy} onClick={submit}>{busy ? <Spinner /> : 'سجّل التبرع'}</button>
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </>
  )
}

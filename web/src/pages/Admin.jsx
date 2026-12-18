import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { api, fmtDate } from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import SearchBox, { Mark } from '../components/SearchBox.jsx'
import { search } from '../lib/search.js'
import { Bar, Empty, Notice, PageHead, Spinner, Tabs, rise, stagger, SkelCards, toast } from '../components/ui.jsx'

const n = (v) => Number(v || 0).toLocaleString('ar-EG-u-nu-latn')
const pad = (x) => String(x).padStart(2, '0')
const toLocal = (s) => { const d = s ? new Date(s.replace(' ', 'T')) : new Date(Date.now() + 24 * 3600e3); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}` }
const CHARITY_FIELDS = (p) => [p.name, p.address]
const NEED_FIELDS = (r) => [r.place_name, r.category + ' ' + (r.address || '')]
const ACCOUNT_FIELDS = (r) => [r.display_name, r.username]

// A small filter box used above the admin lists.
function Filter({ value, onChange, placeholder, count, total }) {
  return (
    <div className="flex flex-wrap items-center gap-3 mb-5">
      <div className="relative flex-1 min-w-[220px] max-w-md">
        <svg className="absolute top-1/2 -translate-y-1/2 start-4 text-mute pointer-events-none" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input className="input ps-11" type="search" autoComplete="off" spellCheck={false} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
      </div>
      {value.trim() && <span className="text-sm text-mute">{count.toLocaleString('ar-EG-u-nu-latn')} من {total.toLocaleString('ar-EG-u-nu-latn')}</span>}
    </div>
  )
}

const STATUS_CLS = { active: 'bg-mint/12 text-mint', paused: 'bg-amber/15 text-[#9a6206]', closed: 'bg-ink/8 text-soft', expired: 'bg-ink/8 text-soft', fulfilled: 'bg-sky/10 text-sky' }

export function NeedForm({ initial, places, needs = [], onSaved, onClose, onEdit, fixed }) {
  const { meta } = useAuth()
  const blank = { place_id: fixed?.place_id || '', address: fixed ? fixed.address || fixed.name : '', category: meta.categories[0], people: 50, meals_requested: 50, urgency: 2, food_types: ['cooked'], dietary_notes: '', needed_by: toLocal(), status: 'active' }
  const [f, setF] = useState(() => initial ? { ...initial, needed_by: toLocal(initial.needed_by) } : blank)
  const [q, setQ] = useState(initial?.place_name || '')
  const [ok, setOk] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  const openByPlace = useMemo(() => {
    const m = {}
    for (const r of needs) if (r.effective_status === 'active' || r.effective_status === 'paused') m[r.place_id] = r
    return m
  }, [needs])
  const already = !initial && f.place_id ? openByPlace[f.place_id] : null
  const pickPlace = (p) => {
    setQ(p.name)
    setF((x) => ({ ...x, place_id: p.place_id, address: p.address || p.name, category: p.category && meta.categories.includes(p.category) ? p.category : x.category }))
  }

  const save = async (e) => {
    e.preventDefault(); setBusy(true); setError('')
    try {
      await api.post('/needs', {
        place_id: f.place_id, address: f.address, category: f.category, people: +f.people, meals_requested: +f.meals_requested, urgency: +f.urgency,
        food_types: f.food_types, dietary_notes: f.dietary_notes, needed_by: f.needed_by, status: f.status, confirmed: ok, expected_revision: initial?.revision ?? null,
      })
      onSaved()
      toast(initial ? 'اتحدّث الاحتياج' : 'اتسجّل الاحتياج')
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  return (
    <motion.form onSubmit={save} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} className="panel p-6 sm:p-8 grid gap-6 mb-8">
      <div className="flex justify-between items-center"><h2 className="text-xl font-bold">{initial ? 'تعديل احتياج' : 'احتياج جديد'}</h2><button type="button" className="btn-ghost" onClick={onClose}>إغلاق</button></div>
      {error && <Notice tone="error">{error}</Notice>}
      {fixed ? <p className="text-soft">الجهة: <b className="text-ink">{fixed.name}</b></p> : <div className="grid gap-3">
        <SearchBox
          label="الجهة" items={places} fields={CHARITY_FIELDS} value={q} disabled={!!initial} placeholder="اسم الجمعية أو الشارع"
          onChange={(v) => { setQ(v); set('place_id', '') }} onPick={pickPlace} sub={(p) => p.address || 'مدينة نصر'}
          badge={(p) => openByPlace[p.place_id] ? <span className="chip shrink-0 bg-amber/15 text-[#9a6206] text-xs">عندها احتياج</span> : null}
        />
        {f.place_id && !already && !initial && <p className="text-sm text-mint font-medium">✓ العنوان ونوع الجهة اتملوا</p>}
        {already && (
          <Notice tone="info">
            <span className="flex flex-wrap items-center justify-between gap-3">
              <span>الجهة دي عندها احتياج مفتوح بالفعل ({n(already.meals_requested)} وجبة قبل {fmtDate(already.needed_by)}).</span>
              <button type="button" className="btn-light min-h-10" onClick={() => onEdit?.(already)}>افتح الاحتياج ده بدل ما تكرره</button>
            </span>
          </Notice>
        )}
      </div>}
      <div className="grid sm:grid-cols-2 gap-5">
        <label className="field"><span>العنوان</span><input className="input" required value={f.address} onChange={(e) => set('address', e.target.value)} /></label>
        <label className="field"><span>نوع الجهة</span><select className="input" value={f.category} onChange={(e) => set('category', e.target.value)}>{meta.categories.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="field"><span>عدد الأفراد</span><input className="input" type="number" min="1" value={f.people} onChange={(e) => set('people', e.target.value)} /></label>
        <label className="field"><span>الوجبات المطلوبة</span><input className="input" type="number" min="1" value={f.meals_requested} onChange={(e) => set('meals_requested', e.target.value)} /></label>
        <label className="field"><span>مطلوب قبل</span><input className="input" type="datetime-local" value={f.needed_by} onChange={(e) => set('needed_by', e.target.value)} /></label>
        <label className="field"><span>الحالة</span><select className="input" value={f.status} onChange={(e) => set('status', e.target.value)}>{Object.entries(meta.need_statuses).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      </div>
      <fieldset><legend className="text-sm font-semibold mb-3">درجة الاستعجال</legend>
        <div className="flex gap-2 flex-wrap">{Object.entries(meta.urgency).map(([k, v]) => <button type="button" key={k} aria-pressed={+f.urgency === +k} onClick={() => set('urgency', +k)} className={'chip px-4 py-2 text-sm ' + (+f.urgency === +k ? 'bg-coral text-white' : 'bg-white border border-line text-soft')}>{v}</button>)}</div>
      </fieldset>
      <fieldset><legend className="text-sm font-semibold mb-3">الأكل المقبول</legend>
        <div className="flex gap-2 flex-wrap">{Object.entries(meta.food_types).map(([k, v]) => {
          const on = f.food_types.includes(k)
          return <button type="button" key={k} aria-pressed={on} onClick={() => set('food_types', on ? f.food_types.filter((x) => x !== k) : [...f.food_types, k])} className={'chip px-4 py-2 text-sm ' + (on ? 'bg-ink text-white' : 'bg-white border border-line text-soft')}>{v.replace(/\s*\(.*\)/, '')}</button>
        })}</div>
      </fieldset>
      <label className="field"><span>ملاحظات الحساسية أو الأكل الخاص</span><input className="input" value={f.dietary_notes} onChange={(e) => set('dietary_notes', e.target.value)} /></label>
      <label className="flex gap-3 items-start cursor-pointer"><input type="checkbox" className="mt-1.5 size-5 accent-coral" checked={ok} onChange={(e) => setOk(e.target.checked)} /><span>{fixed ? 'البيانات دي صحيحة ومحدّثة.' : 'اتأكدت من البيانات دي مع الجهة.'}</span></label>
      <div className="flex justify-end"><button className="btn-dark" disabled={busy || !ok || !f.place_id || !f.food_types.length}>{busy ? <Spinner /> : 'حفظ الاحتياج'}</button></div>
    </motion.form>
  )
}

export function Needs({ own = false }) {
  const { meta, me } = useAuth()
  const [rows, setRows] = useState(null)
  const [places, setPlaces] = useState([])
  const [edit, setEdit] = useState(null)
  const [error, setError] = useState('')
  const [fq, setFq] = useState('')
  const shown = useMemo(() => (rows ? (fq.trim() ? search(rows, fq, NEED_FIELDS, { limit: rows.length }).map((r) => r.item) : rows) : []), [rows, fq])
  const load = () => api.get('/needs').then(setRows).catch((e) => setError(e.message))
  useEffect(() => {
    load()
    if (own) api.get('/charities').then((l) => setPlaces(l.filter((p) => p.id === me.place_id).map((p) => ({ ...p, place_id: p.id })))).catch(() => {})
    else api.get('/beneficiaries').then(setPlaces).catch(() => {})
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const fixed = own ? places[0] || { place_id: me.place_id, name: me.display_name, address: '' } : null
  if (error) return <Notice tone="error">{error}</Notice>
  if (!rows) return <SkelCards n={4} />
  return (
    <>
      <AnimatePresence mode="wait">
        {edit ? <NeedForm key={edit === 'new' ? 'new' : edit.id} fixed={fixed} initial={edit === 'new' ? null : edit} places={places} needs={rows} onEdit={(r) => setEdit(r)} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load() }} />
          : (!own || !rows.length) && <motion.div key="btn" className="mb-6"><button className="btn-coral" onClick={() => setEdit('new')}>{own ? 'سجّلوا احتياجكم +' : 'احتياج جديد +'}</button></motion.div>}
      </AnimatePresence>
      {!rows.length && !edit && (own ? <Empty title="لسه ما سجّلتوش احتياجكم">قولوا محتاجين كام وجبة وقبل إمتى، والمطاعم القريبة هتظهر لها جمعيتكم في الترشيحات.</Empty>
        : <Empty title="مفيش احتياجات متسجلة">سجّل احتياج أول جهة عشان التبرعات يبقى ليها ترشيح.</Empty>)}
      {rows.length > 3 && <Filter value={fq} onChange={setFq} placeholder="دوّر على جهة أو نوع" count={shown.length} total={rows.length} />}
      {!!rows.length && fq.trim() && !shown.length && <p className="text-soft py-6">مفيش احتياج بالاسم ده.</p>}
      <motion.ul variants={stagger} initial="hidden" animate="show" className="grid grid-cols-[minmax(0,1fr)] md:grid-cols-2 gap-4">
        {shown.map((r) => (
          <motion.li key={r.id} variants={rise} className="panel p-6">
            <div className="flex justify-between gap-3 items-start">
              <div className="min-w-0"><div className="text-sm text-soft">{r.category} · {meta.urgency[r.urgency]}</div><h2 className="text-lg font-bold truncate">{fq.trim() ? <Mark text={r.place_name} query={fq} /> : r.place_name}</h2></div>
              <span className={'chip shrink-0 ' + (STATUS_CLS[r.effective_status] || STATUS_CLS.closed)}>{meta.need_statuses[r.effective_status] || (r.effective_status === 'expired' ? 'فات ميعاده' : r.effective_status === 'fulfilled' ? 'اكتمل' : r.effective_status)}</span>
            </div>
            <div className="mt-5 flex justify-between text-sm text-soft"><span>محجوز {n(r.meals_reserved)} من {n(r.meals_requested)} وجبة</span><span>قبل {fmtDate(r.needed_by)}</span></div>
            <div className="mt-2"><Bar value={r.meals_reserved} max={r.meals_requested} tone="bg-mint" /></div>
            <div className="mt-5 flex justify-end"><button className="btn-light min-h-10" onClick={() => { setEdit(r); scrollTo({ top: 0, behavior: 'smooth' }) }}>تعديل</button></div>
          </motion.li>
        ))}
      </motion.ul>
    </>
  )
}

function Accounts() {
  const [rows, setRows] = useState(null)
  const [msg, setMsg] = useState(null)
  const [pw, setPw] = useState({})
  const [fq, setFq] = useState('')
  const shown = useMemo(() => (rows ? (fq.trim() ? search(rows, fq, ACCOUNT_FIELDS, { limit: rows.length }).map((r) => r.item) : rows) : []), [rows, fq])
  const load = () => api.get('/admin/restaurants').then(setRows).catch((e) => setMsg({ tone: 'error', t: e.message }))
  useEffect(() => { load() }, [])
  const manage = async (r, active, password, approve = false) => {
    setMsg(null)
    try {
      await api.post('/admin/restaurants/' + r.id, { active, new_password: password || null, approve })
      toast(approve ? 'اتوافق على الحساب' : password ? 'اتغيرت كلمة المرور' : 'اتحدّث الحساب'); setPw({ ...pw, [r.id]: '' }); load()
    }
    catch (e) { setMsg({ tone: 'error', t: e.message }) }
  }
  if (!rows) return <SkelCards n={3} cols="" h="h-24" />
  return (
    <div className="grid gap-4">
      {msg && <Notice tone={msg.tone}>{msg.t}</Notice>}
      {!rows.length && <Empty title="مفيش حسابات لسه">المطاعم والجمعيات بتسجّل بنفسها، وتستنى موافقتك هنا.</Empty>}
      {rows.length > 3 && <Filter value={fq} onChange={setFq} placeholder="دوّر بالاسم أو اسم المستخدم" count={shown.length} total={rows.length} />}
      {!!rows.length && (
        <div className="panel divide-y divide-line">
          {fq.trim() && !shown.length && <p className="p-6 text-soft">مفيش حساب بالاسم ده.</p>}
          {shown.map((r) => (
            <div key={r.id} className="p-5 grid md:grid-cols-[minmax(0,1fr)_auto_minmax(0,280px)] gap-4 items-center">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap"><span className="font-bold truncate">{fq.trim() ? <Mark text={r.display_name} query={fq} /> : r.display_name}</span>
                  <span className={'chip text-xs ' + (r.role === 'charity' ? 'bg-mint/12 text-[#1f7a64]' : 'bg-amber/15 text-[#8a5a06]')}>{r.role === 'charity' ? 'جمعية' : 'مطعم'}</span></div>
                <div className="text-sm text-soft" dir="ltr" style={{ textAlign: 'right' }}>{r.username}</div>
              </div>
              {!r.approved ? (
                <div className="flex gap-2 md:col-span-2 justify-end">
                  <span className="chip bg-coral/10 text-coral-dark self-center">مستني موافقتك</span>
                  <button className="btn-dark min-h-10 px-5" onClick={() => manage(r, true, null, true)}>وافق</button>
                </div>
              ) : <>
              <button onClick={() => manage(r, !r.active)} role="switch" aria-checked={!!r.active} className="flex items-center gap-3 text-sm font-medium">
                <span className={'w-12 h-7 rounded-full p-1 transition-colors ' + (r.active ? 'bg-mint' : 'bg-ink/15')}><motion.span layout className={'block size-5 rounded-full bg-white shadow ' + (r.active ? 'ms-auto' : '')} /></span>
                {r.active ? 'شغال' : 'موقوف'}
              </button>
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); manage(r, !!r.active, pw[r.id]) }}>
                <input className="input min-h-10" dir="ltr" type="password" placeholder="كلمة مرور جديدة" value={pw[r.id] || ''} onChange={(e) => setPw({ ...pw, [r.id]: e.target.value })} />
                <button className="btn-light min-h-10 px-4" disabled={!pw[r.id]}>تغيير</button>
              </form>
              </>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// One month in numbers, with the month's donations as a table and a file Excel opens.
function Report() {
  const { meta } = useAuth()
  const now = new Date()
  const [month, setMonth] = useState(`${now.getFullYear()}-${pad(now.getMonth() + 1)}`)
  const [d, setD] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => { setD(null); setError(''); api.get('/admin/report?month=' + month).then(setD).catch((e) => setError(e.message)) }, [month])
  const Ranked = ({ title, rows, label = (x) => x }) => {
    const max = Math.max(1, ...rows.map((r) => r.meals))
    return (
      <div className="panel p-6">
        <h3 className="font-bold mb-4">{title}</h3>
        {!rows.length ? <p className="text-soft text-sm">مفيش بيانات في الشهر ده.</p> : (
          <ul className="grid gap-3">
            {rows.map((r) => (
              <li key={r.name} title={`${label(r.name)}: ${n(r.meals)} وجبة`}>
                <div className="flex justify-between gap-3 text-sm mb-1.5"><span className="truncate">{label(r.name)}</span><span className="font-semibold tabular-nums shrink-0">{n(r.meals)}</span></div>
                <div className="h-2 rounded-full bg-ink/[.06]"><motion.div className="h-full rounded-[4px] bg-coral" initial={{ width: 0 }} animate={{ width: (r.meals / max) * 100 + '%' }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }} /></div>
              </li>
            ))}
          </ul>
        )}
      </div>
    )
  }
  const dayMax = d ? Math.max(1, ...d.by_day.map((x) => x.meals)) : 1
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end gap-3 justify-between">
        <label className="field"><span>الشهر</span><input className="input" type="month" value={month} max={`${now.getFullYear()}-${pad(now.getMonth() + 1)}`} onChange={(e) => e.target.value && setMonth(e.target.value)} /></label>
        <a className="btn-dark" href={'/api/admin/report.csv?month=' + month} download>تنزيل للـ Excel</a>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {!d && !error && <SkelCards n={4} />}
      {d && <>
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          {[['تبرع', d.donations], ['وجبة اتبرع بيها', d.meals_donated], ['وجبة اتحجزت', d.meals_reserved], ['وجبة اتسلّمت', d.meals_delivered]].map(([l, v]) => (
            <div key={l} className="panel p-6"><div className="text-[clamp(28px,3vw,40px)] font-bold leading-none tabular-nums">{n(v)}</div><div className="text-soft mt-2">{l}</div></div>
          ))}
        </div>
        <div className="panel p-6">
          <h3 className="font-bold mb-4">الوجبات المتبرع بيها كل يوم</h3>
          {!d.by_day.length ? <p className="text-soft text-sm">مفيش تبرعات في الشهر ده.</p> : (
            <div className="flex items-end gap-1.5 h-40" role="img" aria-label="الوجبات المتبرع بيها كل يوم">
              {d.by_day.map((x) => (
                <div key={x.day} className="group relative flex-1 min-w-[6px] max-w-10 h-full flex items-end">
                  <motion.div className="w-full rounded-t-[4px] bg-coral group-hover:bg-ink transition-colors" initial={{ height: 0 }} animate={{ height: (x.meals / dayMax) * 100 + '%' }} transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }} />
                  <span className="pointer-events-none absolute bottom-full mb-2 start-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink text-white text-xs px-2 py-1 opacity-0 group-hover:opacity-100 transition-opacity">{x.day.slice(8)}/{x.day.slice(5, 7)}: {n(x.meals)} وجبة</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="grid lg:grid-cols-3 gap-4">
          <Ranked title="أكتر المطاعم تبرعًا" rows={d.top_restaurants} />
          <Ranked title="أكتر الجهات استلامًا" rows={d.top_charities} />
          <Ranked title="حسب نوع الأكل" rows={d.by_food} label={(k) => (meta.food_types[k] || k).replace(/\s*\(.*\)/, '')} />
        </div>
        {!!d.rows.length && (
          <div className="panel overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="text-start p-5 font-bold text-base">تبرعات الشهر</caption>
              <thead><tr className="text-soft border-y border-line">{['#', 'التاريخ', 'المطعم', 'الأكل', 'الوجبات', 'المتبقي'].map((h) => <th key={h} scope="col" className="text-start font-medium px-5 py-3">{h}</th>)}</tr></thead>
              <tbody>{d.rows.map((r) => <tr key={r.id} className="border-b border-line last:border-0"><td className="px-5 py-3 tabular-nums">{r.id}</td><td className="px-5 py-3 whitespace-nowrap">{fmtDate(r.created_at)}</td><td className="px-5 py-3">{r.restaurant}</td><td className="px-5 py-3">{r.food}</td><td className="px-5 py-3 tabular-nums">{n(r.meals)}</td><td className="px-5 py-3 tabular-nums">{n(r.left)}</td></tr>)}</tbody>
            </table>
          </div>
        )}
      </>}
    </div>
  )
}

function Reset() {
  const [p, setP] = useState(null)
  const [word, setWord] = useState('')
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const load = () => api.get('/admin/reset').then(setP).catch((e) => setMsg({ tone: 'error', t: e.message }))
  useEffect(() => { load() }, [])
  const run = async () => {
    setBusy(true); setMsg(null)
    try { const r = await api.post('/admin/reset', { digest: p.digest, confirmation: word }); setMsg({ tone: 'ok', t: r.backup ? 'اتمسحت البيانات، والنسخة الاحتياطية اتحفظت في: ' + r.backup : 'مفيش بيانات تتمسح.' }); setWord(''); load() }
    catch (e) { setMsg({ tone: 'error', t: e.message }) } finally { setBusy(false) }
  }
  if (!p) return msg ? <Notice tone={msg.tone}>{msg.t}</Notice> : <div className="py-16 grid place-items-center text-soft"><Spinner /></div>
  return (
    <div className="panel p-6 sm:p-8 max-w-2xl grid gap-6">
      <div><h2 className="text-xl font-bold">مسح البيانات المسجلة</h2><p className="text-soft mt-2">ده بيمسح التبرعات والحجوزات والاحتياجات، وبياخد نسخة احتياطية الأول. الحسابات مش بتتمسح.</p></div>
      <div className="grid grid-cols-3 gap-3 text-center">
        {[['تبرع', p.donations], ['حجز', p.allocations], ['احتياج', p.needs]].map(([l, v]) => <div key={l} className="rounded-2xl bg-paper p-4"><div className="text-3xl font-bold">{n(v)}</div><div className="text-sm text-soft">{l}</div></div>)}
      </div>
      {msg && <Notice tone={msg.tone}>{msg.t}</Notice>}
      <label className="field"><span>اكتب RESET عشان تأكد</span><input className="input" dir="ltr" value={word} onChange={(e) => setWord(e.target.value)} /></label>
      <button className="btn bg-coral-dark text-white hover:bg-[#a83a19]" disabled={word !== 'RESET' || busy} onClick={run}>{busy ? <Spinner /> : 'امسح البيانات'}</button>
    </div>
  )
}

export default function Admin() {
  const [tab, setTab] = useState(() => new URLSearchParams(location.search).get('tab') || 'needs')
  return (
    <>
      <PageHead kicker="الإدارة" title="لوحة الإدارة">احتياجات الجهات، والحسابات، والتقارير، وصيانة البيانات.</PageHead>
      <div className="mb-8"><Tabs id="admin" value={tab} onChange={setTab} items={[['needs', 'احتياجات الجهات'], ['accounts', 'الحسابات'], ['report', 'التقارير'], ['reset', 'البيانات']]} /></div>
      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.3 }}>
          {tab === 'needs' ? <Needs /> : tab === 'accounts' ? <Accounts /> : tab === 'report' ? <Report /> : <Reset />}
        </motion.div>
      </AnimatePresence>
    </>
  )
}

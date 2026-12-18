import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { loadCity, createCity, toXZ } from '../lib/city.js'
import { Spinner } from './ui.jsx'

// A live 3D view of Nasr City for use inside the app's pages.
//   markers: [{ id, lat, lon, color, size, label, sub }]
//   arcs:    { from: { lat, lon }, to: [{ id, lat, lon }], selected }
//   focus:   'fit' (frame every marker) | { lat, lon, dist } | null (slow orbit)
const toV = (p) => { const [x, z] = toXZ(p.lat, p.lon); return { x, z } }

function frame(points, k = 1) {
  if (!points.length) return null
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
  for (const p of points) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z) }
  const span = Math.max(x1 - x0, z1 - z0, 500)
  const look = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2)
  const pos = look.clone().add(new THREE.Vector3(-0.5, 0.78, 0.95).multiplyScalar((span * 0.85 + 420) * k))
  return { pos, look }
}

export default function CityPanel({ markers = [], arcs = null, focus = 'fit', className = '', children, onPick }) {
  const canvas = useRef(null)
  const engine = useRef(null)
  const labels = useRef(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let dead = false, off = null
    loadCity().then((city) => {
      if (dead) return
      const e = createCity(canvas.current, city, { quality: 'low' })
      engine.current = e
      e.orbitAround(new THREE.Vector3(-300, 0, -150), 3000, 1700, 0.02)
      // keep the HTML labels pinned over their markers
      off = e.onFrame(() => {
        const box = labels.current; if (!box) return
        for (const el of box.children) {
          const far = Math.min(Math.max(e.camera.position.distanceTo(new THREE.Vector3(+el.dataset.x, 0, +el.dataset.z)) / 1700, 0.7), 3.2)
          const p = e.project(+el.dataset.x, 190 * (+el.dataset.k || 1) * far, +el.dataset.z)
          el.style.opacity = p.visible ? '' : '0'
          // keep the label inside the panel: clamp its centre by half its width
          const W = box.clientWidth, half = el.offsetWidth / 2 + 8
          el.style.left = Math.min(Math.max(p.x, half), W - half) + 'px'; el.style.top = Math.max(p.y, el.offsetHeight * 1.3 + 8) + 'px'
        }
      })
      setReady(true)
    }).catch(() => setFailed(true))
    // pause the scene while it is off screen
    const io = new IntersectionObserver(([en]) => { const e = engine.current; if (!e) return; en.isIntersecting ? e.resume() : e.pause() })
    io.observe(canvas.current)
    return () => { dead = true; io.disconnect(); off?.(); engine.current?.destroy(); engine.current = null }
  }, [])

  const mKey = JSON.stringify(markers.map((m) => [m.id, m.lat, m.lon, m.color, m.size]))
  const aKey = JSON.stringify(arcs && [arcs.from, arcs.to.map((t) => t.id), arcs.selected])
  const fKey = JSON.stringify(focus)

  useEffect(() => {
    const e = engine.current; if (!e || !ready) return
    e.setMarkers(markers.map((m) => ({ ...toV(m), color: m.color, size: m.size, id: m.id })))
  }, [ready, mKey]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const e = engine.current; if (!e || !ready) return
    if (!arcs) { e.setArcs({ x: 0, z: 0 }, [], null); return }
    e.setArcs(toV(arcs.from), arcs.to.map((t) => ({ ...toV(t), id: t.id })), arcs.selected)
  }, [ready, aKey]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const e = engine.current; if (!e || !ready) return
    if (!focus) { e.orbitAround(new THREE.Vector3(-300, 0, -150), 3000, 1700, 0.02); return }
    let f
    if (focus === 'fit') f = frame(markers.map(toV))
    else { const v = toV(focus); f = frame([v], 1); const d = focus.dist || 1; f.pos.sub(f.look).multiplyScalar(d).add(f.look) }
    if (f) e.flyTo(f.pos, f.look, 2000)
  }, [ready, fKey, mKey]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={'relative overflow-hidden bg-[linear-gradient(#7fa9d3,#f7dfc4_55%,#efd6bb)] ' + className}>
      <canvas ref={canvas} className={'absolute inset-0 size-full block transition-opacity duration-1000 ' + (ready ? 'opacity-100' : 'opacity-0')}
        role="img" aria-label="خريطة مدينة نصر ثلاثية الأبعاد" />
      <div ref={labels} className="absolute inset-0 pointer-events-none" aria-hidden="true">
        {ready && markers.filter((m) => m.label).map((m) => {
          const v = toV(m)
          return (
            <button key={m.id} data-x={v.x} data-z={v.z} data-k={m.size || 1} tabIndex={-1} onClick={() => onPick?.(m.id)}
              className={'absolute -translate-x-1/2 -translate-y-[130%] whitespace-nowrap rounded-xl bg-white/95 shadow-[0_8px_30px_#0003] px-3 py-1.5 text-[13px] font-semibold text-ink flex items-center gap-2 transition-opacity duration-300 ' + (onPick ? 'pointer-events-auto cursor-pointer hover:bg-white' : '')}>
              <i className="size-2 rounded-full" style={{ background: m.color }} /><bdi>{m.label}</bdi>
              {m.sub && <span className="text-soft font-medium">{m.sub}</span>}
            </button>
          )
        })}
      </div>
      {!ready && !failed && <div className="absolute inset-0 grid place-items-center text-ink/60"><Spinner /></div>}
      {failed && <div className="absolute inset-0 grid place-items-center text-soft text-sm">الخريطة مش متاحة دلوقتي.</div>}
      {children}
    </div>
  )
}

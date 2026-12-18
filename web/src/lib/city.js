// The 3D model of Nasr City: real streets (OSM), real building footprints and
// parks (Overture Maps), drawn with three.js. One engine serves the landing
// flight, the sign-in backdrop and the delivery-route view.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const LAT0 = 30.045, LON0 = 31.37
const KX = 111320 * Math.cos(LAT0 * Math.PI / 180), KY = 110540
export const toXZ = (lat, lon) => [(lon - LON0) * KX, -(lat - LAT0) * KY]
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// ---------- data, fetched once per visit ----------
let dataPromise = null
export function loadCity(onProgress = () => {}) {
  if (dataPromise) { onProgress(1); return dataPromise }
  let got = 0
  const total = 2550000
  const bytes = async (url) => {
    const res = await fetch(url)
    if (!res.ok) throw new Error('map ' + res.status)
    const reader = res.body.getReader(), parts = []
    let n = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      parts.push(value); n += value.length; got += value.length
      onProgress(Math.min(0.99, got / total))
    }
    const all = new Uint8Array(n); let o = 0
    for (const p of parts) { all.set(p, o); o += p.length }
    return all
  }
  dataPromise = Promise.all([bytes('/city/city.json'), bytes('/city/buildings.json')]).then(([c, b]) => {
    const city = JSON.parse(new TextDecoder().decode(c))
    const b64 = JSON.parse(new TextDecoder().decode(b)).b64
    city.buildings = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0))
    onProgress(1)
    return city
  })
  dataPromise.catch(() => { dataPromise = null })
  return dataPromise
}

// ---------- geometry helpers ----------
function ribbon(lines, w, y) {
  const pos = []
  for (const f of lines) for (let i = 0; i < f.length - 2; i += 2) {
    const ax = f[i], az = f[i + 1], bx = f[i + 2], bz = f[i + 3], dx = bx - ax, dz = bz - az
    const l = Math.hypot(dx, dz) || 1, nx = -dz / l * w / 2, nz = dx / l * w / 2
    pos.push(ax + nx, y, az + nz, bx + nx, y, bz + nz, bx - nx, y, bz - nz, ax + nx, y, az + nz, bx - nx, y, bz - nz, ax - nx, y, az - nz)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}
function segs(lines, y) {
  const pos = []
  for (const f of lines) for (let i = 0; i < f.length - 2; i += 2) pos.push(f[i], y, f[i + 1], f[i + 2], y, f[i + 3])
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  return g
}
export function measure(f) {
  const d = [0]
  for (let i = 2; i < f.length; i += 2) d.push(d[d.length - 1] + Math.hypot(f[i] - f[i - 2], f[i + 1] - f[i - 1]))
  return d
}
export function at(f, d, s, out) {
  let lo = 0, hi = d.length - 1
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (d[m] < s) lo = m; else hi = m }
  const t = (s - d[lo]) / ((d[hi] - d[lo]) || 1)
  return out.set(f[lo * 2] + (f[hi * 2] - f[lo * 2]) * t, 0, f[lo * 2 + 1] + (f[hi * 2 + 1] - f[lo * 2 + 1]) * t)
}
const flat = (c) => new THREE.MeshLambertMaterial({ color: c })
const basic = (c) => new THREE.MeshBasicMaterial({ color: c })

// ---------- the scene ----------
export function createCity(canvas, city, { quality = 'high' } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'high' ? 1.75 : 1.25))
  renderer.shadowMap.enabled = quality === 'high'
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  const scene = new THREE.Scene()
  const HAZE = '#efd6bb'
  scene.fog = new THREE.Fog(HAZE, 2600, 13000)
  const camera = new THREE.PerspectiveCamera(40, 1, 5, 40000)

  const sky = new THREE.Mesh(new THREE.SphereGeometry(30000, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, fog: false, depthWrite: false,
    uniforms: { top: { value: new THREE.Color('#7fa9d3') }, mid: { value: new THREE.Color('#f7dfc4') }, low: { value: new THREE.Color(HAZE) } },
    vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 top,mid,low;varying vec3 v;void main(){float h=v.y;vec3 c=h>0.?mix(mid,top,smoothstep(0.,.5,h)):low;gl_FragColor=vec4(c,1.);}',
  }))
  scene.add(sky)
  scene.add(new THREE.HemisphereLight('#e8f0f8', '#c8a678', 1.05))
  const sun = new THREE.DirectionalLight('#fff0da', 2.4)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 1.5
  Object.assign(sun.shadow.camera, { left: -1600, right: 1600, top: 1600, bottom: -1600, near: 10, far: 9000 })
  scene.add(sun, sun.target)
  const SUNDIR = new THREE.Vector3(-1.6, 2.1, 1.2).normalize().multiplyScalar(4000)

  const plane = (geo, mat, y) => {
    const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; scene.add(m); return m
  }
  plane(new THREE.PlaneGeometry(60000, 60000), flat('#d6b98c'), -3)
  const R = city.ring, ring = new THREE.Shape()
  ring.moveTo(R[0], -R[1]); for (let i = 2; i < R.length; i += 2) ring.lineTo(R[i], -R[i + 1])
  plane(new THREE.ShapeGeometry(ring), flat('#e8d4ae'), -1.5)

  // parks and pitches
  const gcol = { pitch: '#7fb069', track: '#c9785b', cemetery: '#cdbfa3', garden: '#8dbb6b', grass: '#9cc47a', park: '#78ad5c' }
  const groups = {}
  for (const g of city.green) {
    const s = new THREE.Shape(); s.moveTo(g.p[0], -g.p[1])
    for (let i = 2; i < g.p.length; i += 2) s.lineTo(g.p[i], -g.p[i + 1])
    ;(groups[g.c in gcol ? g.c : 'park'] ??= []).push(new THREE.ShapeGeometry(s))
  }
  for (const [c, list] of Object.entries(groups)) plane(mergeGeometries(list), flat(gcol[c]), -0.6)

  // streets
  scene.add(new THREE.LineSegments(segs(city.roads[2], 0), new THREE.LineBasicMaterial({ color: '#c2a271' })))
  const r1 = new THREE.Mesh(ribbon(city.roads[1], 15, 0.6), flat('#fbf6ec')); r1.receiveShadow = true; scene.add(r1)
  const r0 = new THREE.Mesh(ribbon(city.roads[0], 32, 1.2), flat('#ffffff')); r0.receiveShadow = true; scene.add(r0)

  // buildings: one mesh, rising from the ground on a per-building delay
  const dv = new DataView(city.buildings.buffer), NB = dv.getUint32(0, true)
  const pal = ['#f6eee1', '#efd7b2', '#e3b48a', '#d39066', '#f1e0c6', '#c3d0ca', '#e8c393', '#faf5ec', '#d99d78', '#e6d9c8'].map((c) => new THREE.Color(c))
  const pos = [], col = [], dly = [], idx = [], centres = new Float32Array(NB * 2)
  let o = 4, vc = 0
  const c = new THREE.Color(), top = new THREE.Color()
  for (let b = 0; b < NB; b++) {
    const n = dv.getUint8(o), h = dv.getUint8(o + 1) * 1.15; o += 3
    const pts = []
    for (let i = 0; i < n; i++) { pts.push(new THREE.Vector2(dv.getInt16(o, true), dv.getInt16(o + 2, true))); o += 4 }
    const cx = pts.reduce((s, p) => s + p.x, 0) / n, cz = pts.reduce((s, p) => s + p.y, 0) / n
    centres[b * 2] = cx; centres[b * 2 + 1] = cz
    c.copy(pal[(Math.abs(cx * 13 + cz * 7) | 0) % pal.length])
    top.copy(c).offsetHSL(0, -0.04, 0.05)
    const delay = Math.hypot(cx, cz) / 9000 + ((b * 7) % 11) * 0.03
    if (THREE.ShapeUtils.isClockWise(pts)) pts.reverse()
    for (let i = 0; i < n; i++) {
      const a = pts[i], z = pts[(i + 1) % n]
      pos.push(a.x, 0, a.y, z.x, 0, z.y, z.x, h, z.y, a.x, h, a.y)
      for (const k of [0.72, 0.72, 1, 1]) col.push(c.r * k, c.g * k, c.b * k)
      dly.push(delay, delay, delay, delay)
      idx.push(vc, vc + 2, vc + 1, vc, vc + 3, vc + 2); vc += 4
    }
    for (const p of pts) { pos.push(p.x, h, p.y); col.push(top.r, top.g, top.b); dly.push(delay) }
    for (const t of THREE.ShapeUtils.triangulateShape(pts, [])) idx.push(vc + t[0], vc + t[2], vc + t[1])
    vc += n
  }
  const bg = new THREE.BufferGeometry()
  bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  const colorAttr = new THREE.Float32BufferAttribute(col, 3)
  bg.setAttribute('color', colorAttr)
  bg.setAttribute('delay', new THREE.Float32BufferAttribute(dly, 1))
  bg.setIndex(idx)
  const rise = { value: reduce() ? 99 : 0 }
  const patch = (s) => {
    s.uniforms.uRise = rise
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float delay;uniform float uRise;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat k=clamp((uRise-delay)/1.3,0.,1.);k=1.-pow(1.-k,3.);transformed.y*=max(k,.001);')
  }
  const bm = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }); bm.onBeforeCompile = patch
  const blds = new THREE.Mesh(bg, bm); blds.castShadow = blds.receiveShadow = true
  const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); dm.onBeforeCompile = patch
  blds.customDepthMaterial = dm
  scene.add(blds)
  // tint the buildings next to a point (a restaurant or a charity)
  const baseColors = colorAttr.array.slice()
  function tintNear(points) {
    colorAttr.array.set(baseColors)
    let o2 = 4, v = 0
    for (let b = 0; b < NB; b++) {
      const n = dv.getUint8(o2); o2 += 3 + n * 4
      const cx = centres[b * 2], cz = centres[b * 2 + 1]
      const hit = points.find((p) => Math.hypot(cx - p.x, cz - p.z) < p.r)
      const count = n * 4 + n
      if (hit) {
        const t = new THREE.Color(hit.color)
        for (let i = 0; i < count; i++) {
          const k = i < n * 4 ? ((i % 4) < 2 ? 0.75 : 1) : 1.08
          colorAttr.array[(v + i) * 3] = t.r * k; colorAttr.array[(v + i) * 3 + 1] = t.g * k; colorAttr.array[(v + i) * 3 + 2] = t.b * k
        }
      }
      v += count
    }
    colorAttr.needsUpdate = true
  }

  // trees
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3()
  const T = city.trees, nt = T.length / 3
  const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ flatShading: true }), nt)
  crowns.castShadow = true
  const greens = ['#4f8f45', '#3d7a3f', '#6ea552', '#5a9a4a'].map((x) => new THREE.Color(x))
  for (let i = 0; i < nt; i++) {
    const s = T[i * 3 + 2]; P.set(T[i * 3], s * 1.1, T[i * 3 + 1]); S.set(s, s * 1.2, s)
    M.compose(P, Q, S); crowns.setMatrixAt(i, M); crowns.setColorAt(i, greens[i % 4])
  }
  scene.add(crowns)

  // traffic on the avenues: mostly Cairo-white taxis
  const avenues = city.roads[0].filter((f) => f.length >= 8).map((f) => ({ p: f, d: measure(f) })).filter((a) => a.d[a.d.length - 1] > 500)
  const NCAR = Math.min(quality === 'high' ? 260 : 120, avenues.length * 3)
  const cars = new THREE.InstancedMesh(new THREE.BoxGeometry(9, 5, 4.2).translate(0, 2.5, 0), new THREE.MeshLambertMaterial(), NCAR)
  cars.castShadow = true
  const carCols = ['#ffffff', '#ffffff', '#f4f4f4', '#c9302c', '#2d4d8f', '#222222', '#e9b949'].map((x) => new THREE.Color(x))
  const carData = []
  for (let i = 0; i < NCAR; i++) {
    const a = avenues[i % avenues.length]
    carData.push({ a, s: Math.random() * a.d[a.d.length - 1], v: (10 + Math.random() * 9) * (i % 2 ? 1 : -1) })
    cars.setColorAt(i, carCols[i % carCols.length])
  }
  scene.add(cars)
  const ca = new THREE.Vector3(), cb = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0)
  function drive(dt) {
    for (let i = 0; i < NCAR; i++) {
      const k = carData[i], len = k.a.d[k.a.d.length - 1], dir = Math.sign(k.v)
      k.s = (k.s + k.v * dt + len) % len
      at(k.a.p, k.a.d, k.s, ca); at(k.a.p, k.a.d, (k.s + 3 * dir + len) % len, cb)
      const dx = cb.x - ca.x, dz = cb.z - ca.z, l = Math.hypot(dx, dz) || 1
      Q.setFromAxisAngle(UP, Math.atan2(-dz, dx)); P.set(ca.x - dz / l * 6, 1.3, ca.z + dx / l * 6); S.set(1, 1, 1)
      M.compose(P, Q, S); cars.setMatrixAt(i, M)
    }
    Q.identity(); cars.instanceMatrix.needsUpdate = true
  }

  // markers
  function pin(colour) {
    const g = new THREE.Group()
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 300, 12).translate(0, 150, 0), basic(colour))
    const head = new THREE.Mesh(new THREE.SphereGeometry(24, 24, 16), basic(colour)); head.position.y = 310
    const halo = new THREE.Mesh(new THREE.RingGeometry(40, 52, 48), new THREE.MeshBasicMaterial({ color: colour, transparent: true, side: THREE.DoubleSide, depthWrite: false }))
    halo.rotation.x = -Math.PI / 2; halo.position.y = 6
    g.add(stem, head, halo); g.userData = { head, halo }; g.visible = false; scene.add(g)
    return g
  }
  const pinA = pin('#f0a02a'), pinB = pin('#2a9d82')
  // the delivery van: SaveBite coral box, white cab, dark glass, four wheels, a roof beacon
  const van = new THREE.Group()
  const vanLight = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffd166' }))
  {
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; van.add(m); return m }
    const coral = flat('#e4572e'), white = flat('#fbf7f2'), glass = flat('#20313a'), tyre = flat('#1d1d1d'), hub = flat('#c9ccd1')
    add(new THREE.BoxGeometry(11, 6.4, 6.2), coral, -2.2, 4.6, 0)              // cargo box
    add(new THREE.BoxGeometry(11.2, 0.5, 6.3), white, -2.2, 2.2, 0)            // white stripe
    add(new THREE.BoxGeometry(5.2, 4.6, 6), white, 5.6, 3.7, 0)                // cab
    add(new THREE.BoxGeometry(1.2, 2.4, 5.4), glass, 8.05, 4.7, 0).rotation.z = -0.35 // windscreen
    add(new THREE.BoxGeometry(3, 1.9, 6.05), glass, 5.4, 4.9, 0)               // side windows
    add(new THREE.BoxGeometry(17, 0.8, 6.4), flat('#3a3a3a'), -0.3, 1.6, 0)    // chassis
    for (const [x, z] of [[-5.5, 3.1], [-5.5, -3.1], [5.2, 3.1], [5.2, -3.1]]) {
      add(new THREE.CylinderGeometry(1.5, 1.5, 1.1, 16).rotateX(Math.PI / 2), tyre, x, 1.5, z)
      add(new THREE.CylinderGeometry(0.7, 0.7, 1.15, 10).rotateX(Math.PI / 2), hub, x, 1.5, z)
    }
    for (const z of [1.9, -1.9]) add(new THREE.BoxGeometry(0.3, 0.8, 1.3), basic('#fff6cc'), 8.2, 2.9, z) // headlights
    vanLight.position.set(-2.2, 8.4, 0); van.add(vanLight)
    van.scale.setScalar(2.1); van.visible = false
  }
  scene.add(van)
  let vanCtl = null // null = loop along the route by itself; a number 0..1 = placed from outside

  // route layer: the chosen route bright, the others muted
  let routeMeshes = [], active = null
  function setRoutes(list, selected = 0) {
    for (const m of routeMeshes) { scene.remove(m); m.geometry.dispose() }
    routeMeshes = []
    active = null
    if (!list || !list.length) { pinA.visible = pinB.visible = van.visible = false; return }
    list.forEach((flatXZ, i) => {
      const chosen = i === selected
      const g = ribbon([flatXZ], chosen ? 30 : 14, chosen ? 6 : 3.5)
      const m = new THREE.Mesh(g, basic(chosen ? '#e4572e' : '#6f8fa8'))
      if (!chosen) { m.material.transparent = true; m.material.opacity = 0.4; m.material.depthWrite = false }
      scene.add(m); routeMeshes.push(m)
      if (chosen) {
        active = { p: flatXZ, d: measure(flatXZ), geo: g, n: g.attributes.position.count }
        const ghost = new THREE.Mesh(ribbon([flatXZ], 30, 5), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false }))
        scene.add(ghost); routeMeshes.push(ghost)
      }
    })
    const p = active.p
    pinA.position.set(p[0], 0, p[1]); pinB.position.set(p[p.length - 2], 0, p[p.length - 1])
    pinA.visible = pinB.visible = true
    tintNear([{ x: p[0], z: p[1], r: 45, color: '#f0a02a' }, { x: p[p.length - 2], z: p[p.length - 1], r: 55, color: '#2fb393' }])
  }
  let drawn = 1
  function setDrawn(k) {
    drawn = Math.min(Math.max(k, 0), 1)
    if (active) active.geo.setDrawRange(0, Math.floor(active.n * drawn / 6) * 6)
  }

  // charity beacons (optional layer)
  let beacons = null
  function showCharities(list) {
    const n = list.length / 2
    const stem = new THREE.InstancedMesh(new THREE.CylinderGeometry(2, 2, 90, 8).translate(0, 45, 0), basic('#2a9d82'), n)
    const head = new THREE.InstancedMesh(new THREE.SphereGeometry(8, 14, 10), basic('#2a9d82'), n)
    for (let i = 0; i < n; i++) {
      P.set(list[i * 2], 0, list[i * 2 + 1]); S.set(1, 1, 1); M.compose(P, Q, S); stem.setMatrixAt(i, M)
      P.y = 96; M.compose(P, Q, S); head.setMatrixAt(i, M)
    }
    beacons = new THREE.Group(); beacons.add(stem, head); scene.add(beacons)
  }

  // camera: either driven from outside, or a slow orbit around a focus
  const camPos = new THREE.Vector3(-4600, 2500, 5000), camLook = new THREE.Vector3()
  let orbit = null
  function lookFrom(pos, look) { camPos.copy(pos); camLook.copy(look); orbit = null }
  function orbitAround(centre, radius, height, speed = 0.03) { orbit = { centre: centre.clone(), radius, height, speed, a0: -2.3 } }

  let mx = 0, my = 0, smx = 0, smy = 0
  const onMove = (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5 }
  addEventListener('pointermove', onMove)
  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < 760 ? 56 : 40; camera.updateProjectionMatrix()
  }
  const ro = new ResizeObserver(size); ro.observe(canvas); size()

  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3()
  const listeners = new Set()
  let last = performance.now(), start = last, raf = 0, running = true
  function frame(now) {
    if (!running) return
    const dt = Math.min((now - last) / 1000, 0.05), t = (now - start) / 1000, still = reduce(); last = now
    smx += (mx - smx) * 0.05; smy += (my - smy) * 0.05
    if (orbit) {
      const a = orbit.a0 + (still ? 0 : t * orbit.speed)
      camera.position.set(orbit.centre.x + Math.cos(a) * orbit.radius, orbit.height, orbit.centre.z + Math.sin(a) * orbit.radius)
      camera.lookAt(orbit.centre); camLook.copy(orbit.centre)
    } else {
      camera.position.copy(camPos)
      const sway = Math.min(camPos.distanceTo(camLook) / 3000, 1)
      if (!still) { camera.position.x += smx * 140 * sway; camera.position.y += (-smy * 80 + Math.sin(t * 0.45) * 10) * sway }
      camera.lookAt(camLook)
    }
    sun.target.position.copy(camLook); sun.position.copy(camLook).add(SUNDIR)
    if (!still) { rise.value = t - 0.3; drive(dt) }
    for (const [p, ph] of [[pinA, 0], [pinB, 0.5]]) {
      if (!p.visible) continue
      p.userData.head.position.y = 310 + Math.sin(t * 2 + ph * 6) * 8
      const k = still ? 0.4 : (t * 0.5 + ph) % 1
      p.userData.halo.scale.setScalar(1 + k * 2.4); p.userData.halo.material.opacity = (1 - k) * 0.9
    }
    if (active) {
      const L = active.d[active.d.length - 1]
      const k = vanCtl !== null ? vanCtl : drawn < 1 ? drawn : (still ? 0 : (t * 0.06) % 1)
      const sNow = L * k
      at(active.p, active.d, Math.max(sNow - 5, 0), tmp); at(active.p, active.d, Math.min(sNow + 5, L), tmp2)
      const want = Math.atan2(-(tmp2.z - tmp.z), tmp2.x - tmp.x)
      let dA = want - van.rotation.y; dA = Math.atan2(Math.sin(dA), Math.cos(dA))
      van.rotation.y += vanCtl !== null ? dA * Math.min(dt * 8, 1) : dA
      at(active.p, active.d, sNow, tmp)
      van.position.set(tmp.x, 0.4, tmp.z)
      van.visible = vanCtl !== null || (drawn < 1 ? drawn > 0 : !still)
      vanLight.material.color.set(Math.sin(t * 9) > 0 ? '#ffd166' : '#ff8a3d')
    }
    for (const fn of listeners) fn(t)
    renderer.render(scene, camera)
    raf = requestAnimationFrame(frame)
  }
  raf = requestAnimationFrame(frame)

  // ---------- in-app layers: markers, arcs, camera flights ----------
  const markerGroup = new THREE.Group(); scene.add(markerGroup)
  let markerList = []
  function clearGroup(g) { for (const o of [...g.children]) { g.remove(o); o.traverse((x) => { x.geometry?.dispose?.(); x.material?.dispose?.() }) } }
  // items: { x, z, color, size (1 = normal), id }
  function setMarkers(items) {
    clearGroup(markerGroup); markerList = []
    const t0 = performance.now() / 1000
    items.forEach((it, i) => {
      const k = it.size || 1, g = new THREE.Group()
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(3 * k, 3 * k, 150 * k, 10).translate(0, 75 * k, 0), basic(it.color))
      const head = new THREE.Mesh(new THREE.SphereGeometry(15 * k, 20, 14), basic(it.color)); head.position.y = 160 * k
      const halo = new THREE.Mesh(new THREE.RingGeometry(26 * k, 34 * k, 40), new THREE.MeshBasicMaterial({ color: it.color, transparent: true, side: THREE.DoubleSide, depthWrite: false }))
      halo.rotation.x = -Math.PI / 2; halo.position.y = 4
      g.add(stem, head, halo); g.position.set(it.x, 0, it.z); g.scale.setScalar(0.001)
      markerGroup.add(g)
      markerList.push({ g, head, halo, k, born: t0 + 0.25 + i * 0.05, phase: (i * 0.37) % 1, id: it.id })
    })
  }
  const arcGroup = new THREE.Group(); scene.add(arcGroup)
  let arcList = []
  // from: {x,z}; list: [{x,z,id}]; selected: id
  function setArcs(from, list, selected) {
    clearGroup(arcGroup); arcList = []
    const t0 = performance.now() / 1000
    list.forEach((to, i) => {
      const d = Math.hypot(to.x - from.x, to.z - from.z), on = to.id === selected
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(from.x, 8, from.z),
        new THREE.Vector3((from.x + to.x) / 2, Math.max(260, d * 0.42), (from.z + to.z) / 2), new THREE.Vector3(to.x, 8, to.z))
      const geo = new THREE.TubeGeometry(curve, 64, (on ? 9 : 5) * Math.max(1, d / 1400), 8, false)
      const mat = new THREE.MeshBasicMaterial({ color: on ? '#e4572e' : '#2a9d82', transparent: true, opacity: on ? 1 : 0.55, depthWrite: false })
      const m = new THREE.Mesh(geo, mat); arcGroup.add(m)
      const n = geo.index.count; geo.setDrawRange(0, 0)
      arcList.push({ geo, n, born: t0 + 0.2 + i * 0.12 })
    })
  }
  let flight = null
  function flyTo(pos, look, ms = 1800) {
    flight = { p0: camera.position.clone(), l0: camLook.clone(), p1: pos.clone(), l1: look.clone(), t0: performance.now(), ms: reduce() ? 1 : ms }
    orbit = null
  }
  const pj = new THREE.Vector3()
  function project(x, y, z) {
    pj.set(x, y, z).project(camera)
    return { x: (pj.x + 1) / 2 * canvas.clientWidth, y: (1 - pj.y) / 2 * canvas.clientHeight, visible: pj.z < 1 && Math.abs(pj.x) < 1.05 && Math.abs(pj.y) < 1.05 }
  }
  listeners.add((t) => {
    const now = performance.now() / 1000, still = reduce()
    for (const m of markerList) {
      const a = still ? 1 : Math.min(Math.max((now - m.born) / 0.7, 0), 1), e = a < 1 ? 1 - Math.pow(1 - a, 3) * Math.cos(a * 4.5) * (1 - a) : 1
      const far = Math.min(Math.max(camera.position.distanceTo(m.g.position) / 1700, 0.7), 3.2)
      m.g.scale.setScalar(Math.max((still ? 1 : 1 - Math.pow(1 - a, 3)) * far, 0.001))
      m.head.position.y = 160 * m.k + (still ? 0 : Math.sin(t * 2 + m.phase * 6) * 5)
      const h = still ? 0.4 : (t * 0.45 + m.phase) % 1
      m.halo.scale.setScalar(1 + h * 2.2); m.halo.material.opacity = (1 - h) * 0.8 * e
    }
    for (const a of arcList) {
      const k = still ? 1 : Math.min(Math.max((now - a.born) / 1.1, 0), 1)
      a.geo.setDrawRange(0, Math.floor(a.n * (1 - Math.pow(1 - k, 3)) / 3) * 3)
    }
    if (flight) {
      const k = Math.min((performance.now() - flight.t0) / flight.ms, 1), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2
      camPos.lerpVectors(flight.p0, flight.p1, e); camLook.lerpVectors(flight.l0, flight.l1, e)
      if (k >= 1) flight = null
    }
  })

  return {
    camera, pinA, pinB,
    lookFrom, orbitAround, setRoutes, setDrawn, showCharities, setMarkers, setArcs, flyTo, project, van,
    setVan(k) { vanCtl = k },
    route() { return active && { p: active.p, d: active.d, L: active.d[active.d.length - 1] } },
    onFrame(fn) { listeners.add(fn); return () => listeners.delete(fn) },
    pause() { running = false; cancelAnimationFrame(raf) },
    resume() { if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame) } },
    destroy() {
      running = false; cancelAnimationFrame(raf); ro.disconnect(); removeEventListener('pointermove', onMove)
      scene.traverse((o) => { o.geometry?.dispose?.(); if (o.material) [].concat(o.material).forEach((m) => m.dispose()) })
      renderer.dispose()
    },
  }
}

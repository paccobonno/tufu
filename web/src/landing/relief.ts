/**
 * Relief du Maroc en nuage de points, vu du ciel, et camion qui suit l'autoroute de Tanger à Agadir.
 * Canvas 2D sans bibliothèque. Repère : x vers l'est, z vers le nord (1 = un degré de latitude), y = altitude.
 */
type P = [number, number]
const KX = 0.85
const COAST: P[] = [[-2.2, 35.1], [-2.95, 35.3], [-3.9, 35.25], [-4.6, 35.2], [-5.3, 35.6], [-5.35, 35.9], [-5.9, 35.8], [-6.15, 35.2], [-6.7, 34.3], [-6.85, 34.03], [-7.6, 33.6], [-8.5, 33.25], [-9.25, 32.3], [-9.78, 31.5], [-9.85, 30.6], [-9.62, 30.4], [-10.2, 29.4], [-11.1, 28.45], [-12.9, 27.95], [-13.2, 27.2], [-14.5, 26.1], [-15.9, 23.7]]
const LAND: P[] = [...COAST, [-15.9, 21], [6, 21], [6, 37], [1, 36.4], [0, 35.85], [-1.4, 35.1]]
const ROAD: P[] = [[-5.85, 35.72], [-6.05, 35.15], [-6.45, 34.3], [-6.78, 33.97], [-7.45, 33.53], [-7.62, 33], [-7.95, 32.25], [-8, 31.63], [-8.72, 31.5], [-9.1, 30.9], [-9.5, 30.45]]
const EAST: P[] = [[-6.78, 33.97], [-5.6, 33.88], [-5, 34.03], [-4, 34.2], [-1.95, 34.68]]
export const CITIES: { key: string; at: P }[] = [
  { key: 'tanger', at: ROAD[0] }, { key: 'rabat', at: ROAD[3] }, { key: 'casa', at: ROAD[4] }, { key: 'marrakech', at: ROAD[7] }, { key: 'agadir', at: ROAD[10] },
]
const RIDGES: { a: P; b: P; h: number; w: number }[] = [
  { a: [-9.2, 30.75], b: [-7.6, 31.2], h: 0.42, w: 0.3 }, { a: [-7.6, 31.2], b: [-5, 32.2], h: 0.52, w: 0.36 },
  { a: [-5.9, 32.5], b: [-4.1, 33.8], h: 0.3, w: 0.38 }, { a: [-5.35, 35.25], b: [-3.6, 34.9], h: 0.2, w: 0.22 }, { a: [-9.2, 29.5], b: [-6.6, 30.55], h: 0.2, w: 0.3 },
]
const seg = (x: number, y: number, a: P, b: P) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)))
  return Math.hypot((x - a[0] - t * dx) * KX, y - a[1] - t * dy)
}
const inside = (x: number, y: number) => {
  let c = false
  for (let i = 0, j = LAND.length - 1; i < LAND.length; j = i++) {
    const [xi, yi] = LAND[i], [xj, yj] = LAND[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}
const noise = (x: number, y: number) => Math.sin(x * 5.1 + Math.cos(y * 3.7) * 1.4) * Math.cos(y * 6.3 - x * 2.2) * 0.5 + Math.sin(x * 13.7 + y * 9.1) * 0.25
const height = (x: number, y: number) => {
  let h = 0
  for (const r of RIDGES) { const d = seg(x, y, r.a, r.b) / r.w; h = Math.max(h, r.h * Math.exp(-d * d)) }
  return Math.max(0, h * 1.55 * (1 + noise(x, y) * 0.5) + 0.012)
}

const RAMP = ['#1f4fb0', '#1d66dd', '#2a86f5', '#33a9e6', '#4fd0d3', '#d3fbf4']
interface Pt { x: number; y: number; z: number; c: number; f: number }

/** Trajet découpé en points réguliers, avec la part parcourue à chaque ville. */
const path = (() => {
  const pts: { x: number; z: number; y: number }[] = []; const stops: number[] = []
  let total = 0; const cum = [0]
  for (let i = 1; i < ROAD.length; i++) { total += Math.hypot((ROAD[i][0] - ROAD[i - 1][0]) * KX, ROAD[i][1] - ROAD[i - 1][1]); cum.push(total) }
  const at = (t: number): P => { const d = t * total; let i = 1; while (i < cum.length - 1 && cum[i] < d) i++; const k = (d - cum[i - 1]) / (cum[i] - cum[i - 1]); return [ROAD[i - 1][0] + (ROAD[i][0] - ROAD[i - 1][0]) * k, ROAD[i - 1][1] + (ROAD[i][1] - ROAD[i - 1][1]) * k] }
  for (let i = 0; i <= 240; i++) { const [x, z] = at(i / 240); pts.push({ x: x * KX, z, y: height(x, z) + 0.03 }) }
  for (const c of CITIES) stops.push(cum[ROAD.indexOf(c.at)] / total)
  return { pts, stops }
})()
const roadAt = (t: number) => { const f = Math.max(0, Math.min(1, t)) * 240, i = Math.min(239, Math.floor(f)), k = f - i, a = path.pts[i], b = path.pts[i + 1]; return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k } }

/** Trait de côte adouci (Catmull-Rom). Aucune frontière terrestre n'est dessinée. */
const coast = COAST.flatMap((p1, i) => {
  const p2 = COAST[i + 1]
  if (!p2) return []
  const p0 = COAST[i - 1] ?? p1, p3 = COAST[i + 2] ?? p2
  return Array.from({ length: 10 }, (_, k) => {
    const u = k / 10, c = (j: 0 | 1) => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * u + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * u * u + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * u * u * u)
    return { x: c(0) * KX, y: 0.01, z: c(1) }
  })
})
const lerp = (a: number, b: number, k: number) => a + (b - a) * k
const ease = (k: number) => k * k * (3 - 2 * k)

export interface Relief { setProgress: (p: number) => void; destroy: () => void }

/** `p` = 0 : vue d'ensemble ; 1 à 5 : arrêt dans chaque ville ; valeurs intermédiaires : la caméra vole de l'une à l'autre. */
export function mountRelief(canvas: HTMLCanvasElement, labels: () => string[], rtl: () => boolean): Relief {
  const ctx = canvas.getContext('2d')!
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const small = Math.min(innerWidth, screen.width) < 700
  const step = small ? 0.07 : 0.05
  const pts: Pt[] = []
  for (let y = 27.4; y < 36.2; y += step) for (let x = -13.4; x < 2.4; x += step / KX) {
    const jx = x + noise(x * 9, y * 7) * step * 0.5, jy = y + noise(y * 8, x * 6) * step * 0.5
    if (!inside(jx, jy)) continue
    // Pas de frontière dessinée : le relief s'estompe vers l'intérieur des terres
    let sea = 9
    for (let i = 1; i < COAST.length; i++) sea = Math.min(sea, seg(jx, jy, COAST[i - 1], COAST[i]))
    const f = Math.max(0, 1 - Math.max(0, sea - 2.6) / 2.6)
    if (f <= 0.04) continue
    const h = height(jx, jy)
    pts.push({ x: jx * KX, y: h, z: jy, c: Math.min(RAMP.length - 1, Math.floor(Math.pow(h / 1, 0.62) * RAMP.length)), f: Math.ceil(f * 3) / 3 })
  }
  const groups = new Map<string, Pt[]>()
  for (const p of pts) { const k = `${p.c}|${p.f}`; if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(p) }

  let W = 0, H = 0, dpr = 1, target = 0, cur = 0, raf = 0, born = 0, visible = true, dirty = true
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 1.6); W = canvas.clientWidth; H = canvas.clientHeight
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); dirty = true
  }

  const camera = (p: number) => {
    const wide = W > 900
    // Vue d'ensemble puis suivi rapproché du camion
    const k = ease(Math.min(1, Math.max(0, p)))
    const t = p <= 1 ? 0 : (() => { const i = Math.min(4, Math.floor(p - 1)), f = ease(p - 1 - i); return lerp(path.stops[i], path.stops[Math.min(4, i + 1)], f) })()
    const r = roadAt(t)
    return {
      t, tx: lerp(wide ? -6.1 : -6.5, r.x, k), tz: lerp(wide ? 32.75 : 33, r.z, k), ty: lerp(0, r.y * 0.6, k),
      dist: lerp(wide ? 7.6 : 12, wide ? 3.3 : 3.7, k), yaw: lerp(0.4, 0.16 + t * 0.42, k), pitch: lerp(0.86, 0.66, k),
      ox: lerp(wide ? 0.71 : 0.54, wide ? 0.68 : 0.5, k), oy: lerp(wide ? 0.52 : 0.31, wide ? 0.5 : 0.28, k),
    }
  }

  const draw = (now: number) => {
    if (!born) born = now
    const rise = still.matches ? 1 : ease(Math.min(1, (now - born) / 1800))
    const c = camera(cur), cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), cp = Math.cos(c.pitch), sp = Math.sin(c.pitch)
    const F = Math.max(W * 0.62, H) * 1.05, X0 = W * (rtl() && W > 900 ? 1 - c.ox : c.ox), Y0 = H * c.oy
    const proj = (x: number, y: number, z: number) => {
      const dx = x - c.tx, dz = z - c.tz, x1 = dx * cy - dz * sy, z1 = dx * sy + dz * cy, h = y * rise - c.ty
      const depth = c.dist + z1 * cp - h * sp, up = h * cp + z1 * sp
      return depth > 0.35 ? { x: X0 + (x1 * F) / depth, y: Y0 - (up * F) / depth, d: depth } : null
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)
    const base = F * step * 0.2
    for (const [k, list] of groups) {
      const [ci, f] = k.split('|').map(Number)
      ctx.fillStyle = RAMP[ci]; ctx.globalAlpha = f * (0.7 + ci * 0.06)
      for (const p of list) {
        const q = proj(p.x, p.y, p.z)
        if (!q || q.x < -4 || q.x > W + 4 || q.y < -4 || q.y > H + 4) continue
        const s = Math.max(1.25, Math.min(4.4, (base * 1.25) / q.d))
        ctx.fillRect(q.x, q.y, s, s)
      }
    }
    ctx.globalAlpha = 1
    const line = (l: { x: number; y: number; z: number }[], color: string, w: number) => {
      ctx.beginPath(); let pen = false
      for (const p of l) { const q = proj(p.x, p.y, p.z); if (!q) { pen = false; continue } if (pen) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); pen = true }
      ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.stroke()
    }
    line(coast, 'rgba(79,208,211,.75)', 1.6)
    line(EAST.map(([x, z]) => ({ x: x * KX, z, y: height(x, z) + 0.03 })), 'rgba(120,170,255,.4)', 1.5)
    line(path.pts, 'rgba(150,190,255,.7)', 2)

    // Vue d'ensemble : le camion fait la route en boucle. Pendant le trajet : il suit le défilement.
    const loop = still.matches ? 0.42 : ((now - born) / 26000) % 1
    const intro = Math.min(1, Math.max(0, cur)), t = cur <= 0.02 ? loop : cur < 1 ? lerp(loop, 0, ease(intro)) : c.t
    const n = Math.max(1, Math.round(t * 240)), from = cur < 1 ? Math.max(0, n - 46) : 0
    const trail = path.pts.slice(from, n); trail.push(roadAt(t))
    line(trail, '#fba118', cur < 1 ? 3 : 4)
    const q = proj(roadAt(t).x, roadAt(t).y, roadAt(t).z)

    ctx.font = `600 ${W > 900 ? 14 : 12}px "Alexandria Variable", sans-serif`; ctx.textBaseline = 'middle'
    const names = labels()
    CITIES.forEach(({ at: [x, z] }, i) => {
      const m = proj(x * KX, height(x, z) + 0.03, z)
      if (!m) return
      const on = cur >= 1 && path.stops[i] <= t + 0.004
      ctx.fillStyle = on ? '#fba118' : '#e9effc'
      ctx.beginPath(); ctx.arc(m.x, m.y, 4, 0, 7); ctx.fill()
      ctx.textAlign = 'right'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(5,11,28,.85)'; ctx.lineJoin = 'round'
      const gap = q && Math.hypot(q.x - m.x, q.y - m.y) < 26 ? 34 : 13
      ctx.strokeText(names[i], m.x - gap, m.y - 1); ctx.fillStyle = '#e9effc'; ctx.fillText(names[i], m.x - gap, m.y - 1)
    })
    if (q) {
      const pulse = still.matches ? 0.5 : (now / 1500) % 1, R = cur < 1 ? 7 : 10
      ctx.strokeStyle = `rgba(251,161,24,${0.8 * (1 - pulse)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(q.x, q.y, R + pulse * 22, 0, 7); ctx.stroke()
      ctx.fillStyle = '#fba118'; ctx.beginPath(); ctx.arc(q.x, q.y, R, 0, 7); ctx.fill()
      ctx.fillStyle = '#050b1c'; ctx.beginPath(); ctx.arc(q.x, q.y, R * 0.38, 0, 7); ctx.fill()
    }
  }

  const loop = (now: number) => {
    raf = requestAnimationFrame(loop)
    if (!visible || document.hidden) return
    const gap = target - cur
    cur = still.matches || Math.abs(gap) < 0.001 ? target : cur + gap * 0.12
    if (still.matches && !dirty && gap === 0) return
    dirty = false
    draw(now)
  }
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting })
  io.observe(canvas)
  const ro = new ResizeObserver(resize); ro.observe(canvas)
  resize(); raf = requestAnimationFrame(loop)
  document.fonts?.ready.then(() => { dirty = true })
  return { setProgress: (p) => { target = p; dirty = true }, destroy: () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect() } }
}

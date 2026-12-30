import { supabase } from './supabase'
import type { Settings } from './settings'

export interface Img { data: string; w: number; h: number }
const INK = '#1f3f9e'

/** « ICE 123 » sans doubler le préfixe si l'utilisateur l'a déjà saisi. */
export const tag = (label: string, v?: string | null) => (v ? (v.trim().toUpperCase().startsWith(label.toUpperCase()) ? v.trim() : `${label} ${v.trim()}`) : '')

const readUrl = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(b) })
const load = (url: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url })
const paint = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })!] as const }
const blobOf = (c: HTMLCanvasElement) => new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('image'))), 'image/png'))

/** Image d'un espace privé de la société, en PNG intégrable à un PDF ; null si absente ou non autorisée. */
export async function storedImage(bucket: 'company-logos' | 'company-stamps', path?: string | null): Promise<Img | null> {
  if (!path) return null
  try {
    const { data } = await supabase.storage.from(bucket).download(path)
    if (!data) return null
    const img = await load(await readUrl(data)), [c, g] = paint(img.naturalWidth, img.naturalHeight)
    g.drawImage(img, 0, 0)
    return { data: c.toDataURL('image/png'), w: c.width, h: c.height }
  } catch { return null }
}

/** Coupe les bords vides ; null si l'image est vide. */
function trim(c: HTMLCanvasElement): HTMLCanvasElement | null {
  const g = c.getContext('2d')!, d = g.getImageData(0, 0, c.width, c.height).data
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 24) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  if (x1 < 0) return null
  const p = 6, w = x1 - x0 + 1 + 2 * p, h = y1 - y0 + 1 + 2 * p, [o, og] = paint(w, h)
  og.drawImage(c, p - x0, p - y0)
  return o
}

/** Photo ou scan d'un cachet ou d'une signature → PNG au fond transparent, recadré. */
export async function cleanInk(file: Blob): Promise<Blob | null> {
  const img = await load(await readUrl(file)), k = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight))
  const [c, g] = paint(Math.max(1, Math.round(img.naturalWidth * k)), Math.max(1, Math.round(img.naturalHeight * k)))
  g.drawImage(img, 0, 0, c.width, c.height)
  const px = g.getImageData(0, 0, c.width, c.height), d = px.data, edge: number[] = []
  let clear = 0
  const low = (i: number) => Math.min(d[i], d[i + 1], d[i + 2])
  for (let x = 0; x < c.width; x += 3) for (const y of [0, c.height - 1]) { const i = (y * c.width + x) * 4; edge.push(low(i)); if (d[i + 3] < 200) clear++ }
  for (let y = 0; y < c.height; y += 3) for (const x of [0, c.width - 1]) { const i = (y * c.width + x) * 4; edge.push(low(i)); if (d[i + 3] < 200) clear++ }
  // Fond déjà transparent : rien à enlever. Sinon la teinte du papier est celle des bords.
  if (clear < edge.length / 3) {
    const paper = edge.sort((a, b) => a - b)[edge.length >> 1]
    for (let i = 0; i < d.length; i += 4) d[i + 3] = Math.round(d[i + 3] * Math.min(1, Math.max(0, (paper - low(i) - 22) / 45)))
    g.putImageData(px, 0, 0)
  }
  const o = trim(c)
  return o && blobOf(o)
}

/** Signature tracée à l'écran → PNG recadré ; null si rien n'est tracé. */
export async function drawnInk(c: HTMLCanvasElement) { const o = trim(c); return o && blobOf(o) }

/** Cachet rectangulaire composé avec les informations des Paramètres. */
export async function makeStamp(s: Settings, name: string): Promise<Blob> {
  const W = 1000, font = 'Arial, "Helvetica Neue", sans-serif'
  const lines = [[s.address, s.city].filter(Boolean).join(', '), s.phone ? `Tél : ${s.phone}` : '', [tag('ICE', s.ice), tag('RC', s.rc)].filter(Boolean).join('  -  '), [tag('IF', s.if_number), tag('Patente', s.patente)].filter(Boolean).join('  -  ')].filter(Boolean)
  const H = 190 + lines.length * 62, [c, g] = paint(W, H)
  const fit = (text: string, size: number, weight: number) => { do { g.font = `${weight} ${size}px ${font}` } while (g.measureText(text).width > W - 120 && (size -= 2) > 18) }
  g.strokeStyle = g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'
  g.lineWidth = 9; g.beginPath(); g.roundRect(10, 10, W - 20, H - 20, 34); g.stroke()
  g.lineWidth = 3; g.beginPath(); g.roundRect(28, 28, W - 56, H - 56, 22); g.stroke()
  const title = [name, s.legal_form && !name.toUpperCase().includes(s.legal_form.toUpperCase()) ? s.legal_form : ''].filter(Boolean).join(' ').toUpperCase()
  fit(title, 84, 800); g.fillText(title, W / 2, lines.length ? 104 : H / 2)
  lines.forEach((l, i) => { fit(l, 42, 600); g.fillText(l, W / 2, 182 + i * 62) })
  return blobOf(c)
}

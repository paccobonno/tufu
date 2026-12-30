import { jsPDF } from 'jspdf'
import i18n from './i18n'
import { supabase } from './supabase'
import type { Settings } from './settings'
import type { FuelStation, FuelVoucher } from './types'
import { amount } from './invoicePdf'
import { storedImage, tag, type Img } from './images'

const NAVY = [11, 26, 60] as const, W = 210, M = 14
const ARABIC = /[\u0590-\u08ff\ufb50-\ufefc]/

/** Texte sur une ligne, réduit puis coupé s'il dépasse. L'arabe, absent des polices PDF, est posé en image. */
function put(doc: jsPDF, text: string, x: number, y: number, o: { size: number; bold?: boolean; max: number; align?: 'left' | 'right' | 'center'; color?: readonly [number, number, number] }) {
  let s = text.replace(/[\u202f\u00a0]/g, ' ').replace(/’/g, "'").replace(/→/g, '-'), size = o.size
  const color = o.color ?? [0, 0, 0], align = o.align ?? 'left'
  if (ARABIC.test(s)) {
    const k = 14, c = document.createElement('canvas'), g = c.getContext('2d')!, font = () => `${o.bold ? 700 : 400} ${size * 0.3528 * k}px ${getComputedStyle(document.body).fontFamily}`
    g.font = font(); while (g.measureText(s).width / k > o.max && size > 5) { size -= 0.5; g.font = font() }
    const w = g.measureText(s).width / k, h = size * 0.3528 * 1.9
    c.width = Math.ceil(w * k) + 2; c.height = Math.ceil(h * k)
    g.font = font(); g.fillStyle = `rgb(${color.join()})`; g.direction = 'rtl'; g.textAlign = 'right'; g.textBaseline = 'alphabetic'; g.fillText(s, c.width - 1, c.height * 0.7)
    doc.addImage(c.toDataURL('image/png'), 'PNG', align === 'right' ? x - w : align === 'center' ? x - w / 2 : x, y - h * 0.7, w, h)
    return
  }
  doc.setFont('helvetica', o.bold ? 'bold' : 'normal'); doc.setTextColor(...(color as [number, number, number])); doc.setFontSize(size)
  while (doc.getTextWidth(s) > o.max && size > o.size * 0.72) doc.setFontSize((size -= 0.25))
  if (doc.getTextWidth(s) > o.max) { while (s && doc.getTextWidth(`${s}...`) > o.max) s = s.slice(0, -1); s += '...' }
  doc.text(s, x, y, { align })
}

/** Bon de gasoil prêt à imprimer : une feuille A4, l'exemplaire de la station en haut, la souche en bas. */
export async function voucherPdf(id: string): Promise<{ doc: jsPDF; name: string }> {
  const lng = i18n.language === 'ar' ? 'fr' : i18n.language, t = i18n.getFixedT(lng)
  const { data: v, error } = await supabase.from('fuel_vouchers').select('*').eq('id', id).maybeSingle()
  if (error || !v) throw error ?? new Error('not_found')
  const f = v as FuelVoucher & { company_id: string }
  const none = Promise.resolve({ data: null })
  const [{ data: st }, { data: co }, { data: car }, { data: drv }, { data: place }] = await Promise.all([
    supabase.from('company_settings').select('*').maybeSingle(), supabase.from('companies').select('name').eq('id', f.company_id).maybeSingle(),
    supabase.from('vehicles').select('plate, model').eq('id', f.vehicle_id).maybeSingle(),
    f.driver_id ? supabase.from('drivers').select('full_name, phone').eq('id', f.driver_id).maybeSingle() : none,
    f.station_id ? supabase.from('fuel_stations').select('*').eq('id', f.station_id).maybeSingle() : none,
  ])
  const s = st as Settings, p = place as FuelStation | null
  const [logo, sign, stamp] = await Promise.all([storedImage('company-logos', s.logo_path), f.with_signature ? storedImage('company-stamps', s.signature_path) : null, f.with_stamp ? storedImage('company-stamps', s.stamp_path) : null])
  const doc = new jsPDF({ unit: 'mm', format: 'a4' }), seller = s.legal_name || co?.name || ''
  const date = new Date(f.filled_at).toLocaleDateString(lng === 'en' ? 'en-GB' : lng, { day: '2-digit', month: '2-digit', year: 'numeric' })
  const total = Math.round(Number(f.liters) * Number(f.price_per_liter) * 100) / 100
  const place2 = (img: Img, x: number, y: number, w: number, h: number) => { const k = Math.min(w / img.w, h / img.h); doc.addImage(img.data, 'PNG', x + (w - img.w * k) / 2, y + (h - img.h * k) / 2, img.w * k, img.h * k) }
  const GREY = [95, 103, 122] as const

  const half = (top: number, stub: boolean) => {
    let y = top + 12
    // Société
    let left = M
    if (logo) { const h = 17, w = Math.min(38, (logo.w / logo.h) * h); doc.addImage(logo.data, 'PNG', M, y - 3, w, (logo.h / logo.w) * w); left += w + 5 }
    put(doc, seller, left, y + 1.5, { size: 13, bold: true, max: 128 - left, color: NAVY })
    ;[[s.address, s.city].filter(Boolean).join(', '), [s.phone, s.email].filter(Boolean).join(' - '), [tag('ICE', s.ice), tag('RC', s.rc), tag('IF', s.if_number)].filter(Boolean).join(' - ')]
      .filter(Boolean).forEach((l, i) => put(doc, l, left, y + 6.3 + i * 4, { size: 8.5, max: 128 - left, color: GREY }))
    // Titre et numéro
    put(doc, t('bg.title').toUpperCase(), W - M, y + 2, { size: 16, bold: true, max: 64, align: 'right', color: NAVY })
    put(doc, `N° ${f.ref ?? '-'}`, W - M, y + 8.5, { size: 12, bold: true, max: 64, align: 'right' })
    put(doc, `${t('f.date')} : ${date}`, W - M, y + 13.5, { size: 9.5, max: 64, align: 'right' })
    y += 20
    doc.setDrawColor(...NAVY); doc.setLineWidth(0.6); doc.line(M, y, W - M, y); y += 4
    // Station | véhicule et chauffeur
    const bw = (W - 2 * M - 6) / 2
    const box = (x: number, title: string, head: string, lines: string[]) => {
      doc.setDrawColor(205); doc.setLineWidth(0.25); doc.roundedRect(x, y, bw, 27, 1.8, 1.8, 'S')
      put(doc, title, x + 4, y + 5, { size: 8, max: bw - 8, color: GREY })
      put(doc, head, x + 4, y + 11, { size: 11.5, bold: true, max: bw - 8 })
      lines.filter(Boolean).slice(0, 3).forEach((l, i) => put(doc, l, x + 4, y + 16 + i * 4.2, { size: 9, max: bw - 8 }))
    }
    box(M, t('f.station'), p?.name ?? f.station ?? '-', [[p?.address, p?.city].filter(Boolean).join(', '), p?.phone ?? '', tag('ICE', p?.ice)])
    box(M + bw + 6, t('f.vehicle'), [car?.plate, car?.model].filter(Boolean).join(' - ') || '-', [drv ? `${t('f.driver')} : ${drv.full_name}` : '', drv?.phone ?? '', f.odometer_km != null ? `${t('f.odometer')} : ${amount(Number(f.odometer_km)).slice(0, -3)}` : ''])
    y += 31
    // Quantité, prix, montant
    const cols: [string, string, number][] = [[t('bg.product'), t('bg.diesel'), 40], [t('f.liters'), amount(Number(f.liters)), 40], [t('f.ppl'), amount(Number(f.price_per_liter)), 40], [t('bg.total'), `${amount(total)} DH`, W - 2 * M - 120]]
    let x = M
    cols.forEach(([l, v2, w], i) => {
      const main = i === 3
      if (main) doc.setFillColor(...NAVY); else doc.setFillColor(244, 246, 251)
      doc.rect(x, y, w, 16, 'F')
      put(doc, l, x + 4, y + 5.4, { size: 8, max: w - 8, color: main ? [205, 216, 245] : GREY })
      put(doc, v2, x + 4, y + 12, { size: main ? 14 : 11.5, bold: true, max: w - 8, color: main ? [255, 255, 255] : [0, 0, 0] })
      x += w
    })
    y += 20
    // Signatures
    const sw = (W - 2 * M - 8) / 3
    ;[t('bg.manager'), t('bg.stamp'), t('bg.receiver')].forEach((l, i) => {
      const sx = M + i * (sw + 4)
      doc.setDrawColor(205); doc.roundedRect(sx, y, sw, 33, 1.8, 1.8, 'S')
      put(doc, l, sx + 4, y + 5, { size: 8, max: sw - 8, color: GREY })
      if (i === 0 && s.manager_name) put(doc, s.manager_name, sx + 4, y + 9.5, { size: 9, bold: true, max: sw - 8 })
      if (stub) return
      if (i === 0 && sign) place2(sign, sx + 4, y + 11, sw - 8, 20)
      if (i === 1 && stamp) place2(stamp, sx + 3, y + 7, sw - 6, 24)
    })
    y += 38
    put(doc, f.issued_by ? t('bg.issuedBy', { name: f.issued_by }) : '', M, y, { size: 8, max: 80, color: GREY })
    put(doc, t(stub ? 'bg.copyOwn' : 'bg.copyStation'), W - M, y, { size: 8.5, bold: true, max: 100, align: 'right', color: GREY })
  }
  half(0, false)
  doc.setDrawColor(150); doc.setLineWidth(0.2); doc.setLineDashPattern([2, 2], 0); doc.line(6, 148.5, W - 6, 148.5); doc.setLineDashPattern([], 0)
  half(149, true)
  return { doc, name: `${(f.ref ?? 'bon-gasoil').replace(/[^\w.-]+/g, '-')}.pdf` }
}

export async function downloadVoucher(id: string) { const { doc, name } = await voucherPdf(id); doc.save(name) }
/** Ouvre le bon avec la fenêtre d'impression. L'onglet s'ouvre dès le clic, sinon le navigateur le bloque. */
export async function printVoucher(id: string) {
  const tab = window.open('', '_blank')
  try {
    const { doc, name } = await voucherPdf(id)
    if (!tab) { doc.save(name); return }
    doc.autoPrint(); tab.location.href = String(doc.output('bloburl'))
  } catch (e) { tab?.close(); throw e }
}

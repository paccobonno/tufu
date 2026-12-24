import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable/es'
import i18n from './i18n'
import { supabase } from './supabase'
import type { Settings } from './settings'

/** Montant lisible dans le PDF (espaces simples : les polices PDF standard n'ont pas l'espace fine). */
const amount = (n: number) => {
  const [i, d] = Math.abs(n).toFixed(2).split('.')
  return `${n < 0 ? '-' : ''}${i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')},${d}`
}
/** « ICE 123 » sans doubler le préfixe si l'utilisateur l'a déjà saisi. */
const tag = (label: string, v?: string | null) => (v ? (v.trim().toUpperCase().startsWith(label.toUpperCase()) ? v.trim() : `${label} ${v.trim()}`) : '')
const date = (s?: string | null, lng = 'fr') => (s ? new Date(s).toLocaleDateString(lng === 'en' ? 'en-GB' : lng, { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—')

/** Logo de la société en data URL (pour l'intégrer au PDF), ou null. */
async function logoData(path: string | null): Promise<{ data: string; w: number; h: number; fmt: string } | null> {
  if (!path) return null
  const { data } = await supabase.storage.from('company-logos').download(path)
  if (!data) return null
  const url = await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsDataURL(data) })
  const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url })
  // converti en PNG (accepte aussi le WebP)
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight
  c.getContext('2d')!.drawImage(img, 0, 0)
  return { data: c.toDataURL('image/png'), w: img.naturalWidth, h: img.naturalHeight, fmt: 'PNG' }
}

/** Construit et télécharge la facture au format PDF (logo, société, client, lignes, totaux, mentions). */
export async function downloadInvoicePdf(invoiceId: string, settings: Settings) {
  const lng = i18n.language === 'ar' ? 'fr' : i18n.language   // l'arabe n'est pas géré par les polices PDF standard
  const t = i18n.getFixedT(lng)
  const [{ data: inv, error }, { data: links }, { data: company }] = await Promise.all([
    supabase.from('invoices').select('*, clients(name, ice, address, city, email, phone), client_orders(reference, label)').eq('id', invoiceId).single(),
    supabase.from('invoice_missions').select('missions(ref, origin, destination, cargo, quantity, price, planned_at)').eq('invoice_id', invoiceId),
    supabase.from('companies').select('name').eq('id', settings.company_id).maybeSingle(),
  ])
  if (error || !inv) throw error ?? new Error('not found')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = 210, M = 16
  let y = M

  // En-tête : logo à gauche, identité de la société à droite
  const logo = await logoData((settings as Settings & { logo_path?: string | null }).logo_path ?? null).catch(() => null)
  if (logo) {
    const h = 22, w = Math.min(60, (logo.w / logo.h) * h)
    doc.addImage(logo.data, logo.fmt, M, y, w, h)
  }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(13)
  const seller = settings.legal_name || company?.name || ''
  doc.text(seller, W - M, y + 4, { align: 'right' })
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(90)
  const sellerLines = [
    [settings.address, settings.city].filter(Boolean).join(', '),
    [settings.phone, settings.email].filter(Boolean).join(' · '),
    [tag('ICE', settings.ice), tag('RC', settings.rc), tag('IF', settings.if_number)].filter(Boolean).join(' · '),
    [tag('Patente', settings.patente), tag('CNSS', settings.cnss)].filter(Boolean).join(' · '),
  ].filter(Boolean)
  sellerLines.forEach((l, i) => doc.text(l, W - M, y + 9 + i * 4.2, { align: 'right' }))
  y += Math.max(28, 12 + sellerLines.length * 4.2)

  // Titre et références
  doc.setTextColor(0); doc.setFont('helvetica', 'bold'); doc.setFontSize(18)
  doc.text(`${t(inv.kind === 'quote' ? 'pdf.quote' : inv.kind === 'credit_note' ? 'pdf.credit' : 'pdf.invoice')} ${inv.number}`, M, y + 6)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10)
  const meta = [
    `${t('pdf.issued')} : ${date(inv.issued_at, lng)}`,
    inv.due_at ? `${t('pdf.due')} : ${date(inv.due_at, lng)}` : '',
    inv.client_orders?.reference ? `${t('co.refShort')} : ${inv.client_orders.reference}` : '',
  ].filter(Boolean)
  meta.forEach((l, i) => doc.text(l, M, y + 13 + i * 5))

  // Bloc client
  const c = inv.clients
  const bx = W / 2 + 4, bw = W - M - bx
  doc.setDrawColor(220); doc.setFillColor(247, 247, 247)
  doc.roundedRect(bx, y, bw, 30, 2, 2, 'FD')
  doc.setFontSize(8); doc.setTextColor(120); doc.text(t('pdf.billTo').toUpperCase(), bx + 4, y + 5)
  doc.setTextColor(0); doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text(c?.name ?? '—', bx + 4, y + 11)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9)
  ;[[c?.address, c?.city].filter(Boolean).join(', '), tag('ICE', c?.ice), [c?.phone, c?.email].filter(Boolean).join(' · ')]
    .filter(Boolean).forEach((l, i) => doc.text(doc.splitTextToSize(l, bw - 8)[0], bx + 4, y + 16 + i * 4.5))
  y += Math.max(36, 18 + meta.length * 5)

  // Lignes : missions rattachées, sinon une ligne « Transport »
  const missions = (links ?? []).map((l) => (l as unknown as { missions: { ref: string; origin: string; destination: string; cargo: string | null; quantity: string | null; price: number; planned_at: string } | null }).missions).filter(Boolean) as { ref: string; origin: string; destination: string; cargo: string | null; quantity: string | null; price: number; planned_at: string }[]
  const body = missions.length
    ? missions.map((m) => [date(m.planned_at, lng), `${m.ref} — ${m.origin} → ${m.destination}${m.cargo ? `\n${[m.cargo, m.quantity].filter(Boolean).join(' · ')}` : ''}`, amount(Number(m.price))])
    : [[date(inv.issued_at, lng), [t('pdf.transport'), inv.client_orders?.label].filter(Boolean).join(' — '), amount(Number(inv.amount_ht))]]
  autoTable(doc, {
    startY: y, margin: { left: M, right: M },
    head: [[t('f.date'), t('pdf.description'), `${t('f.ht')} (DH)`]], body,
    styles: { font: 'helvetica', fontSize: 9.5, cellPadding: 2.6, valign: 'middle' },
    headStyles: { fillColor: [10, 10, 10], textColor: 255, fontStyle: 'bold' },
    columnStyles: { 0: { cellWidth: 26 }, 2: { halign: 'right', cellWidth: 36 } },
    alternateRowStyles: { fillColor: [248, 248, 248] },
  })
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6

  // Totaux
  const ht = Number(inv.amount_ht)
  const rate = Number.isFinite(Number(inv.vat_rate)) && inv.vat_rate != null ? Number(inv.vat_rate) : Number(settings.vat_transport ?? 14)
  const ttc = Number.isFinite(Number(inv.amount_ttc)) && inv.amount_ttc != null ? Number(inv.amount_ttc) : Math.round(ht * (1 + rate / 100) * 100) / 100
  const vat = ttc - ht
  const rows: [string, string, boolean][] = [[`${t('f.ht')}`, amount(ht), false], [`${t('pdf.vat')} ${rate} %`, amount(vat), false], [`${t('f.ttc')}`, `${amount(ttc)} DH`, true]]
  rows.forEach(([l, v, strong], i) => {
    const yy = y + i * 7
    if (strong) { doc.setFillColor(10, 10, 10); doc.rect(W - M - 80, yy - 5, 80, 8, 'F'); doc.setTextColor(255); doc.setFont('helvetica', 'bold') }
    else { doc.setTextColor(0); doc.setFont('helvetica', 'normal') }
    doc.setFontSize(10.5); doc.text(l, W - M - 77, yy); doc.text(v, W - M - 3, yy, { align: 'right' })
  })
  doc.setTextColor(0); doc.setFont('helvetica', 'normal')
  y += rows.length * 7 + 6

  // Paiement et mentions
  doc.setFontSize(9.5)
  const pay = [
    inv.payment_method ? `${t('pm.title')} : ${t(`pm.${inv.payment_method}`)}` : '',
    settings.bank_name || settings.rib ? `${t('pdf.bank')} : ${[settings.bank_name, settings.rib && `RIB ${settings.rib}`].filter(Boolean).join(' · ')}` : '',
    settings.payment_terms_days ? t('pdf.terms', { days: settings.payment_terms_days }) : '',
    settings.late_fee_pct ? t('pdf.lateFee', { pct: settings.late_fee_pct }) : '',
  ].filter(Boolean)
  pay.forEach((l) => { doc.splitTextToSize(l, W - 2 * M).forEach((s: string) => { doc.text(s, M, y); y += 4.6 }) })

  // Pied de page
  const pages = doc.getNumberOfPages()
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p); doc.setFontSize(8); doc.setTextColor(130)
    if (settings.invoice_footer) doc.text(doc.splitTextToSize(settings.invoice_footer, W - 2 * M), W / 2, 284, { align: 'center' })
    doc.text(`${p} / ${pages}`, W - M, 291, { align: 'right' })
  }
  doc.save(`${inv.number}.pdf`)
}

import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable/es'
import i18n from './i18n'
import { supabase } from './supabase'
import type { Legal } from '../landing/legalFields'
import { billParts, cardName, isManual, type Bank, type Bill, type Payment } from './bills'

const amount = (n: number) => { const [i, d] = Math.abs(n).toFixed(2).split('.'); return `${n < 0 ? '-' : ''}${i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')},${d}` }

/** Facture TUFU en PDF : abonnement, commissions une par une, avoir, paiement. */
export async function downloadBillPdf(b: Bill, names: { company?: string; plan: (id: string) => string }) {
  const lng = i18n.language === 'ar' ? 'fr' : i18n.language // l'arabe n'est pas géré par les polices PDF standard
  const t = i18n.getFixedT(lng)
  const date = (s: string) => new Date(s).toLocaleDateString(lng === 'en' ? 'en-GB' : lng, { day: '2-digit', month: '2-digit', year: 'numeric' })
  const plain = (s: string) => s.replace(/→/g, '-') // la flèche n'existe pas dans les polices PDF standard
  const [{ data: ps }, { data: st }, { data: pays }] = await Promise.all([
    supabase.from('platform_settings').select('legal, bank').maybeSingle(),
    supabase.from('company_settings').select('legal_name, address, city, ice, rc, if_number, email').eq('company_id', b.company_id).maybeSingle(),
    supabase.from('payments').select('*').eq('platform_invoice_id', b.id).eq('status', 'paid').limit(1),
  ])
  const seller = (ps?.legal ?? {}) as Legal, bank = (ps?.bank ?? {}) as Bank, pay = (pays ?? [])[0] as Payment | undefined
  const doc = new jsPDF({ unit: 'mm', format: 'a4' }), W = 210, M = 16
  const lines = (arr: (string | undefined | null | false)[], x: number, y: number, w: number) => { let yy = y; for (const l of arr.filter(Boolean) as string[]) for (const s of doc.splitTextToSize(l, w) as string[]) { doc.text(s, x, yy); yy += 4.4 } return yy }

  doc.setFillColor(9, 24, 58); doc.rect(0, 0, W, 34, 'F'); doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(24); doc.text('TUFU', M, 21)
  doc.setFontSize(15); doc.text(`${t('pdf.invoice')} ${b.number}`, W - M, 16, { align: 'right' })
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.text(`${t('pdf.issued')} : ${date(b.created_at)}   ${t('pdf.due')} : ${date(b.due_at)}`, W - M, 24, { align: 'right' })

  const mid = W / 2 + 4
  doc.setTextColor(110); doc.setFontSize(9); doc.text(t('bill.from'), M, 45); doc.text(t('pdf.billTo'), mid, 45)
  doc.setTextColor(0); doc.setFont('helvetica', 'bold'); doc.setFontSize(11)
  const y1 = lines([seller.name || 'TUFU'], M, 51, 80), y2 = lines([st?.legal_name || names.company || ''], mid, 51, 86)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9)
  const e1 = lines([seller.form, seller.address, seller.rc && `RC ${seller.rc}`, seller.ice && `ICE ${seller.ice}`, seller.email, seller.phone], M, y1 + 1, 80)
  const e2 = lines([[st?.address, st?.city].filter(Boolean).join(', '), st?.ice && `ICE ${st.ice}`, st?.rc && (/^rc/i.test(st.rc) ? st.rc : `RC ${st.rc}`), st?.if_number && `IF ${st.if_number}`, st?.email], mid, y2 + 1, 86)

  const { plan } = billParts(b), changes = (b.lines ?? []).filter((l) => l.kind === 'plan_change')
  const base = Math.round((plan - changes.reduce((s, l) => s + Number(l.amount), 0)) * 100) / 100
  const period = `${date(b.period_start)} - ${date(b.period_end)}`
  const body: string[][] = []
  if (base) body.push([`${t('pay.subscription')} ${names.plan(changes[0]?.from ?? b.plan_id)}\n${period}`, '', '', amount(base)])
  for (const l of b.lines ?? []) {
    if (l.kind === 'plan_change') body.push([`${t('plan.change')} : ${names.plan(l.from ?? '')} - ${names.plan(l.to ?? '')}`, '', '', amount(Number(l.amount))])
    else if (l.kind === 'credit') body.push([t('plan.credit'), '', '', amount(Number(l.amount))])
    else body.push([`${t(l.kind === 'waived' ? 'bill.waivedLine' : 'bill.feeLine')}\n${plain(l.label ?? '')}`, l.base ? amount(Number(l.base)) : '', l.pct ? `${l.pct} %` : '', amount(Number(l.amount))])
  }
  autoTable(doc, {
    startY: Math.max(e1, e2) + 6, margin: { left: M, right: M },
    head: [[t('pdf.description'), t('bill.dealPrice'), '%', `${t('bill.amount')} (${b.currency})`]], body,
    foot: [[t('bill.total'), '', '', `${amount(Number(b.amount))} ${b.currency}`]], showFoot: 'lastPage',
    styles: { font: 'helvetica', fontSize: 9.5, cellPadding: 3, valign: 'middle' },
    headStyles: { fillColor: [9, 24, 58], textColor: 255 }, footStyles: { fillColor: [10, 102, 255], textColor: 255, fontSize: 11 },
    alternateRowStyles: { fillColor: [244, 247, 255] },
    columnStyles: { 1: { halign: 'right', cellWidth: 32 }, 2: { halign: 'right', cellWidth: 18 }, 3: { halign: 'right', cellWidth: 42 } },
    didParseCell: (c) => { if (c.section !== 'body' && c.column.index > 0) c.cell.styles.halign = 'right' },
  })
  let y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 12
  if (y > 250) { doc.addPage(); y = 24 }
  doc.setFontSize(10); doc.setFont('helvetica', 'bold')
  if (b.status === 'paid') {
    doc.setTextColor(11, 125, 75)
    const how = pay ? (isManual(pay.provider) ? t(`pm.${pay.provider}`) : `${t('bill.card')} ${cardName(pay.card_brand, pay.card_last4).replace(/•/g, '*')}`) : ''
    lines([[`${t('pay.paid')} : ${b.paid_at ? date(b.paid_at) : ''}`, how, pay?.provider_ref && isManual(pay.provider) && pay.provider_ref].filter(Boolean).join(' - ')], M, y, W - 2 * M)
  } else if (b.status !== 'void') {
    doc.setTextColor(0); doc.text(`${t('bill.toPay')} : ${date(b.due_at)}`, M, y)
    doc.setFont('helvetica', 'normal')
    if (bank.rib || bank.iban) lines([[bank.holder, bank.bank].filter(Boolean).join(' - '), bank.rib && `RIB ${bank.rib}`, bank.iban && `IBAN ${bank.iban}`, bank.swift && `SWIFT ${bank.swift}`, `${t('bill.reference')} : ${b.number}`], M, y + 6, W - 2 * M)
  }
  for (let p = 1, n = doc.getNumberOfPages(); p <= n; p++) { doc.setPage(p); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(130); doc.text(`${p} / ${n}`, W - M, 290, { align: 'right' }) }
  doc.save(`${b.number}.pdf`)
}

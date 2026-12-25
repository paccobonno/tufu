import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable/es'
import { fmt, type Result } from './reportModules'

/** Rapport complet en PDF : indicateurs, points d'attention, puis le tableau de chaque module affiché. */
export function downloadReportPdf(o: { title: string; company: string; period: string; filters: string; file: string; cur: string; kpis: [string, string, string][]; notes: string[]; noteTitle: string; parts: { title: string; res: Result }[]; more: (n: number) => string }) {
  // Les polices PDF standard n'ont ni flèche, ni espace fine, ni tiret insécable
  const x = (s: string) => s.replace(/[\u2068\u2069]/g, '').replace(/→/g, '-').replace(/[\u00a0\u202f]/g, ' ').replace(/[\u2212–]/g, '-')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' }), W = 210, M = 14
  doc.setFillColor(9, 24, 58); doc.rect(0, 0, W, 30, 'F'); doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.text(x(o.title), M, 14)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.text(x([o.company, o.period].filter(Boolean).join('  |  ')), M, 22); doc.text('TUFU', W - M, 14, { align: 'right' })
  let y = 38
  const last = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY
  if (o.filters) { doc.setTextColor(90); doc.text(x(o.filters), M, y); y += 6 }
  if (o.kpis.length) { autoTable(doc, { startY: y, margin: { left: M, right: M }, body: o.kpis.map((r) => r.map(x)), theme: 'plain', styles: { font: 'helvetica', fontSize: 10, cellPadding: 1.8, lineColor: [223, 231, 248], lineWidth: { bottom: 0.2 } }, columnStyles: { 1: { halign: 'right', fontStyle: 'bold' }, 2: { halign: 'right', textColor: 110 } } }); y = last() + 10 }
  const head = (s: string) => { if (y > 255) { doc.addPage(); y = 18 } doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(11, 26, 60); doc.text(x(s), M, y); y += 3 }
  if (o.notes.length) { head(o.noteTitle); autoTable(doc, { startY: y, margin: { left: M, right: M }, body: o.notes.map((n) => [x(n)]), theme: 'plain', styles: { font: 'helvetica', fontSize: 9.5, cellPadding: 1.6 } }); y = last() + 10 }
  for (const { title, res } of o.parts) {
    if (!res.rows.length) continue
    head(title)
    const cell = (r: (string | number | null)[]) => r.map((v, i) => (v === '' ? '' : x(fmt(v, res.columns[i].kind, o.cur)))), rows = res.rows.slice(0, 40)
    autoTable(doc, {
      startY: y, margin: { left: M, right: M, bottom: 16 }, head: [res.columns.map((c) => x(c.label))], body: rows.map(cell), foot: res.total ? [cell(res.total).map((v, i) => (res.total![i] == null ? '' : v))] : undefined, showFoot: 'lastPage',
      styles: { font: 'helvetica', fontSize: res.columns.length > 7 ? 7.2 : 8.5, cellPadding: res.columns.length > 7 ? 1.4 : 2, valign: 'middle' }, headStyles: { fillColor: [9, 24, 58], textColor: 255 }, footStyles: { fillColor: [227, 236, 255], textColor: [11, 26, 60] }, alternateRowStyles: { fillColor: [247, 249, 255] },
      didParseCell: (c) => { if (res.columns[c.column.index]?.kind !== 'text') c.cell.styles.halign = 'right' },
    })
    y = last() + (res.rows.length > 40 ? 5 : 11)
    if (res.rows.length > 40) { doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(110); doc.text(x(o.more(res.rows.length - 40)), M, y); y += 10 }
  }
  for (let p = 1, n = doc.getNumberOfPages(); p <= n; p++) { doc.setPage(p); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(130); doc.text(`${p} / ${n}`, W - M, 290, { align: 'right' }) }
  doc.save(`${o.file}.pdf`)
}

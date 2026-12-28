import type { Invoice } from './types'

type Doc = Pick<Invoice, 'kind' | 'status'>
/** Devis et avoirs ne se règlent pas et ne se relancent pas. */
export const isInvoice = (i: Doc) => (i.kind ?? 'invoice') === 'invoice'
/** Facture envoyée au client et pas encore réglée : seule à compter dans l'encours et à pouvoir être relancée. */
export const isOutstanding = (i: Doc) => isInvoice(i) && (i.status === 'sent' || i.status === 'overdue')
/** Part d'un document dans le montant facturé : devis 0, avoir en moins. */
export const invoicedSign = (i: Doc) => (i.status === 'cancelled' || i.kind === 'quote' ? 0 : i.kind === 'credit_note' ? -1 : 1)
/** Libellé d'un devis ou d'un avoir dans une liste (rien pour une facture). */
export const kindKey = (i: Doc) => (i.kind === 'quote' ? 'pdf.quote' : i.kind === 'credit_note' ? 'pdf.credit' : '')

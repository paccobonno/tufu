import type { FieldDef } from './crud'
import i18n from './i18n'

const kinds = ['truck', 'van', 'minibus', 'bus', 'car']
const kindLabel = (k: string) => i18n.t(`kind.${k}`)

export const VEHICLE_FIELDS: FieldDef[] = [
  { key: 'plate', type: 'text', check: 'plate', label: 'f.plate', required: true },
  { key: 'model', type: 'text', label: 'f.model' },
  { key: 'kind', type: 'select', label: 'f.kind', options: kinds, optionLabel: kindLabel },
  { key: 'odometer_km', type: 'number', check: 'integer', label: 'f.odometer' },
  { key: 'insurance_until', type: 'date', label: 'f.insurance' },
  { key: 'inspection_until', type: 'date', label: 'f.inspection' },
  { key: 'agrement_until', type: 'date', label: 'f.agrement' },
  { key: 'vignette_until', type: 'date', label: 'f.vignette' },
  { key: 'status', type: 'select', label: 'f.status', options: ['available', 'on_trip', 'maintenance'], optionLabel: (s) => i18n.t(`vstatus.${s}`) },
  { key: 'fuel_norm_l100', type: 'number', label: 'f.consumption' },
]
export const VOUCHER_FIELDS: FieldDef[] = [
  { key: 'vehicle_id', type: 'vehicle', label: 'f.vehicle', required: true },
  { key: 'filled_at', type: 'date', label: 'f.date', required: true },
  { key: 'ref', type: 'text', label: 'f.ref2' },
  { key: 'station', type: 'station', label: 'f.station' },
  { key: 'liters', type: 'number', check: 'positive', label: 'f.liters', required: true },
  { key: 'price_per_liter', type: 'number', check: 'positive', label: 'f.ppl', required: true },
  { key: 'odometer_km', type: 'number', check: 'integer', label: 'f.odometer', wide: true },
]
export const STATION_FIELDS: FieldDef[] = [
  { key: 'name', type: 'text', label: 'st.name', required: true, wide: true },
  { key: 'address', type: 'text', label: 's.address' },
  { key: 'city', type: 'city', label: 'cl.city' },
  { key: 'phone', type: 'text', check: 'phone', label: 'f.phone' },
  { key: 'ice', type: 'text', check: 'ice', label: 's.ice' },
  { key: 'price_per_liter', type: 'number', check: 'positive', label: 'f.ppl', wide: true },
]
export const INVOICE_FIELDS: FieldDef[] = [
  { key: 'number', type: 'text', label: 'f.invoice', required: true },
  { key: 'client_id', type: 'client', label: 'f.client' },
  { key: 'order_id', type: 'order', label: 'co.ref', wide: true },
  { key: 'missions', type: 'missions', label: 'inv.missions', wide: true },
  { key: 'amount_ht', type: 'number', label: 'f.ht', required: true },
  { key: 'vat_rate', type: 'number', check: 'pct', label: 'inv.vat' },
  { key: 'due_at', type: 'date', label: 'f.due' },
  { key: 'payment_method', type: 'select', label: 'pm.title', options: ['', 'cash', 'transfer', 'cheque', 'bill'], optionLabel: (s) => (s ? i18n.t(`pm.${s}`) : '—') },
  { key: 'status', type: 'select', label: 'f.status', options: ['draft', 'sent', 'paid', 'overdue', 'cancelled'], optionLabel: (s) => i18n.t(`inv.${s}`) },
]
export const SUBCONTRACTOR_FIELDS: FieldDef[] = [
  { key: 'name', type: 'text', label: 'f.subcontractor', required: true, wide: true },
  { key: 'phone', type: 'text', check: 'phone', label: 'f.phone' },
  { key: 'ice', type: 'text', check: 'ice', label: 's.ice' },
  { key: 'if_number', type: 'text', check: 'if', label: 's.if_number' },
]
export const ORDER_FIELDS: FieldDef[] = [
  { key: 'ref', type: 'text', label: 'f.ref', required: true },
  { key: 'subcontractor_id', type: 'subcontractor', label: 'f.subcontractor', required: true },
  { key: 'origin', type: 'place', label: 'f.origin', required: true },
  { key: 'destination', type: 'place', label: 'f.destination', required: true },
  { key: 'amount', type: 'number', label: 'f.amount', required: true },
  { key: 'status', type: 'select', label: 'f.status', options: ['to_pay', 'paid'], optionLabel: (s) => i18n.t(`ot.${s}`) },
]
/** Unités de quantité d'une mission. */
export const QTY_UNITS = ['t', 'kg', 'box', 'piece', 'container']
/** Quantité affichée : nombre + unité traduite (ou l'ancien texte libre). */
export function qtyText(m: { quantity?: string | null; quantity_value?: number | null; quantity_unit?: string | null }, t: (k: string) => string) {
  if (m.quantity_value == null) return m.quantity ?? ''
  return `${Number(m.quantity_value).toLocaleString(i18n.language)}${m.quantity_unit ? ` ${t(`qty.${m.quantity_unit}`)}` : ''}`
}

/** Types de sortie et de contrôle d'une mission. */
export const EXIT_CONTROLS = ['sealed', 'weighing', 'scanner', 'customs_convoy']

export const MISSION_EDIT_FIELDS: FieldDef[] = [
  { key: 'client_id', type: 'client', label: 'f.client' },
  { key: 'order_id', type: 'order', label: 'co.ref' },
  { key: 'origin', type: 'place', label: 'f.origin', geo: 'origin', required: true },
  { key: 'destination', type: 'place', label: 'f.destination', geo: 'dest', required: true },
  { key: 'cargo', type: 'text', label: 'f.cargo' },
  { key: 'quantity_value', type: 'number', label: 'f.quantity' },
  { key: 'quantity_unit', type: 'select', label: 'qty.unit', options: QTY_UNITS, optionLabel: (s) => i18n.t(`qty.${s}`) },
  { key: 'vehicle_id', type: 'vehicle', label: 'f.vehicle' },
  { key: 'driver_id', type: 'driver', label: 'f.driver' },
  { key: 'price', type: 'number', label: 'f.priceHt', required: true },
  { key: 'exit_controls', type: 'multi', label: 'exit.title', options: EXIT_CONTROLS, optionLabel: (s) => i18n.t(`exit.${s}`) },
  { key: 'seal_number', type: 'text', label: 'exit.sealNo', required: true, wide: true, showIf: (r) => Array.isArray(r.exit_controls) && (r.exit_controls as string[]).includes('sealed') },
  { key: 'notes', type: 'textarea', label: 'f.note' },
  { key: 'status', type: 'select', label: 'f.status', options: ['planned', 'en_route', 'paused', 'delivered', 'cancelled'], optionLabel: (s) => i18n.t(`status.${s}`) },
  { key: 'cancel_reason', type: 'textarea', label: 'cancel.reason', required: true, showIf: (r) => r.status === 'cancelled' },
]
export const POST_FIELDS: FieldDef[] = [
  { key: 'type', type: 'select', label: 'f.type', options: ['request', 'offer'], optionLabel: (s) => i18n.t(`market.${s}`) },
  { key: 'ready_date', type: 'date', label: 'f.date', required: true },
  { key: 'origin', type: 'place', label: 'f.origin', geo: 'origin', required: true },
  { key: 'destination', type: 'place', label: 'f.destination', geo: 'dest', required: true },
  { key: 'vehicle_kind', type: 'select', label: 'f.kind', options: kinds, optionLabel: kindLabel },
  { key: 'capacity', type: 'text', label: 'f.capacity' },
  { key: 'price', type: 'number', label: 'f.price' },
  { key: 'note', type: 'text', label: 'f.note', wide: true },
]
export const CLIENT_FIELDS: FieldDef[] = [
  { key: 'name', type: 'text', label: 'f.client', required: true, wide: true },
  { key: 'ice', type: 'text', check: 'ice', label: 's.ice' },
  { key: 'contact_name', type: 'text', label: 'cl.contact' },
  { key: 'email', type: 'text', check: 'email', label: 's.email' },
  { key: 'phone', type: 'text', check: 'phone', label: 'f.phone' },
  { key: 'whatsapp', type: 'bool', label: 'cl.whatsapp' },
  { key: 'city', type: 'city', label: 'cl.city' },
  { key: 'address', type: 'text', label: 's.address' },
  { key: 'payment_terms_days', type: 'number', check: 'integer', label: 'cl.terms' },
  { key: 'reminders_enabled', type: 'bool', label: 'cl.reminders' },
  { key: 'reminder_channel', type: 'select', label: 'cl.channel', options: ['email', 'whatsapp', 'both'], optionLabel: (s) => i18n.t(`ch.${s}`) },
  { key: 'language', type: 'select', label: 'cl.language', options: ['fr', 'ar', 'en', 'es'], optionLabel: (s) => ({ fr: 'Français', ar: 'العربية', en: 'English', es: 'Español' } as Record<string, string>)[s] },
  { key: 'notes', type: 'textarea', label: 'cl.notes' },
]
export const today = () => new Date().toISOString().slice(0, 10)
export const CLIENT_ORDER_FIELDS: FieldDef[] = [
  { key: 'reference', type: 'text', label: 'co.ref', required: true },
  { key: 'client_id', type: 'client', label: 'f.client', required: true },
  { key: 'label', type: 'text', label: 'co.label', wide: true },
  { key: 'price', type: 'number', label: 'co.price', required: true },
  { key: 'order_date', type: 'date', label: 'f.date' },
  { key: 'status', type: 'select', label: 'f.status', options: ['open', 'in_progress', 'done', 'cancelled'], optionLabel: (s) => i18n.t(`co.st.${s}`) },
  { key: 'notes', type: 'textarea', label: 'cl.notes' },
]

/** Annulation rapide d'une mission : motif obligatoire. */
export const MISSION_CANCEL_FIELDS: FieldDef[] = [
  { key: 'cancel_reason', type: 'textarea', label: 'cancel.reason', required: true },
]

/** Papiers d'un véhicule suivis avec une date d'expiration (alertes flotte). */
export const PAPERS = [['insurance_until', 'f.insurance'], ['inspection_until', 'f.inspection'], ['agrement_until', 'f.agrement'], ['vignette_until', 'f.vignette']] as const
export const paperDates = (v: Record<string, unknown>) => PAPERS.map(([k]) => (v[k] as string | null | undefined) ?? null)

/** Papiers d'un chauffeur suivis avec une date d'expiration : [date, numéro, libellé]. */
export const DRIVER_PAPERS = [['license_until', 'license_category', 'f.license'], ['cin_until', 'cin', 'f.cin'], ['medical_until', '', 'f.medical'], ['pro_card_until', 'pro_card_number', 'f.proCard']] as const
export const DRIVER_FIELDS: FieldDef[] = [
  { key: 'full_name', type: 'text', label: 'f.driver', required: true, wide: true },
  { key: 'phone', type: 'text', check: 'phone', label: 'f.phone' },
  { key: 'default_vehicle_id', type: 'vehicle', label: 'f.vehicle' },
  { key: 'license_category', type: 'text', label: 'f.license' },
  { key: 'license_until', type: 'date', label: 'f.licenseUntil' },
  { key: 'cin', type: 'text', check: 'cin', label: 'f.cinNo' },
  { key: 'cin_until', type: 'date', label: 'f.cinUntil' },
  { key: 'pro_card_number', type: 'text', label: 'f.proCardNo' },
  { key: 'pro_card_until', type: 'date', label: 'f.proCardUntil' },
  { key: 'medical_until', type: 'date', label: 'f.medicalUntil', wide: true },
]

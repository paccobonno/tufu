export type MissionStatus = 'planned' | 'en_route' | 'paused' | 'delivered' | 'cancelled'
export type VehicleStatus = 'available' | 'on_trip' | 'maintenance'

export interface Vehicle {
  id: string; plate: string; model: string | null; kind: string; odometer_km: number
  insurance_until: string | null; inspection_until: string | null; agrement_until?: string | null; vignette_until?: string | null; status: VehicleStatus; fuel_norm_l100: number | null
}
export interface Driver {
  id: string; full_name: string; phone: string | null; license_category: string | null
  license_until: string | null; cin?: string | null; cin_until?: string | null; medical_until?: string | null; pro_card_number?: string | null; pro_card_until?: string | null; default_vehicle_id: string | null; user_id: string | null
}
export interface Client { id: string; name: string }
export interface Subcontractor { id: string; name: string; phone: string | null }
export interface Mission {
  quantity_value?: number | null; quantity_unit?: string | null
  seal_number?: string | null; cancel_reason?: string | null
  exit_controls?: string[]
  notes?: string | null
  id: string; ref: string; client_id: string | null; origin: string; destination: string
  origin_lat: number | null; origin_lng: number | null; dest_lat: number | null; dest_lng: number | null
  cargo: string | null; quantity: string | null; vehicle_id: string | null; driver_id: string | null
  subcontractor_id: string | null; subcontract_amount: number | null
  price: number; planned_at: string; status: MissionStatus; started_at?: string | null; delivered_at: string | null
  clients?: { name: string } | null
  order_id?: string | null; client_orders?: { reference: string } | null
}
export interface Position {
  vehicle_id: string; driver_id: string | null; mission_id: string | null
  lat: number; lng: number; speed_kmh: number | null; heading: number | null; recorded_at: string
}
export interface FuelVoucher {
  id: string; vehicle_id: string; liters: number; price_per_liter: number; odometer_km: number | null; filled_at: string
  ref: string | null; station: string | null; driver_id?: string | null
  /** Bon émis par la société (sinon : bon reçu de la station). */
  issued?: boolean; station_id?: string | null; with_signature?: boolean; with_stamp?: boolean; issued_by?: string | null
}
export interface FuelStation { id: string; name: string; address: string | null; city: string | null; phone: string | null; ice: string | null; price_per_liter: number | null }
export interface TransportOrder { id: string; ref: string; subcontractor_id: string | null; origin: string; destination: string; amount: number; status: 'to_pay' | 'paid' }
export interface Subcontractor2 { id: string; name: string; phone: string | null; ice: string | null; if_number?: string | null }
export interface Invoice {
  kind?: 'quote' | 'invoice' | 'credit_note'
  payment_method?: 'cash' | 'transfer' | 'cheque' | 'bill' | 'card' | null
  id: string; number: string; client_id: string | null; amount_ht: number; amount_ttc: number
  due_at: string | null; status: 'draft' | 'sent' | 'paid' | 'overdue' | 'cancelled'; issued_at: string; pay_token?: string
  clients?: { name: string } | null
  order_id?: string | null; client_orders?: { reference: string } | null
}
export interface ClientOrder {
  id: string; reference: string; label: string | null; client_id: string | null; order_date: string
  status: 'open' | 'in_progress' | 'done' | 'cancelled'; notes: string | null; price: number; created_at: string
  clients?: { name: string } | null
}

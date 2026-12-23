import type { FuelVoucher, Vehicle } from './types'
import { normFor, type Settings } from './settings'

/** Consommation d'un véhicule : litres après le premier plein / km entre premier et dernier relevé. */
export function fuelStats(vouchers: FuelVoucher[], v: Vehicle, s: Settings | null) {
  const list = vouchers.filter((f) => f.vehicle_id === v.id)
  const withOdo = list.filter((f) => f.odometer_km != null).sort((a, b) => a.odometer_km! - b.odometer_km!)
  const liters = list.reduce((sum, f) => sum + Number(f.liters), 0)
  const amount = list.reduce((sum, f) => sum + Number(f.liters) * Number(f.price_per_liter), 0)
  const km = withOdo.length > 1 ? withOdo[withOdo.length - 1].odometer_km! - withOdo[0].odometer_km! : 0
  const litersCounted = withOdo.slice(1).reduce((sum, f) => sum + Number(f.liters), 0)
  const cons = km > 0 ? (litersCounted / km) * 100 : null
  const norm = v.fuel_norm_l100 ?? (s ? normFor(s, v.kind) : null)
  const over = cons != null && norm ? (cons / norm - 1) * 100 : null
  const excessL = cons != null && norm ? litersCounted - (km * norm) / 100 : 0
  return { count: list.length, liters, amount, km, cons, norm, over, excessL }
}

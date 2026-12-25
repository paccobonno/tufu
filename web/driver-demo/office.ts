import { demoOn } from '../src/lib/demo'

export interface OfficeEvent { id: number; kind: string; ref: string; from: string; to: string; at: Date }
type Row = Record<string, string>
let n = 0

/** Ce que le bureau reçoit pendant la mission : mêmes règles que `notify_event()` (migration 0016). */
export function onOffice(cb: (e: OfficeEvent) => void) {
  const last = new Map<string, string>(), seen = new Map<string, Row>()
  const say = (kind: string, m: Row) => cb({ id: ++n, kind, ref: m.ref, from: m.origin, to: m.destination, at: new Date() })
  const off = [
    demoOn('missions', (r) => {
      const m = r as Row, was = last.get(m.id) ?? 'planned'
      seen.set(m.id, m); last.set(m.id, m.status)
      if (was === m.status) return
      if (m.status === 'en_route') say(was === 'paused' ? 'mission_resumed' : 'mission_started', m)
      else if (['paused', 'delivered'].includes(m.status)) say(`mission_${m.status}`, m)
    }),
    demoOn('mission_documents', (r) => { say('mission_doc', (r as { mission: Row }).mission ?? seen.get((r as Row).mission_id) ?? { ref: '' }) }),
  ]
  return () => off.forEach((f) => f())
}

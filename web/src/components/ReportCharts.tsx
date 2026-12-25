import { useState } from 'react'
import type { ReactNode } from 'react'

export interface Series { name: string; tone: 1 | 2 }
export interface Col { label: string; full: string; values: number[]; extra?: [string, string][] }

/** Échelle ronde : 0, moitié, maximum. */
const top = (n: number) => { if (n <= 0) return 1; const p = 10 ** Math.floor(Math.log10(n)); return [1, 2, 2.5, 4, 5, 6, 8, 10].map((k) => k * p).find((x) => x >= n)! }

/** Colonnes dans le temps, une ou deux séries de même unité. Survol, clavier et toucher montrent toutes les valeurs. */
export function Columns({ data, series, format, axis }: { data: Col[]; series: Series[]; format: (n: number) => string; axis: (n: number) => string }) {
  const [on, setOn] = useState<number | null>(null)
  const max = top(Math.max(0, ...data.flatMap((d) => d.values))), step = Math.ceil(data.length / 7), cur = on != null ? data[on] : null
  return (
    <figure className="rc">
      {series.length > 1 && <ul className="rleg">{series.map((s) => <li key={s.name}><i className={`t${s.tone}`} />{s.name}</li>)}</ul>}
      <div className="rplot" dir="ltr" onPointerLeave={() => setOn(null)}>
        <div className="rgrid" aria-hidden="true">{[1, 0.5, 0].map((k) => <span key={k}><em>{axis(max * k)}</em></span>)}</div>
        <div className="rcols">
          {data.map((d, i) => (
            <button type="button" key={i} className={on === i ? 'on' : ''} onPointerEnter={() => setOn(i)} onFocus={() => setOn(i)} onBlur={() => setOn(null)} onClick={() => setOn(i)}
              aria-label={`${d.full} : ${series.map((s, k) => `${s.name} ${format(d.values[k])}`).join(', ')}`}>
              {d.values.map((v, k) => <i key={k} className={`t${series[k].tone}`} style={{ height: v > 0 ? `max(2px, ${(v / max) * 100}%)` : 0 }} />)}
            </button>
          ))}
        </div>
        {cur && on != null && (
          <div className={`rtip${on > data.length / 2 ? ' l' : ''}`} style={{ insetInlineStart: `calc(var(--ax) + (100% - var(--ax)) * ${(on + 0.5) / data.length})` }} role="status">
            <small>{cur.full}</small>
            {series.map((s, k) => <div key={s.name}><i className={`t${s.tone}`} /><b>{format(cur.values[k])}</b><span dir="auto">{s.name}</span></div>)}
            {cur.extra?.map(([l, v]) => <div key={l}><i /><b>{v}</b><span dir="auto">{l}</span></div>)}
          </div>
        )}
        <div className="rx" aria-hidden="true">{data.map((d, i) => <span key={i} dir="auto">{i % step === 0 ? d.label : ''}</span>)}</div>
      </div>
    </figure>
  )
}

export interface HBar { name: ReactNode; value: number; text: string; sub?: string; bad?: boolean }
/** Classement : valeur écrite au bout de chaque barre. */
export function HBars({ rows, max }: { rows: HBar[]; max?: number }) {
  const m = max ?? Math.max(0, ...rows.map((r) => r.value))
  return <ul className="rh">{rows.map((r, i) => <li key={i} className={r.bad ? 'bad' : ''}><div><span>{r.name}</span><b dir="auto">{r.text}</b></div><i><u style={{ width: m > 0 && r.value > 0 ? `max(3px, ${Math.min(100, (r.value / m) * 100)}%)` : 0 }} /></i>{r.sub && <small>{r.sub}</small>}</li>)}</ul>
}

import { useEffect, useImperativeHandle, useRef, type PointerEvent, type Ref } from 'react'

export interface SignatureViewRef { clearSignature: () => void; readSignature: () => void }

/** Signature au doigt ou à la souris ; comme dans l'app, une signature vide n'est pas envoyée. */
export default function SignatureScreen({ ref, onOK, onEmpty }: { ref?: Ref<SignatureViewRef>; onOK: (dataUrl: string) => void; onEmpty?: () => void }) {
  const el = useRef<HTMLCanvasElement>(null), empty = useRef(true), last = useRef<[number, number] | null>(null)
  const size = () => { const c = el.current!, k = devicePixelRatio || 1; c.width = c.clientWidth * k; c.height = c.clientHeight * k; c.getContext('2d')!.scale(k, k); empty.current = true }
  useEffect(size, [])
  useImperativeHandle(ref, () => ({ clearSignature: size, readSignature: () => { if (empty.current) onEmpty?.(); else onOK(el.current!.toDataURL('image/png')) } }))
  const at = (e: PointerEvent): [number, number] => { const b = el.current!.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top] }
  const draw = (e: PointerEvent) => {
    if (!last.current) return
    const p = at(e), g = el.current!.getContext('2d')!
    g.strokeStyle = '#0b1a3c'; g.lineWidth = 3; g.lineCap = 'round'
    g.beginPath(); g.moveTo(...last.current); g.lineTo(...p); g.stroke()
    last.current = p; empty.current = false
  }
  return <canvas ref={el} className="dd-sign" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); last.current = at(e) }} onPointerMove={draw} onPointerUp={() => { last.current = null }} onPointerCancel={() => { last.current = null }} />
}

import type { ReactNode } from 'react'
export default function Chip({ tone, children }: { tone: string; children: ReactNode }) {
  return <span className={`chip c-${tone}`}>{children}</span>
}

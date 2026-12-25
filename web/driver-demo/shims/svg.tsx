import type { SVGProps } from 'react'
export const G = (p: SVGProps<SVGGElement>) => <g {...p} />
export const Circle = (p: SVGProps<SVGCircleElement>) => <circle {...p} />
export default function Svg(p: SVGProps<SVGSVGElement>) { return <svg {...p} /> }
export const Path = (p: SVGProps<SVGPathElement>) => <path {...p} />
/** Icônes de l'app : tracés écrits dans le code (mobile/src/components/Icon.tsx), jamais de contenu extérieur. */
export const SvgXml = ({ xml, width, height }: { xml: string; width: number; height: number }) =>
  <span aria-hidden="true" style={{ display: 'flex', width, height }} dangerouslySetInnerHTML={{ __html: xml.replace('<svg', `<svg width="${width}" height="${height}"`) }} />

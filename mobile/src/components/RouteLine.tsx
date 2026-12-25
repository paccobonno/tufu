import { useId } from 'react'
import { I18nManager, View } from 'react-native'
import Svg, { Circle, G, Path } from 'react-native-svg'
import { night } from '../theme'

const A = [22, 74], B = [120, -6], C = [196, 112], D = [298, 26]
const at = (t: number) => [0, 1].map((i) => (1 - t) ** 3 * A[i] + 3 * (1 - t) ** 2 * t * B[i] + 3 * (1 - t) * t ** 2 * C[i] + t ** 3 * D[i])
const path = (to: number) => Array.from({ length: 41 }, (_, i) => at((to * i) / 40)).map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
const FULL = path(1)

/** La route de la mission : parcourue en bleu vif, à venir en pointillés, le camion à sa vraie avancée. */
export default function RouteLine({ k, moving }: { k: number; moving: boolean }) {
  const id = useId(), t = Math.min(0.97, Math.max(0.03, k)), [x, y] = at(t), [x2, y2] = at(t + 0.02), turn = (Math.atan2(y2 - y, x2 - x) * 180) / Math.PI
  return (
    <View style={{ width: '100%', aspectRatio: 320 / 100, transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }} key={id} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Svg width="100%" height="100%" viewBox="0 0 320 100" fill="none">
        <Path d={FULL} stroke="rgba(255,255,255,0.10)" strokeWidth={15} strokeLinecap="round" />
        <Path d={FULL} stroke="rgba(255,255,255,0.45)" strokeWidth={2} strokeDasharray="1 8" strokeLinecap="round" />
        {k > 0.03 && <Path d={path(t)} stroke="#2f80ff" strokeWidth={5} strokeLinecap="round" />}
        <Circle cx={A[0]} cy={A[1]} r={6.5} fill={night.bg} stroke="#fff" strokeWidth={3} />
        <Circle cx={D[0]} cy={D[1]} r={11} fill={night.orange} /><Circle cx={D[0]} cy={D[1]} r={4} fill={night.bg} />
        {moving && <G transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn.toFixed(1)})`}>
          <Circle cx={0} cy={0} r={17} fill="rgba(47,128,255,0.28)" />
          <Path d="M-14 -6.5h16v13h-16zM4 -5h5.5q3.5 0 3.5 3.5v3q0 3.5 -3.5 3.5h-5.5z" fill="#ffffff" />
          <Path d="M8.2 -3.4h1.6q1.6 0 1.6 1.6v3.6q0 1.6 -1.6 1.6h-1.6z" fill={night.bg} />
        </G>}
      </Svg>
    </View>
  )
}

import { StyleSheet, Text, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { colors } from '../theme'

/** Logo TUFU : même symbole que sur le site (web/src/components/Logo.tsx), suivi du nom. */
export default function Logo({ size = 40 }: { size?: number }) {
  return (
    <View style={s.row} accessible accessibilityRole="image" accessibilityLabel="TUFU">
      <Svg width={size} height={size * 1.05} viewBox="88 48 634 666" strokeWidth={16} strokeLinejoin="round">
        <Path d="M160 200 215 140 295 118 312 180 225 262 165 235Z" fill="#35bfc6" stroke="#35bfc6" />
        <Path d="M335 130 385 72 500 67 705 195 700 355 515 440 380 465 365 440 570 255 480 200 345 165Z" fill="#fba118" stroke="#fba118" />
        <Path d="M105 385 190 320 290 285 420 285 245 425 240 510 280 530 325 515 390 570 390 660 345 640 240 630 150 580 105 520Z" fill="#fba118" stroke="#fba118" />
        <Path d="M430 555 510 525 560 455 630 455 632 580 428 698Z" fill="#0a6cff" stroke="#0a6cff" />
      </Svg>
      <Text style={[s.name, { fontSize: size * 0.7 }]}>TUFU</Text>
    </View>
  )
}
const s = StyleSheet.create({
  // le nom reste à droite du symbole, y compris en arabe (c'est une marque)
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'flex-start', direction: 'ltr' },
  name: { fontWeight: '800', color: colors.white },
})

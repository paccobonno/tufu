import { StyleSheet, Text, View } from 'react-native'
import Svg, { Circle, Path, Rect } from 'react-native-svg'
import { colors } from '../theme'

/** Logo TUFU : même camion que sur le site (web/src/components/Logo.tsx), suivi du nom. */
export default function Logo({ size = 40 }: { size?: number }) {
  return (
    <View style={s.row} accessible accessibilityRole="image" accessibilityLabel="TUFU">
      <Svg width={size} height={size} viewBox="0 0 40 40">
        <Rect width={40} height={40} rx={10} fill={colors.deep} />
        <Path d="M8 25h15V13H8zM23 18h5l4 4v3h-9z" fill={colors.pink} />
        <Circle cx={13} cy={27} r={3} fill={colors.em} /><Circle cx={27} cy={27} r={3} fill={colors.em} />
      </Svg>
      <Text style={[s.name, { fontSize: size * 0.7 }]}>TUFU</Text>
    </View>
  )
}
const s = StyleSheet.create({
  // le nom reste à droite du camion, y compris en arabe (c'est une marque)
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'flex-start', direction: 'ltr' },
  name: { fontWeight: '800', color: colors.deep },
})

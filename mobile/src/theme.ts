import { StyleSheet } from 'react-native'
export const colors = { em: '#00a86b', ink: '#0a0a0a', pink: '#ffd6e0', soft: '#f3f7f5', red: '#c3263a', mut: '#56625b', white: '#ffffff', deep: '#04140d' }
export const ui = StyleSheet.create({
  btn: { backgroundColor: colors.ink, borderRadius: 14, minHeight: 54, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  btnEm: { backgroundColor: colors.em },
  btnSoft: { backgroundColor: colors.soft },
  btnText: { color: colors.white, fontSize: 17, fontWeight: '700' },
  btnTextDark: { color: colors.ink },
  input: { backgroundColor: colors.white, borderRadius: 12, minHeight: 50, paddingHorizontal: 14, fontSize: 16, color: colors.ink, borderWidth: 2, borderColor: '#e1e8e4' },
  label: { fontSize: 13, fontWeight: '600', color: colors.mut, marginBottom: 4 },
})

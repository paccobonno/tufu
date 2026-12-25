import { StyleSheet } from 'react-native'
/** Couleurs du site (web/src/styles.css) : bleu nuit, bleu vif, fonds bleu clair. */
export const colors = { em: '#0a66ff', ok: '#0b7d4b', okSoft: '#d5f5e5', ink: '#0b1a3c', tint: '#e3ecff', warn: '#ffe8cc', soft: '#eef3ff', line: '#dfe7f8', red: '#d02a42', mut: '#56648a', white: '#ffffff', deep: '#09183a' }
export const ui = StyleSheet.create({
  btn: { backgroundColor: colors.ink, borderRadius: 14, minHeight: 54, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  btnEm: { backgroundColor: colors.em },
  btnSoft: { backgroundColor: colors.soft },
  btnText: { textAlign: 'center', color: colors.white, fontSize: 17, fontWeight: '700' },
  btnTextDark: { color: colors.ink },
  input: { backgroundColor: colors.white, borderRadius: 12, minHeight: 50, paddingHorizontal: 14, fontSize: 16, color: colors.ink, borderWidth: 2, borderColor: colors.line },
  label: { fontSize: 13, fontWeight: '600', color: colors.mut, marginBottom: 4 },
})

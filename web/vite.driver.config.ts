import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// Démonstration publique de l'app chauffeur (dist/demo/chauffeur) : le code de mobile/, sans copie,
// affiché par react-native-web. Les modules du téléphone sont remplacés par driver-demo/shims.
const here = dirname(fileURLToPath(import.meta.url))
const page = resolve(here, 'driver-demo'), mobile = resolve(here, '../mobile'), shims = resolve(page, 'shims')
const swap: Record<string, string> = {
  'react-native': 'native.tsx', 'react-native-svg': 'svg.tsx', 'react-native-signature-canvas': 'signature.tsx',
  '@react-native-async-storage/async-storage': 'storage.ts', 'expo-location': 'location.ts', 'expo-image-picker': 'image-picker.ts',
  'expo-status-bar': 'misc.ts', 'expo-splash-screen': 'misc.ts', 'expo-constants': 'constants.ts', expo: 'misc.ts', 'react-native-safe-area-context': 'safe-area.tsx', 'expo-task-manager': 'misc.ts', 'expo-localization': 'misc.ts', 'base64-arraybuffer': 'misc.ts',
}
const driverApp = (): Plugin => ({
  name: 'tufu-driver-app', enforce: 'pre',
  resolveId(source, importer) {
    if (source.startsWith('@driver/')) return this.resolve(resolve(mobile, source.slice(8)), undefined, { skipSelf: true })
    if (!importer?.startsWith(mobile)) return null
    if (swap[source]) return resolve(shims, swap[source])
    if (!source.startsWith('.')) return this.resolve(source, resolve(page, 'main.tsx'), { skipSelf: true }) // mobile/node_modules n'est pas installé ici
    const path = resolve(dirname(importer), source)
    if (path === resolve(mobile, 'src/supabase')) return resolve(page, 'supabase.ts')
    if (path === resolve(mobile, 'src/fonts')) return resolve(shims, 'fonts.ts')
    if (path.startsWith(resolve(mobile, 'src/locales'))) return path.replace(resolve(mobile, 'src/locales'), resolve(here, '../shared/locales'))
    return null
  },
})

export default defineConfig({
  define: { global: 'globalThis' },  // attendu par les animations de react-native-web
  root: page, base: '/demo/chauffeur/', mode: 'chauffeur', publicDir: false,
  plugins: [driverApp(), react()],
  build: { outDir: resolve(here, 'dist/demo/chauffeur'), emptyOutDir: true, assetsInlineLimit: 0 },
  server: { fs: { allow: ['../..'] } },
})

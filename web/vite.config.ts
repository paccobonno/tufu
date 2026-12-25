import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

// `vite build --mode tour` : démonstration publique, construite à part dans dist/demo (npm run build).
// `vite build --mode demo` : données fictives (src/lib/demo.ts) pour vérifier l'affichage ; jamais incluses en production.
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  resolve: {
    alias: {
      '@locales': fileURLToPath(new URL('../shared/locales', import.meta.url)),
      '@demo': fileURLToPath(new URL(mode === 'demo' || mode === 'tour' ? './src/lib/demo.ts' : './src/lib/demo-off.ts', import.meta.url)),
    },
  },
  build: { assetsInlineLimit: 0 }, // la politique de sécurité refuse les polices intégrées en data:
  server: { fs: { allow: ['..'] } },
}))

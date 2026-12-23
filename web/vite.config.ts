import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@locales': fileURLToPath(new URL('../shared/locales', import.meta.url)) } },
  server: { fs: { allow: ['..'] } },
})

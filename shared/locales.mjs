// Génère les traductions (fr, ar, en, es) depuis generate_locales.py, sous Windows, macOS et Linux.
// Usage : node ../shared/locales.mjs [dossier où copier les JSON en plus]
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const out = join(here, 'locales')
const script = join(here, 'generate_locales.py')
let ok = false
for (const [cmd, ...pre] of [['python3'], ['python'], ['py', '-3']]) {
  const r = spawnSync(cmd, [...pre, script, out], { stdio: 'inherit' })
  if (r.status === 0) { ok = true; break }
}
if (!ok) { console.error('Python 3 est nécessaire pour générer les traductions (https://www.python.org/downloads/).'); process.exit(1) }
const dest = process.argv[2]
if (dest) {
  mkdirSync(dest, { recursive: true })
  for (const f of readdirSync(out)) if (f.endsWith('.json')) cpSync(join(out, f), join(dest, f))
}

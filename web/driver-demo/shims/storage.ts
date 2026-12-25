// Seule la langue est gardée ; la mission en cours repart de zéro à chaque chargement.
const mem = new Map<string, string>()
const keep = (k: string) => k === 'tufu-lang'
export default {
  getItem: async (k: string) => { if (keep(k)) try { return localStorage.getItem(k) } catch { return null } return mem.get(k) ?? null },
  setItem: async (k: string, v: string) => { if (keep(k)) try { localStorage.setItem(k, v) } catch { /* ignore */ } else mem.set(k, v) },
  removeItem: async (k: string) => { mem.delete(k) },
}

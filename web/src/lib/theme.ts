/** Thème clair (par défaut) ou sombre, mémorisé dans le navigateur. */
export type Theme = 'light' | 'dark'
export const currentTheme = (): Theme => { try { return localStorage.getItem('tufu-theme') === 'dark' ? 'dark' : 'light' } catch { return 'light' } }
export function applyTheme(v: Theme) {
  document.documentElement.dataset.theme = v
  try { localStorage.setItem('tufu-theme', v) } catch { /* ignore */ }
}

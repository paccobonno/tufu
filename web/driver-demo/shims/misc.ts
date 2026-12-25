// Petits modules Expo sans effet dans le navigateur.
export const StatusBar = () => null
export const preventAutoHideAsync = async () => {}
export const hideAsync = async () => {}
export const reloadAppAsync = async () => {}
export const defineTask = () => {}
export const getLocales = () => { let l: string | null = null; try { l = localStorage.getItem('tufu-lang') } catch { /* ignore */ } return [{ languageCode: l ?? 'fr' }] }
export const decode = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer

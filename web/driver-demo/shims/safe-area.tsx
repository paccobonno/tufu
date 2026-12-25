import type { ReactNode } from 'react'
// Le téléphone de la page dessine lui-même sa barre d'état.
export const SafeAreaProvider = ({ children }: { children: ReactNode }) => <>{children}</>
export const useSafeAreaInsets = () => ({ top: 0, bottom: 0, left: 0, right: 0 })

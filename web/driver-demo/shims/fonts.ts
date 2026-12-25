// Dans le navigateur, les polices viennent de page.css.
export type Weight = 400 | 500 | 600 | 700
export const useAppFonts = () => true
export const face = (w: Weight, arabic: boolean) => ({ fontFamily: arabic ? "'IBM Plex Sans Arabic', 'Inter Variable', sans-serif" : "'Inter Variable', 'IBM Plex Sans Arabic', sans-serif", fontWeight: String(w) })

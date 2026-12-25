// Le code de l'app chauffeur est vérifié par `npm run typecheck` dans mobile/ ; ici, seules ses entrées comptent.
declare module '@driver/App' { const App: () => import('react').ReactElement; export default App }
declare module '@driver/src/i18n' { export const LANGS: readonly { code: string; label: string }[] }
declare module 'react-native-web'

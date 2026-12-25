import './lib/i18n'

/**
 * Deux entrées : la page d'accueil publique (légère) et l'application.
 * « / » montre l'accueil à un visiteur, le tableau de bord à une personne connectée ; « /accueil » montre toujours l'accueil.
 */
const signedIn = () => { try { return Object.keys(localStorage).some((k) => /^sb-.+-auth-token$/.test(k)) } catch { return false } }
const authReturn = /(^|[?&#])(signup|code|token_hash|access_token|error|type)=/.test(location.search + location.hash)
const landing = ['/accueil', '/mentions-legales', '/confidentialite'].includes(location.pathname) || (location.pathname === '/' && !authReturn && !signedIn() && import.meta.env.MODE !== 'demo')
const tour = import.meta.env.MODE === 'tour'

if (landing && !tour) import('./landing')
else import('./app-main')

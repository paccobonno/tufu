import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router-dom'
import 'leaflet/dist/leaflet.css'
import '@fontsource-variable/inter/wght.css'
import '@fontsource/ibm-plex-sans-arabic/arabic-400.css'
import '@fontsource/ibm-plex-sans-arabic/arabic-600.css'
import '@fontsource/ibm-plex-sans-arabic/arabic-700.css'
import './styles.css'
import { applyTheme, currentTheme } from './lib/theme'
import App from './App'
import ErrorBoundary, { installGlobalErrorHandlers } from './components/ErrorBoundary'

installGlobalErrorHandlers()
applyTheme(currentTheme())

// La démonstration vit dans /demo/ : adresses en « #/… », sans réglage du serveur
const Router = import.meta.env.MODE === 'tour' ? HashRouter : BrowserRouter

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Router>
      <ErrorBoundary><App /></ErrorBoundary>
    </Router>
  </React.StrictMode>,
)

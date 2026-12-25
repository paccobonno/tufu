import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import 'leaflet/dist/leaflet.css'
import './styles.css'
import './lib/i18n'
import { applyTheme, currentTheme } from './lib/theme'
import App from './App'
import ErrorBoundary, { installGlobalErrorHandlers } from './components/ErrorBoundary'

installGlobalErrorHandlers()
applyTheme(currentTheme())

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <ErrorBoundary><App /></ErrorBoundary>
    </BrowserRouter>
  </React.StrictMode>,
)

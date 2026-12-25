import React from 'react'
import ReactDOM from 'react-dom/client'
import '@fontsource-variable/alexandria/wght.css'
import './landing.css'
import Landing from './Landing'
import LegalPage from './LegalPage'

const page = location.pathname === '/mentions-legales' ? 'legal' : location.pathname === '/confidentialite' ? 'privacy' : null

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode>{page ? <LegalPage page={page} /> : <Landing />}</React.StrictMode>)

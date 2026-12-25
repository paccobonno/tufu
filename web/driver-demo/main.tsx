import { createRoot } from 'react-dom/client'
import '@driver/src/i18n'
import './page.css'
import Page from './Page'

createRoot(document.getElementById('root')!).render(<Page />)

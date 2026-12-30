import './global.css'
// Style B (refonte de décembre 2026) : chargé après global.css, il a le dernier mot
import './style-b.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import Sentry from './config/sentry.js'
import { skipSiteWhenSignedIn } from './utils/ownSpace'

// Raccourci vers l'adresse du site : une personne connectée arrive chez elle
skipSiteWhenSignedIn()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Sentry.ErrorBoundary fallback={<p>Une erreur est survenue. L'équipe a été notifiée.</p>}>
      <App />
    </Sentry.ErrorBoundary>
  </StrictMode>,
)

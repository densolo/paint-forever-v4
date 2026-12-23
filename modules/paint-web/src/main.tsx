import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { installErrorReporting, REPORTING_HOST } from './errorReporting'

// Anonymous error reports from the live site only: never in dev, previews or
// the native apps (Tauri serves the same build from tauri://localhost or
// http(s)://tauri.localhost), as public/privacy-web.html promises.
if (import.meta.env.PROD && location.hostname === REPORTING_HOST) installErrorReporting(__APP_BUILD__)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

async function startApp() {
  if ('serviceWorker' in navigator) {
    try {
      if (import.meta.env.DEV) {
        const registrations = await navigator.serviceWorker.getRegistrations()
        await Promise.all(registrations.map((registration) => registration.unregister()))
        const cacheNames = await caches.keys()
        await Promise.all(cacheNames
          .filter((name) => name.startsWith('krikbuzz-'))
          .map((name) => caches.delete(name)))
      } else {
        await navigator.serviceWorker.register('/sw.js')
        await navigator.serviceWorker.ready
      }
    } catch {
      // The live app remains usable when a browser blocks service workers.
    }
  }

  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

startApp()

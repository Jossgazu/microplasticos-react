import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import './index.css'
import App, { recoverStaleChunk } from './App.tsx'
import AuthProvider from './auth/AuthProvider.tsx'
import { queryClient } from './lib/queryClient'

// Registrar antes del primer render para cubrir también vistas lazy iniciales.
window.addEventListener('vite:preloadError', recoverStaleChunk)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
)

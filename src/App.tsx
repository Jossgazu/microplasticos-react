import { Component, useEffect, useState, type ReactNode } from 'react'
import { RouterProvider } from '@tanstack/react-router'
import { router } from './router'

const FAILED_BUILD_KEY = 'microplastscan.failed-chunk-build'
const CHUNK_ERROR_PATTERN = /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|failed to load module script/i

type PreloadErrorEvent = Event & { payload?: unknown }

function isChunkLoadError(error: unknown): boolean {
  // En algunos navegadores el payload de Vite no es una instancia de Error.
  const message = typeof error === 'string' ? error
    : typeof error === 'object' && error !== null && 'message' in error
      ? (error as { message: unknown }).message : null
  return typeof message === 'string' && CHUNK_ERROR_PATTERN.test(message)
}

/** Vite emite este evento al fallar un import() de una vista cargada bajo demanda. */
// eslint-disable-next-line react-refresh/only-export-components -- lo registra main.tsx antes del primer render
export function recoverStaleChunk(event: Event, reload: () => void = () => window.location.reload()): boolean {
  if (!isChunkLoadError((event as PreloadErrorEvent).payload) || navigator.onLine === false) return false

  // El script de entrada cambia de nombre en cada build; permite como máximo
  // una recarga automática por versión para evitar bucles si falla el servidor.
  const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.getAttribute('src')
  if (!entry) return false

  try {
    if (sessionStorage.getItem(FAILED_BUILD_KEY) === entry) return false
    sessionStorage.setItem(FAILED_BUILD_KEY, entry)
  } catch {
    // Sin almacenamiento de sesión no hay forma segura de limitar la recarga.
    return false
  }

  event.preventDefault()
  reload()
  return true
}

function ChunkLoadFailure() {
  return <main className="flex min-h-[100dvh] items-center justify-center bg-[var(--paper)] px-6 text-[var(--ink)]">
    <div role="alert" className="max-w-lg border-l-2 border-[var(--petrol)] pl-6">
      <h1 className="font-display text-2xl">No se pudo cargar esta sección</h1>
      <p className="mt-3 text-sm text-[var(--ink-soft)]">
        Es posible que se haya publicado una versión nueva. Actualiza la página para recuperar sus archivos.
      </p>
      <button type="button" onClick={() => window.location.reload()}
        className="mt-5 border border-[var(--petrol)] px-5 py-2 text-sm font-semibold text-[var(--petrol)]">
        Actualizar página
      </button>
    </div>
  </main>
}

class ChunkErrorBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  state: { error: unknown } = { error: null }

  static getDerivedStateFromError(error: unknown) {
    return { error }
  }

  render() {
    if (this.state.error !== null) {
      if (!isChunkLoadError(this.state.error)) throw this.state.error
      return <ChunkLoadFailure />
    }
    return this.props.children
  }
}

export default function App() {
  const [chunkFailed, setChunkFailed] = useState(false)

  useEffect(() => {
    // El entrypoint ya intentó recargar una vez. Si vuelve a fallar, mostrar
    // un estado recuperable aunque el router capture el rechazo de React.lazy.
    const onPreloadError = (event: Event) => {
      if (!event.defaultPrevented && isChunkLoadError((event as PreloadErrorEvent).payload)) {
        setChunkFailed(true)
      }
    }
    window.addEventListener('vite:preloadError', onPreloadError)
    return () => window.removeEventListener('vite:preloadError', onPreloadError)
  }, [])

  if (chunkFailed) return <ChunkLoadFailure />
  return <ChunkErrorBoundary><RouterProvider router={router} /></ChunkErrorBoundary>
}

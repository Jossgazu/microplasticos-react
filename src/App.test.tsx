// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import App, { recoverStaleChunk } from './App'

const { provider } = vi.hoisted(() => ({ provider: { throwOnRender: false } }))

vi.mock('./router', () => ({ router: {} }))
vi.mock('@tanstack/react-router', () => ({
  RouterProvider: () => {
    if (provider.throwOnRender) throw new TypeError('Failed to fetch dynamically imported module: /assets/panel-old.js')
    return <div>Router disponible</div>
  },
}))

function failedImport() {
  const event = new Event('vite:preloadError', { cancelable: true }) as Event & { payload: Error }
  event.payload = new TypeError('Failed to fetch dynamically imported module: /assets/UsuariosPage-old.js')
  return event
}

let script: HTMLScriptElement

beforeEach(() => {
  sessionStorage.clear()
  provider.throwOnRender = false
  script = document.createElement('script')
  script.type = 'module'
  script.src = '/assets/index-older.js'
  document.head.appendChild(script)
})

afterEach(() => {
  cleanup()
  script.remove()
  vi.restoreAllMocks()
})

describe('recuperación de chunks Vite tras un despliegue', () => {
  it('recarga una sola vez por bundle y evita el rechazo durante esa recarga', () => {
    const reload = vi.fn()
    const first = failedImport()
    expect(recoverStaleChunk(first, reload)).toBe(true)
    expect(first.defaultPrevented).toBe(true)
    expect(reload).toHaveBeenCalledTimes(1)

    const next = failedImport()
    expect(recoverStaleChunk(next, reload)).toBe(false)
    expect(next.defaultPrevented).toBe(false)
    expect(reload).toHaveBeenCalledTimes(1)

    script.src = '/assets/index-newer.js'
    expect(recoverStaleChunk(failedImport(), reload)).toBe(true)
    expect(reload).toHaveBeenCalledTimes(2)
  })

  it('no recarga ante errores ajenos a la importación de un chunk', () => {
    const reload = vi.fn()
    const error = new Event('vite:preloadError', { cancelable: true }) as Event & { payload: Error }
    error.payload = new Error('Fallo de validación de formulario')
    expect(recoverStaleChunk(error, reload)).toBe(false)
    expect(error.defaultPrevented).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })

  it('reconoce payloads con message que no son instancias de Error', () => {
    const reload = vi.fn()
    const event = new Event('vite:preloadError', { cancelable: true }) as Event & { payload: unknown }
    event.payload = { message: 'Importing a module script failed.' }
    expect(recoverStaleChunk(event, reload)).toBe(true)
    expect(reload).toHaveBeenCalledOnce()
  })

  it('evita un posible bucle si sessionStorage no está disponible', () => {
    const reload = vi.fn()
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Storage bloqueado') })
    expect(recoverStaleChunk(failedImport(), reload)).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })

  it('muestra una alternativa de recuperación cuando el chunk sigue fallando', () => {
    render(<App />)
    expect(screen.getByText('Router disponible')).toBeTruthy()
    fireEvent(window, failedImport())
    expect(screen.getByRole('alert')).toHaveProperty('textContent', expect.stringContaining('No se pudo cargar esta sección'))
    expect(screen.getByRole('button', { name: 'Actualizar página' })).toBeTruthy()
  })

  it('muestra recuperación también si React.lazy lanza antes del aviso de Vite', () => {
    provider.throwOnRender = true
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    render(<App />)
    expect(screen.getByRole('alert')).toHaveProperty('textContent', expect.stringContaining('No se pudo cargar esta sección'))
  })
})

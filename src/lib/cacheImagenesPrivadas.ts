import { descargarImagenProtegida } from "./api";

type Pendiente = {
  src: string;
  promesa: Promise<Blob>;
  resolver: (blob: Blob) => void;
  rechazar: (error: unknown) => void;
  abort: AbortController;
  prioridad: number;
  consumidores: number;
  precarga: boolean;
  iniciada: boolean;
};

/** Blobs privados, LRU volátil, cola con prioridad y cancelación por consumidor. */
export class CacheImagenesPrivadas {
  private readonly almacen = new Map<string, Blob>();
  private readonly pendientes = new Map<string, Pendiente>();
  private bytes = 0;
  private ventana = new Set<string>();
  private readonly maxBytes: number;
  private readonly maxEntradas: number;
  private readonly maxConcurrentes: number;

  constructor(
    maxBytes = 64 * 1024 * 1024,
    maxEntradas = 48,
    maxConcurrentes = 4,
  ) {
    this.maxBytes = maxBytes;
    this.maxEntradas = maxEntradas;
    this.maxConcurrentes = maxConcurrentes;
  }

  private tarea(src: string, prioridad: number): Pendiente {
    const existente = this.pendientes.get(src);
    if (existente) {
      existente.prioridad = Math.min(existente.prioridad, prioridad);
      return existente;
    }
    let resolver!: Pendiente["resolver"], rechazar!: Pendiente["rechazar"];
    const promesa = new Promise<Blob>((ok, fail) => { resolver = ok; rechazar = fail; });
    const tarea = { src, promesa, resolver, rechazar, abort: new AbortController(),
      prioridad, consumidores: 0, precarga: false, iniciada: false };
    this.pendientes.set(src, tarea);
    return tarea;
  }

  private cancelar(tarea: Pendiente): void {
    if (this.pendientes.get(tarea.src) !== tarea) return;
    this.pendientes.delete(tarea.src);
    tarea.abort.abort();
    tarea.rechazar(new DOMException("Descarga descartada.", "AbortError"));
  }

  private ejecutar(): void {
    const activas = [...this.pendientes.values()].filter(p => p.iniciada);
    let cupos = this.maxConcurrentes - activas.length;
    let especulativas = activas.filter(p => p.prioridad === 2).length;
    for (const tarea of [...this.pendientes.values()].filter(p => !p.iniciada).sort((a, b) => a.prioridad - b.prioridad)) {
      if (cupos <= 0) break;
      // Reservar un cupo para el visor cuando la galería llene la cola.
      if (tarea.prioridad !== 0 && cupos <= 1 && this.maxConcurrentes > 1) continue;
      if (tarea.prioridad === 2 && especulativas >= 2) continue;
      tarea.iniciada = true;
      cupos--;
      if (tarea.prioridad === 2) especulativas++;
      void descargarImagenProtegida(tarea.src, tarea.abort.signal).then(blob => {
        if (this.pendientes.get(tarea.src) !== tarea || tarea.abort.signal.aborted) return;
        this.pendientes.delete(tarea.src);
        if (blob.size <= this.maxBytes && this.maxEntradas > 0) {
          this.almacen.set(tarea.src, blob);
          this.bytes += blob.size;
          while (this.bytes > this.maxBytes || this.almacen.size > this.maxEntradas) {
            const anterior = this.almacen.keys().next().value;
            if (anterior === undefined) break;
            this.bytes -= this.almacen.get(anterior)!.size;
            this.almacen.delete(anterior);
          }
        }
        tarea.resolver(blob);
      }, error => {
        if (this.pendientes.get(tarea.src) !== tarea) return;
        this.pendientes.delete(tarea.src);
        tarea.rechazar(error);
      }).finally(() => this.ejecutar());
    }
  }

  obtener(src: string, signal?: AbortSignal, prioridad: "visible" | "miniatura" = "visible"): Promise<Blob> {
    if (signal?.aborted) return Promise.reject(new DOMException("Descarga cancelada.", "AbortError"));
    const guardado = this.almacen.get(src);
    if (guardado) {
      this.almacen.delete(src);
      this.almacen.set(src, guardado);
      return Promise.resolve(guardado);
    }
    const tarea = this.tarea(src, prioridad === "visible" ? 0 : 1);
    tarea.consumidores++;
    this.ejecutar();
    if (!signal) return tarea.promesa;
    return new Promise<Blob>((resolve, reject) => {
      const cancelar = () => {
        tarea.consumidores--;
        if (!tarea.consumidores && !tarea.precarga) {
          this.cancelar(tarea);
          this.ejecutar();
        }
        reject(new DOMException("Descarga cancelada.", "AbortError"));
      };
      signal.addEventListener("abort", cancelar, { once: true });
      tarea.promesa.then(resolve, reject).finally(() => signal.removeEventListener("abort", cancelar));
    });
  }

  /** Vista provisional inmediata, sin iniciar otra petición. */
  enMemoria(src: string | undefined): Blob | undefined {
    return src ? this.almacen.get(src) : undefined;
  }

  precargar(src: string | null | undefined): void {
    if (!src || this.almacen.has(src)) return;
    const tarea = this.tarea(src, 2);
    if (!tarea.precarga) {
      tarea.precarga = true;
      void tarea.promesa.catch(() => { /* optativa */ });
    }
    this.ejecutar();
  }

  precargarVentana(srcs: string[]): void {
    const nueva = new Set(srcs);
    for (const src of this.ventana) {
      if (nueva.has(src)) continue;
      const tarea = this.pendientes.get(src);
      if (!tarea) continue;
      tarea.precarga = false;
      if (!tarea.consumidores) this.cancelar(tarea);
    }
    this.ventana = nueva;
    for (const src of nueva) this.precargar(src);
    this.ejecutar();
  }

  limpiar(): void {
    for (const tarea of this.pendientes.values()) this.cancelar(tarea);
    this.ventana.clear();
    this.almacen.clear();
    this.bytes = 0;
  }
}

import { descargarImagenProtegida } from "./api";

/**
 * Caché VOLÁTIL para una sola visita al reporte. Conserva Blobs, no JWT ni
 * Object URLs, y nunca utiliza localStorage, CacheStorage o IndexedDB.
 * El componente <img> sigue creando/revocando su URL temporal al montarse.
 */
export class CacheImagenesPrivadas {
  private readonly almacen = new Map<string, Blob>();
  private readonly pendientes = new Map<string, { promesa: Promise<Blob>; abort: AbortController }>();
  private bytes = 0;
  private generacion = 0;
  private readonly maxBytes: number;
  private readonly maxEntradas: number;

  constructor(maxBytes = 64 * 1024 * 1024, maxEntradas = 24) {
    this.maxBytes = maxBytes;
    this.maxEntradas = maxEntradas;
  }

  obtener(src: string): Promise<Blob> {
    const guardado = this.almacen.get(src);
    if (guardado) {
      // LRU: las imágenes revisitadas son las últimas que se eliminan.
      this.almacen.delete(src);
      this.almacen.set(src, guardado);
      return Promise.resolve(guardado);
    }

    const activo = this.pendientes.get(src);
    if (activo) return activo.promesa;

    const abort = new AbortController();
    const generacion = this.generacion;
    const promesa = descargarImagenProtegida(src, abort.signal)
      .then((blob) => {
        if (abort.signal.aborted || generacion !== this.generacion) {
          throw new DOMException("Descarga descartada al cerrar el reporte.", "AbortError");
        }
        // Archivos demasiado grandes se pueden ver, pero no se guardan.
        if (blob.size <= this.maxBytes && this.maxEntradas > 0) {
          this.almacen.set(src, blob);
          this.bytes += blob.size;
          while (this.bytes > this.maxBytes || this.almacen.size > this.maxEntradas) {
            const anterior = this.almacen.keys().next().value;
            if (anterior === undefined) break;
            this.bytes -= this.almacen.get(anterior)!.size;
            this.almacen.delete(anterior);
          }
        }
        return blob;
      })
      .finally(() => {
        if (this.pendientes.get(src)?.promesa === promesa) this.pendientes.delete(src);
      });
    this.pendientes.set(src, { promesa, abort });
    return promesa;
  }

  precargar(src: string | null | undefined): void {
    if (src) void this.obtener(src).catch(() => {
      // Precarga optativa: no debe provocar avisos de error en la interfaz.
      // Cuando se abra la imagen, la carga visible informará del fallo.
    });
  }

  limpiar(): void {
    this.generacion += 1;
    for (const { abort } of this.pendientes.values()) abort.abort();
    this.pendientes.clear();
    this.almacen.clear();
    this.bytes = 0;
  }
}

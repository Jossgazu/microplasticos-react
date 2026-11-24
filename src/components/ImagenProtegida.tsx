import { useEffect, useRef, useState, type ImgHTMLAttributes } from "react";
import { descargarImagenProtegida } from "../lib/api";
import type { CacheImagenesPrivadas } from "../lib/cacheImagenesPrivadas";
import { dimensionesFuente } from "../lib/variantesImagen";

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> & {
  src: string;
  cache?: CacheImagenesPrivadas;
  previewSrc?: string;
  placeholderSrc?: string;
  prioridad?: "visible" | "miniatura";
  reintentarPendiente?: boolean;
};

/**
 * El servidor requiere Bearer JWT, algo que <img src=...> no puede adjuntar.
 * Solicitar Blob autenticado y crear un object URL temporal en este navegador.
 * Nunca se persiste el JWT ni se publica la URL física del almacenamiento.
 */
export default function ImagenProtegida({ src, cache, previewSrc, placeholderSrc, prioridad = "visible", reintentarPendiente = false, onError, ...rest }: Props) {
  const clave = `${src}|${previewSrc ?? ""}`;
  const [imagen, setImagen] = useState<{ clave: string; url: string; ancho?: number; alto?: number; variante: "preview" | "placeholder" | "original" } | null>(null);
  const [error, setError] = useState<"fallo" | "pendiente" | null>(null);
  const [previewFallida, setPreviewFallida] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const onErrorRef = useRef(onError);
  useEffect(() => { onErrorRef.current = onError; }, [onError]);

  useEffect(() => {
    const abort = new AbortController();
    const urlsTemporales: string[] = [];
    // Restablecer al cambiar entre imagen original/anotada.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setImagen(null);
    setError(null);
    const publicar = (blob: Blob, variante: "preview" | "placeholder" | "original") => {
      if (abort.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      urlsTemporales.push(url);
      setImagen({ clave, url, variante, ...dimensionesFuente(blob) });
    };
    const provisional = cache?.enMemoria(placeholderSrc);
    if (provisional && dimensionesFuente(provisional)) publicar(provisional, "placeholder");
    // En ReportePage, la caché guarda el Blob mientras el informe esté
    // montado. Fuera del informe se conserva el comportamiento anterior.
    const obtener = (ruta: string) => cache ? cache.obtener(ruta, abort.signal, prioridad) : descargarImagenProtegida(ruta, abort.signal);
    const obtenerConReintentos = async (ruta: string, reintentar: boolean) => {
      for (let intento = 0; ; intento++) {
        try {
          return await obtener(ruta);
        } catch (reason) {
          if (abort.signal.aborted || !reintentar || intento >= 3 ||
            (reason as { status?: number })?.status !== 202) throw reason;
          await new Promise<void>(resolve => {
            const timer = setTimeout(() => { abort.signal.removeEventListener("abort", parar); resolve(); }, 2000 * (intento + 1));
            function parar() { clearTimeout(timer); resolve(); }
            abort.signal.addEventListener("abort", parar, { once: true });
          });
          if (abort.signal.aborted) throw new DOMException("Cancelada", "AbortError");
        }
      }
    };
    const cargar = async () => {
      if (previewSrc && previewFallida !== previewSrc) {
        try {
          const blob = await obtenerConReintentos(previewSrc, true);
          // Sin dimensiones de fuente verificables no podemos proyectar cajas.
          if (dimensionesFuente(blob)) return { blob, variante: "preview" as const };
        } catch (reason) {
          // Un 202 es preparación, no un fallo del original. No descargar
          // varios MB al recorrer imágenes históricas que aún se generan.
          if (abort.signal.aborted || (reason as { status?: number })?.status === 202) throw reason;
        }
      }
      return { blob: await obtenerConReintentos(src, reintentarPendiente), variante: "original" as const };
    };
    void cargar()
      .then(({ blob, variante }) => publicar(blob, variante))
      .catch((reason) => {
        if (abort.signal.aborted || (reason instanceof Error && reason.name === "AbortError")) return;
        const pendiente = (reason as { status?: number })?.status === 202;
        setError(pendiente ? "pendiente" : "fallo");
        if (!pendiente) onErrorRef.current?.({ type: "error", message: String(reason) } as never);
      });
    return () => {
      abort.abort();
      urlsTemporales.forEach(url => URL.revokeObjectURL(url));
    };
  }, [src, cache, previewSrc, placeholderSrc, prioridad, reintentarPendiente, clave, previewFallida, revision]);

  if (error === "pendiente") {
    if (previewSrc) return <div className="px-3 py-4 text-center text-xs text-white">
      <span role="status">Vista previa en preparación. Puedes ampliar para cargar la imagen completa.</span>
      <button type="button" className="ml-2 underline" onClick={() => setRevision(n => n + 1)}>Reintentar vista previa</button>
    </div>;
    return <span role="status" className="px-3 py-4 text-center text-xs text-[var(--ink-soft)]">Miniatura en preparación. Puedes recargarla.</span>;
  }
  if (error) {
    return <span role="status" className="px-3 py-4 text-center text-xs text-[var(--ink-soft)]">Imagen privada no disponible</span>;
  }
  if (!imagen || imagen.clave !== clave) {
    return <span role="status" className="px-3 py-4 text-center text-xs text-[var(--ink-soft)]">Cargando imagen…</span>;
  }
  return <img {...rest} src={imagen.url} data-source-width={imagen.ancho} data-source-height={imagen.alto}
    data-image-variant={imagen.variante} onError={event => {
      if (imagen.variante === "preview" && previewSrc) setPreviewFallida(previewSrc);
      else if (imagen.variante === "placeholder") setImagen(null);
      else onError?.(event);
    }} />;
}

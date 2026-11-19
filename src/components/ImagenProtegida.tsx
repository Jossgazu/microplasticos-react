import { useEffect, useRef, useState, type ImgHTMLAttributes } from "react";
import { descargarImagenProtegida } from "../lib/api";
import type { CacheImagenesPrivadas } from "../lib/cacheImagenesPrivadas";

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> & {
  src: string;
  cache?: CacheImagenesPrivadas;
};

/**
 * El servidor requiere Bearer JWT, algo que <img src=...> no puede adjuntar.
 * Solicitar Blob autenticado y crear un object URL temporal en este navegador.
 * Nunca se persiste el JWT ni se publica la URL física del almacenamiento.
 */
export default function ImagenProtegida({ src, cache, onError, ...rest }: Props) {
  const [imagen, setImagen] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const onErrorRef = useRef(onError);
  useEffect(() => { onErrorRef.current = onError; }, [onError]);

  useEffect(() => {
    const abort = new AbortController();
    let urlTemporal: string | null = null;
    // Restablecer al cambiar entre imagen original/anotada.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setImagen(null);
    setError(false);
    // En ReportePage, la caché guarda el Blob mientras el informe esté
    // montado. Fuera del informe se conserva el comportamiento anterior.
    void (cache ? cache.obtener(src) : descargarImagenProtegida(src, abort.signal))
      .then((blob) => {
        if (abort.signal.aborted) return;
        urlTemporal = URL.createObjectURL(blob);
        setImagen(urlTemporal);
      })
      .catch((reason) => {
        if (abort.signal.aborted || (reason instanceof Error && reason.name === "AbortError")) return;
        setError(true);
        onErrorRef.current?.({ type: "error", message: String(reason) } as never);
      });
    return () => {
      abort.abort();
      if (urlTemporal) URL.revokeObjectURL(urlTemporal);
    };
  }, [src, cache]);

  if (error) {
    return <span role="status" className="px-3 py-4 text-center text-xs text-[var(--ink-soft)]">Imagen privada no disponible</span>;
  }
  if (!imagen) {
    return <span role="status" className="px-3 py-4 text-center text-xs text-[var(--ink-soft)]">Cargando imagen…</span>;
  }
  return <img {...rest} src={imagen} onError={onError} />;
}

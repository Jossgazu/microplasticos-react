import { useEffect, useState } from "react";
import type { CacheImagenesPrivadas } from "../lib/cacheImagenesPrivadas";
import { varianteImagen } from "../lib/variantesImagen";

type Props = {
  src: string;
  alt: string;
  cache: CacheImagenesPrivadas;
  onError: () => void;
};

type Estado = "cargando" | "pendiente" | "no-compatible" | "error";

function esperar(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(new DOMException("Cancelada", "AbortError")); return; }
    const timer = setTimeout(() => { signal.removeEventListener("abort", cancelar); resolve(); }, ms);
    function cancelar() { clearTimeout(timer); reject(new DOMException("Cancelada", "AbortError")); }
    signal.addEventListener("abort", cancelar, { once: true });
  });
}

/** La galería nunca solicita un original automáticamente. Un 404 no prueba
 * que el servidor sea antiguo: la carga completa requiere una acción explícita. */
export default function MiniaturaDataset({ src, alt, cache, onError }: Props) {
  const thumb = varianteImagen(src, "thumb");
  const [completa, setCompleta] = useState(false);
  const [intento, setIntento] = useState(0);
  const ruta = completa ? src : thumb;
  const [resultado, setResultado] = useState<{ ruta: string; intento: number; url?: string; estado?: Estado } | null>(null);
  const actual = resultado?.ruta === ruta && resultado?.intento === intento ? resultado : null;

  useEffect(() => {
    if (!ruta) return;
    const abort = new AbortController();
    let url: string | undefined;
    const publicar = (estado: Estado) => {
      if (!abort.signal.aborted) setResultado({ ruta, intento, estado });
    };
    const cargar = async () => {
      let pendiente = false;
      for (let n = 0; ; n++) {
        try {
          const blob = await cache.obtener(ruta, abort.signal, "miniatura");
          if (abort.signal.aborted) return;
          url = URL.createObjectURL(blob);
          setResultado({ ruta, intento, url });
          return;
        } catch (error) {
          if (abort.signal.aborted) return;
          const status = (error as { status?: number })?.status;
          if (status === 202) pendiente = true;
          if (status === 202 && n < 3) {
            publicar("pendiente");
            await esperar(2000 * (n + 1), abort.signal);
            continue;
          }
          publicar(status === 202 || (pendiente && (status === 404 || status === 405)) ? "pendiente"
            : !completa && (status === 404 || status === 405) ? "no-compatible" : "error");
          return;
        }
      }
    };
    void cargar().catch(() => { if (!abort.signal.aborted) publicar("error"); });
    return () => { abort.abort(); if (url) URL.revokeObjectURL(url); };
  }, [ruta, intento, cache, completa]);

  if (actual?.url) return <img src={actual.url} alt={alt} loading="lazy"
    className="h-full w-full object-contain" onError={onError} />;
  if (!ruta || actual?.estado === "no-compatible") return <div className="space-y-2 px-2 text-center text-xs">
    <p>Miniatura no disponible</p>
    <button type="button" className="border border-[var(--line)] px-2 py-1 text-[var(--petrol)]"
      onClick={() => { setCompleta(true); setIntento(n => n + 1); }}>Cargar imagen completa</button>
  </div>;
  if (actual?.estado === "pendiente") return <div className="space-y-2 px-2 text-center text-xs">
    <p role="status">Miniatura en preparación</p>
    <button type="button" className="underline text-[var(--petrol)]" onClick={() => setIntento(n => n + 1)}>Reintentar miniatura</button>
  </div>;
  if (actual?.estado === "error") return <div className="space-y-2 px-2 text-center text-xs">
    <p role="status">Imagen privada no disponible</p>
    <button type="button" className="underline text-[var(--petrol)]" onClick={onError}>Cambiar vista o descartar</button>
    <button type="button" className="block w-full underline text-[var(--petrol)]" onClick={() => setIntento(n => n + 1)}>Reintentar</button>
  </div>;
  return <span role="status" className="px-2 text-center text-xs">Cargando miniatura…</span>;
}

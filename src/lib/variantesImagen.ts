/** No construir una URL de otro análisis ni alterar las coordenadas de origen. */
export function varianteImagen(src: string | null | undefined, variante: "thumb" | "preview"): string | undefined {
  return src && /\/private-media\/analisis\/[1-9]\d*\/(original|anotada)\/$/.test(src)
    ? `${src}${variante}/` : undefined;
}

type Dimensiones = { ancho: number; alto: number };
const dimensiones = new WeakMap<Blob, Dimensiones>();

export function registrarDimensiones(blob: Blob, ancho: number, alto: number): void {
  if (Number.isSafeInteger(ancho) && Number.isSafeInteger(alto) && ancho > 0 && alto > 0) {
    dimensiones.set(blob, { ancho, alto });
  }
}

export function dimensionesFuente(blob: Blob): Dimensiones | undefined {
  return dimensiones.get(blob);
}

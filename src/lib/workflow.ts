export type SampleData = {
  id_muestra?: number;
  /** Lote activo DATASETM; nunca utilizar este ID como identificador de MUESTRA. */
  id_dataset?: number;
  codigo: string;
  fecha: string;
  punto: string;
  lat: string;
  lng: string;
  obs: string;
};

export const EMPTY_SAMPLE: SampleData = {
  codigo: "",
  fecha: "",
  punto: "",
  lat: "",
  lng: "",
  obs: "",
};

export type SampleData = {
  id_muestra?: number;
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

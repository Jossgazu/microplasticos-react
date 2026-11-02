export type AnalysisStatus = "Completado" | "En revisión" | "Error";

export type AnalysisRecord = {
  id: string;
  sample: string;
  date: string; // ISO yyyy-mm-dd
  images: number;
  particles: number | null;
  status: AnalysisStatus;
  point: string;
};

export const HISTORY: AnalysisRecord[] = [
  { id: "a18", sample: "MOQ-2026-018", date: "2026-10-12", images: 5, particles: 412, status: "Completado", point: "Carumas" },
  { id: "a17", sample: "MOQ-2026-017", date: "2026-10-11", images: 3, particles: 205, status: "Completado", point: "Calacoa" },
  { id: "a16", sample: "MOQ-2026-016", date: "2026-10-11", images: 4, particles: null, status: "Error", point: "San Cristóbal" },
  { id: "a15", sample: "MOQ-2026-015", date: "2026-10-10", images: 6, particles: 530, status: "Completado", point: "Carumas" },
  { id: "a14", sample: "MOQ-2026-014", date: "2026-10-08", images: 5, particles: 377, status: "Completado", point: "Calacoa" },
  { id: "a13", sample: "MOQ-2026-013", date: "2026-10-06", images: 4, particles: 288, status: "Completado", point: "San Cristóbal" },
  { id: "a12", sample: "MOQ-2026-012", date: "2026-10-04", images: 5, particles: 441, status: "Completado", point: "Carumas" },
  { id: "a11", sample: "MOQ-2026-011", date: "2026-10-02", images: 3, particles: 196, status: "En revisión", point: "Calacoa" },
  { id: "a10", sample: "MOQ-2026-010", date: "2026-09-29", images: 5, particles: 402, status: "Completado", point: "San Cristóbal" },
  { id: "a09", sample: "MOQ-2026-009", date: "2026-09-26", images: 4, particles: 331, status: "Completado", point: "Carumas" },
  { id: "a08", sample: "MOQ-2026-008", date: "2026-09-22", images: 6, particles: 489, status: "Completado", point: "Calacoa" },
  { id: "a07", sample: "MOQ-2026-007", date: "2026-09-18", images: 5, particles: 358, status: "Completado", point: "San Cristóbal" },
  { id: "a06", sample: "MOQ-2026-006", date: "2026-09-15", images: 4, particles: 274, status: "Completado", point: "Carumas" },
  { id: "a05", sample: "MOQ-2026-005", date: "2026-09-11", images: 5, particles: 423, status: "Completado", point: "Calacoa" },
  { id: "a04", sample: "MOQ-2026-004", date: "2026-09-08", images: 3, particles: 187, status: "Error", point: "San Cristóbal" },
  { id: "a03", sample: "MOQ-2026-003", date: "2026-09-04", images: 6, particles: 512, status: "Completado", point: "Carumas" },
  { id: "a02", sample: "MOQ-2026-002", date: "2026-09-01", images: 4, particles: 299, status: "Completado", point: "Calacoa" },
  { id: "a01", sample: "MOQ-2026-001", date: "2026-08-28", images: 5, particles: 366, status: "Completado", point: "San Cristóbal" },
];

export const RECENT_ACTIVITY = [
  { sample: "MOQ-2026-018", status: "Completado", when: "hace 2 h" },
  { sample: "MOQ-2026-017", status: "Completado", when: "ayer" },
  { sample: "MOQ-2026-016", status: "Error en 1 imagen", when: "ayer" },
];

export type Particle = {
  n: number;
  image: string;
  area: number; // µm²
  circularity: number;
  type: string;
  color: string;
  shape: string;
  confidence: number;
};

function mulberry(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TYPES = ["PET", "PE", "PP", "PS", "PA"];
const COLORS = ["Azul", "Transparente", "Rojo", "Negro", "Verde"];
const SHAPES = ["Fragmento", "Fibra", "Esfera", "Película"];
const IMAGES = ["img_01.png", "img_02.png", "img_03.png", "img_04.png", "img_05.png"];

export const PARTICLES: Particle[] = (() => {
  const rnd = mulberry(20261018);
  return Array.from({ length: 96 }, (_, i) => ({
    n: i + 1,
    image: IMAGES[Math.floor(rnd() * IMAGES.length)],
    area: Math.round((20 + rnd() * 480) * 10) / 10,
    circularity: Math.round((0.35 + rnd() * 0.63) * 100) / 100,
    type: TYPES[Math.floor(rnd() * TYPES.length)],
    color: COLORS[Math.floor(rnd() * COLORS.length)],
    shape: SHAPES[Math.floor(rnd() * SHAPES.length)],
    confidence: Math.round((0.78 + rnd() * 0.21) * 100) / 100,
  }));
})();

export const POLYMER_DIST = [
  { label: "PET", value: 148 },
  { label: "PE", value: 104 },
  { label: "PP", value: 76 },
  { label: "PS", value: 51 },
  { label: "PA", value: 33 },
];

export const COLOR_DIST = [
  { label: "Azul", value: 118, hex: "#2f6fbf" },
  { label: "Transparente", value: 96, hex: "#d8d2c4" },
  { label: "Rojo", value: 74, hex: "#c96a4e" },
  { label: "Negro", value: 68, hex: "#131d1b" },
  { label: "Verde", value: 56, hex: "#0c5f54" },
];

export const SHAPE_DIST = [
  { label: "Fragmento", value: 189, hex: "#0c5f54" },
  { label: "Fibra", value: 121, hex: "#c08a3e" },
  { label: "Esfera", value: 58, hex: "#c96a4e" },
  { label: "Película", value: 44, hex: "#46514d" },
];

export const PROGRESS_IMAGES = [
  { name: "img_01.png", particles: 128 },
  { name: "img_02.png", particles: 96 },
  { name: "img_03.png", particles: 45 },
  { name: "img_04.png", particles: 61 },
  { name: "img_05.png", particles: 82 },
];

export type UserRow = {
  username: string;
  name: string;
  role: "Investigador" | "Administrador" | "Invitado";
  active: boolean;
};

export const INITIAL_USERS: UserRow[] = [
  { username: "jgallegos", name: "J. Gallegos", role: "Investigador", active: true },
  { username: "rayaque", name: "R. Ayaque", role: "Investigador", active: true },
  { username: "mquispe", name: "M. Quispe", role: "Invitado", active: true },
  { username: "atorres", name: "A. Torres", role: "Administrador", active: true },
  { username: "lramos", name: "L. Ramos", role: "Investigador", active: false },
];

export type DatasetVersion = {
  version: string;
  images: number;
  date: string;
  status: "Activa" | "Archivada";
};

export const INITIAL_DATASET: DatasetVersion[] = [
  { version: "v1.3", images: 2000, date: "2026-10-05", status: "Activa" },
  { version: "v1.2", images: 1650, date: "2026-09-20", status: "Archivada" },
  { version: "v1.1", images: 1200, date: "2026-09-02", status: "Archivada" },
];

export const MODEL_METRICS = {
  current: { version: "v1.3", dataset: "dataset v1.3 — 2 000 imágenes", f1: [0.96, 0.81, 0.88, 0.9] },
  next: { version: "v1.4", dataset: "dataset v1.4 — 2 350 imágenes", f1: [0.97, 0.84, 0.89, 0.9] },
  levels: ["N1 · Plástico vs. mineral", "N2 · Tipo de polímero", "N3 · Color", "N4 · Forma"],
};

export const METRICS_TABLE = [
  { level: "N1 · Plástico vs. mineral", accuracy: 0.97, precision: 0.96, recall: 0.97, f1: 0.96 },
  { level: "N2 · Tipo de polímero", accuracy: 0.84, precision: 0.82, recall: 0.81, f1: 0.81 },
  { level: "N3 · Color", accuracy: 0.89, precision: 0.88, recall: 0.87, f1: 0.88 },
  { level: "N4 · Forma", accuracy: 0.91, precision: 0.9, recall: 0.9, f1: 0.9 },
];

export function exportParticlesCsv(): void {
  const header = "n,imagen,area_um2,circularidad,tipo,color,forma,confianza";
  const rows = PARTICLES.map(
    (p) => `${p.n},${p.image},${p.area},${p.circularity},${p.type},${p.color},${p.shape},${p.confidence}`
  );
  const blob = new Blob([header + "\n" + rows.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "reporte_MOQ-2026-018.csv";
  a.click();
  URL.revokeObjectURL(url);
}

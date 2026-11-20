/** Conversión local WGS84 ↔ UTM. No transmite coordenadas a ningún servicio. */
const A = 6378137;
const F = 1 / 298.257223563;
const E2 = F * (2 - F);
const EP2 = E2 / (1 - E2);
const K0 = 0.9996;
const RAD = Math.PI / 180;

export type CoordenadasUtm = {
  este: number;
  norte: number;
  huso: number;
  hemisferio: "N" | "S";
};

export function geograficaAUtm(latitud: number, longitud: number): CoordenadasUtm {
  if (!Number.isFinite(latitud) || !Number.isFinite(longitud) || latitud < -80 || latitud > 84 || longitud < -180 || longitud > 180) {
    throw new RangeError("Las coordenadas geográficas no son válidas para UTM (latitud de -80 a 84°).");
  }
  // Huso estándar de seis grados. Mantiene el huso apropiado para Arequipa (19S).
  const huso = Math.min(60, Math.max(1, Math.floor((longitud + 180) / 6) + 1));
  const meridianoCentral = (huso * 6 - 183) * RAD;
  const phi = latitud * RAD;
  const lambda = longitud * RAD;
  const sin = Math.sin(phi);
  const cos = Math.cos(phi);
  const tan = Math.tan(phi);
  const n = A / Math.sqrt(1 - E2 * sin * sin);
  const t = tan * tan;
  const c = EP2 * cos * cos;
  const d = cos * (lambda - meridianoCentral);
  const e4 = E2 * E2;
  const e6 = e4 * E2;
  const m = A * ((1 - E2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * phi
    - (3 * E2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * Math.sin(2 * phi)
    + (15 * e4 / 256 + 45 * e6 / 1024) * Math.sin(4 * phi)
    - (35 * e6 / 3072) * Math.sin(6 * phi));
  const este = K0 * n * (d + (1 - t + c) * d ** 3 / 6
    + (5 - 18 * t + t * t + 72 * c - 58 * EP2) * d ** 5 / 120) + 500000;
  let norte = K0 * (m + n * tan * (d ** 2 / 2
    + (5 - t + 9 * c + 4 * c * c) * d ** 4 / 24
    + (61 - 58 * t + t * t + 600 * c - 330 * EP2) * d ** 6 / 720));
  if (latitud < 0) norte += 10000000;
  return { este, norte, huso, hemisferio: latitud < 0 ? "S" : "N" };
}

export function utmAGeografica({ este, norte, huso, hemisferio }: CoordenadasUtm): { latitud: number; longitud: number } {
  if (!Number.isFinite(este) || !Number.isFinite(norte) ||
    !Number.isInteger(huso) || huso < 1 || huso > 60 ||
    (hemisferio !== "N" && hemisferio !== "S") ||
    este < 100000 || este > 900000 || norte < 0 || norte > 10000000) {
    throw new RangeError("UTM requiere huso 1–60, Este 100 000–900 000 m y Norte 0–10 000 000 m.");
  }
  const x = este - 500000;
  const y = norte - (hemisferio === "S" ? 10000000 : 0);
  const e4 = E2 * E2;
  const e6 = e4 * E2;
  const mu = (y / K0) / (A * (1 - E2 / 4 - 3 * e4 / 64 - 5 * e6 / 256));
  const e1 = (1 - Math.sqrt(1 - E2)) / (1 + Math.sqrt(1 - E2));
  const phi1 = mu
    + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu)
    + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu)
    + (151 * e1 ** 3 / 96) * Math.sin(6 * mu)
    + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
  const sin = Math.sin(phi1);
  const cos = Math.cos(phi1);
  const t = Math.tan(phi1) ** 2;
  const c = EP2 * cos ** 2;
  const n = A / Math.sqrt(1 - E2 * sin ** 2);
  const r = A * (1 - E2) / (1 - E2 * sin ** 2) ** 1.5;
  const d = x / (n * K0);
  const latitud = (phi1 - (n * Math.tan(phi1) / r) * (d ** 2 / 2
    - (5 + 3 * t + 10 * c - 4 * c ** 2 - 9 * EP2) * d ** 4 / 24
    + (61 + 90 * t + 298 * c + 45 * t ** 2 - 252 * EP2 - 3 * c ** 2) * d ** 6 / 720)) / RAD;
  const longitud = ((huso * 6 - 183) * RAD +
    (d - (1 + 2 * t + c) * d ** 3 / 6
      + (5 - 2 * c + 28 * t - 3 * c ** 2 + 8 * EP2 + 24 * t ** 2) * d ** 5 / 120) / cos) / RAD;
  if (latitud < -80 || latitud > 84 || longitud < -180 || longitud > 180 ||
    (hemisferio === "S" && latitud > 0.000001) || (hemisferio === "N" && latitud < -0.000001)) {
    throw new RangeError("Las coordenadas UTM no corresponden a un punto geográfico válido en ese hemisferio.");
  }
  return { latitud, longitud };
}

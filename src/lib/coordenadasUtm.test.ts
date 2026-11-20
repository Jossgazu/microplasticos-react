import { describe, expect, it } from "vitest";
import { geograficaAUtm, utmAGeografica } from "./coordenadasUtm";

describe("WGS84 ↔ UTM en formulario de muestras", () => {
  it("convierte el centro de Arequipa a UTM 19S y vuelve a grados", () => {
    const utm = geograficaAUtm(-16.409047, -71.537451);
    expect(utm).toMatchObject({ huso: 19, hemisferio: "S" });
    expect(utm.este).toBeCloseTo(228998.38, 0);
    expect(utm.norte).toBeCloseTo(8184121.25, 0);
    const geo = utmAGeografica(utm);
    expect(geo.latitud).toBeCloseTo(-16.409047, 5);
    expect(geo.longitud).toBeCloseTo(-71.537451, 5);
  });

  it("mantiene la dirección hemisférica y admite coordenadas UTM del norte", () => {
    const utm = geograficaAUtm(40.7484, -73.9857);
    expect(utm.hemisferio).toBe("N");
    expect(utm.huso).toBe(18);
    expect(utmAGeografica(utm)).toMatchObject({ latitud: expect.closeTo(40.7484, 4), longitud: expect.closeTo(-73.9857, 4) });
  });

  it("rechaza entradas UTM inválidas, sin guardar coordenadas inventadas", () => {
    expect(() => utmAGeografica({ este: 500000, norte: 8000000, huso: 0, hemisferio: "S" })).toThrow();
    expect(() => utmAGeografica({ este: 0, norte: 9000000, huso: 19, hemisferio: "S" })).toThrow();
    expect(() => geograficaAUtm(-86, -71)).toThrow();
  });
});

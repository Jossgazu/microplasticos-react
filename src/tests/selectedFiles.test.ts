import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eliminarImagenesSeleccionadas, guardarImagenesSeleccionadas, recuperarImagenesSeleccionadas } from "../lib/selectedFiles";

const usuario = 98235;

beforeEach(() => {
  vi.stubGlobal("URL", {
    createObjectURL: vi.fn(() => "blob:qa-preview"),
    revokeObjectURL: vi.fn(),
  });
});

afterEach(async () => {
  await eliminarImagenesSeleccionadas(usuario);
  vi.unstubAllGlobals();
});

describe("archivos seleccionados en IndexedDB", () => {
  it("recupera los bytes después de guardar y elimina al limpiar sesión", async () => {
    const file = new File([new Uint8Array([137, 80, 78, 71])], "muestra.png", { type: "image/png" });
    await guardarImagenesSeleccionadas(usuario, [{ id: "qa-1", name: file.name, size: file.size, file, preview: "blob:original" }]);
    const restored = await recuperarImagenesSeleccionadas(usuario);
    expect(restored).toHaveLength(1);
    expect(restored[0]).toMatchObject({ id: "qa-1", name: "muestra.png", size: 4, preview: "blob:qa-preview" });
    expect(restored[0].file.size).toBe(4);
    await eliminarImagenesSeleccionadas(usuario);
    expect(await recuperarImagenesSeleccionadas(usuario)).toEqual([]);
  });

  it("si no existe usuario no abre la base ni recupera archivos ajenos", async () => {
    await guardarImagenesSeleccionadas(0, []);
    expect(await recuperarImagenesSeleccionadas(0)).toEqual([]);
    await eliminarImagenesSeleccionadas(0);
    expect(await recuperarImagenesSeleccionadas(usuario + 1)).toEqual([]);
  });

  it("respeta el orden de dos escrituras consecutivas de un mismo usuario", async () => {
    const file = new File(["x"], "x.png", { type: "image/png" });
    const first = guardarImagenesSeleccionadas(usuario, [{ id: "primera", file, name: file.name, size: 1, preview: "blob:x" }]);
    const second = guardarImagenesSeleccionadas(usuario, [{ id: "segunda", file, name: file.name, size: 1, preview: "blob:y" }]);
    await Promise.all([first, second]);
    expect((await recuperarImagenesSeleccionadas(usuario)).map((v) => v.id)).toEqual(["segunda"]);
  });
});

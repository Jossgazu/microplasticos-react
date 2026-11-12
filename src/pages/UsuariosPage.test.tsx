// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError, type Usuario } from "../lib/api";
import UsuariosPage from "./UsuariosPage";

const mocks = vi.hoisted(() => ({
  listarUsuarios: vi.fn(),
  crearUsuario: vi.fn(),
  actualizarUsuario: vi.fn(),
  auth: { userId: 99 as number | null },
}));

// Sin fetch, base de datos ni credenciales reales.
vi.mock("../lib/api", () => ({
  listarUsuarios: mocks.listarUsuarios,
  crearUsuario: mocks.crearUsuario,
  actualizarUsuario: mocks.actualizarUsuario,
  ApiError: class ApiError extends Error {
    status: number;
    constructor(message: string, status = 0) {
      super(message);
      this.name = "ApiError";
      this.status = status;
    }
  },
}));
vi.mock("../auth/context", () => ({
  useAuth: () => ({ user: mocks.auth.userId === null ? null : { id_usuario: mocks.auth.userId } }),
}));

const users: Usuario[] = [
  {
    id_usuario: 11,
    username: "ana_admin",
    email: "ana@example.invalid",
    nombre_completo: "Ana Ficticia",
    nombres: "Ana",
    apellidos: "Ficticia",
    rol: "ADMINISTRADOR",
    activo: true,
    fecha_registro: "2026-11-01",
  },
  {
    id_usuario: 12,
    username: "beto_lab",
    email: "beto@example.invalid",
    nombre_completo: "Beto Pruebas",
    nombres: "Beto",
    apellidos: "Pruebas",
    rol: "INVESTIGADOR",
    activo: false,
    fecha_registro: "2026-11-02",
  },
  {
    id_usuario: 13,
    username: "clara_demo",
    email: "clara@example.invalid",
    nombre_completo: "Clara Ensayo",
    nombres: "Clara",
    apellidos: "Ensayo",
    rol: "INVITADO",
    activo: true,
    fecha_registro: "2026-11-03",
  },
];

let client: QueryClient;
function mount() {
  client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, refetchOnWindowFocus: false, gcTime: 0 },
    },
  });
  return render(
    <QueryClientProvider client={client}>
      <UsuariosPage />
    </QueryClientProvider>,
  );
}

async function listReady() {
  await waitFor(() => expect(screen.getByText("ana_admin")).toBeTruthy());
}

function row(username: string) {
  return screen.getByRole("row", { name: new RegExp(username, "i") });
}

function formName() {
  return screen.getByLabelText(/Nombre completo/i) as HTMLInputElement;
}

function validForm() {
  fireEvent.change(formName(), { target: { value: "Dora Demostración" } });
  fireEvent.change(screen.getByLabelText(/^Usuario/i), { target: { value: "dora_demo" } });
  fireEvent.change(screen.getByLabelText(/^Correo/i), {
    target: { value: "dora@example.invalid" },
  });
  fireEvent.change(screen.getByLabelText(/Contraseña temporal/i), {
    target: { value: "clave-ficticia-123" },
  });
}

function submitCreate() {
  fireEvent.click(screen.getByRole("button", { name: "Crear cuenta" }));
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.auth.userId = 99;
  mocks.listarUsuarios.mockResolvedValue(users);
});

afterEach(() => {
  cleanup();
  client?.clear();
});

describe("UsuariosPage: carga, filtros y administración", () => {
  it("muestra carga hasta recibir el listado y después las cuentas reales de la API simulada", async () => {
    let resolveList!: (value: Usuario[]) => void;
    mocks.listarUsuarios.mockReturnValue(new Promise<Usuario[]>((resolve) => {
      resolveList = resolve;
    }));

    mount();
    expect(screen.getByText("Consultando cuentas…")).toBeTruthy();
    expect(mocks.listarUsuarios).toHaveBeenCalledTimes(1);

    resolveList(users);
    await listReady();
    expect(row("ana_admin").textContent).toContain("Ana Ficticia");
    expect(row("beto_lab").textContent).toContain("Inactivo");
    expect(row("clara_demo").textContent).toContain("Invitado".toUpperCase());
    expect(mocks.crearUsuario).not.toHaveBeenCalled();
    expect(mocks.actualizarUsuario).not.toHaveBeenCalled();
  });

  it("presenta estado vacío cuando el listado es vacío", async () => {
    mocks.listarUsuarios.mockResolvedValue([]);
    mount();
    expect(await screen.findByText("No hay usuarios que coincidan con los filtros.")).toBeTruthy();
  });

  it("ante fallo de listado no inventa cuentas ni envía modificaciones", async () => {
    mocks.listarUsuarios.mockRejectedValue(new Error("fallo de red simulado"));
    mount();
    // La pantalla actualmente no muestra el error de useQuery: solo estado vacío.
    expect(await screen.findByText("No hay usuarios que coincidan con los filtros.")).toBeTruthy();
    expect(mocks.crearUsuario).not.toHaveBeenCalled();
    expect(mocks.actualizarUsuario).not.toHaveBeenCalled();
  });

  it("no consulta usuarios sin una identidad autenticada", () => {
    mocks.auth.userId = null;
    mount();
    expect(mocks.listarUsuarios).not.toHaveBeenCalled();
    expect(screen.queryByText("ana_admin")).toBeNull();
  });

  it("filtra por rol, estado y texto (nombre, usuario y correo), sin nuevas peticiones", async () => {
    mount();
    await listReady();

    fireEvent.change(screen.getAllByLabelText(/^Rol/i)[0], {
      target: { value: "INVESTIGADOR" },
    });
    expect(row("beto_lab")).toBeTruthy();
    expect(screen.queryByText("ana_admin")).toBeNull();

    fireEvent.change(screen.getByLabelText(/^Estado/i), { target: { value: "activo" } });
    expect(screen.getByText("No hay usuarios que coincidan con los filtros.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^Estado/i), { target: { value: "inactivo" } });
    expect(row("beto_lab")).toBeTruthy();

    fireEvent.change(screen.getAllByLabelText(/^Rol/i)[0], { target: { value: "todos" } });
    fireEvent.change(screen.getByLabelText(/^Estado/i), { target: { value: "todos" } });
    const search = screen.getByPlaceholderText("Nombre, usuario o correo…");
    for (const keyword of ["ficticia", "ANA_ADMIN", "ana@example.invalid"]) {
      fireEvent.change(search, { target: { value: keyword } });
      expect(row("ana_admin")).toBeTruthy();
      expect(screen.queryByText("beto_lab")).toBeNull();
      expect(screen.queryByText("clara_demo")).toBeNull();
    }
    fireEvent.change(search, { target: { value: "ninguna coincidencia" } });
    expect(screen.getByText("No hay usuarios que coincidan con los filtros.")).toBeTruthy();
    expect(mocks.listarUsuarios).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["nombre vacío", "name", "", "Ingresa el nombre completo."],
    ["nombre demasiado corto", "name", "D", "Ingresa el nombre completo."],
    ["usuario corto", "username", "ab", "Usuario inválido"],
    ["usuario con espacios", "username", "nombre inválido", "Usuario inválido"],
    ["correo incorrecto", "email", "correo-sin-arroba", "Ingresa un correo válido."],
    ["contraseña demasiado corta", "password", "corta", "al menos 8 caracteres."],
  ])("rechaza %s antes de tocar la API", async (_scenario, field, value, message) => {
    mount();
    await listReady();
    validForm();
    const controls: Record<string, HTMLElement> = {
      name: formName(),
      username: screen.getByLabelText(/^Usuario/i),
      email: screen.getByLabelText(/^Correo/i),
      password: screen.getByLabelText(/Contraseña temporal/i),
    };
    fireEvent.change(controls[field], { target: { value } });
    submitCreate();

    expect(screen.getByRole("alert").textContent).toContain(message);
    expect(mocks.crearUsuario).not.toHaveBeenCalled();
    expect(mocks.actualizarUsuario).not.toHaveBeenCalled();
  });

  it("crea cuenta válida enviando campos normalizados, actualiza listado y limpia formulario", async () => {
    const created: Usuario = {
      ...users[2],
      id_usuario: 14,
      username: "dora_demo",
      email: "dora@example.invalid",
      nombre_completo: "Dora Demostración",
      rol: "ADMINISTRADOR",
      activo: false,
    };
    mocks.crearUsuario.mockResolvedValue(created);
    mocks.listarUsuarios.mockResolvedValueOnce(users).mockResolvedValue([...users, created]);
    mount();
    await listReady();
    validForm();
    fireEvent.change(screen.getByLabelText(/^Usuario/i), {
      target: { value: "  dora_demo  " },
    });
    fireEvent.change(screen.getByLabelText(/^Correo/i), {
      target: { value: " dora@example.invalid " },
    });
    fireEvent.change(screen.getAllByLabelText(/^Rol/i)[1], {
      target: { value: "ADMINISTRADOR" },
    });
    fireEvent.click(screen.getByLabelText(/Cuenta activa/i));
    submitCreate();

    await waitFor(() => expect(mocks.crearUsuario).toHaveBeenCalledWith({
      nombre_completo: "Dora Demostración",
      username: "dora_demo",
      email: "dora@example.invalid",
      password: "clave-ficticia-123",
      rol: "ADMINISTRADOR",
      activo: false,
    }));
    expect(await screen.findByRole("status")).toHaveProperty("textContent", "Usuario dora_demo creado.");
    await waitFor(() => expect(mocks.listarUsuarios).toHaveBeenCalledTimes(2));
    expect(row("dora_demo").textContent).toContain("Inactivo");
    expect(formName().value).toBe("");
    expect(mocks.actualizarUsuario).not.toHaveBeenCalled();
  });

  it.each([
    ["API rechazada", new ApiError("El usuario ya existe.", 409), "El usuario ya existe."],
    ["error inesperado", new Error("fallo local simulado"), "No se pudo guardar el usuario."],
  ])("muestra %s y conserva el formulario sin éxito falso", async (_scenario, error, text) => {
    mocks.crearUsuario.mockRejectedValue(error);
    mount();
    await listReady();
    validForm();
    submitCreate();

    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain(text));
    expect(screen.queryByRole("status")).toBeNull();
    expect(formName().value).toBe("Dora Demostración");
    expect(mocks.listarUsuarios).toHaveBeenCalledTimes(1);
    expect(mocks.actualizarUsuario).not.toHaveBeenCalled();
  });

  it("edita solo campos permitidos, sin enviar contraseña, correo ni username", async () => {
    const updated = { ...users[0], nombre_completo: "Ana Editada", rol: "INVESTIGADOR", activo: false };
    mocks.actualizarUsuario.mockResolvedValue(updated);
    mocks.listarUsuarios.mockResolvedValueOnce(users).mockResolvedValue([updated, ...users.slice(1)]);
    mount();
    await listReady();

    fireEvent.click(within(row("ana_admin")).getByRole("button", { name: /Editar/ }));
    expect(screen.getByRole("heading", { name: "Editar usuario" })).toBeTruthy();
    expect((screen.getByLabelText(/^Usuario/i) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText(/^Correo/i) as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByLabelText(/Contraseña temporal/i)).toBeNull();
    fireEvent.change(formName(), { target: { value: "Ana Editada" } });
    fireEvent.change(screen.getAllByLabelText(/^Rol/i)[1], { target: { value: "INVESTIGADOR" } });
    fireEvent.click(screen.getByLabelText(/Cuenta activa/i));
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => expect(mocks.actualizarUsuario).toHaveBeenCalledWith(11, {
      nombre_completo: "Ana Editada",
      rol: "INVESTIGADOR",
      activo: false,
    }));
    expect((await screen.findByRole("status")).textContent).toContain("ana_admin actualizado");
    await waitFor(() => expect(mocks.listarUsuarios).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("heading", { name: "Nuevo usuario" })).toBeTruthy();
    expect(mocks.crearUsuario).not.toHaveBeenCalled();
  });

  it("no actualiza si el nombre editado es inválido y permite cancelar la edición", async () => {
    mount();
    await listReady();
    fireEvent.click(within(row("ana_admin")).getByRole("button", { name: /Editar/ }));
    fireEvent.change(formName(), { target: { value: " " } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(screen.getByRole("alert").textContent).toContain("Ingresa el nombre completo.");
    expect(mocks.actualizarUsuario).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.getByRole("heading", { name: "Nuevo usuario" })).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(formName().value).toBe("");
  });

  it("ante error al editar conserva los datos para corregir/reintentar sin éxito falso", async () => {
    mocks.actualizarUsuario.mockRejectedValue(new ApiError("Edición no permitida.", 403));
    mount();
    await listReady();
    fireEvent.click(within(row("ana_admin")).getByRole("button", { name: /Editar/ }));
    fireEvent.change(formName(), { target: { value: "Ana Intento" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("Edición no permitida."));
    expect(screen.getByRole("heading", { name: "Editar usuario" })).toBeTruthy();
    expect(formName().value).toBe("Ana Intento");
    expect(screen.queryByRole("status")).toBeNull();
    expect(mocks.listarUsuarios).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["desactiva", "ana_admin", 11, false],
    ["reactiva", "beto_lab", 12, true],
  ])("%s la cuenta correcta y revalida datos tras respuesta satisfactoria", async (
    _scenario, username, id, active,
  ) => {
    const previous = users.find((user) => user.id_usuario === id)!;
    const updated = { ...previous, activo: active };
    mocks.actualizarUsuario.mockResolvedValue(updated);
    mocks.listarUsuarios.mockResolvedValueOnce(users).mockResolvedValue(
      users.map((user) => user.id_usuario === id ? updated : user),
    );
    mount();
    await listReady();
    const buttonName = active ? /Reactivar/ : /Desactivar/;
    fireEvent.click(within(row(username)).getByRole("button", { name: buttonName }));

    await waitFor(() => expect(mocks.actualizarUsuario).toHaveBeenCalledWith(id, {
      nombre_completo: previous.nombre_completo,
      rol: previous.rol,
      activo: active,
    }));
    await waitFor(() => expect(row(username).textContent).toContain(active ? "Activo" : "Inactivo"));
    expect(mocks.listarUsuarios).toHaveBeenCalledTimes(2);
    expect(mocks.crearUsuario).not.toHaveBeenCalled();
  });

  it.each([
    ["error de la API", new ApiError("Cambio rechazado.", 403), "Cambio rechazado."],
    ["error inesperado", new Error("sin respuesta"), "No se pudo cambiar el estado."],
  ])("si hay %s al cambiar estado, muestra fallo y no declara un cambio exitoso", async (
    _scenario, error, text,
  ) => {
    mocks.actualizarUsuario.mockRejectedValue(error);
    mount();
    await listReady();
    fireEvent.click(within(row("ana_admin")).getByRole("button", { name: /Desactivar/ }));

    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain(text));
    expect(row("ana_admin").textContent).toContain("Activo");
    expect(mocks.listarUsuarios).toHaveBeenCalledTimes(1);
  });

  it("Nuevo limpia un formulario de edición sin modificar usuarios", async () => {
    mount();
    await listReady();
    fireEvent.click(within(row("ana_admin")).getByRole("button", { name: /Editar/ }));
    fireEvent.click(screen.getByRole("button", { name: "+ Nuevo" }));
    expect(screen.getByRole("heading", { name: "Nuevo usuario" })).toBeTruthy();
    expect((screen.getByLabelText(/^Usuario/i) as HTMLInputElement).disabled).toBe(false);
    expect(formName().value).toBe("");
    expect(mocks.crearUsuario).not.toHaveBeenCalled();
    expect(mocks.actualizarUsuario).not.toHaveBeenCalled();
  });
});

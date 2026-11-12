// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Usuario } from "../lib/api";
import type { SampleData } from "../lib/workflow";
import type { UploadedImage } from "./CargarImagenesPage";
import Home from "./Home";

const {
  route, navigation, auth, logout, session, leerFlujo, guardarFlujo,
  recuperar, guardarImagenes, eliminarImagenes, loteExiste, iniciarLote, limpiarLote,
  revoke, scrollTo,
} = vi.hoisted(() => ({
  route: { pathname: "/", searchStr: "" },
  navigation: vi.fn(),
  auth: { user: null as Usuario | null, loading: false },
  logout: vi.fn(),
  session: { userId: 0 },
  leerFlujo: vi.fn(),
  guardarFlujo: vi.fn(),
  recuperar: vi.fn(),
  guardarImagenes: vi.fn(),
  eliminarImagenes: vi.fn(),
  loteExiste: vi.fn(),
  iniciarLote: vi.fn(),
  limpiarLote: vi.fn(),
  revoke: vi.fn(),
  scrollTo: vi.fn(),
}));

// The component's actual route/auth/persistence decisions execute; the router
// adapter is deterministic and does not create browser history or make requests.
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => navigation,
  useRouterState: ({ select }: {
    select: (state: { location: { pathname: string; searchStr: string } }) => unknown;
  }) => select({ location: route }),
  Navigate: ({ to, replace }: { to: string; replace?: boolean }) => (
    <div data-testid="redirect" data-to={to} data-replace={String(Boolean(replace))} />
  ),
}));
vi.mock("../router", () => ({
  parseAnalysisIds: (value: string) => {
    if (!value) return [];
    const parts = value.split(",");
    if (parts.length > 20) return [];
    const numbers = parts.map(Number);
    return numbers.every((id) => Number.isSafeInteger(id) && id > 0)
      ? [...new Set(numbers)]
      : [];
  },
}));
vi.mock("../auth/context", () => ({
  useAuth: () => ({ user: auth.user, loading: auth.loading, logout }),
}));
vi.mock("../lib/api", () => ({
  leerSesion: () => session.userId ? { user: { id_usuario: session.userId } } : null,
}));
vi.mock("../lib/workflowSession", () => ({ leerFlujo, guardarFlujo }));
vi.mock("../lib/selectedFiles", () => ({
  recuperarImagenesSeleccionadas: recuperar,
  guardarImagenesSeleccionadas: guardarImagenes,
  eliminarImagenesSeleccionadas: eliminarImagenes,
}));
vi.mock("../lib/batchProgress", () => ({
  existeLoteIniciado: loteExiste,
  iniciarProgresoLote: iniciarLote,
  limpiarProgresoLote: limpiarLote,
}));
vi.mock("../hooks/useReveal", () => ({ useReveal: vi.fn() }));

vi.mock("../components/Navbar", () => ({
  default: ({ onOpenAuth }: { onOpenAuth: (mode: "login" | "register") => void }) => (
    <nav data-testid="navbar">
      <button onClick={() => onOpenAuth("login")}>Navbar ingresar</button>
      <button onClick={() => onOpenAuth("register")}>Navbar registrarse</button>
    </nav>
  ),
}));
vi.mock("../sections/Hero", () => ({
  default: ({ onOpenAuth }: { onOpenAuth: (mode: "login" | "register") => void }) => (
    <section data-testid="hero"><button onClick={() => onOpenAuth("register")}>Hero registro</button></section>
  ),
}));
vi.mock("../sections/Manifesto", () => ({ default: () => <section data-testid="manifesto" /> }));
vi.mock("../sections/Pipeline", () => ({ default: () => <section data-testid="pipeline" /> }));
vi.mock("../sections/Authors", () => ({ default: () => <section data-testid="authors" /> }));
vi.mock("../sections/Footer", () => ({
  default: ({ onOpenAuth }: { onOpenAuth: (mode: "login" | "register") => void }) => (
    <footer data-testid="footer"><button onClick={() => onOpenAuth("login")}>Footer ingresar</button></footer>
  ),
}));
vi.mock("../components/AppShell", () => ({
  default: ({ view, children, onNavigate, onLogout }: {
    view: string;
    children: React.ReactNode;
    onNavigate: (name: string) => void;
    onLogout: () => void;
  }) => <main data-testid="app-shell" data-view={view}>
    <button onClick={() => onNavigate("nueva")}>Shell nueva muestra</button>
    <button onClick={() => onNavigate("historial")}>Shell historial</button>
    <button onClick={() => onNavigate("reporte")}>Shell reporte</button>
    <button onClick={() => onNavigate("dataset")}>Shell modelos antiguos</button>
    <button onClick={() => onLogout()}>Shell salir</button>
    {children}
  </main>,
}));

vi.mock("./LoginPage", () => ({
  default: ({ initialMode, onSuccess, onBack, onModeChange }: {
    initialMode: "login" | "register";
    onSuccess: () => void;
    onBack: () => void;
    onModeChange: (mode: "login" | "register") => void;
  }) => <section data-testid="login-page" data-mode={initialMode}>
    <button onClick={onSuccess}>Login exitoso</button>
    <button onClick={onBack}>Login volver</button>
    <button onClick={() => onModeChange("login")}>Modo ingresar</button>
    <button onClick={() => onModeChange("register")}>Modo registro</button>
  </section>,
}));
vi.mock("./PanelPage", () => ({
  default: ({ onNavigate, onOpenAnalysis, onOpenGroup }: {
    onNavigate: (view: string) => void;
    onOpenAnalysis: (id: number) => void;
    onOpenGroup: (ids: number[]) => void;
  }) => <section data-testid="panel-page">
    <button onClick={() => onNavigate("nueva")}>Panel nueva</button>
    <button onClick={() => onOpenAnalysis(53)}>Panel abrir imagen</button>
    <button onClick={() => onOpenGroup([53, -2, 54, 0, Number.NaN])}>Panel abrir grupo</button>
    <button onClick={() => onOpenGroup([-1, 0])}>Panel abrir inválidos</button>
  </section>,
}));
vi.mock("./NuevaMuestraPage", () => ({
  default: ({ sample, onChange, onNavigate }: {
    sample: SampleData;
    onChange: (sample: SampleData) => void;
    onNavigate: (view: string) => void;
  }) => <section data-testid="nueva-page">
    <p data-testid="sample-code">{sample.codigo}</p>
    <button onClick={() => onChange({ ...sample, id_muestra: 42, codigo: "MUESTRA-42" })}>Guardar muestra 42</button>
    <button onClick={() => onNavigate("cargar")}>Nueva a carga</button>
  </section>,
}));
vi.mock("./CargarImagenesPage", () => ({
  default: ({ sample, images, onImagesChange, onNavigate, onStart }: {
    sample: SampleData;
    images: UploadedImage[];
    onImagesChange: (items: UploadedImage[]) => void;
    onNavigate: (view: string) => void;
    onStart: (channel: string) => void;
  }) => <section data-testid="cargar-page">
    <p data-testid="cargar-code">{sample.codigo}</p>
    <p data-testid="cargar-count">{images.length}</p>
    <button onClick={() => onImagesChange([...images, {
      id: "micro-1", name: "micro.png", file: new File(["bytes"], "micro.png", { type: "image/png" }),
      size: 5, preview: "blob:micro",
    }])}>Agregar imagen</button>
    <button onClick={() => onStart("UV")}>Iniciar lote UV</button>
    <button onClick={() => onNavigate("nueva")}>Cargar a datos</button>
  </section>,
}));
vi.mock("./ProgresoPage", () => ({
  default: ({ sample, images, channel, onComplete }: {
    sample: SampleData;
    images: UploadedImage[];
    channel: string;
    onComplete: (ids: number[]) => void;
  }) => <section data-testid="progreso-page">
    <p>{sample.codigo}, {images.length} imágenes, {channel}</p>
    <button onClick={() => onComplete([101, 102])}>Progreso completado</button>
  </section>,
}));
vi.mock("./ReportePage", () => ({
  default: ({ analysisIds }: { analysisIds: number[] }) => (
    <section data-testid="reporte-page">IDs: {analysisIds.join(",")}</section>
  ),
}));
vi.mock("./HistorialPage", () => ({
  default: ({ onOpenGroup }: { onOpenGroup: (ids: number[]) => void }) => (
    <section data-testid="historial-page">
      <button onClick={() => onOpenGroup([201, 202])}>Historial consolidado</button>
    </section>
  ),
}));
vi.mock("./UsuariosPage", () => ({ default: () => <section data-testid="usuarios-page" /> }));
vi.mock("./AdminDatasetsAnalisisPage", () => ({ default: () => <section data-testid="datasets-admin-page" /> }));
vi.mock("./ReentrenarPage", () => ({ default: () => <section data-testid="modelos-page" /> }));

const user: Usuario = {
  id_usuario: 15,
  username: "qa",
  nombres: "Investigador",
  apellidos: "QA",
  email: "qa@example.com",
  nombre_completo: "Investigador QA",
  rol: "INVESTIGADOR",
  activo: true,
  fecha_registro: "2026-11-11T09:00:00Z",
};
const admin: Usuario = { ...user, rol: "ADMINISTRADOR" };
const sample: SampleData = {
  id_muestra: 42, codigo: "LOTE-42", fecha: "2026-11-10", punto: "Moquegua",
  lat: "-16.4", lng: "-71.5", obs: "",
};
const emptySample: SampleData = {
  codigo: "", fecha: "", punto: "", lat: "", lng: "", obs: "",
};
function savedImage(): UploadedImage {
  const file = new File(["micro"], "micro.png", { type: "image/png" });
  return { id: "micro-1", file, name: file.name, size: file.size, preview: "blob:micro" };
}

function setRoute(pathname: string, searchStr = "") {
  route.pathname = pathname;
  route.searchStr = searchStr;
  window.history.replaceState(null, "", pathname + searchStr);
}
function authenticate(next: Usuario | null = user) {
  auth.user = next;
  session.userId = next?.id_usuario ?? 0;
}
function setup(path = "/", search = "") {
  setRoute(path, search);
  return render(<Home />);
}
async function loaded(testId: string) {
  return await screen.findByTestId(testId);
}
function redirectTarget() {
  return screen.getByTestId("redirect").getAttribute("data-to");
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

beforeEach(() => {
  navigation.mockReset();
  logout.mockReset().mockResolvedValue(undefined);
  leerFlujo.mockReset().mockReturnValue({ sample: emptySample, channel: "BLANCO" });
  guardarFlujo.mockReset();
  recuperar.mockReset().mockResolvedValue([]);
  guardarImagenes.mockReset().mockResolvedValue(undefined);
  eliminarImagenes.mockReset().mockResolvedValue(undefined);
  loteExiste.mockReset().mockReturnValue(false);
  iniciarLote.mockReset();
  limpiarLote.mockReset();
  revoke.mockReset();
  scrollTo.mockReset();
  vi.stubGlobal("scrollTo", scrollTo);
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revoke });
  authenticate(null);
  auth.loading = false;
  window.sessionStorage.clear();
  setRoute("/");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.sessionStorage.clear();
});

describe("Home — autenticación, rutas y continuidad del flujo", () => {
  it("muestra portada pública con navegación a login/registro desde navbar, hero y footer", () => {
    setup();
    expect(screen.getByTestId("hero")).toBeTruthy();
    expect(screen.getByTestId("manifesto")).toBeTruthy();
    expect(screen.getByTestId("pipeline")).toBeTruthy();
    expect(screen.getByTestId("authors")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Navbar ingresar" }));
    fireEvent.click(screen.getByRole("button", { name: "Navbar registrarse" }));
    fireEvent.click(screen.getByRole("button", { name: "Hero registro" }));
    fireEvent.click(screen.getByRole("button", { name: "Footer ingresar" }));
    expect(navigation.mock.calls.map(([params]) => params.to))
      .toEqual(["/login", "/registro", "/registro", "/login"]);
    expect(recuperar).not.toHaveBeenCalled();
  });

  it("valida la sesión antes de mostrar rutas y redirige rutas desconocidas a inicio", () => {
    auth.loading = true;
    const view = setup("/panel");
    expect(screen.getByRole("status").textContent).toContain("Validando sesión");
    expect(screen.queryByTestId("redirect")).toBeNull();
    auth.loading = false;
    setRoute("/no-existe");
    view.rerender(<Home />);
    expect(redirectTarget()).toBe("/");
    expect(screen.getByTestId("redirect").getAttribute("data-replace")).toBe("true");
  });

  it("rutas protegidas recuerdan la URL solicitada y mandan a /login", () => {
    setup("/reporte", "?ids=8,9");
    expect(redirectTarget()).toBe("/login");
    expect(window.sessionStorage.getItem("microplasticos.return-to")).toBe("/reporte?ids=8,9");
    expect(navigation).not.toHaveBeenCalled();
  });

  it("registro y login cambian de modo; autenticado va directamente al panel", async () => {
    const view = setup("/registro");
    expect((await loaded("login-page")).getAttribute("data-mode")).toBe("register");
    fireEvent.click(screen.getByRole("button", { name: "Modo ingresar" }));
    expect(navigation).toHaveBeenCalledWith({ to: "/login" });
    fireEvent.click(screen.getByRole("button", { name: "Login volver" }));
    expect(navigation).toHaveBeenCalledWith({ to: "/" });
    setRoute("/login");
    view.rerender(<Home />);
    expect((await loaded("login-page")).getAttribute("data-mode")).toBe("login");
    fireEvent.click(screen.getByRole("button", { name: "Modo registro" }));
    expect(navigation).toHaveBeenCalledWith({ to: "/registro" });
    authenticate();
    view.rerender(<Home />);
    expect(redirectTarget()).toBe("/panel");
  });

  it("login correcto recupera reporte de retorno validando y deduplicando IDs", async () => {
    window.sessionStorage.setItem("microplasticos.return-to", "/reporte?ids=13,13,14");
    setup("/login");
    fireEvent.click((await loaded("login-page")).querySelector("button")!);
    expect(navigation).toHaveBeenCalledWith({
      to: "/reporte", search: { ids: "13,14" }, replace: true,
    });
    expect(window.sessionStorage.getItem("microplasticos.return-to")).toBeNull();
  });

  it("login no acepta destinos inválidos o rutas de autenticación como retorno", async () => {
    const view = setup("/login");
    await loaded("login-page");
    for (const previous of ["/externo", "/registro", "/reporte?ids=no-valido"]) {
      navigation.mockClear();
      window.sessionStorage.setItem("microplasticos.return-to", previous);
      fireEvent.click(screen.getByRole("button", { name: "Login exitoso" }));
      expect(navigation).toHaveBeenCalledWith({ to: "/panel", replace: true });
      expect(window.sessionStorage.getItem("microplasticos.return-to")).toBeNull();
    }
    window.sessionStorage.setItem("microplasticos.return-to", "/historial");
    fireEvent.click(screen.getByRole("button", { name: "Login exitoso" }));
    expect(navigation).toHaveBeenCalledWith({ to: "/historial", replace: true });
    view.unmount();
  });

  it("rol investigador no entra en páginas admin; administrador ve usuarios, datasets y modelos", async () => {
    authenticate();
    const view = setup("/admin/usuarios");
    expect(redirectTarget()).toBe("/panel");
    authenticate(admin);
    view.rerender(<Home />);
    expect(await loaded("usuarios-page")).toBeTruthy();
    setRoute("/admin/datasets-analisis");
    view.rerender(<Home />);
    expect(await loaded("datasets-admin-page")).toBeTruthy();
    setRoute("/admin/modelos");
    view.rerender(<Home />);
    expect(await loaded("modelos-page")).toBeTruthy();
  });

  it("panel abre reporte individual/consolidado filtrando IDs inválidos y evita navegar con lista vacía", async () => {
    authenticate();
    setup("/panel");
    await loaded("panel-page");
    fireEvent.click(screen.getByRole("button", { name: "Panel abrir imagen" }));
    expect(navigation).toHaveBeenCalledWith({ to: "/reporte", search: { ids: "53" } });
    fireEvent.click(screen.getByRole("button", { name: "Panel abrir grupo" }));
    expect(navigation).toHaveBeenCalledWith({ to: "/reporte", search: { ids: "53,54" } });
    const count = navigation.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Panel abrir inválidos" }));
    expect(navigation).toHaveBeenCalledTimes(count);
    fireEvent.click(screen.getByRole("button", { name: "Shell nueva muestra" }));
    expect(navigation).toHaveBeenCalledWith({ to: "/nueva-muestra" });
  });

  it("ruta reporte propaga IDs válidos deduplicados y envía a historial cuando no hay seleccionados", async () => {
    authenticate();
    const view = setup("/reporte", "?ids=6,7,6");
    expect((await loaded("reporte-page")).textContent).toBe("IDs: 6,7");
    fireEvent.click(screen.getByRole("button", { name: "Shell reporte" }));
    expect(navigation).toHaveBeenCalledWith({ to: "/reporte", search: { ids: "6,7" } });
    setRoute("/reporte", "?ids=incorrecto");
    view.rerender(<Home />);
    expect((await loaded("reporte-page")).textContent).toBe("IDs: ");
    fireEvent.click(screen.getByRole("button", { name: "Shell reporte" }));
    expect(navigation).toHaveBeenCalledWith({ to: "/historial" });
  });

  it("historial abre reporte consolidado y ruta alias dataset lleva a /admin/modelos", async () => {
    authenticate(admin);
    setup("/historial");
    await loaded("historial-page");
    fireEvent.click(screen.getByRole("button", { name: "Historial consolidado" }));
    expect(navigation).toHaveBeenCalledWith({ to: "/reporte", search: { ids: "201,202" } });
    fireEvent.click(screen.getByRole("button", { name: "Shell modelos antiguos" }));
    expect(navigation).toHaveBeenCalledWith({ to: "/admin/modelos" });
  });

  it("recupera muestra e imágenes de sesión sin recrear la muestra ni perder el canal", async () => {
    authenticate();
    leerFlujo.mockReturnValue({ sample, channel: "AZUL" });
    recuperar.mockResolvedValue([savedImage()]);
    loteExiste.mockReturnValue(true);
    const view = setup("/progreso");
    expect(screen.getByText("Cargando vista…")).toBeTruthy();
    await waitFor(() => expect(recuperar).toHaveBeenCalledWith(15));
    expect((await loaded("progreso-page")).textContent).toContain("LOTE-42, 1 imágenes, AZUL");
    expect(leerFlujo).toHaveBeenCalledWith(15);
    expect(loteExiste).toHaveBeenCalledWith(42, ["micro-1"]);
    expect(guardarFlujo).toHaveBeenCalledWith(15, sample, "AZUL");
    fireEvent.click(screen.getByRole("button", { name: "Progreso completado" }));
    expect(navigation).toHaveBeenCalledWith({ to: "/reporte", search: { ids: "101,102" } });
    view.unmount();
  });

  it("progreso y cargar no comienzan sin muestra; progreso tampoco sin archivos o lote registrado", async () => {
    authenticate();
    let view = setup("/cargar-imagenes");
    expect(await screen.findByRole("heading", { name: "No hay un lote disponible en esta sesión" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Volver al formulario" }));
    expect(navigation).toHaveBeenCalledWith({ to: "/nueva-muestra" });
    view.unmount();

    leerFlujo.mockReturnValue({ sample, channel: "BLANCO" });
    view = setup("/progreso");
    await waitFor(() => expect(recuperar).toHaveBeenCalledWith(15));
    expect(await screen.findByRole("heading", { name: "No hay un lote disponible en esta sesión" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Volver al formulario" }));
    expect(navigation).toHaveBeenCalledWith({ to: "/cargar-imagenes" });
    expect(iniciarLote).not.toHaveBeenCalled();
  });

  it("editar una muestra persiste el ID sin generar duplicados y navegar a carga conserva el código", async () => {
    authenticate();
    setup("/nueva-muestra");
    await loaded("nueva-page");
    fireEvent.click(screen.getByRole("button", { name: "Guardar muestra 42" }));
    await waitFor(() => expect(guardarFlujo).toHaveBeenCalledWith(15, expect.objectContaining({
      id_muestra: 42, codigo: "MUESTRA-42",
    }), "BLANCO"));
    fireEvent.click(screen.getByRole("button", { name: "Nueva a carga" }));
    expect(navigation).toHaveBeenCalledWith({ to: "/cargar-imagenes" });
    expect(limpiarLote).not.toHaveBeenCalled();
  });

  it("carga y análisis solo avanzan tras guardar archivos, muestra y progreso del lote", async () => {
    authenticate();
    leerFlujo.mockReturnValue({ sample, channel: "BLANCO" });
    const pending = deferred<void>();
    // First call persists the newly selected file; the second is startBatch's
    // mandatory awaited write. Only the latter should block navigation.
    guardarImagenes.mockResolvedValueOnce(undefined).mockImplementationOnce(() => pending.promise);
    setup("/cargar-imagenes");
    await loaded("cargar-page");
    fireEvent.click(screen.getByRole("button", { name: "Agregar imagen" }));
    await waitFor(() => expect(guardarImagenes).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "Iniciar lote UV" }));
    await waitFor(() => expect(guardarImagenes).toHaveBeenCalledTimes(2));
    expect(iniciarLote).not.toHaveBeenCalled();
    expect(navigation).not.toHaveBeenCalledWith({ to: "/progreso" });
    pending.resolve();
    await waitFor(() => expect(iniciarLote).toHaveBeenCalledWith(42, ["micro-1"]));
    expect(guardarFlujo).toHaveBeenCalledWith(15, sample, "UV");
    expect(navigation).toHaveBeenCalledWith({ to: "/progreso" });
  });

  it("error al guardar imágenes y fallo al iniciar lote se notifican sin cambiar a progreso", async () => {
    authenticate();
    leerFlujo.mockReturnValue({ sample, channel: "BLANCO" });
    guardarImagenes.mockRejectedValueOnce(new Error("disco lleno"));
    setup("/cargar-imagenes");
    await loaded("cargar-page");
    fireEvent.click(screen.getByRole("button", { name: "Agregar imagen" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("No se pudieron guardar las imágenes"));
    guardarImagenes.mockRejectedValueOnce(new Error("fallo definitivo"));
    fireEvent.click(screen.getByRole("button", { name: "Iniciar lote UV" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("No se pudo guardar el lote"));
    expect(iniciarLote).not.toHaveBeenCalled();
    expect(navigation).not.toHaveBeenCalledWith({ to: "/progreso" });
  });

  it("falla recuperación IndexedDB: muestra aviso y deja recargar archivos manualmente", async () => {
    authenticate();
    leerFlujo.mockReturnValue({ sample, channel: "BLANCO" });
    recuperar.mockRejectedValueOnce(new Error("IndexedDB bloqueado"));
    setup("/cargar-imagenes");
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("No se pudieron recuperar los archivos"));
    expect(await loaded("cargar-page")).toBeTruthy();
  });

  it("al iniciar muestra desde panel limpia imágenes, sesión de lote y archivos seleccionados", async () => {
    authenticate();
    leerFlujo.mockReturnValue({ sample, channel: "BLANCO" });
    recuperar.mockResolvedValue([savedImage()]);
    setup("/panel");
    await waitFor(() => expect(recuperar).toHaveBeenCalledWith(15));
    await loaded("panel-page");
    fireEvent.click(screen.getByRole("button", { name: "Panel nueva" }));
    expect(revoke).toHaveBeenCalledWith("blob:micro");
    expect(limpiarLote).toHaveBeenCalledTimes(1);
    expect(eliminarImagenes).toHaveBeenCalledWith(15);
    expect(guardarFlujo).toHaveBeenCalledWith(15, emptySample, "BLANCO");
    expect(navigation).toHaveBeenCalledWith({ to: "/nueva-muestra" });
  });

  it("logout correcto revoca vistas previas y vuelve a inicio; logout fallido muestra aviso sin navegar", async () => {
    authenticate();
    recuperar.mockResolvedValue([savedImage()]);
    setup("/panel");
    await loaded("panel-page");
    await waitFor(() => expect(recuperar).toHaveBeenCalledWith(15));
    fireEvent.click(screen.getByRole("button", { name: "Shell salir" }));
    await waitFor(() => expect(navigation).toHaveBeenCalledWith({ to: "/", replace: true }));
    expect(logout).toHaveBeenCalledTimes(1);
    expect(revoke).toHaveBeenCalledWith("blob:micro");
    cleanup();
    navigation.mockClear();
    logout.mockRejectedValueOnce(new Error("sin internet"));
    setup("/panel");
    await loaded("panel-page");
    fireEvent.click(screen.getByRole("button", { name: "Shell salir" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("No se pudo revocar la sesión"));
    expect(navigation).not.toHaveBeenCalled();
  });

  it("al cambiar de usuario recupera otro workflow y su lista, sin arrastrar muestra previa", async () => {
    authenticate();
    leerFlujo.mockImplementation((id: number) => id === 15
      ? { sample, channel: "AZUL" }
      : { sample: { ...emptySample, id_muestra: 99, codigo: "OTRO-99" }, channel: "VERDE" });
    recuperar.mockResolvedValue([]);
    const view = setup("/nueva-muestra");
    await loaded("nueva-page");
    expect(screen.getByTestId("sample-code").textContent).toBe("LOTE-42");
    auth.user = { ...user, id_usuario: 99 };
    view.rerender(<Home />);
    await waitFor(() => expect(screen.getByTestId("sample-code").textContent).toBe("OTRO-99"));
    expect(recuperar).toHaveBeenCalledWith(99);
    await waitFor(() => expect(guardarFlujo).toHaveBeenCalledWith(
      99, expect.objectContaining({ codigo: "OTRO-99" }), "VERDE",
    ));
  });
});

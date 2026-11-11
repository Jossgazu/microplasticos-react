import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useNavigate, useRouterState } from "@tanstack/react-router";
import Navbar, { type ViewKey } from "../components/Navbar";
import Hero from "../sections/Hero";
import Manifesto from "../sections/Manifesto";
import Pipeline from "../sections/Pipeline";
import Authors from "../sections/Authors";
import Footer from "../sections/Footer";
import AppShell, { type AppView } from "../components/AppShell";
import { EMPTY_SAMPLE, type SampleData } from "../lib/workflow";
import type { UploadedImage } from "./CargarImagenesPage";
import { useReveal } from "../hooks/useReveal";
import { useAuth } from "../auth/context";
import { leerSesion } from "../lib/api";
import { guardarFlujo, leerFlujo } from "../lib/workflowSession";
import { eliminarImagenesSeleccionadas, guardarImagenesSeleccionadas, recuperarImagenesSeleccionadas } from "../lib/selectedFiles";
import { existeLoteIniciado, iniciarProgresoLote, limpiarProgresoLote } from "../lib/batchProgress";
import { parseAnalysisIds } from "../router";

const LoginPage = lazy(() => import("./LoginPage"));
const PanelPage = lazy(() => import("./PanelPage"));
const NuevaMuestraPage = lazy(() => import("./NuevaMuestraPage"));
const CargarImagenesPage = lazy(() => import("./CargarImagenesPage"));
const ProgresoPage = lazy(() => import("./ProgresoPage"));
const ReportePage = lazy(() => import("./ReportePage"));
const HistorialPage = lazy(() => import("./HistorialPage"));
const UsuariosPage = lazy(() => import("./UsuariosPage"));
const AdminDatasetsAnalisisPage = lazy(() => import("./AdminDatasetsAnalisisPage"));
const ReentrenarPage = lazy(() => import("./ReentrenarPage"));

const cargandoVista = <div role="status" className="p-10 text-center text-sm text-[var(--ink-soft)]">Cargando vista…</div>;
type View = "home" | "login" | "registro" | AppView;

const VIEWS: Record<string, View | undefined> = {
  "/": "home",
  "/login": "login",
  "/registro": "registro",
  "/panel": "panel",
  "/nueva-muestra": "nueva",
  "/cargar-imagenes": "cargar",
  "/progreso": "progreso",
  "/historial": "historial",
  "/reporte": "reporte",
  "/admin/usuarios": "usuarios",
  "/admin/datasets-analisis": "datasets-analisis-admin",
  "/admin/modelos": "reentrenar",
};

const PATHS: Record<Exclude<View, "reporte">, string> = {
  home: "/",
  login: "/login",
  registro: "/registro",
  panel: "/panel",
  nueva: "/nueva-muestra",
  cargar: "/cargar-imagenes",
  progreso: "/progreso",
  historial: "/historial",
  usuarios: "/admin/usuarios",
  "datasets-analisis-admin": "/admin/datasets-analisis",
  dataset: "/admin/modelos",
  reentrenar: "/admin/modelos",
};
const REDIRECT_KEY = "microplasticos.return-to";

export default function Home() {
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const searchStr = useRouterState({ select: (state) => state.location.searchStr });
  const view: View | "desconocida" = VIEWS[pathname] || "desconocida";
  const idsParam = new URLSearchParams(searchStr).get("ids") || "";
  const analysisIds = useMemo(() => parseAnalysisIds(idsParam), [idsParam]);
  const initialUserId = useRef(leerSesion()?.user.id_usuario ?? 0);
  const [sample, setSample] = useState<SampleData>(() => leerFlujo(leerSesion()?.user.id_usuario ?? 0).sample);
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [channel, setChannel] = useState(() => leerFlujo(leerSesion()?.user.id_usuario ?? 0).channel);
  const [imagesReady, setImagesReady] = useState(false);
  const [workflowError, setWorkflowError] = useState("");

  useReveal(view);

  useEffect(() => {
    let active = true;
    const userId = user?.id_usuario ?? 0;
    if (userId !== initialUserId.current) {
      initialUserId.current = userId;
      const saved = leerFlujo(userId);
      setSample(saved.sample);
      setChannel(saved.channel);
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setImagesReady(false);
    if (!userId) {
      setImages([]);
      setImagesReady(true);
      return () => { active = false; };
    }
    void recuperarImagenesSeleccionadas(userId)
      .then((saved) => {
        if (!active) {
          saved.forEach((image) => URL.revokeObjectURL(image.preview));
          return;
        }
        setImages(saved);
        setWorkflowError("");
      })
      .catch(() => {
        if (active) setWorkflowError("No se pudieron recuperar los archivos de esta sesión. Selecciónalos nuevamente en Cargar imágenes.");
      })
      .finally(() => { if (active) setImagesReady(true); });
    return () => { active = false; };
  }, [user?.id_usuario]);

  useEffect(() => {
    if (user?.id_usuario && imagesReady) guardarFlujo(user.id_usuario, sample, channel);
  }, [user?.id_usuario, sample, channel, imagesReady]);

  // Persistir al editar/guardar antes de navegar: un Back, Forward o refresh
  // no debe perder el id_muestra y provocar otro POST /muestras/.
  const changeSample = useCallback((next: SampleData) => {
    setSample(next);
    if (user?.id_usuario) guardarFlujo(user.id_usuario, next, channel);
  }, [user, channel]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname]);

  const navigateTo = useCallback((next: View) => {
    if (next === "reporte") {
      if (!analysisIds.length) {
        void navigate({ to: "/historial" });
        return;
      }
      void navigate({ to: "/reporte", search: { ids: analysisIds.join(",") } });
      return;
    }
    if (next === "nueva" && view !== "cargar" && view !== "nueva") {
      images.forEach((image) => URL.revokeObjectURL(image.preview));
      setImages([]);
      setSample(EMPTY_SAMPLE);
      limpiarProgresoLote();
      if (user?.id_usuario) {
        guardarFlujo(user.id_usuario, EMPTY_SAMPLE, "BLANCO");
        void eliminarImagenesSeleccionadas(user.id_usuario);
      }
    }
    void navigate({ to: PATHS[next] as "/panel" });
  }, [analysisIds, images, navigate, user, view]);

  const changeImages = useCallback((next: UploadedImage[]) => {
    setImages(next);
    const id = user?.id_usuario;
    if (id) {
      void guardarImagenesSeleccionadas(id, next).catch(() => {
        setWorkflowError("No se pudieron guardar las imágenes localmente; evita recargar hasta iniciar el análisis.");
      });
    }
  }, [user]);

  const startBatch = useCallback(async (selectedChannel: string) => {
    if (!sample.id_muestra || !images.length || !user?.id_usuario) return;
    try {
      await guardarImagenesSeleccionadas(user.id_usuario, images);
      setChannel(selectedChannel);
      guardarFlujo(user.id_usuario, sample, selectedChannel);
      iniciarProgresoLote(sample.id_muestra, images.map((item) => item.id));
      setWorkflowError("");
      void navigate({ to: "/progreso" });
    } catch {
      setWorkflowError("No se pudo guardar el lote en este navegador. Verifica el espacio disponible y vuelve a intentar.");
    }
  }, [images, navigate, sample, user]);

  const openGroup = useCallback((ids: number[]) => {
    const valid = ids.filter((id) => Number.isSafeInteger(id) && id > 0);
    if (valid.length) void navigate({ to: "/reporte", search: { ids: valid.join(",") } });
  }, [navigate]);
  const openAnalysis = useCallback((id: number) => openGroup([id]), [openGroup]);
  const signOut = useCallback(() => {
    void logout()
      .then(() => {
        images.forEach((image) => URL.revokeObjectURL(image.preview));
        void navigate({ to: "/", replace: true });
      })
      .catch(() => setWorkflowError("No se pudo revocar la sesión en el servidor. Verifica la conexión y vuelve a intentar cerrar sesión."));
  }, [images, logout, navigate]);

  if (loading) {
    return <main className="grid min-h-[100dvh] place-items-center"><p role="status" className="font-mono-sci text-[11px] uppercase tracking-[0.2em] text-[var(--petrol)]">Validando sesión…</p></main>;
  }
  if (view === "desconocida") return <Navigate to="/" replace />;

  if (view === "login" || view === "registro") {
    if (user) return <Navigate to="/panel" replace />;
    const onSuccess = () => {
      const previous = window.sessionStorage.getItem(REDIRECT_KEY) || "/panel";
      window.sessionStorage.removeItem(REDIRECT_KEY);
      if (previous.startsWith("/reporte?ids=")) {
        const ids = parseAnalysisIds(new URL(previous, window.location.origin).searchParams.get("ids") || "");
        if (ids.length) {
          void navigate({ to: "/reporte", search: { ids: ids.join(",") }, replace: true });
          return;
        }
      }
      const destination = Object.hasOwn(VIEWS, previous) && previous !== "/login" && previous !== "/registro"
        ? previous : "/panel";
      void navigate({ to: destination as "/panel", replace: true });
    };
    return <Suspense fallback={cargandoVista}>
      <LoginPage key={view} initialMode={view === "registro" ? "register" : "login"} onSuccess={onSuccess}
        onBack={() => void navigate({ to: "/" })}
        onModeChange={(mode) => void navigate({ to: mode === "login" ? "/login" : "/registro" })} />
    </Suspense>;
  }

  if (view !== "home" && !user) {
    window.sessionStorage.setItem(REDIRECT_KEY, window.location.pathname + window.location.search);
    return <Navigate to="/login" replace />;
  }

  if (view === "home") {
    return <div className="min-h-[100dvh]">
      <Navbar view="home" onNavigate={(next: ViewKey) => navigateTo(next)}
        onOpenAuth={(mode) => void navigate({ to: mode === "login" ? "/login" : "/registro" })} />
      <main>
        <Hero onExplore={() => document.getElementById("metodo")?.scrollIntoView({ behavior: "smooth" })}
          onStart={() => navigateTo(user ? "nueva" : "login")} />
        <Manifesto />
        <Pipeline />
        <Authors />
      </main>
      <Footer onNavigate={(next: ViewKey) => navigateTo(next)}
        onOpenAuth={(mode) => void navigate({ to: mode === "login" ? "/login" : "/registro" })} />
    </div>;
  }

  const isAdmin = user!.rol === "ADMINISTRADOR";
  const adminView = view === "usuarios" || view === "datasets-analisis-admin" || view === "reentrenar";
  if (adminView && !isAdmin) return <Navigate to="/panel" replace />;

  const needImages = view === "cargar" || view === "progreso";
  const missingSample = needImages && !sample.id_muestra;
  const missingFiles = view === "progreso" &&
    (!images.length || !existeLoteIniciado(sample.id_muestra || 0, images.map((image) => image.id)));
  return <AppShell view={view as AppView} user={user!} onNavigate={navigateTo} onLogout={signOut}>
    {workflowError && <p role="alert" className="mb-5 border-l-2 border-[var(--coral)] pl-3 text-sm text-[var(--coral)]">{workflowError}</p>}
    {needImages && !imagesReady ? cargandoVista : missingSample || missingFiles ? (
      <div className="border border-[var(--line-strong)] p-8">
        <h1 className="font-display text-2xl">No hay un lote disponible en esta sesión</h1>
        <p className="mt-3 text-sm text-[var(--ink-soft)]">Abre una muestra y selecciona sus archivos para continuar. Los análisis ya enviados siguen disponibles en Historial.</p>
        <button type="button" className="mt-5 text-sm text-[var(--petrol)] underline"
          onClick={() => navigateTo(missingSample ? "nueva" : "cargar")}>Volver al formulario</button>
      </div>
    ) : <Suspense fallback={cargandoVista}>
      {view === "panel" && <PanelPage onNavigate={navigateTo} onOpenAnalysis={openAnalysis} onOpenGroup={openGroup} />}
      {view === "nueva" && <NuevaMuestraPage sample={sample} onChange={changeSample} onNavigate={navigateTo} />}
      {view === "cargar" && <CargarImagenesPage sample={sample} images={images} onImagesChange={changeImages}
        onNavigate={navigateTo} onStart={(selectedChannel) => void startBatch(selectedChannel)} />}
      {view === "progreso" && <ProgresoPage sample={sample} images={images} channel={channel}
        onComplete={openGroup} onNavigate={navigateTo} />}
      {view === "reporte" && <ReportePage analysisIds={analysisIds} />}
      {view === "historial" && <HistorialPage onOpenAnalysis={openAnalysis} onOpenGroup={openGroup} />}
      {view === "datasets-analisis-admin" && <AdminDatasetsAnalisisPage onOpenAnalysis={openAnalysis} onOpenGroup={openGroup} />}
      {view === "usuarios" && <UsuariosPage />}
      {view === "reentrenar" && <ReentrenarPage />}
    </Suspense>}
  </AppShell>;
}

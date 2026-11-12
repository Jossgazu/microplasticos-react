import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useNavigate, useRouterState } from "@tanstack/react-router";
import Navbar from "../components/Navbar";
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
import { ApiError, crearDatasetAnalisis, leerSesion } from "../lib/api";
import { guardarFlujo, leerFlujo } from "../lib/workflowSession";
import { eliminarImagenesSeleccionadas, guardarImagenesSeleccionadas, recuperarImagenesSeleccionadas } from "../lib/selectedFiles";
import { estadoLote, existeLoteIniciado, iniciarProgresoLote, limpiarProgresoLote, reservarCreacionLote } from "../lib/batchProgress";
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
  const datasetParam = new URLSearchParams(searchStr).get("dataset") || "";
  const datasetId = /^\d+$/.test(datasetParam) && Number.isSafeInteger(Number(datasetParam)) && Number(datasetParam) > 0
    ? Number(datasetParam) : null;
  const initialUserId = useRef(leerSesion()?.user.id_usuario ?? 0);
  const [workflowOwnerId, setWorkflowOwnerId] = useState(() => leerSesion()?.user.id_usuario ?? 0);
  const [sample, setSample] = useState<SampleData>(() => leerFlujo(leerSesion()?.user.id_usuario ?? 0).sample);
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [channel, setChannel] = useState(() => leerFlujo(leerSesion()?.user.id_usuario ?? 0).channel);
  const [imagesReady, setImagesReady] = useState(false);
  const [workflowError, setWorkflowError] = useState("");
  const [startingBatch, setStartingBatch] = useState(false);
  const startingBatchRef = useRef(false);

  useReveal(view);

  useEffect(() => {
    let active = true;
    const userId = user?.id_usuario ?? 0;
    if (userId !== initialUserId.current) {
      initialUserId.current = userId;
      setWorkflowOwnerId(userId);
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
    if (user?.id_usuario && imagesReady &&
        workflowOwnerId === user.id_usuario &&
        initialUserId.current === user.id_usuario &&
        leerSesion()?.user.id_usuario === user.id_usuario) {
      guardarFlujo(user.id_usuario, sample, channel);
    }
  }, [user?.id_usuario, workflowOwnerId, sample, channel, imagesReady]);

  // Persistir al editar/guardar antes de navegar: un Back, Forward o refresh
  // no debe perder el id_muestra y provocar otro POST /muestras/.
  const changeSample = useCallback((next: SampleData) => {
    if (!user?.id_usuario || workflowOwnerId !== user.id_usuario ||
        initialUserId.current !== user.id_usuario ||
        leerSesion()?.user.id_usuario !== user.id_usuario) return;
    setSample(next);
    guardarFlujo(user.id_usuario, next, channel);
  }, [user, channel, workflowOwnerId]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname]);

  const navigateTo = useCallback((next: View) => {
    if (next === "reporte") {
      const currentDataset = datasetId || sample.id_dataset;
      if (!currentDataset && !analysisIds.length) {
        void navigate({ to: "/historial" });
        return;
      }
      void navigate({ to: "/reporte", search: currentDataset
        ? { dataset: String(currentDataset) }
        : { ids: analysisIds.join(",") } });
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
  }, [analysisIds, datasetId, images, navigate, sample.id_dataset, user, view]);

  const changeImages = useCallback((next: UploadedImage[]) => {
    if (!user?.id_usuario || workflowOwnerId !== user.id_usuario ||
        initialUserId.current !== user.id_usuario ||
        leerSesion()?.user.id_usuario !== user.id_usuario) return;
    setImages(next);
    const id = user?.id_usuario;
    if (id) {
      void guardarImagenesSeleccionadas(id, next).catch(() => {
        setWorkflowError("No se pudieron guardar las imágenes localmente; evita recargar hasta iniciar el análisis.");
      });
    }
  }, [user, workflowOwnerId]);

  const startBatch = useCallback(async (selectedChannel: string) => {
    if (!sample.id_muestra || !images.length || !user?.id_usuario || startingBatchRef.current ||
        workflowOwnerId !== user.id_usuario || initialUserId.current !== user.id_usuario ||
        leerSesion()?.user.id_usuario !== user.id_usuario) return;
    const ownerId = user.id_usuario;
    startingBatchRef.current = true;
    setStartingBatch(true);
    try {
      await guardarImagenesSeleccionadas(ownerId, images);
      if (leerSesion()?.user.id_usuario !== ownerId) return;
      const fileIds = images.map((item) => item.id);
      const existing = estadoLote(sample.id_muestra, fileIds);
      let activeDatasetId = existing.datasetId;
      if (!activeDatasetId) {
        // El UUID queda persistido antes de llamar a Django. Un reintento de
        // la misma solicitud reutiliza su clave_lote y NO duplica DATASETM.
        const clave_lote = existing.claveLote || reservarCreacionLote(sample.id_muestra, fileIds);
        const created = await crearDatasetAnalisis({ id_muestra: sample.id_muestra, clave_lote });
        // La respuesta puede llegar después del logout o de cambiar de cuenta.
        // No mezclar el resultado del antiguo propietario con la sesión actual.
        if (leerSesion()?.user.id_usuario !== ownerId) return;
        if (!Number.isSafeInteger(created.id_dataset) || created.id_dataset <= 0 ||
            created.id_muestra !== sample.id_muestra) {
          throw new Error("El servidor no confirmó un dataset válido para esta muestra.");
        }
        activeDatasetId = created.id_dataset;
      }
      if (leerSesion()?.user.id_usuario !== ownerId) return;
      iniciarProgresoLote(sample.id_muestra, fileIds, activeDatasetId);
      const nextSample = { ...sample, id_dataset: activeDatasetId };
      setSample(nextSample);
      setChannel(selectedChannel);
      guardarFlujo(ownerId, nextSample, selectedChannel);
      setWorkflowError("");
      void navigate({ to: "/progreso" });
    } catch (reason) {
      if (leerSesion()?.user.id_usuario === ownerId) {
        setWorkflowError(reason instanceof ApiError ? reason.message
          : "No se pudo iniciar el lote. Puedes reintentar: se reutilizará su clave para no crear un dataset duplicado.");
      }
    } finally {
      startingBatchRef.current = false;
      setStartingBatch(false);
    }
  }, [images, navigate, sample, user, workflowOwnerId]);

  const startNewBatch = useCallback(() => {
    images.forEach((image) => URL.revokeObjectURL(image.preview));
    setImages([]);
    limpiarProgresoLote();
    const nextSample = { ...sample, id_dataset: undefined };
    setSample(nextSample);
    if (user?.id_usuario) {
      guardarFlujo(user.id_usuario, nextSample, channel);
      void eliminarImagenesSeleccionadas(user.id_usuario);
    }
    setWorkflowError("");
  }, [images, sample, user, channel]);

  const openGroup = useCallback((id: number) => {
    if (Number.isSafeInteger(id) && id > 0) {
      void navigate({ to: "/reporte", search: { dataset: String(id) } });
    }
  }, [navigate]);
  const openAnalysis = useCallback((id: number) => {
    if (Number.isSafeInteger(id) && id > 0) void navigate({ to: "/reporte", search: { ids: String(id) } });
  }, [navigate]);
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
      if (previous.startsWith("/reporte?dataset=")) {
        const requested = new URL(previous, window.location.origin).searchParams.get("dataset") || "";
        const id = Number(requested);
        if (/^\d+$/.test(requested) && Number.isSafeInteger(id) && id > 0) {
          void navigate({ to: "/reporte", search: { dataset: String(id) }, replace: true });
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
      <Navbar onOpenAuth={(mode) => void navigate({ to: mode === "login" ? "/login" : "/registro" })} />
      <main>
        <Hero onOpenAuth={(mode) => void navigate({ to: mode === "login" ? "/login" : "/registro" })} />
        <Manifesto />
        <Pipeline />
        <Authors />
      </main>
      <Footer onOpenAuth={(mode) => void navigate({ to: mode === "login" ? "/login" : "/registro" })} />
    </div>;
  }

  // No mostrar ni persistir la muestra del usuario anterior mientras se
  // hidrata el flujo del nuevo propietario (cambio de cuenta sin recargar).
  if (user && workflowOwnerId !== user.id_usuario) return cargandoVista;

  const isAdmin = user!.rol === "ADMINISTRADOR";
  const adminView = view === "usuarios" || view === "datasets-analisis-admin" || view === "reentrenar";
  if (adminView && !isAdmin) return <Navigate to="/panel" replace />;

  const needImages = view === "cargar" || view === "progreso";
  const missingSample = needImages && !sample.id_muestra;
  const missingFiles = view === "progreso" &&
    (!images.length || !sample.id_dataset ||
      !existeLoteIniciado(sample.id_muestra || 0, images.map((image) => image.id), sample.id_dataset));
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
        onNavigate={navigateTo} onStart={(selectedChannel) => void startBatch(selectedChannel)}
        starting={startingBatch} onNewBatch={startNewBatch} />}
      {view === "progreso" && <ProgresoPage sample={sample} images={images} channel={channel}
        onComplete={openGroup} onNavigate={navigateTo}
        onNewBatch={() => {
          startNewBatch();
          void navigate({ to: "/cargar-imagenes" });
        }} />}
      {view === "reporte" && <ReportePage datasetId={datasetId} analysisIds={analysisIds} admin={isAdmin} />}
      {view === "historial" && <HistorialPage onOpenAnalysis={openAnalysis} onOpenGroup={openGroup} />}
      {view === "datasets-analisis-admin" && <AdminDatasetsAnalisisPage onOpenAnalysis={openAnalysis} onOpenGroup={openGroup} />}
      {view === "usuarios" && <UsuariosPage />}
      {view === "reentrenar" && <ReentrenarPage />}
    </Suspense>}
  </AppShell>;
}

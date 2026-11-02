import { useCallback, useState } from "react";
import Navbar, { type ViewKey } from "../components/Navbar";
import Hero from "../sections/Hero";
import Manifesto from "../sections/Manifesto";
import Pipeline from "../sections/Pipeline";
import Specimens from "../sections/Specimens";
import Authors from "../sections/Authors";
import Footer from "../sections/Footer";
import LoginPage from "./LoginPage";
import AppShell, { type AppView } from "../components/AppShell";
import PanelPage from "./PanelPage";
import NuevaMuestraPage from "./NuevaMuestraPage";
import { EMPTY_SAMPLE, type SampleData } from "../lib/workflow";
import CargarImagenesPage, { type UploadedImage } from "./CargarImagenesPage";
import ProgresoPage from "./ProgresoPage";
import ReportePage from "./ReportePage";
import HistorialPage from "./HistorialPage";
import UsuariosPage from "./UsuariosPage";
import DatasetPage from "./DatasetPage";
import ReentrenarPage from "./ReentrenarPage";
import { useReveal } from "../hooks/useReveal";
import { useAuth } from "../auth/context";
import { leerSesion } from "../lib/api";

type View = "home" | "login" | AppView;

export default function Home() {
  const { user, loading, logout } = useAuth();
  const [view, setView] = useState<View>(() => (leerSesion() ? "panel" : "home"));
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [sample, setSample] = useState<SampleData>(EMPTY_SAMPLE);
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [channel, setChannel] = useState("BLANCO");
  const [analysisIds, setAnalysisIds] = useState<number[]>([]);

  useReveal(view);

  const navigate = useCallback((next: View) => {
    if (!user && next !== "home" && next !== "login") {
      setAuthMode("login");
      setView("login");
      return;
    }
    if (next === "reporte" && analysisIds.length === 0) {
      setView("historial");
      return;
    }
    if (next === "nueva" && view !== "cargar" && view !== "nueva") {
      images.forEach((image) => URL.revokeObjectURL(image.preview));
      setImages([]);
      setSample(EMPTY_SAMPLE);
    }
    setView(next);
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [analysisIds.length, images, user, view]);

  const openAuth = useCallback((mode: "login" | "register") => {
    setAuthMode(mode);
    setView("login");
  }, []);

  const openAnalysis = useCallback((id: number) => {
    setAnalysisIds([id]);
    setView("reporte");
  }, []);

  const completeBatch = useCallback((ids: number[]) => {
    setAnalysisIds(ids);
    setView("reporte");
  }, []);

  const signOut = useCallback(() => {
    void logout().finally(() => setView("home"));
  }, [logout]);

  if (loading) {
    return <main className="grid min-h-[100dvh] place-items-center"><p role="status" className="font-mono-sci text-[11px] uppercase tracking-[0.2em] text-[var(--petrol)]">Validando sesión…</p></main>;
  }

  if (view === "login" || (!user && view !== "home")) {
    return <LoginPage initialMode={authMode} onSuccess={() => setView("panel")} onBack={() => setView("home")} />;
  }

  if (view !== "home" && user) {
    const isAdmin = user.rol === "ADMINISTRADOR";
    const adminView = view === "usuarios" || view === "dataset" || view === "reentrenar";
    if (adminView && !isAdmin) return null;
    return (
      <AppShell view={view} user={user} onNavigate={navigate} onLogout={signOut}>
        {view === "panel" && <PanelPage onNavigate={navigate} onOpenAnalysis={openAnalysis} />}
        {view === "nueva" && <NuevaMuestraPage sample={sample} onChange={setSample} onNavigate={navigate} />}
        {view === "cargar" && <CargarImagenesPage sample={sample} images={images} onImagesChange={setImages} onNavigate={navigate} onStart={(selectedChannel) => { setChannel(selectedChannel); setView("progreso"); }} />}
        {view === "progreso" && <ProgresoPage sample={sample} images={images} channel={channel} onComplete={completeBatch} onNavigate={navigate} />}
        {view === "reporte" && <ReportePage analysisIds={analysisIds} />}
        {view === "historial" && <HistorialPage onNavigate={navigate} onOpenAnalysis={openAnalysis} />}
        {view === "usuarios" && <UsuariosPage />}
        {view === "dataset" && <DatasetPage />}
        {view === "reentrenar" && <ReentrenarPage />}
      </AppShell>
    );
  }

  return (
    <div className="min-h-[100dvh]">
      <Navbar view="home" onNavigate={(next: ViewKey) => navigate(next)} onOpenAuth={openAuth} />
      <main>
        <Hero onExplore={() => document.getElementById("metodo")?.scrollIntoView({ behavior: "smooth" })} />
        <Manifesto />
        <Pipeline />
        <Specimens />
        <Authors />
      </main>
      <Footer onNavigate={(next: ViewKey) => navigate(next)} onOpenAuth={openAuth} />
    </div>
  );
}

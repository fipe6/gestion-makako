import { lazy, Suspense, useState } from "react";
import { Route, Switch, useLocation } from "wouter";
import { AnimatePresence } from "framer-motion";
import { useStore } from "@/lib/store";
import BottomNav from "@/components/BottomNav";
import ToastContainer from "@/components/ToastContainer";
import LoadingScreen from "@/components/LoadingScreen";
import ConfirmDialogContainer from "@/components/ConfirmDialogContainer";
import SaleModal from "@/components/SaleModal";
import { incrementSession } from "@/lib/usageTracker";
import { initMakeWebhook } from "@/lib/makeWebhook";

incrementSession();
initMakeWebhook(); // Pre-seed Make.com webhook URL on boot

// ── Lazy-loaded pages (each gets its own JS chunk) ────────────
const ResumenDiario  = lazy(() => import("@/pages/ResumenDiario"));
const Dashboard      = lazy(() => import("@/pages/Dashboard"));
const Products       = lazy(() => import("@/pages/Products"));
const Movements      = lazy(() => import("@/pages/Movements"));
const Transit        = lazy(() => import("@/pages/Transit"));
const Sales          = lazy(() => import("@/pages/Sales"));
const Goals          = lazy(() => import("@/pages/Goals"));
const KPIs           = lazy(() => import("@/pages/KPIs"));
const Insights       = lazy(() => import("@/pages/Insights"));
const Automations    = lazy(() => import("@/pages/Automations"));
const Tasks          = lazy(() => import("@/pages/Tasks"));
const CalendarSync   = lazy(() => import("@/pages/CalendarSync"));
const WhatsAppNotifs = lazy(() => import("@/pages/WhatsAppNotifs"));
const Integrations   = lazy(() => import("@/pages/Integrations"));
const Playbook       = lazy(() => import("@/pages/Playbook"));
const Timeline       = lazy(() => import("@/pages/Timeline"));
const Asistente      = lazy(() => import("@/pages/Asistente"));
const Financiero     = lazy(() => import("@/pages/Financiero"));
const Clientes       = lazy(() => import("@/pages/Clientes"));
const CEO            = lazy(() => import("@/pages/CEO"));
const Onboarding     = lazy(() => import("@/pages/Onboarding"));
const Reportes       = lazy(() => import("@/pages/Reportes"));
const Feedback       = lazy(() => import("@/pages/Feedback"));
const Roadmap        = lazy(() => import("@/pages/Roadmap"));
const MakeConfig     = lazy(() => import("@/pages/MakeConfig"));
const API            = lazy(() => import("@/pages/API"));

// Pure CSS page transition — no framer-motion overhead on navigation
function Page({ component: C }: { component: React.ComponentType }) {
  return <div className="page-transition"><C /></div>;
}

// Minimal inline spinner for Suspense fallback
function PageFallback() {
  return (
    <div className="flex items-center justify-center" style={{ height: "60vh" }}>
      <div className="w-7 h-7 rounded-full border-2 border-primary/20 border-t-primary animate-spin" />
    </div>
  );
}

export default function App() {
  const { products, loading } = useStore();
  const [location] = useLocation();
  const [showSaleModal, setShowSaleModal] = useState(false);
  const [onboardingDone, setOnboardingDone] = useState(
    () => localStorage.getItem("makako-onboarding-v1") === "done"
  );

  function handleOnboardingComplete() {
    localStorage.setItem("makako-onboarding-v1", "done");
    setOnboardingDone(true);
  }

  const showOnboarding = !onboardingDone && !loading && products.length === 0;

  return (
    <>
      <ToastContainer />
      <ConfirmDialogContainer />

      <AnimatePresence mode="wait">
        {loading && <LoadingScreen key="loading" />}
      </AnimatePresence>

      {showOnboarding ? (
        <Suspense fallback={<PageFallback />}>
          <Onboarding onComplete={handleOnboardingComplete} />
        </Suspense>
      ) : (
        <div className="flex flex-col min-h-dvh bg-background text-foreground">
          <main className="flex-1 pb-20 overflow-x-hidden">
            <Suspense fallback={<PageFallback />}>
              <Switch>
                <Route path="/">
                  {() => <Page component={ResumenDiario} />}
                </Route>
                <Route path="/dashboard">
                  {() => <Page component={Dashboard} />}
                </Route>
                <Route path="/products">
                  {() => <Page component={Products} />}
                </Route>
                <Route path="/movements">
                  {() => <Page component={Movements} />}
                </Route>
                <Route path="/transit">
                  {() => <Page component={Transit} />}
                </Route>
                <Route path="/sales">
                  {() => <Page component={Sales} />}
                </Route>
                <Route path="/goals">
                  {() => <Page component={Goals} />}
                </Route>
                <Route path="/kpis">
                  {() => <Page component={KPIs} />}
                </Route>
                <Route path="/insights">
                  {() => <Page component={Insights} />}
                </Route>
                <Route path="/centro">
                  {() => <Page component={Automations} />}
                </Route>
                <Route path="/tasks">
                  {() => <Page component={Tasks} />}
                </Route>
                <Route path="/calendar-sync">
                  {() => <Page component={CalendarSync} />}
                </Route>
                <Route path="/wa-notifs">
                  {() => <Page component={WhatsAppNotifs} />}
                </Route>
                <Route path="/integrations">
                  {() => <Page component={Integrations} />}
                </Route>
                <Route path="/playbook">
                  {() => <Page component={Playbook} />}
                </Route>
                <Route path="/timeline">
                  {() => <Page component={Timeline} />}
                </Route>
                <Route path="/asistente">
                  {() => <Page component={Asistente} />}
                </Route>
                <Route path="/resumen">
                  {() => <Page component={ResumenDiario} />}
                </Route>
                <Route path="/financiero">
                  {() => <Page component={Financiero} />}
                </Route>
                <Route path="/clientes">
                  {() => <Page component={Clientes} />}
                </Route>
                <Route path="/ceo">
                  {() => <Page component={CEO} />}
                </Route>
                <Route path="/onboarding">
                  {() => <Onboarding onComplete={handleOnboardingComplete} />}
                </Route>
                <Route path="/reportes">
                  {() => <Page component={Reportes} />}
                </Route>
                <Route path="/feedback">
                  {() => <Page component={Feedback} />}
                </Route>
                <Route path="/roadmap">
                  {() => <Page component={Roadmap} />}
                </Route>
                <Route path="/make-config">
                  {() => <Page component={MakeConfig} />}
                </Route>
                <Route path="/api">
                  {() => <Page component={API} />}
                </Route>
              </Switch>
            </Suspense>
          </main>

          {/* FAB — registro rápido de venta (oculto en /products) */}
          {!location.startsWith("/products") && (
            <button
              onClick={() => setShowSaleModal(true)}
              className="fixed bottom-[76px] right-4 z-40 rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/25 flex items-center justify-center text-2xl font-light transition-all active:scale-90 hover:bg-primary/90"
              style={{ width: 52, height: 52 }}
              aria-label="Registrar venta"
            >
              +
            </button>
          )}

          <BottomNav />

          <AnimatePresence>
            {showSaleModal && <SaleModal onClose={() => setShowSaleModal(false)} />}
          </AnimatePresence>
        </div>
      )}
    </>
  );
}

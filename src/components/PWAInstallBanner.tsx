import { useState, useEffect } from "react";
import { Download, X, Share, Plus } from "lucide-react";

type Platform = "android" | "ios" | null;

function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  const isIOS = /iphone|ipad|ipod/i.test(ua);
  const isAndroid = /android/i.test(ua);
  const isStandalone =
    ("standalone" in navigator && (navigator as unknown as { standalone: boolean }).standalone) ||
    window.matchMedia("(display-mode: standalone)").matches;
  if (isStandalone) return null;
  if (isIOS) return "ios";
  if (isAndroid) return "android";
  return null;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISSED_KEY = "makako-pwa-banner-dismissed";

export default function PWAInstallBanner() {
  const [platform, setPlatform] = useState<Platform>(null);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [dismissed, setDismissed] = useState(() => !!localStorage.getItem(DISMISSED_KEY));

  useEffect(() => {
    if (dismissed) return;
    const p = detectPlatform();
    setPlatform(p);

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, [dismissed]);

  function dismiss() {
    localStorage.setItem(DISMISSED_KEY, "1");
    setDismissed(true);
    setShowIOSGuide(false);
  }

  async function handleInstall() {
    if (platform === "ios") {
      setShowIOSGuide(true);
      return;
    }
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") dismiss();
      setDeferredPrompt(null);
    }
  }

  if (dismissed) return null;
  if (platform === "android" && !deferredPrompt) return null;
  if (!platform) return null;

  return (
    <>
      <div className="mx-4 mb-3 rounded-2xl bg-primary/10 border border-primary/25 px-4 py-3 flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-primary/20 flex items-center justify-center flex-shrink-0">
          <Download size={17} className="text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-foreground leading-tight">Instalar Makako OS</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {platform === "ios" ? "Añadir a pantalla de inicio" : "Acceso rápido desde tu celular"}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={handleInstall}
            className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold transition-all active:scale-95"
          >
            Instalar
          </button>
          <button onClick={dismiss} className="p-1 text-muted-foreground hover:text-foreground transition-colors">
            <X size={15} />
          </button>
        </div>
      </div>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-[400] flex items-end justify-center bg-black/70 backdrop-blur-sm"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-md bg-card rounded-t-3xl px-6 pt-6 pb-10 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Instalar en iPhone</h3>
              <button onClick={() => setShowIOSGuide(false)} className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4">
              <Step num={1} icon={<Share size={18} className="text-blue-400" />} text='Tocá el botón "Compartir" en la barra inferior de Safari' />
              <Step num={2} icon={<Plus size={18} className="text-blue-400" />} text='"Añadir a pantalla de inicio"' />
              <Step num={3} icon={<Download size={18} className="text-primary" />} text='Tocá "Añadir" — aparecerá el ícono de Makako OS en tu pantalla' />
            </div>

            <div className="bg-secondary rounded-2xl px-4 py-3">
              <p className="text-xs text-muted-foreground text-center">
                Solo funciona desde <span className="text-foreground font-medium">Safari</span>. Si estás en Chrome, abrí la misma URL en Safari primero.
              </p>
            </div>

            <button
              onClick={dismiss}
              className="w-full py-3 rounded-xl bg-secondary border border-border text-sm font-medium text-muted-foreground"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function Step({ num, icon, text }: { num: number; icon: React.ReactNode; text: string }) {
  return (
    <div className="flex items-start gap-3">
      <div className="w-6 h-6 rounded-full bg-primary/20 text-primary text-xs font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
        {num}
      </div>
      <div className="flex items-start gap-2 pt-0.5">
        {icon}
        <p className="text-sm text-foreground">{text}</p>
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import { Download, RefreshCw, Wifi, WifiOff, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export default function PwaStatus() {
  const { user } = useAuth();
  const [online, setOnline] = useState(() => navigator.onLine);
  const [serviceWorkerReady, setServiceWorkerReady] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(() => localStorage.getItem("daily-planner-install-dismissed") === "1");

  useEffect(() => {
    const updateOnline = () => setOnline(navigator.onLine);
    const captureInstall = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    };
    const installed = () => setInstallEvent(null);
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    window.addEventListener("beforeinstallprompt", captureInstall);
    window.addEventListener("appinstalled", installed);
    if ("serviceWorker" in navigator) navigator.serviceWorker.ready.then((registration) => {
      setServiceWorkerReady(true);
      setUpdateAvailable(Boolean(registration.waiting));
      registration.addEventListener("updatefound", () => {
        const worker = registration.installing;
        worker?.addEventListener("statechange", () => {
          if (worker.state === "installed" && navigator.serviceWorker.controller) setUpdateAvailable(true);
        });
      });
    }).catch(() => undefined);
    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
      window.removeEventListener("beforeinstallprompt", captureInstall);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);

  const install = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    await installEvent.userChoice;
    setInstallEvent(null);
  };

  const dismiss = () => {
    setDismissed(true);
    localStorage.setItem("daily-planner-install-dismissed", "1");
  };

  const applyUpdate = async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    registration?.waiting?.postMessage({ type: "SKIP_WAITING" });
    window.location.reload();
  };

  return <div data-testid="pwa-status-stack" className="space-y-3"><div data-testid="pwa-status-banner" aria-live="polite" className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card/70 px-3 py-2 text-xs text-muted-foreground"><span className={`size-2 rounded-full ${online ? "bg-emerald-500" : "bg-amber-500"}`} />{online ? <Wifi className="size-3.5 text-emerald-600" /> : <WifiOff className="size-3.5 text-amber-600" />}<span data-testid="pwa-connectivity-status">{online ? "Online" : "Offline"} · {user ? "synced to your account" : "your notes stay on this device"}</span><span className="ml-auto" data-testid="pwa-worker-status">{updateAvailable ? "Update available" : serviceWorkerReady ? "Offline ready" : "Preparing offline mode"}</span>{updateAvailable && <button data-testid="pwa-update-button" onClick={applyUpdate} className="text-action-button"><RefreshCw className="size-3" /> Update now</button>}</div>{installEvent && !dismissed && <div data-testid="pwa-install-card" className="relative rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4"><button data-testid="pwa-install-dismiss-button" aria-label="Dismiss install prompt" onClick={dismiss} className="absolute right-2 top-2 rounded-lg p-1.5 text-muted-foreground hover:bg-amber-500/15"><X className="size-3.5" /></button><p data-testid="pwa-install-title" className="font-heading font-semibold">Take Dayloop with you</p><p data-testid="pwa-install-description" className="mt-1 pr-5 text-xs leading-5 text-muted-foreground">Install the app for a focused window and instant offline access.</p><Button data-testid="pwa-install-button" size="sm" onClick={install} className="mt-3"><Download className="size-3.5" /> Install app</Button></div>}{serviceWorkerReady && !online && <div data-testid="pwa-offline-detail" className="flex items-center gap-2 text-[11px] text-muted-foreground"><RefreshCw className="size-3" /> Offline shell ready · {user ? "changes will sync when you are back online" : "changes will remain local"}</div>}</div>;
}

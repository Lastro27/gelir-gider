"use client";

import * as React from "react";
import { Download, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const emptySubscribe = () => () => {};

export function InstallPwaBanner() {
  const [deferredPrompt, setDeferredPrompt] =
    React.useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = React.useState(false);

  const clientEnv = React.useSyncExternalStore(
    emptySubscribe,
    () => {
      const isDismissed =
        localStorage.getItem("kasa:pwa-banner-dismissed") === "1";
      const isStandalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as unknown as { standalone?: boolean }).standalone === true;
      const isIos = /iphone|ipad|ipod/.test(navigator.userAgent.toLowerCase());
      return JSON.stringify({ isDismissed, isStandalone, isIos });
    },
    () => JSON.stringify({ isDismissed: true, isStandalone: true, isIos: false }),
  );

  const parsedEnv = JSON.parse(clientEnv) as {
    isDismissed: boolean;
    isStandalone: boolean;
    isIos: boolean;
  };

  React.useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () =>
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

  if (
    dismissed ||
    parsedEnv.isDismissed ||
    parsedEnv.isStandalone ||
    (!deferredPrompt && !parsedEnv.isIos)
  ) {
    return null;
  }

  function handleDismiss() {
    setDismissed(true);
    localStorage.setItem("kasa:pwa-banner-dismissed", "1");
  }

  async function handleInstall() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setDeferredPrompt(null);
    }
  }

  return (
    <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-blue-500/20 bg-blue-500/5 px-4 py-3 text-sm">
      <div className="flex items-center gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)] text-white">
          <Download className="size-4" />
        </div>
        <div>
          <p className="font-medium">Ana Ekrana Ekle</p>
          <p className="text-xs text-[var(--muted-foreground)]">
            {deferredPrompt
              ? "Kasa Finans'ı telefonunuza uygulama olarak kurarak tek dokunuşla erişin."
              : "iOS Safari'de Paylaş simgesine dokunup 'Ana Ekrana Ekle'yi seçin."}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-1.5">
        {deferredPrompt && (
          <Button type="button" size="sm" onClick={handleInstall}>
            Kur
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Kurulum önerisini kapat"
          onClick={handleDismiss}
        >
          <X className="size-4" />
        </Button>
      </div>
    </div>
  );
}

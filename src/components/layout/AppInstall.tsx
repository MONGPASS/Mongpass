'use client';

import Image from "next/image";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Download, X } from "lucide-react";

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const dismissedKey = "mongpass:install-banner-dismissed";
const InstallContext = createContext<{ install: () => void; busy: boolean } | null>(null);

function instructions() {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) {
    return [
      "MongPass-ийг Safari дээр нээгээрэй.",
      "Хуваалцах (Share) товчийг дараад «Нүүр дэлгэцэд нэмэх» (Add to Home Screen) сонгоно.",
      "«Нэмэх» (Add) дээр дарна.",
    ];
  }
  if (/Android/i.test(ua)) {
    return [
      "MongPass-ийг Chrome дээр нээгээрэй.",
      "⋮ цэснээс «Апп суулгах» (Install app) эсвэл «Нүүр дэлгэцэд нэмэх» (Add to Home screen) сонгоно.",
      "Суулгах эсвэл нэмэх сонголтоо баталгаажуулна.",
    ];
  }
  if (/Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome\/|Chromium\/|Edg\//.test(ua)) {
    return ["Safari-ийн File цэсийг нээнэ.", "Add to Dock… сонгоод Add дээр дарна. Энэ сонголт macOS Sonoma болон түүнээс хойших хувилбарт бий."];
  }
  return [
    "MongPass-ийг Chrome эсвэл Microsoft Edge дээр нээгээрэй.",
    "Хаягийн мөрөн дэх суулгах дүрсийг дарна. Мөн хөтчийн цэснээс Install MongPass эсвэл Install page as app сонгож болно.",
    "Install дээр дарж баталгаажуулна.",
  ];
}

export function AppInstall({ children }: { children: ReactNode }) {
  const path = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const promptEvent = useRef<InstallPrompt | null>(null);
  const [available, setAvailable] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [steps, setSteps] = useState<string[]>([]);
  const [canPrompt, setCanPrompt] = useState(false);
  const [embedded, setEmbedded] = useState(false);

  useEffect(() => {
    const mode = window.matchMedia("(display-mode: standalone)");
    const syncMode = () => {
      const standalone = mode.matches || (navigator as Navigator & { standalone?: boolean }).standalone;
      setAvailable(!standalone);
      if (standalone) dialog.current?.close();
    };
    function onPrompt(event: Event) {
      event.preventDefault();
      promptEvent.current = event as InstallPrompt;
      setCanPrompt(true);
    }
    function installed() {
      promptEvent.current = null;
      setCanPrompt(false);
      setAvailable(false);
      dialog.current?.close();
      try { sessionStorage.setItem(dismissedKey, "1"); } catch { /* Storage is optional. */ }
    }

    try { setDismissed(sessionStorage.getItem(dismissedKey) === "1"); } catch { /* Private browsing. */ }
    setEmbedded(window.self !== window.top);
    syncMode();
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", installed);
    mode.addEventListener("change", syncMode);
    if ("serviceWorker" in navigator && window.isSecureContext) {
      navigator.serviceWorker.register("/sw.js").catch(() => { /* Manual installation stays available. */ });
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", installed);
      mode.removeEventListener("change", syncMode);
    };
  }, []);

  function dismiss() {
    setDismissed(true);
    try { sessionStorage.setItem(dismissedKey, "1"); } catch { /* Keep the in-memory choice. */ }
  }

  function showGuide() {
    setSteps(instructions());
    if (!dialog.current?.open) dialog.current?.showModal();
  }

  async function install() {
    if (busy) return;
    const event = promptEvent.current;
    if (!event) return showGuide();
    promptEvent.current = null;
    setCanPrompt(false);
    dialog.current?.close();
    setBusy(true);
    try {
      await event.prompt();
      if ((await event.userChoice).outcome === "accepted") setAvailable(false);
    } catch {
      showGuide();
    } finally {
      setBusy(false);
    }
  }

  // Keep checkout forms, private workspaces and conversations at their normal height.
  const browsePage = path === "/" || /^\/(category|news|community|search)(\/|$)/.test(path);
  const showBanner = available && !dismissed && browsePage && !/\/(order|checkout|book|new)$/.test(path);

  return (
    <InstallContext.Provider value={available ? { install, busy } : null}>
      {showBanner && (
        <aside aria-label="MongPass апп суулгах" className="flex min-h-14 items-center gap-2 bg-[#171717] py-1.5 pl-1 pr-3 text-white">
          <button type="button" aria-label="Баннер хаах" onClick={dismiss}
            className="flex h-11 w-8 shrink-0 items-center justify-center rounded text-neutral-400 hover:text-white">
            <X size={16} aria-hidden="true" />
          </button>
          <Image src="/icons/mongpass-192.png" width={36} height={36} alt="" unoptimized className="shrink-0 rounded-[9px]" />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] leading-4 text-neutral-300">Нүүр дэлгэцэнд нэмбэл</p>
            <p className="text-[13px] font-bold leading-4">Апп шиг нээгдэнэ</p>
          </div>
          <button type="button" onClick={install} disabled={busy}
            className="min-h-9 shrink-0 rounded-full bg-white px-4 text-xs font-bold text-neutral-950 hover:bg-neutral-100 disabled:opacity-60">
            Апп суулгах
          </button>
        </aside>
      )}
      {children}
      <dialog ref={dialog} aria-labelledby="install-title"
        className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-sm overflow-auto rounded-2xl bg-white p-5 text-foreground shadow-xl backdrop:bg-black/55">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Image src="/icons/mongpass-192.png" width={36} height={36} alt="" unoptimized className="rounded-[9px]" />
            <h2 id="install-title" className="text-base font-bold">MongPass суулгах</h2>
          </div>
          <button type="button" aria-label="Хаах" onClick={() => dialog.current?.close()}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-neutral-100"><X size={18} /></button>
        </div>
        <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-6 text-neutral-700 marker:font-bold">
          {steps.map(step => <li key={step}>{step}</li>)}
        </ol>
        {embedded && <a href="/" target="_blank" rel="noopener noreferrer" className="mt-4 inline-block text-sm font-bold text-blue-700 underline">Тусдаа цонхонд нээх</a>}
        {canPrompt && <button type="button" onClick={install} className="mt-4 block w-full rounded-xl bg-neutral-900 py-3 text-sm font-bold text-white">Апп суулгах</button>}
      </dialog>
    </InstallContext.Provider>
  );
}

export function InstallMenuButton({ onClose }: { onClose: () => void }) {
  const action = useContext(InstallContext);
  if (!action) return null;
  return (
    <button type="button" disabled={action.busy} onClick={() => { onClose(); action.install(); }}
      className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-gray-700 hover:bg-gray-50">
      <Download size={18} aria-hidden="true" /> Апп суулгах
    </button>
  );
}

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Monitor,
  MoreVertical,
  Share,
  Smartphone,
  X,
} from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

let globalDeferredPrompt: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<() => void>();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    globalDeferredPrompt = e as BeforeInstallPromptEvent;
    promptListeners.forEach((fn) => fn());
  });
}

function detectPlatform(): 'ios' | 'android' | 'desktop' {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  if (/iPad|iPhone|iPod/i.test(ua)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

function checkStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

interface InstallAppButtonProps {
  compact?: boolean;
  fullWidth?: boolean;
}

export const InstallAppButton: React.FC<InstallAppButtonProps> = ({
  compact = false,
  fullWidth = false,
}) => {
  const [canPrompt, setCanPrompt] = useState<boolean>(!!globalDeferredPrompt);
  const [isInstalled, setIsInstalled] = useState<boolean>(checkStandalone);
  const [showGuide, setShowGuide] = useState(false);
  const [justInstalled, setJustInstalled] = useState(false);
  const platform = detectPlatform();

  useEffect(() => {
    const sync = () => setCanPrompt(!!globalDeferredPrompt);
    promptListeners.add(sync);

    const onInstalled = () => {
      globalDeferredPrompt = null;
      setCanPrompt(false);
      setIsInstalled(true);
      setJustInstalled(true);
    };
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      promptListeners.delete(sync);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  // Hide install button once opened inside the installed standalone app
  if (isInstalled && !justInstalled) return null;

  const handleInstallClick = async () => {
    if (globalDeferredPrompt) {
      try {
        await globalDeferredPrompt.prompt();
        const choice = await globalDeferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          globalDeferredPrompt = null;
          setCanPrompt(false);
          setJustInstalled(true);
          return;
        }
      } catch {
        // Fall back to step-by-step instructions modal
      }
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleInstallClick}
        title="Install GAZI WELLNESS App on Mobile or Desktop"
        className={
          fullWidth
            ? 'w-full py-2.5 px-4 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-200 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition'
            : compact
            ? 'px-2.5 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 font-bold text-[11px] flex items-center gap-1 cursor-pointer transition'
            : 'px-3 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition'
        }
      >
        {justInstalled ? (
          <>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>Installed</span>
          </>
        ) : (
          <>
            <Download className="w-3.5 h-3.5 text-sky-300" />
            <span>{compact ? 'Install' : 'Install App'}</span>
          </>
        )}
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-white/15 p-5 shadow-2xl space-y-4 text-xs text-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <img
                  src="./icon-192.png"
                  alt="Gazi Wellness"
                  className="w-10 h-10 rounded-xl border border-emerald-400/40 object-cover"
                />
                <div>
                  <h3 className="text-sm font-extrabold text-white">
                    Install GAZI WELLNESS App
                  </h3>
                  <p className="text-[11px] text-emerald-300 font-semibold">
                    Mobile & Desktop Home Screen App (No Play Store needed)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {canPrompt && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" /> 1-Tap Install Now
              </button>
            )}

            {/* Android Chrome */}
            <div
              className={`p-3.5 rounded-xl border space-y-1.5 ${
                platform === 'android'
                  ? 'bg-emerald-500/10 border-emerald-400/40'
                  : 'bg-white/5 border-white/10'
              }`}
            >
              <div className="font-extrabold text-white flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-emerald-400" />
                Android Mobile (Google Chrome)
                {platform === 'android' && (
                  <span className="ml-auto px-2 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-[10px]">
                    Your Device
                  </span>
                )}
              </div>
              <ol className="list-decimal pl-4 space-y-1 text-slate-300">
                <li>
                  Website ko <strong>Google Chrome</strong> mein kholein.
                </li>
                <li>
                  Upar right corner mein{' '}
                  <strong className="inline-flex items-center gap-0.5 text-white">
                    <MoreVertical className="w-3 h-3" /> 3-Dots Menu
                  </strong>{' '}
                  par tap karein.
                </li>
                <li>
                  <strong>&quot;Add to Home screen&quot;</strong> ya{' '}
                  <strong>&quot;Install app&quot;</strong> par tap karein aur{' '}
                  <strong>Install</strong> dabayein.
                </li>
              </ol>
            </div>

            {/* iPhone / iPad Safari */}
            <div
              className={`p-3.5 rounded-xl border space-y-1.5 ${
                platform === 'ios'
                  ? 'bg-sky-500/10 border-sky-400/40'
                  : 'bg-white/5 border-white/10'
              }`}
            >
              <div className="font-extrabold text-white flex items-center gap-1.5">
                <Share className="w-4 h-4 text-sky-400" />
                iPhone / iPad (Safari Browser)
                {platform === 'ios' && (
                  <span className="ml-auto px-2 py-0.5 rounded-full bg-sky-400 text-slate-950 text-[10px]">
                    Your Device
                  </span>
                )}
              </div>
              <ol className="list-decimal pl-4 space-y-1 text-slate-300">
                <li>
                  Link ko <strong>Safari</strong> browser mein kholein.
                </li>
                <li>
                  Neeche bar mein <strong>Share icon (⬆️)</strong> par tap karein.
                </li>
                <li>
                  Scroll karke <strong>&quot;Add to Home Screen&quot;</strong> chunein aur{' '}
                  <strong>Add</strong> dabayein.
                </li>
              </ol>
            </div>

            {/* Desktop Chrome / Edge */}
            <div
              className={`p-3.5 rounded-xl border space-y-1.5 ${
                platform === 'desktop'
                  ? 'bg-amber-500/10 border-amber-400/40'
                  : 'bg-white/5 border-white/10'
              }`}
            >
              <div className="font-extrabold text-white flex items-center gap-1.5">
                <Monitor className="w-4 h-4 text-amber-400" />
                Windows / Mac Laptop (Chrome ya Edge)
                {platform === 'desktop' && (
                  <span className="ml-auto px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px]">
                    Your Device
                  </span>
                )}
              </div>
              <ol className="list-decimal pl-4 space-y-1 text-slate-300">
                <li>
                  Address bar ke right side mein <strong>Install icon (⊕ / 🖥️)</strong> par click karein.
                </li>
                <li>
                  Ya upar right <strong>⋮ Menu → Cast, save, and share → Install Gazi Wellness</strong> par click karein.
                </li>
              </ol>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};

import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'banner' | 'button';
  onDismiss?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'button',
  onDismiss,
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  // On desktop when neither installable nor mobile, keep UI uncluttered unless explicitly in button (settings) slot
  if (variant === 'banner' && !isInstallable && !isIOS && !isAndroid) {
    return null;
  }

  return (
    <>
      {variant === 'banner' ? (
        <div className="shrink-0 flex items-center justify-between gap-2 px-3 sm:px-6 py-1.5 bg-[#181B21] border-b border-white/8 text-xs">
          <span className="text-[#D1D5DB] truncate">
            Install DualCam on your home screen for fullscreen recording
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleClick}
              className="min-h-[30px] px-3 rounded-md bg-[#F4F5F7] hover:bg-white text-[#0E0F11] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Install</span>
            </button>
            {onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Dismiss install bar"
                className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-md text-[#9499A3] hover:text-white transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="w-full min-h-[42px] px-4 rounded-lg bg-[#1F2329] hover:bg-[#292E36] border border-white/12 text-white text-xs font-medium flex items-center justify-center gap-2 transition-colors"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>{isInstallable ? 'Install DualCam App' : 'Add to Home Screen'}</span>
        </button>
      )}

      {/* Guided instructions modal for iOS Safari or browsers without native prompt event */}
      {showGuide && (
        <div
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl bg-[#16181D] border border-white/12 p-5 pb-safe shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-white">
                  Install DualCam
                </h3>
                <p className="text-xs text-[#9499A3] mt-0.5">
                  Run fullscreen from your phone home screen
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[#9499A3] hover:text-white hover:bg-white/6"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-3 text-sm text-[#E5E7EB]">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs text-[#9499A3] pt-0.5">1.</span>
                  <span>
                    Open this page in <strong className="text-white">Safari</strong> and tap the{' '}
                    <Share className="inline w-4 h-4 -mt-0.5 mx-0.5 text-white" />{' '}
                    <strong className="text-white">Share</strong> button.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs text-[#9499A3] pt-0.5">2.</span>
                  <span>
                    Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs text-[#9499A3] pt-0.5">3.</span>
                  <span>
                    Tap <strong className="text-white">Add</strong> to place DualCam on your phone.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-3 text-sm text-[#E5E7EB]">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs text-[#9499A3] pt-0.5">1.</span>
                  <span>
                    Open this page in <strong className="text-white">Chrome</strong> or{' '}
                    <strong className="text-white">Edge</strong> (outside an in-app preview).
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs text-[#9499A3] pt-0.5">2.</span>
                  <span>
                    Tap the browser menu (<strong className="text-white">⋮</strong>) and choose{' '}
                    <strong className="text-white">Install app</strong> or{' '}
                    <strong className="text-white">Add to Home screen</strong>.
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[44px] rounded-lg bg-[#F4F5F7] hover:bg-white text-[#0E0F11] text-sm font-semibold transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};

import React, { useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { computePipRect } from '../lib/canvasRenderer';
import { formatTimecode } from '../lib/recorder';
import type { DualCamHardwareMode } from '../hooks/useCameraDevices';
import type {
  CameraRole,
  GridOverlay,
  LayoutMode,
  PipPosition,
} from '../types';

interface ViewfinderProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  canvasWidth: number;
  canvasHeight: number;
  layout: LayoutMode;
  pip: PipPosition;
  onPipChange: (next: PipPosition) => void;
  mainRole: CameraRole;
  gridOverlay: GridOverlay;
  isRecording: boolean;
  isPaused: boolean;
  elapsedSec: number;
  activeTransitionLabel: string | null;
  snapshotFlash: boolean;
  statusNote: string | null;
  onDismissNote: () => void;
  activeFilterLabel: string;
  hardwareMode: DualCamHardwareMode;
  dualSyncActive: boolean;
  onToggleDualSync: () => void;
  onDoubleTapSwap: () => void;
  onSnapFlip: () => void;
}

export const Viewfinder: React.FC<ViewfinderProps> = ({
  canvasRef,
  canvasWidth,
  canvasHeight,
  layout,
  pip,
  onPipChange,
  mainRole,
  gridOverlay,
  isRecording,
  isPaused,
  elapsedSec,
  activeTransitionLabel,
  snapshotFlash,
  statusNote,
  onDismissNote,
  activeFilterLabel,
  hardwareMode,
  dualSyncActive,
  onToggleDualSync,
  onDoubleTapSwap,
  onSnapFlip,
}) => {
  const dragStateRef = useRef<{
    pointerId: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const lastTapRef = useRef(0);
  const [isDraggingPip, setIsDraggingPip] = useState(false);
  const [isHoveringPip, setIsHoveringPip] = useState(false);

  const canDragPip =
    layout === 'pip-rect' || layout === 'pip-circle' || layout === 'card-stack';

  const getNormalizedPoint = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: (clientX - rect.left) / rect.width,
      y: (clientY - rect.top) / rect.height,
      cx: ((clientX - rect.left) / rect.width) * canvasWidth,
      cy: ((clientY - rect.top) / rect.height) * canvasHeight,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getNormalizedPoint(e.clientX, e.clientY);
    if (!pt) return;

    if (canDragPip) {
      const pipRect = computePipRect(canvasWidth, canvasHeight, layout, pip);
      if (pipRect) {
        const inside =
          pt.cx >= pipRect.x &&
          pt.cx <= pipRect.x + pipRect.w &&
          pt.cy >= pipRect.y &&
          pt.cy <= pipRect.y + pipRect.h;

        if (inside) {
          const pipCenterX = (pipRect.x + pipRect.w / 2) / canvasWidth;
          const pipCenterY = (pipRect.y + pipRect.h / 2) / canvasHeight;

          dragStateRef.current = {
            pointerId: e.pointerId,
            offsetX: pt.x - pipCenterX,
            offsetY: pt.y - pipCenterY,
          };
          setIsDraggingPip(true);
          e.currentTarget.setPointerCapture(e.pointerId);
          return;
        }
      }
    }

    // Native phone gesture: double-tap viewfinder to swap front & back with active transition
    const now = Date.now();
    if (now - lastTapRef.current < 280) {
      lastTapRef.current = 0;
      onDoubleTapSwap();
    } else {
      lastTapRef.current = now;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDragPip) {
      if (isHoveringPip) setIsHoveringPip(false);
      return;
    }
    const pt = getNormalizedPoint(e.clientX, e.clientY);
    if (!pt) return;

    if (dragStateRef.current && dragStateRef.current.pointerId === e.pointerId) {
      const nextX = Math.max(0.08, Math.min(0.92, pt.x - dragStateRef.current.offsetX));
      const nextY = Math.max(0.08, Math.min(0.92, pt.y - dragStateRef.current.offsetY));
      onPipChange({ ...pip, x: nextX, y: nextY });
      return;
    }

    const pipRect = computePipRect(canvasWidth, canvasHeight, layout, pip);
    if (!pipRect) {
      if (isHoveringPip) setIsHoveringPip(false);
      return;
    }
    const inside =
      pt.cx >= pipRect.x &&
      pt.cx <= pipRect.x + pipRect.w &&
      pt.cy >= pipRect.y &&
      pt.cy <= pipRect.y + pipRect.h;
    if (inside !== isHoveringPip) setIsHoveringPip(inside);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragStateRef.current && dragStateRef.current.pointerId === e.pointerId) {
      dragStateRef.current = null;
      setIsDraggingPip(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const stageRef = useRef<HTMLDivElement | null>(null);
  const [frameSize, setFrameSize] = useState<{ w: number; h: number } | null>(null);

  React.useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const style = window.getComputedStyle(el);
      const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
      const availW = Math.max(100, el.clientWidth - padX);
      const availH = Math.max(100, el.clientHeight - padY);
      const targetRatio = canvasWidth / canvasHeight;
      let w = availW;
      let h = w / targetRatio;
      if (h > availH) {
        h = availH;
        w = h * targetRatio;
      }
      setFrameSize({ w: Math.floor(w), h: Math.floor(h) });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener('orientationchange', update);
    return () => {
      ro.disconnect();
      window.removeEventListener('orientationchange', update);
    };
  }, [canvasWidth, canvasHeight]);

  const secondaryRole: CameraRole = mainRole === 'back' ? 'front' : 'back';

  return (
    <div
      ref={stageRef}
      className="relative flex-1 min-h-0 flex items-center justify-center p-0 sm:p-4 lg:p-6 overflow-hidden bg-[#090a0c]"
    >
      {/* Framing wrapper sized mathematically to fit viewport without clipping or collapsing */}
      <div
        className="relative sm:shadow-2xl sm:shadow-black/60 sm:rounded-xl overflow-hidden sm:border sm:border-white/10 bg-[#090a0c] shrink-0"
        style={
          frameSize
            ? { width: `${frameSize.w}px`, height: `${frameSize.h}px` }
            : { aspectRatio: `${canvasWidth} / ${canvasHeight}`, width: '100%', maxHeight: '100%' }
        }
      >
        <canvas
          ref={canvasRef}
          width={canvasWidth}
          height={canvasHeight}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={() => setIsHoveringPip(false)}
          className={`block w-full h-full touch-none select-none ${
            isDraggingPip ? 'cursor-grabbing' : isHoveringPip ? 'cursor-grab' : 'cursor-default'
          }`}
        />

        {/* Optional non-recorded framing guide overlay */}
        {gridOverlay === 'thirds' && (
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/22" />
            <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/22" />
            <div className="absolute top-1/3 left-0 right-0 h-px bg-white/22" />
            <div className="absolute top-2/3 left-0 right-0 h-px bg-white/22" />
          </div>
        )}
        {gridOverlay === 'crosshair' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="w-8 h-px bg-white/45" />
            <div className="absolute h-8 w-px bg-white/45" />
          </div>
        )}

        {/* Quiet top-edge viewfinder readout (scrim backed for daylight legibility) */}
        <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          {isRecording ? (
            <div className="flex items-center gap-2 bg-black/70 backdrop-blur-md px-2.5 py-1.5 rounded-lg border border-white/10">
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  isPaused ? 'bg-amber-400' : 'bg-[#E53935] animate-pulse'
                }`}
              />
              <span className="text-xs font-medium text-white whitespace-nowrap">
                {isPaused ? 'Paused' : 'Rec'}
              </span>
              <span className="text-xs font-mono tabular-nums text-white/95 whitespace-nowrap">
                {formatTimecode(elapsedSec)}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-xs text-white/95 bg-black/52 backdrop-blur-sm px-2.5 py-1 rounded-md">
              <span className="capitalize whitespace-nowrap">{mainRole}</span>
              {layout !== 'solo' && (
                <>
                  <span aria-hidden="true" className="text-white/45">+</span>
                  <span className="capitalize whitespace-nowrap">{secondaryRole}</span>
                </>
              )}
              {hardwareMode === 'dual-live' && (
                <>
                  <span aria-hidden="true" className="text-white/45">·</span>
                  <span className="text-white whitespace-nowrap">Dual Live</span>
                </>
              )}
              {activeFilterLabel !== 'Natural' && (
                <>
                  <span aria-hidden="true" className="text-white/45">·</span>
                  <span className="whitespace-nowrap">{activeFilterLabel}</span>
                </>
              )}
            </div>
          )}

          {activeTransitionLabel && (
            <div className="bg-black/70 backdrop-blur-md px-2.5 py-1 rounded-md border border-white/10 text-xs font-medium text-white whitespace-nowrap">
              {activeTransitionLabel}
            </div>
          )}
        </div>

        {/* Single-stream fallback bar strictly when browser blocks two concurrent live cameras */}
        {hardwareMode === 'single-blocked' && (
          <div className="absolute bottom-3 left-3 flex items-center gap-2">
            <button
              type="button"
              onClick={onSnapFlip}
              className="min-h-[40px] px-3 rounded-lg bg-black/75 hover:bg-black/90 backdrop-blur-md border border-white/20 text-xs font-medium text-white flex items-center gap-1.5 active:scale-95 transition-transform"
            >
              <RefreshCw className="w-3.5 h-3.5 shrink-0" />
              <span className="whitespace-nowrap">Snap Other</span>
            </button>
            <button
              type="button"
              onClick={onToggleDualSync}
              className={`min-h-[40px] px-3 rounded-lg backdrop-blur-md border text-xs font-medium flex items-center gap-1.5 active:scale-95 transition-colors whitespace-nowrap ${
                dualSyncActive
                  ? 'bg-[#E53935]/90 border-[#E53935] text-white'
                  : 'bg-black/75 hover:bg-black/90 border-white/20 text-white'
              }`}
            >
              <span>{dualSyncActive ? 'Auto Sync On' : 'Auto Sync'}</span>
            </button>
          </div>
        )}

        {/* Subtle drag hint only while hovering PiP on pointer devices */}
        {canDragPip && isHoveringPip && !isDraggingPip && (
          <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 bg-black/68 backdrop-blur-sm px-2.5 py-1 rounded-md text-xs text-white/90 whitespace-nowrap">
            Drag to reposition
          </div>
        )}

        {/* Still snapshot shutter flash */}
        {snapshotFlash && (
          <div className="pointer-events-none absolute inset-0 bg-white/85 transition-opacity duration-200" />
        )}

        {/* Transient status note */}
        {statusNote && (
          <button
            type="button"
            onClick={onDismissNote}
            className="absolute bottom-3 right-3 left-3 sm:left-auto sm:max-w-sm text-left bg-black/82 hover:bg-black/92 backdrop-blur-md text-xs text-white/95 px-3 py-2.5 rounded-lg border border-white/15 transition-colors leading-snug"
          >
            {statusNote}
          </button>
        )}
      </div>
    </div>
  );
};

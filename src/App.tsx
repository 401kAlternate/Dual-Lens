import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { InspectorPanel } from './components/InspectorPanel';
import { PWAInstallButton } from './components/PWAInstallButton';
import { TakesView } from './components/TakesView';
import { TransportDock } from './components/TransportDock';
import { Viewfinder } from './components/Viewfinder';
import { useCameraDevices } from './hooks/useCameraDevices';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { DualCamCompositor } from './lib/canvasRenderer';
import {
  DEFAULT_ADJUSTMENTS,
  FILTER_PRESETS,
  LAYOUT_PRESETS,
  getAspectPreset,
  getFilterPreset,
  getTransitionPreset,
} from './lib/presets';
import {
  captureCanvasThumbnail,
  downloadBlob,
  selectSupportedMimeType,
} from './lib/recorder';
import type {
  ActiveTransitionState,
  AspectRatioId,
  CameraRole,
  FilterAdjustments,
  FilterId,
  FilterTarget,
  GridOverlay,
  InspectorTab,
  LayoutMode,
  PipPosition,
  RecordedTake,
  TimelineMarker,
  TransitionId,
} from './types';

type AppView = 'studio' | 'takes';

export default function App() {
  const [view, setView] = useState<AppView>('studio');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('filters');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [installBannerDismissed, setInstallBannerDismissed] = useState(false);
  const isOnline = useOnlineStatus();

  // Composition state — default to 9:16 Top/Bottom dual view on phones
  const isPhoneInit = typeof window !== 'undefined' && window.innerWidth < 768;
  const [aspectRatio, setAspectRatio] = useState<AspectRatioId>(isPhoneInit ? '9:16' : '16:9');
  const [layout, setLayout] = useState<LayoutMode>(isPhoneInit ? 'split-h' : 'split-v');
  const [mainRole, setMainRole] = useState<CameraRole>('back');
  const [pip, setPip] = useState<PipPosition>(
    isPhoneInit ? { x: 0.78, y: 0.22, scale: 0.3 } : { x: 0.82, y: 0.76, scale: 0.28 }
  );
  const [dividerGap, setDividerGap] = useState(6);
  const [gridOverlay, setGridOverlay] = useState<GridOverlay>('off');

  // Filter state
  const [filterId, setFilterId] = useState<FilterId>('natural');
  const [filterTarget, setFilterTarget] = useState<FilterTarget>('both');
  const [adjustments, setAdjustments] = useState<FilterAdjustments>(DEFAULT_ADJUSTMENTS);

  // Transition state
  const [transitionId, setTransitionId] = useState<TransitionId>('crossfade');
  const [transitionDurationMs, setTransitionDurationMs] = useState(700);
  const [activeTransitionLabel, setActiveTransitionLabel] = useState<string | null>(null);

  // Recording state
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [snapshotFlash, setSnapshotFlash] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [takes, setTakes] = useState<RecordedTake[]>([]);

  const camera = useCameraDevices();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const compositorRef = useRef<DualCamCompositor | null>(null);
  const activeTransitionRef = useRef<ActiveTransitionState | null>(null);

  // Refs synced for zero-lag 60fps canvas rendering
  const stateRef = useRef({
    layout,
    mainRole,
    pip,
    dividerGap,
    filterId,
    filterTarget,
    adjustments,
    frontConfig: camera.frontConfig,
    backConfig: camera.backConfig,
    aspectRatio,
    holdFront: camera.holdFront,
    holdBack: camera.holdBack,
  });

  stateRef.current = {
    layout,
    mainRole,
    pip,
    dividerGap,
    filterId,
    filterTarget,
    adjustments,
    frontConfig: camera.frontConfig,
    backConfig: camera.backConfig,
    aspectRatio,
    holdFront: camera.holdFront,
    holdBack: camera.holdBack,
  };

  // Recorder refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordStartPerfRef = useRef(0);
  const pausedAccumMsRef = useRef(0);
  const pauseStartedPerfRef = useRef<number | null>(null);
  const timerIntervalRef = useRef<number | null>(null);
  const markersRef = useRef<TimelineMarker[]>([]);
  const recordingThumbnailRef = useRef('');
  const recordingAspectRef = useRef<AspectRatioId>('16:9');
  const takeCounterRef = useRef(1);
  const toastTimerRef = useRef<number | null>(null);

  const aspectPreset = useMemo(() => getAspectPreset(aspectRatio), [aspectRatio]);
  const activeTransitionPreset = useMemo(
    () => getTransitionPreset(transitionId),
    [transitionId]
  );
  const activeFilterPreset = useMemo(() => getFilterPreset(filterId), [filterId]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 6500);
  }, []);

  // Forward camera hook notes into viewfinder toast
  useEffect(() => {
    if (camera.statusNote) {
      showToast(camera.statusNote);
    }
  }, [camera.statusNote, showToast]);

  const getRecordingElapsedSec = useCallback(() => {
    if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') {
      return 0;
    }
    const now = performance.now();
    const activePause =
      pauseStartedPerfRef.current !== null ? now - pauseStartedPerfRef.current : 0;
    return Math.max(0, (now - recordStartPerfRef.current - pausedAccumMsRef.current - activePause) / 1000);
  }, []);

  const recordMarker = useCallback(
    (kind: TimelineMarker['kind'], label: string) => {
      if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') return;
      markersRef.current.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timeSec: getRecordingElapsedSec(),
        kind,
        label,
      });
    },
    [getRecordingElapsedSec]
  );

  // Initialize compositor and run continuous 60fps render loop
  useEffect(() => {
    const compositor = new DualCamCompositor();
    compositorRef.current = compositor;

    let rafId = 0;
    const renderLoop = (now: number) => {
      try {
        const sim = camera.simRef.current;
        const st = stateRef.current;

        // Only draw studio preview canvas when at least one slot is using preview mode
        if (sim && (st.frontConfig.kind === 'preview' || st.backConfig.kind === 'preview')) {
          sim.drawFrame(now);
        }

        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const frontSrc =
              st.holdFront
                ? camera.frontHoldCanvasRef.current
                : st.frontConfig.kind === 'preview'
                ? sim?.frontCanvas ?? null
                : camera.frontVideoRef.current;
            const backSrc =
              st.holdBack
                ? camera.backHoldCanvasRef.current
                : st.backConfig.kind === 'preview'
                ? sim?.backCanvas ?? null
                : camera.backVideoRef.current;

            const { transitionDone } = compositor.render({
              ctx,
              width: canvas.width,
              height: canvas.height,
              timeMs: now,
              frontSource: frontSrc,
              backSource: backSrc,
              frontConfig: st.frontConfig,
              backConfig: st.backConfig,
              mainRole: st.mainRole,
              layout: st.layout,
              pip: st.pip,
              filterId: st.filterId,
              filterTarget: st.filterTarget,
              adjustments: st.adjustments,
              transition: activeTransitionRef.current,
              dividerGap: st.dividerGap,
            });

            if (transitionDone) {
              activeTransitionRef.current = null;
              setActiveTransitionLabel(null);
            }
          }
        }
      } catch {
        // Keep compositor running across transient mobile camera frame errors
      } finally {
        rafId = requestAnimationFrame(renderLoop);
      }
    };

    rafId = requestAnimationFrame(renderLoop);

    return () => {
      cancelAnimationFrame(rafId);
      compositor.dispose();
      compositorRef.current = null;
    };
  }, [
    camera.backHoldCanvasRef,
    camera.backVideoRef,
    camera.frontHoldCanvasRef,
    camera.frontVideoRef,
    camera.simRef,
  ]);

  // Revoke take object URLs on unmount
  useEffect(() => {
    return () => {
      if (timerIntervalRef.current) window.clearInterval(timerIntervalRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      setTakes((prev) => {
        prev.forEach((t) => URL.revokeObjectURL(t.url));
        return prev;
      });
    };
  }, []);

  // Live transition triggers
  const fireTransition = useCallback(
    (id: TransitionId, swapCameras: boolean) => {
      const preset = getTransitionPreset(id);
      const fromMain = stateRef.current.mainRole;
      const toMain: CameraRole = swapCameras
        ? fromMain === 'back'
          ? 'front'
          : 'back'
        : fromMain === 'back'
        ? 'front'
        : 'back';

      const dur = id === 'cut' ? 60 : transitionDurationMs;
      activeTransitionRef.current = {
        id,
        startedAt: performance.now(),
        durationMs: dur,
        fromMain,
        toMain: swapCameras ? toMain : fromMain,
        fromLayout: stateRef.current.layout,
        toLayout: stateRef.current.layout,
        isSwap: swapCameras,
      };

      // If firing a visual cut without swapping, still briefly transition from secondary to main
      if (!swapCameras) {
        activeTransitionRef.current.fromMain = fromMain === 'back' ? 'front' : 'back';
        activeTransitionRef.current.toMain = fromMain;
      } else {
        setMainRole(toMain);
      }

      setActiveTransitionLabel(swapCameras ? `${preset.label} · Swap` : preset.label);
      recordMarker(
        swapCameras ? 'swap' : 'transition',
        swapCameras ? `${preset.label} Swap` : preset.label
      );
    },
    [recordMarker, transitionDurationMs]
  );

  const handleTransitionSelect = useCallback(
    (id: TransitionId, fireNow: boolean) => {
      setTransitionId(id);
      if (fireNow) {
        fireTransition(id, true);
      }
    },
    [fireTransition]
  );

  const handleSwapWithTransition = useCallback(() => {
    fireTransition(transitionId, true);
  }, [fireTransition, transitionId]);

  const handleTriggerTransition = useCallback(() => {
    fireTransition(transitionId, false);
  }, [fireTransition, transitionId]);

  const handleLayoutChange = useCallback(
    (nextLayout: LayoutMode) => {
      if (nextLayout === layout) return;
      const fromLayout = stateRef.current.layout;
      const preset = LAYOUT_PRESETS.find((l) => l.id === nextLayout);

      activeTransitionRef.current = {
        id: 'crossfade',
        startedAt: performance.now(),
        durationMs: 360,
        fromMain: stateRef.current.mainRole,
        toMain: stateRef.current.mainRole,
        fromLayout,
        toLayout: nextLayout,
        isSwap: false,
      };
      setLayout(nextLayout);
      if (preset) {
        recordMarker('layout', `Layout: ${preset.shortLabel}`);
      }
    },
    [layout, recordMarker]
  );

  const handleFilterChange = useCallback(
    (nextId: FilterId) => {
      setFilterId(nextId);
      if (nextId !== filterId) {
        const preset = getFilterPreset(nextId);
        recordMarker('filter', `Filter: ${preset.label}`);
      }
    },
    [filterId, recordMarker]
  );

  const handleSnapshot = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setSnapshotFlash(true);
    window.setTimeout(() => setSnapshotFlash(false), 180);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      downloadBlob(blob, `dualcam-still-${stamp}.png`);
      showToast('Snapshot saved as PNG.');
    }, 'image/png');
  }, [showToast]);

  const stopRecording = useCallback(() => {
    const mr = mediaRecorderRef.current;
    if (!mr || mr.state === 'inactive') return;
    mr.stop();
    if (timerIntervalRef.current) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    setIsRecording(false);
    setIsPaused(false);
    pauseStartedPerfRef.current = null;
  }, []);

  const startRecording = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (typeof MediaRecorder === 'undefined') {
      showToast('Video recording is not supported in this browser.');
      return;
    }

    try {
      const canvasStream = canvas.captureStream(30);
      const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

      if (camera.audioStream) {
        for (const t of camera.audioStream.getAudioTracks()) {
          tracks.push(t);
        }
      }

      const combinedStream = new MediaStream(tracks);
      const mimeType = selectSupportedMimeType();
      const options: MediaRecorderOptions = mimeType
        ? { mimeType, videoBitsPerSecond: 4_500_000 }
        : { videoBitsPerSecond: 4_500_000 };

      const mr = new MediaRecorder(combinedStream, options);
      chunksRef.current = [];
      markersRef.current = [];
      recordingAspectRef.current = aspectRatio;
      recordingThumbnailRef.current = captureCanvasThumbnail(canvas);

      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      mr.onstop = () => {
        const finalMime = mr.mimeType || mimeType || 'video/webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        const durationSec = Math.max(0.2, getRecordingElapsedSec());
        const url = URL.createObjectURL(blob);
        const takeNum = takeCounterRef.current++;
        const preset = getAspectPreset(recordingAspectRef.current);

        const newTake: RecordedTake = {
          id: `${Date.now()}-${takeNum}`,
          title: `Take ${String(takeNum).padStart(2, '0')}`,
          createdAt: Date.now(),
          durationSec,
          sizeBytes: blob.size,
          mimeType: finalMime,
          aspectRatio: recordingAspectRef.current,
          width: preset.width,
          height: preset.height,
          blob,
          url,
          thumbnailUrl: recordingThumbnailRef.current,
          markers: [...markersRef.current],
        };

        setTakes((prev) => [newTake, ...prev]);
        setElapsedSec(0);
        mediaRecorderRef.current = null;
        showToast(`Saved ${newTake.title} to Takes.`);
      };

      mr.start(250);
      mediaRecorderRef.current = mr;
      recordStartPerfRef.current = performance.now();
      pausedAccumMsRef.current = 0;
      pauseStartedPerfRef.current = null;
      setIsRecording(true);
      setIsPaused(false);
      setElapsedSec(0);

      timerIntervalRef.current = window.setInterval(() => {
        setElapsedSec(getRecordingElapsedSec());
      }, 100);
    } catch {
      showToast('Could not start recording. Try another browser or aspect ratio.');
    }
  }, [aspectRatio, camera.audioStream, getRecordingElapsedSec, showToast]);

  const handleToggleRecord = useCallback(() => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  }, [isRecording, startRecording, stopRecording]);

  const handleTogglePause = useCallback(() => {
    const mr = mediaRecorderRef.current;
    if (!mr) return;
    if (mr.state === 'recording') {
      mr.pause();
      pauseStartedPerfRef.current = performance.now();
      setIsPaused(true);
    } else if (mr.state === 'paused') {
      mr.resume();
      if (pauseStartedPerfRef.current !== null) {
        pausedAccumMsRef.current += performance.now() - pauseStartedPerfRef.current;
        pauseStartedPerfRef.current = null;
      }
      setIsPaused(false);
    }
  }, []);

  const handleDeleteTake = useCallback((id: string) => {
    setTakes((prev) => {
      const target = prev.find((t) => t.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((t) => t.id !== id);
    });
  }, []);

  const handleRenameTake = useCallback((id: string, nextTitle: string) => {
    setTakes((prev) => prev.map((t) => (t.id === id ? { ...t, title: nextTitle } : t)));
  }, []);

  // Keyboard shortcuts for fluid live directing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (view !== 'studio') return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleToggleRecord();
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 's') {
        handleSwapWithTransition();
      } else if (key === 't') {
        handleTriggerTransition();
      } else if (key === 'p' && isRecording) {
        handleTogglePause();
      } else if (key === 'm') {
        camera.toggleMicMute();
      } else if (key === 'f') {
        const idx = FILTER_PRESETS.findIndex((f) => f.id === filterId);
        const next = FILTER_PRESETS[(idx + 1) % FILTER_PRESETS.length];
        handleFilterChange(next.id);
      } else if (['1', '2', '3', '4', '5', '6'].includes(key)) {
        const preset = LAYOUT_PRESETS[parseInt(key, 10) - 1];
        if (preset) handleLayoutChange(preset.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    camera,
    filterId,
    handleFilterChange,
    handleLayoutChange,
    handleSwapWithTransition,
    handleTogglePause,
    handleToggleRecord,
    handleTriggerTransition,
    isRecording,
    view,
  ]);

  const inspectorProps = {
    activeTab: inspectorTab,
    onTabChange: setInspectorTab,
    filterId,
    onFilterChange: handleFilterChange,
    filterTarget,
    onFilterTargetChange: setFilterTarget,
    adjustments,
    onAdjustmentsChange: setAdjustments,
    transitionId,
    onTransitionSelect: handleTransitionSelect,
    transitionDurationMs,
    onTransitionDurationChange: setTransitionDurationMs,
    onSwapWithTransition: handleSwapWithTransition,
    onTriggerTransition: handleTriggerTransition,
    layout,
    onLayoutChange: handleLayoutChange,
    aspectRatio,
    onAspectChange: setAspectRatio,
    pip,
    onPipChange: setPip,
    dividerGap,
    onDividerGapChange: setDividerGap,
    gridOverlay,
    onGridOverlayChange: setGridOverlay,
    isRecording,
    frontConfig: camera.frontConfig,
    backConfig: camera.backConfig,
    videoDevices: camera.videoDevices,
    camerasActive: camera.camerasActive,
    bothCamerasLive: camera.bothCamerasLive,
    hardwareMode: camera.hardwareMode,
    qualityTier: camera.qualityTier,
    onQualityTierChange: camera.setQualityTier,
    dualSyncActive: camera.dualSyncActive,
    dualSyncIntervalMs: camera.dualSyncIntervalMs,
    onDualSyncIntervalChange: camera.setDualSyncIntervalMs,
    onToggleDualSync: camera.toggleDualSync,
    onSnapFlip: camera.flipSingleHardwareCamera,
    isRequesting: camera.isRequesting,
    onEnableCameras: camera.enableDualCameras,
    onStopCameras: camera.stopAllCameras,
    onSlotDevice: camera.setSlotDevice,
    onSlotPreview: (role: CameraRole) => camera.setSlotKind(role, 'preview'),
    onSlotFile: camera.setSlotFile,
    onToggleMirror: camera.toggleMirror,
    onSetZoom: camera.setZoom,
  };

  return (
    <div className="h-[100dvh] w-full overflow-hidden flex flex-col bg-[#0E0F11] text-[#F4F5F7]">
      {/* Strict 3-zone top bar with phone safe-area inset */}
      <header className="shrink-0 pt-safe min-h-[50px] px-3 sm:px-6 flex items-center justify-between gap-4 sm:gap-8 border-b border-white/8 bg-[#121417]">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={() => setView('studio')}
          className="font-display text-lg font-semibold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          DualCam
        </button>

        {/* Zone 2: Clean single-line nav links */}
        <nav className="flex items-center gap-6 text-sm font-medium">
          <button
            type="button"
            onClick={() => setView('studio')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              view === 'studio'
                ? 'border-[#E53935] text-white'
                : 'border-transparent text-[#9499A3] hover:text-white'
            }`}
          >
            Studio
          </button>
          <button
            type="button"
            onClick={() => setView('takes')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              view === 'takes'
                ? 'border-[#E53935] text-white'
                : 'border-transparent text-[#9499A3] hover:text-white'
            }`}
          >
            {takes.length > 0 ? `Takes (${takes.length})` : 'Takes'}
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          {camera.camerasActive ? (
            <button
              type="button"
              onClick={camera.stopAllCameras}
              className="px-3.5 py-1.5 text-xs font-medium text-[#E5E7EB] bg-[#1F2329] hover:bg-[#2A2F38] border border-white/12 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Stop Cameras
            </button>
          ) : (
            <button
              type="button"
              disabled={camera.isRequesting}
              onClick={() => camera.enableDualCameras()}
              className="px-3.5 py-1.5 text-xs font-semibold text-[#0E0F11] bg-[#F4F5F7] hover:bg-white rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {camera.isRequesting ? 'Connecting...' : 'Start Cameras'}
            </button>
          )}
        </div>
      </header>

      {!isRecording && !installBannerDismissed && (
        <PWAInstallButton
          variant="banner"
          onDismiss={() => setInstallBannerDismissed(true)}
        />
      )}

      {!isOnline && (
        <div className="shrink-0 px-3 sm:px-6 py-1 bg-amber-500/15 border-b border-amber-400/25 text-[11px] font-medium text-amber-200 text-center">
          Offline mode — camera recording still saves directly on your device
        </div>
      )}

      {/* Main content area */}
      {view === 'studio' ? (
        <main className="flex-1 min-h-0 flex overflow-hidden">
          {/* Left: Viewfinder stage + bottom transport */}
          <div className="flex-1 min-w-0 min-h-0 flex flex-col">
            <Viewfinder
              canvasRef={canvasRef}
              canvasWidth={aspectPreset.width}
              canvasHeight={aspectPreset.height}
              layout={layout}
              pip={pip}
              onPipChange={setPip}
              mainRole={mainRole}
              gridOverlay={gridOverlay}
              isRecording={isRecording}
              isPaused={isPaused}
              elapsedSec={elapsedSec}
              activeTransitionLabel={activeTransitionLabel}
              snapshotFlash={snapshotFlash}
              statusNote={toast}
              onDismissNote={() => {
                setToast(null);
                camera.clearStatusNote();
              }}
              activeFilterLabel={activeFilterPreset.label}
              hardwareMode={camera.hardwareMode}
              dualSyncActive={camera.dualSyncActive}
              onToggleDualSync={camera.toggleDualSync}
              onDoubleTapSwap={handleSwapWithTransition}
              onSnapFlip={camera.flipSingleHardwareCamera}
            />

            <TransportDock
              isRecording={isRecording}
              isPaused={isPaused}
              onToggleRecord={handleToggleRecord}
              onTogglePause={handleTogglePause}
              onSwapWithTransition={handleSwapWithTransition}
              onTriggerTransition={handleTriggerTransition}
              onSnapshot={handleSnapshot}
              micMuted={camera.micMuted}
              micLevel={camera.micLevel}
              onToggleMic={camera.toggleMicMute}
              aspectRatio={aspectRatio}
              onAspectChange={setAspectRatio}
              activeTransitionName={activeTransitionPreset.label}
              onOpenMobileTab={(tab) => {
                setInspectorTab(tab);
                setMobileSheetOpen(true);
              }}
            />
          </div>

          {/* Right: Desktop persistent studio inspector */}
          <div className="hidden lg:block w-[336px] xl:w-[356px] shrink-0 border-l border-white/8 min-h-0">
            <InspectorPanel {...inspectorProps} />
          </div>

          {/* Mobile slide-up controls sheet */}
          {mobileSheetOpen && (
            <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end">
              <div
                className="flex-1 bg-black/55 backdrop-blur-xs"
                onClick={() => setMobileSheetOpen(false)}
                aria-hidden="true"
              />
              <div className="h-[62vh] max-h-[540px] rounded-t-2xl overflow-hidden border-t border-white/12 bg-[#141619] shadow-2xl">
                <InspectorPanel
                  {...inspectorProps}
                  onClose={() => setMobileSheetOpen(false)}
                />
              </div>
            </div>
          )}
        </main>
      ) : (
        <TakesView
          takes={takes}
          onBackToStudio={() => setView('studio')}
          onDeleteTake={handleDeleteTake}
          onRenameTake={handleRenameTake}
        />
      )}

      {/* Real mounted hidden video decoders so iOS Safari and Android Chrome keep frames live */}
      <video
        ref={camera.frontVideoRef}
        muted
        playsInline
        autoPlay
        loop
        aria-hidden="true"
        className="fixed left-0 top-0 w-[2px] h-[2px] opacity-[0.01] pointer-events-none"
      />
      <video
        ref={camera.backVideoRef}
        muted
        playsInline
        autoPlay
        loop
        aria-hidden="true"
        className="fixed left-0 top-0 w-[2px] h-[2px] opacity-[0.01] pointer-events-none"
      />
    </div>
  );
}

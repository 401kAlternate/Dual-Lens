import { useCallback, useEffect, useRef, useState } from 'react';
import type { CameraRole, CameraSlotConfig, CameraSourceKind } from '../types';
import { createStudioSim, type StudioSim } from '../lib/studioSim';

export interface VideoDeviceOption {
  deviceId: string;
  label: string;
  facingHint: 'front' | 'back' | 'unknown';
}

export type DualCameraTier = 'eco' | 'hd';

export type DualCamHardwareMode =
  | 'preview'
  | 'dual-live'       // Both front and back hardware cameras streaming simultaneously
  | 'single-blocked'  // Device has 2+ cameras, browser/OS enforced single active stream
  | 'single-device'   // Only 1 physical camera available
  | 'denied';         // Permission denied / insecure context / unavailable

export interface UseCameraDevicesResult {
  frontConfig: CameraSlotConfig;
  backConfig: CameraSlotConfig;
  videoDevices: VideoDeviceOption[];
  audioStream: MediaStream | null;
  micMuted: boolean;
  micLevel: number;
  camerasActive: boolean;
  bothCamerasLive: boolean;
  isRequesting: boolean;
  hardwareMode: DualCamHardwareMode;
  qualityTier: DualCameraTier;
  setQualityTier: (tier: DualCameraTier) => void;
  dualSyncActive: boolean;
  dualSyncIntervalMs: number;
  setDualSyncIntervalMs: (ms: number) => void;
  toggleDualSync: () => void;
  statusNote: string | null;
  frontHoldCanvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
  backHoldCanvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
  holdFront: boolean;
  holdBack: boolean;
  simRef: React.MutableRefObject<StudioSim | null>;
  frontVideoRef: React.MutableRefObject<HTMLVideoElement | null>;
  backVideoRef: React.MutableRefObject<HTMLVideoElement | null>;
  enableDualCameras: (tierOverride?: DualCameraTier) => Promise<void>;
  stopAllCameras: () => void;
  flipSingleHardwareCamera: () => Promise<void>;
  setSlotDevice: (role: CameraRole, deviceId: string) => Promise<void>;
  setSlotKind: (role: CameraRole, kind: CameraSourceKind) => void;
  setSlotFile: (role: CameraRole, file: File) => void;
  toggleMirror: (role: CameraRole) => void;
  setZoom: (role: CameraRole, zoom: number) => void;
  toggleMicMute: () => void;
  clearStatusNote: () => void;
}

function stopStream(stream: MediaStream | null) {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // Ignore already stopped track
    }
  }
}

function delay(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function classifyDeviceLabel(label: string): 'front' | 'back' | 'unknown' {
  const l = label.toLowerCase();
  if (/front|user|selfie|facetime|true\s*depth/.test(l)) return 'front';
  if (/back|rear|environment|world|main\s*camera/.test(l)) return 'back';
  return 'unknown';
}

function isUnwantedSensor(label: string): boolean {
  const l = label.toLowerCase();
  return /depth|infrared|ir\b|virtual|bokeh|telephoto|macro|0\.5|ultra\s*wide/.test(l);
}

function pickBestCamera(
  devices: VideoDeviceOption[],
  role: CameraRole,
  excludeId?: string | null
): VideoDeviceOption | null {
  const pool = devices.filter((d) => d.deviceId !== excludeId);
  if (pool.length === 0) return null;

  const exact = pool.filter((d) => d.facingHint === role && !isUnwantedSensor(d.label));
  if (exact.length > 0) return exact[0];

  const matching = pool.filter((d) => d.facingHint === role);
  if (matching.length > 0) return matching[0];

  const cleanUnknown = pool.filter((d) => d.facingHint === 'unknown' && !isUnwantedSensor(d.label));
  if (cleanUnknown.length > 0) return cleanUnknown[0];

  return pool[0];
}

function buildIdealConstraints(
  selector: { facingMode?: 'user' | 'environment'; deviceId?: string },
  tier: DualCameraTier | 'ultra-low',
  exact: boolean
): MediaTrackConstraints {
  const size =
    tier === 'ultra-low'
      ? { width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 15 } }
      : tier === 'eco'
      ? { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24 } }
      : { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } };

  if (selector.deviceId) {
    return {
      ...size,
      deviceId: exact ? { exact: selector.deviceId } : { ideal: selector.deviceId },
    };
  }
  return {
    ...size,
    facingMode: exact ? { exact: selector.facingMode } : { ideal: selector.facingMode },
  };
}

function describeMediaError(err: unknown): string {
  if (!err || typeof err !== 'object') return 'Unknown camera error.';
  const name = 'name' in err ? String((err as { name?: unknown }).name) : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Camera permission was blocked. Allow camera access in your browser settings or open the app directly in Chrome/Safari.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Your phone browser restricts hardware access to one live camera at a time.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No camera was found on this device.';
  }
  if (name === 'SecurityError') {
    return 'Camera requires HTTPS or a standalone browser tab.';
  }
  return name ? `Camera error (${name}).` : 'Could not start camera.';
}

function captureVideoFrame(video: HTMLVideoElement, targetCanvas: HTMLCanvasElement): boolean {
  if (video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) return false;
  if (targetCanvas.width !== video.videoWidth || targetCanvas.height !== video.videoHeight) {
    targetCanvas.width = video.videoWidth;
    targetCanvas.height = video.videoHeight;
  }
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return false;
  try {
    ctx.drawImage(video, 0, 0, targetCanvas.width, targetCanvas.height);
    return true;
  } catch {
    return false;
  }
}

async function waitForFirstFrame(video: HTMLVideoElement, timeoutMs = 1400): Promise<boolean> {
  const start = performance.now();
  while (performance.now() - start < timeoutMs) {
    if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
      return true;
    }
    await delay(40);
  }
  return false;
}

export function useCameraDevices(): UseCameraDevicesResult {
  const [frontConfig, setFrontConfig] = useState<CameraSlotConfig>({
    role: 'front',
    kind: 'preview',
    deviceId: null,
    label: 'Front Preview',
    mirror: true,
    zoom: 1,
  });

  const [backConfig, setBackConfig] = useState<CameraSlotConfig>({
    role: 'back',
    kind: 'preview',
    deviceId: null,
    label: 'Back Preview',
    mirror: false,
    zoom: 1,
  });

  const [videoDevices, setVideoDevices] = useState<VideoDeviceOption[]>([]);
  const [audioStream, setAudioStream] = useState<MediaStream | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [isRequesting, setIsRequesting] = useState(false);
  const [hardwareMode, setHardwareMode] = useState<DualCamHardwareMode>('preview');
  const [qualityTier, setQualityTier] = useState<DualCameraTier>('eco');
  const [dualSyncActive, setDualSyncActive] = useState(false);
  const [dualSyncIntervalMs, setDualSyncIntervalMs] = useState(2000);
  const [holdFront, setHoldFront] = useState(false);
  const [holdBack, setHoldBack] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const frontStreamRef = useRef<MediaStream | null>(null);
  const backStreamRef = useRef<MediaStream | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const frontFileUrlRef = useRef<string | null>(null);
  const backFileUrlRef = useRef<string | null>(null);
  const activeSingleRoleRef = useRef<CameraRole>('back');
  const isFlippingRef = useRef(false);

  const frontVideoRef = useRef<HTMLVideoElement | null>(null);
  const backVideoRef = useRef<HTMLVideoElement | null>(null);
  const frontHoldCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const backHoldCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<StudioSim | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const levelRafRef = useRef<number | null>(null);

  useEffect(() => {
    frontHoldCanvasRef.current = document.createElement('canvas');
    backHoldCanvasRef.current = document.createElement('canvas');
    simRef.current = createStudioSim();

    if (navigator.mediaDevices?.enumerateDevices) {
      navigator.mediaDevices
        .enumerateDevices()
        .then((devices) => {
          const cams = devices
            .filter((d) => d.kind === 'videoinput')
            .map((d, idx) => ({
              deviceId: d.deviceId,
              label: d.label || `Camera ${idx + 1}`,
              facingHint: classifyDeviceLabel(d.label || ''),
            }));
          setVideoDevices(cams);
        })
        .catch(() => {});
    }

    return () => {
      stopStream(frontStreamRef.current);
      stopStream(backStreamRef.current);
      stopStream(audioStreamRef.current);
      if (frontFileUrlRef.current) URL.revokeObjectURL(frontFileUrlRef.current);
      if (backFileUrlRef.current) URL.revokeObjectURL(backFileUrlRef.current);
      if (levelRafRef.current) cancelAnimationFrame(levelRafRef.current);
      audioCtxRef.current?.close().catch(() => {});
      simRef.current?.dispose();
    };
  }, []);

  // Mic level metering loop
  useEffect(() => {
    if (!audioStream || micMuted) {
      setMicLevel(0);
      return;
    }

    let cancelled = false;
    try {
      const ctx = audioCtxRef.current ?? new AudioContext();
      audioCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      const source = ctx.createMediaStreamSource(audioStream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (cancelled) return;
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / data.length);
        setMicLevel(Math.min(1, rms * 3.8));
        levelRafRef.current = requestAnimationFrame(tick);
      };
      tick();

      return () => {
        cancelled = true;
        if (levelRafRef.current) cancelAnimationFrame(levelRafRef.current);
        source.disconnect();
      };
    } catch {
      return;
    }
  }, [audioStream, micMuted]);

  useEffect(() => {
    if (!audioStreamRef.current) return;
    for (const track of audioStreamRef.current.getAudioTracks()) {
      track.enabled = !micMuted;
    }
  }, [micMuted]);

  const refreshDevices = useCallback(async (): Promise<VideoDeviceOption[]> => {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const cams = list
        .filter((d) => d.kind === 'videoinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Camera ${idx + 1}`,
          facingHint: classifyDeviceLabel(d.label || ''),
        }));
      setVideoDevices(cams);
      return cams;
    } catch {
      return [];
    }
  }, []);

  const attachStream = useCallback(async (role: CameraRole, stream: MediaStream) => {
    const video = role === 'front' ? frontVideoRef.current : backVideoRef.current;
    const prev = role === 'front' ? frontStreamRef.current : backStreamRef.current;
    if (prev && prev !== stream) stopStream(prev);
    if (role === 'front') {
      frontStreamRef.current = stream;
    } else {
      backStreamRef.current = stream;
    }
    if (video) {
      video.removeAttribute('src');
      video.muted = true;
      video.playsInline = true;
      video.autoplay = true;
      video.srcObject = stream;
      try {
        await video.play();
      } catch {
        video.onloadedmetadata = () => {
          video.play().catch(() => {});
        };
      }
    }
  }, []);

  const tryOpenStream = useCallback(
    async (
      constraintsList: MediaTrackConstraints[]
    ): Promise<{ stream: MediaStream | null; lastError: unknown }> => {
      let lastError: unknown = null;
      for (const video of constraintsList) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
          return { stream, lastError: null };
        } catch (err) {
          lastError = err;
          const name = err && typeof err === 'object' && 'name' in err ? String((err as { name?: unknown }).name) : '';
          if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
            return { stream: null, lastError: err };
          }
        }
      }
      return { stream: null, lastError };
    },
    []
  );

  const flipSingleHardwareCamera = useCallback(async () => {
    if (isFlippingRef.current) return;
    isFlippingRef.current = true;

    try {
      const currentRole = activeSingleRoleRef.current;
      const nextRole: CameraRole = currentRole === 'back' ? 'front' : 'back';
      const currentVideo = currentRole === 'front' ? frontVideoRef.current : backVideoRef.current;
      const currentHold = currentRole === 'front' ? frontHoldCanvasRef.current : backHoldCanvasRef.current;
      const nextHold = nextRole === 'front' ? frontHoldCanvasRef.current : backHoldCanvasRef.current;

      // Freeze current lens cleanly before releasing its track
      if (currentVideo && currentHold && captureVideoFrame(currentVideo, currentHold)) {
        if (currentRole === 'front') setHoldFront(true);
        else setHoldBack(true);
      }

      // Freeze destination lens if it already has a previous real snapshot (zero black flicker!)
      if (nextHold && nextHold.width > 0 && nextHold.height > 0) {
        if (nextRole === 'front') setHoldFront(true);
        else setHoldBack(true);
      }

      if (currentRole === 'front') {
        stopStream(frontStreamRef.current);
        frontStreamRef.current = null;
      } else {
        stopStream(backStreamRef.current);
        backStreamRef.current = null;
      }

      await delay(90);

      const nextFacing = nextRole === 'front' ? 'user' : 'environment';
      const attempt = await tryOpenStream([
        buildIdealConstraints({ facingMode: nextFacing }, qualityTier, true),
        buildIdealConstraints({ facingMode: nextFacing }, 'ultra-low', true),
        { facingMode: { exact: nextFacing } },
        { facingMode: nextFacing },
      ]);

      if (!attempt.stream) {
        setStatusNote(describeMediaError(attempt.lastError));
        return;
      }

      const track = attempt.stream.getVideoTracks()[0];
      const settings = track.getSettings();
      await attachStream(nextRole, attempt.stream);

      const nextVideo = nextRole === 'front' ? frontVideoRef.current : backVideoRef.current;
      if (nextVideo) {
        await waitForFirstFrame(nextVideo, 1500);
        // Save fresh real frame immediately too
        if (nextHold) captureVideoFrame(nextVideo, nextHold);
      }

      activeSingleRoleRef.current = nextRole;
      // Release hold on the newly active LIVE lens while keeping opposite lens frozen on its real latest frame
      if (nextRole === 'front') {
        setHoldFront(false);
        setFrontConfig((prev) => ({
          ...prev,
          kind: 'camera',
          deviceId: settings.deviceId ?? prev.deviceId,
          label: track.label || 'Front Camera',
          mirror: true,
        }));
      } else {
        setHoldBack(false);
        setBackConfig((prev) => ({
          ...prev,
          kind: 'camera',
          deviceId: settings.deviceId ?? prev.deviceId,
          label: track.label || 'Back Camera',
          mirror: false,
        }));
      }
    } finally {
      isFlippingRef.current = false;
    }
  }, [attachStream, qualityTier, tryOpenStream]);

  // Hands-free Live Dual-Sync interval when browser allows only 1 live camera
  useEffect(() => {
    if (!dualSyncActive || hardwareMode !== 'single-blocked') return;
    const id = window.setInterval(() => {
      if (!isFlippingRef.current) {
        flipSingleHardwareCamera();
      }
    }, Math.max(1200, dualSyncIntervalMs));
    return () => window.clearInterval(id);
  }, [dualSyncActive, dualSyncIntervalMs, flipSingleHardwareCamera, hardwareMode]);

  const toggleDualSync = useCallback(() => {
    setDualSyncActive((prev) => {
      const next = !prev;
      if (next) {
        setStatusNote(
          `Auto Dual-Sync on: alternating front and back every ${(dualSyncIntervalMs / 1000).toFixed(1)}s with no black flash.`
        );
      } else {
        setStatusNote('Auto Dual-Sync paused.');
      }
      return next;
    });
  }, [dualSyncIntervalMs]);

  const enableDualCameras = useCallback(
    async (tierOverride?: DualCameraTier) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setHardwareMode('denied');
        setStatusNote('Camera API not available here. Open this URL in Chrome or Safari over HTTPS.');
        return;
      }

      const activeTier = tierOverride ?? qualityTier;
      if (tierOverride) setQualityTier(tierOverride);

      setIsRequesting(true);
      setStatusNote(null);
      setDualSyncActive(false);
      setHoldFront(false);
      setHoldBack(false);

      try {
        stopStream(frontStreamRef.current);
        stopStream(backStreamRef.current);
        frontStreamRef.current = null;
        backStreamRef.current = null;

        // 1. Open BACK camera immediately on user tap gesture
        const backAttempt = await tryOpenStream([
          buildIdealConstraints({ facingMode: 'environment' }, activeTier, true),
          { facingMode: { exact: 'environment' } },
          buildIdealConstraints({ facingMode: 'environment' }, 'eco', false),
          { facingMode: 'user' },
          true as unknown as MediaTrackConstraints,
        ]);

        let backStream = backAttempt.stream;
        let firstError = backAttempt.lastError;
        let frontStream: MediaStream | null = null;

        if (backStream) {
          const track = backStream.getVideoTracks()[0];
          const facing = track.getSettings().facingMode;
          const labelHint = classifyDeviceLabel(track.label || '');
          if (facing === 'user' || labelHint === 'front') {
            frontStream = backStream;
            backStream = null;
          }
        }

        if (!backStream && !frontStream) {
          setHardwareMode('denied');
          setStatusNote(describeMediaError(firstError));
          return;
        }

        // Enumerate devices with permission unlocked
        const cams = await refreshDevices();
        const usedId = (backStream ?? frontStream)?.getVideoTracks()[0]?.getSettings().deviceId ?? null;
        const neededRole: CameraRole = backStream ? 'front' : 'back';
        const candidate = pickBestCamera(cams, neededRole, usedId);
        let secondError: unknown = null;

        // 2. Attempt concurrent second lens (eco -> ultra-low 320x240 @ 15fps -> explicit deviceId)
        if (cams.length >= 2) {
          const secondAttempt = await tryOpenStream([
            buildIdealConstraints({ facingMode: neededRole === 'front' ? 'user' : 'environment' }, 'eco', true),
            buildIdealConstraints({ facingMode: neededRole === 'front' ? 'user' : 'environment' }, 'ultra-low', true),
            ...(candidate
              ? [
                  buildIdealConstraints({ deviceId: candidate.deviceId }, 'ultra-low', true),
                  buildIdealConstraints({ deviceId: candidate.deviceId }, 'eco', true),
                ]
              : []),
          ]);

          secondError = secondAttempt.lastError;
          if (secondAttempt.stream) {
            const newId = secondAttempt.stream.getVideoTracks()[0]?.getSettings().deviceId ?? null;
            if (!usedId || newId !== usedId) {
              if (neededRole === 'front') frontStream = secondAttempt.stream;
              else backStream = secondAttempt.stream;
            } else {
              stopStream(secondAttempt.stream);
            }
          }
        }

        // 3. Last-resort concurrent trick: release both and try ultra-low 320x240 @ 15fps
        // opening explicit deviceId FRONT first, then BACK (some Snapdragon/Android ISPs allow only this order!)
        if ((!frontStream || !backStream) && cams.length >= 2) {
          const fDev = pickBestCamera(cams, 'front');
          const bDev = pickBestCamera(cams, 'back', fDev?.deviceId);
          if (fDev && bDev && fDev.deviceId !== bDev.deviceId) {
            stopStream(backStream);
            stopStream(frontStream);
            backStream = null;
            frontStream = null;
            await delay(140);

            const revFront = await tryOpenStream([
              buildIdealConstraints({ deviceId: fDev.deviceId }, 'ultra-low', true),
            ]);
            if (revFront.stream) {
              await delay(120);
              const revBack = await tryOpenStream([
                buildIdealConstraints({ deviceId: bDev.deviceId }, 'ultra-low', true),
              ]);
              if (revBack.stream) {
                frontStream = revFront.stream;
                backStream = revBack.stream;
                secondError = null;
              } else {
                secondError = revBack.lastError;
                // Keep revFront or reopen preferred back below
                stopStream(revFront.stream);
              }
            }
          }
        }

        // If reversed ultra-low test didn't unlock dual, reopen preferred Back lens cleanly
        if (!backStream && !frontStream) {
          const fallback = await tryOpenStream([
            buildIdealConstraints({ facingMode: 'environment' }, activeTier, true),
            { facingMode: 'environment' },
            { facingMode: 'user' },
            true as unknown as MediaTrackConstraints,
          ]);
          if (fallback.stream) {
            const track = fallback.stream.getVideoTracks()[0];
            if (track.getSettings().facingMode === 'user' || classifyDeviceLabel(track.label || '') === 'front') {
              frontStream = fallback.stream;
            } else {
              backStream = fallback.stream;
            }
          }
        }

        // Attach live streams
        if (backStream) {
          const t = backStream.getVideoTracks()[0];
          await attachStream('back', backStream);
          setBackConfig((prev) => ({
            ...prev,
            kind: 'camera',
            deviceId: t.getSettings().deviceId ?? prev.deviceId,
            label: t.label || 'Back Camera',
            mirror: false,
          }));
        }

        if (frontStream) {
          const t = frontStream.getVideoTracks()[0];
          await attachStream('front', frontStream);
          setFrontConfig((prev) => ({
            ...prev,
            kind: 'camera',
            deviceId: t.getSettings().deviceId ?? prev.deviceId,
            label: t.label || 'Front Camera',
            mirror: true,
          }));
        }

        // 4. Acquire microphone independently
        try {
          const mic = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
            video: false,
          });
          stopStream(audioStreamRef.current);
          audioStreamRef.current = mic;
          for (const tr of mic.getAudioTracks()) {
            tr.enabled = !micMuted;
          }
          setAudioStream(mic);
        } catch {
          // Video continues silently
        }

        // 5. Set honest final hardware mode
        if (frontStream && backStream) {
          setHardwareMode('dual-live');
          setStatusNote('Both front and back cameras are streaming live together.');
        } else if (frontStream || backStream) {
          const liveRole: CameraRole = backStream ? 'back' : 'front';
          activeSingleRoleRef.current = liveRole;
          if (cams.length >= 2) {
            setHardwareMode('single-blocked');
            // Pre-capture one real frame from the active lens immediately
            const activeVid = liveRole === 'front' ? frontVideoRef.current : backVideoRef.current;
            const activeHold = liveRole === 'front' ? frontHoldCanvasRef.current : backHoldCanvasRef.current;
            if (activeVid && activeHold) {
              waitForFirstFrame(activeVid, 1200).then(() => captureVideoFrame(activeVid, activeHold));
            }
            const errName =
              secondError && typeof secondError === 'object' && 'name' in secondError
                ? ` (${String((secondError as { name?: unknown }).name)})`
                : '';
            setStatusNote(
              `This browser only allows one active camera stream${errName}. Use Auto Dual-Sync or Snap Other Lens to record both real angles seamlessly.`
            );
          } else {
            setHardwareMode('single-device');
            setStatusNote('Only one camera detected on this device.');
          }
        } else {
          setHardwareMode('denied');
          setStatusNote(describeMediaError(firstError));
        }
      } finally {
        setIsRequesting(false);
      }
    },
    [attachStream, micMuted, qualityTier, refreshDevices, tryOpenStream]
  );

  const stopAllCameras = useCallback(() => {
    setDualSyncActive(false);
    stopStream(frontStreamRef.current);
    stopStream(backStreamRef.current);
    stopStream(audioStreamRef.current);
    frontStreamRef.current = null;
    backStreamRef.current = null;
    audioStreamRef.current = null;
    setAudioStream(null);
    setHoldFront(false);
    setHoldBack(false);
    setHardwareMode('preview');
    if (frontVideoRef.current) frontVideoRef.current.srcObject = null;
    if (backVideoRef.current) backVideoRef.current.srcObject = null;
    setFrontConfig((prev) => ({
      ...prev,
      kind: 'preview',
      label: 'Front Preview',
      deviceId: null,
    }));
    setBackConfig((prev) => ({
      ...prev,
      kind: 'preview',
      label: 'Back Preview',
      deviceId: null,
    }));
    setStatusNote('Cameras stopped.');
  }, []);

  const setSlotDevice = useCallback(
    async (role: CameraRole, deviceId: string) => {
      if (!navigator.mediaDevices?.getUserMedia) return;
      const attempt = await tryOpenStream([
        buildIdealConstraints({ deviceId }, qualityTier, true),
        buildIdealConstraints({ deviceId }, 'ultra-low', true),
        { deviceId: { exact: deviceId } },
      ]);
      if (!attempt.stream) {
        setStatusNote(describeMediaError(attempt.lastError));
        return;
      }
      const track = attempt.stream.getVideoTracks()[0];
      await attachStream(role, attempt.stream);
      if (role === 'front') setHoldFront(false);
      else setHoldBack(false);

      const updater = (prev: CameraSlotConfig): CameraSlotConfig => ({
        ...prev,
        kind: 'camera',
        deviceId,
        label: track.label || (role === 'front' ? 'Front Camera' : 'Back Camera'),
      });
      if (role === 'front') setFrontConfig(updater);
      else setBackConfig(updater);

      if (frontStreamRef.current && backStreamRef.current) {
        setHardwareMode('dual-live');
        setDualSyncActive(false);
        setStatusNote('Both cameras are now live together.');
      } else {
        setStatusNote(null);
      }
    },
    [attachStream, qualityTier, tryOpenStream]
  );

  const setSlotKind = useCallback((role: CameraRole, kind: CameraSourceKind) => {
    if (kind === 'preview') {
      if (role === 'front') {
        stopStream(frontStreamRef.current);
        frontStreamRef.current = null;
        setHoldFront(false);
        if (frontVideoRef.current) {
          frontVideoRef.current.srcObject = null;
          frontVideoRef.current.removeAttribute('src');
        }
        setFrontConfig((prev) => ({ ...prev, kind: 'preview', label: 'Front Preview', deviceId: null }));
      } else {
        stopStream(backStreamRef.current);
        backStreamRef.current = null;
        setHoldBack(false);
        if (backVideoRef.current) {
          backVideoRef.current.srcObject = null;
          backVideoRef.current.removeAttribute('src');
        }
        setBackConfig((prev) => ({ ...prev, kind: 'preview', label: 'Back Preview', deviceId: null }));
      }
    }
  }, []);

  const setSlotFile = useCallback((role: CameraRole, file: File) => {
    const url = URL.createObjectURL(file);
    const video = role === 'front' ? frontVideoRef.current : backVideoRef.current;
    if (role === 'front') {
      stopStream(frontStreamRef.current);
      frontStreamRef.current = null;
      setHoldFront(false);
      if (frontFileUrlRef.current) URL.revokeObjectURL(frontFileUrlRef.current);
      frontFileUrlRef.current = url;
    } else {
      stopStream(backStreamRef.current);
      backStreamRef.current = null;
      setHoldBack(false);
      if (backFileUrlRef.current) URL.revokeObjectURL(backFileUrlRef.current);
      backFileUrlRef.current = url;
    }
    if (video) {
      video.srcObject = null;
      video.src = url;
      video.loop = true;
      video.muted = true;
      video.play().catch(() => {});
    }
    const cleanName = file.name.replace(/\.[^/.]+$/, '').slice(0, 26);
    const updater = (prev: CameraSlotConfig): CameraSlotConfig => ({
      ...prev,
      kind: 'file',
      label: cleanName || 'Video Clip',
      mirror: false,
      deviceId: null,
    });
    if (role === 'front') setFrontConfig(updater);
    else setBackConfig(updater);
    setStatusNote(`Loaded ${file.name} into ${role === 'front' ? 'Front' : 'Back'} slot.`);
  }, []);

  const toggleMirror = useCallback((role: CameraRole) => {
    const updater = (prev: CameraSlotConfig): CameraSlotConfig => ({ ...prev, mirror: !prev.mirror });
    if (role === 'front') setFrontConfig(updater);
    else setBackConfig(updater);
  }, []);

  const setZoom = useCallback((role: CameraRole, zoom: number) => {
    const clamped = Math.max(1, Math.min(2.5, zoom));
    const updater = (prev: CameraSlotConfig): CameraSlotConfig => ({ ...prev, zoom: clamped });
    if (role === 'front') setFrontConfig(updater);
    else setBackConfig(updater);
  }, []);

  const toggleMicMute = useCallback(() => {
    setMicMuted((m) => !m);
  }, []);

  const clearStatusNote = useCallback(() => setStatusNote(null), []);

  const camerasActive = frontConfig.kind === 'camera' || backConfig.kind === 'camera';
  const bothCamerasLive = frontConfig.kind === 'camera' && backConfig.kind === 'camera';

  return {
    frontConfig,
    backConfig,
    videoDevices,
    audioStream,
    micMuted,
    micLevel,
    camerasActive,
    bothCamerasLive,
    isRequesting,
    hardwareMode,
    qualityTier,
    setQualityTier,
    dualSyncActive,
    dualSyncIntervalMs,
    setDualSyncIntervalMs,
    toggleDualSync,
    statusNote,
    frontHoldCanvasRef,
    backHoldCanvasRef,
    holdFront,
    holdBack,
    simRef,
    frontVideoRef,
    backVideoRef,
    enableDualCameras,
    stopAllCameras,
    flipSingleHardwareCamera,
    setSlotDevice,
    setSlotKind,
    setSlotFile,
    toggleMirror,
    setZoom,
    toggleMicMute,
    clearStatusNote,
  };
}

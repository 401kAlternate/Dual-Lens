export type CameraRole = 'front' | 'back';

export type CameraSourceKind = 'camera' | 'file' | 'preview';

export interface CameraSlotConfig {
  role: CameraRole;
  kind: CameraSourceKind;
  deviceId: string | null;
  label: string;
  mirror: boolean;
  zoom: number;
}

export type LayoutMode =
  | 'split-v'
  | 'split-h'
  | 'pip-rect'
  | 'pip-circle'
  | 'solo'
  | 'card-stack';

export type TransitionId =
  | 'cut'
  | 'crossfade'
  | 'wipe-left'
  | 'wipe-up'
  | 'zoom-morph'
  | 'flip-3d'
  | 'iris'
  | 'flash'
  | 'glitch'
  | 'whip-pan';

export type FilterTarget = 'both' | 'main' | 'secondary';

export type FilterId =
  | 'natural'
  | 'kodak-warm'
  | 'cine-teal'
  | 'noir'
  | 'matte-film'
  | 'fuji-fade'
  | 'sepia'
  | 'vivid'
  | 'vapor'
  | 'crt-retro'
  | 'infrared'
  | 'duotone';

export interface FilterAdjustments {
  intensity: number; // 0..100
  brightness: number; // -40..40
  contrast: number; // -40..40
  saturation: number; // -100..100
  vignette: number; // 0..100
  grain: number; // 0..100
}

export type AspectRatioId = '16:9' | '9:16' | '1:1';

export type GridOverlay = 'off' | 'thirds' | 'crosshair';

export type InspectorTab = 'filters' | 'transitions' | 'layout' | 'cameras';

export interface PipPosition {
  x: number; // normalized 0..1 center
  y: number; // normalized 0..1 center
  scale: number; // 0.18..0.44 relative to canvas min dimension / width
}

export interface TimelineMarker {
  id: string;
  timeSec: number;
  kind: 'transition' | 'swap' | 'filter' | 'layout';
  label: string;
}

export interface RecordedTake {
  id: string;
  title: string;
  createdAt: number;
  durationSec: number;
  sizeBytes: number;
  mimeType: string;
  aspectRatio: AspectRatioId;
  width: number;
  height: number;
  blob: Blob;
  url: string;
  thumbnailUrl: string;
  markers: TimelineMarker[];
}

export interface ActiveTransitionState {
  id: TransitionId;
  startedAt: number;
  durationMs: number;
  fromMain: CameraRole;
  toMain: CameraRole;
  fromLayout: LayoutMode;
  toLayout: LayoutMode;
  isSwap: boolean;
}

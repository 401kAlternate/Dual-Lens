import type {
  AspectRatioId,
  FilterAdjustments,
  FilterId,
  LayoutMode,
  TransitionId,
} from '../types';

export interface AspectPreset {
  id: AspectRatioId;
  label: string;
  width: number;
  height: number;
  description: string;
}

export const ASPECT_PRESETS: AspectPreset[] = [
  { id: '16:9', label: '16:9', width: 1280, height: 720, description: 'Landscape' },
  { id: '9:16', label: '9:16', width: 720, height: 1280, description: 'Vertical' },
  { id: '1:1', label: '1:1', width: 1080, height: 1080, description: 'Square' },
];

export interface LayoutPreset {
  id: LayoutMode;
  label: string;
  shortLabel: string;
  hotkey: string;
}

export const LAYOUT_PRESETS: LayoutPreset[] = [
  { id: 'split-v', label: 'Side by Side', shortLabel: 'Split', hotkey: '1' },
  { id: 'split-h', label: 'Top & Bottom', shortLabel: 'Stack', hotkey: '2' },
  { id: 'pip-rect', label: 'Picture in Picture', shortLabel: 'PiP', hotkey: '3' },
  { id: 'pip-circle', label: 'Bubble Cam', shortLabel: 'Bubble', hotkey: '4' },
  { id: 'solo', label: 'Full Single', shortLabel: 'Solo', hotkey: '5' },
  { id: 'card-stack', label: 'Floating Card', shortLabel: 'Card', hotkey: '6' },
];

export interface TransitionPreset {
  id: TransitionId;
  label: string;
  description: string;
}

export const TRANSITION_PRESETS: TransitionPreset[] = [
  { id: 'crossfade', label: 'Crossfade', description: 'Smooth optical dissolve' },
  { id: 'wipe-left', label: 'Wipe Left', description: 'Clean directional edge wipe' },
  { id: 'wipe-up', label: 'Wipe Up', description: 'Vertical shutter reveal' },
  { id: 'zoom-morph', label: 'Zoom Morph', description: 'Punch-in lens transition' },
  { id: 'flip-3d', label: 'Lens Flip', description: 'Horizontal card flip' },
  { id: 'iris', label: 'Iris Circle', description: 'Aperture ring reveal' },
  { id: 'whip-pan', label: 'Whip Pan', description: 'Fast horizontal swipe' },
  { id: 'flash', label: 'Flash Cut', description: 'Exposure burst swap' },
  { id: 'glitch', label: 'RGB Slice', description: 'Horizontal signal slice' },
  { id: 'cut', label: 'Hard Cut', description: 'Instant camera switch' },
];

export interface FilterPreset {
  id: FilterId;
  label: string;
  cssBase: string;
  /** Subtle swatch CSS gradient for filter preview when needed */
  swatchTint: string;
  /** Optional canvas overlay tint color & blend mode */
  overlay?: {
    color: string;
    blend: GlobalCompositeOperation;
    alpha: number;
  };
  /** Optional second pass highlight/shadow tone */
  secondaryOverlay?: {
    color: string;
    blend: GlobalCompositeOperation;
    alpha: number;
  };
  scanlines?: boolean;
  chromatic?: boolean;
  duotone?: [string, string]; // [dark, light]
}

export const FILTER_PRESETS: FilterPreset[] = [
  {
    id: 'natural',
    label: 'Natural',
    cssBase: 'none',
    swatchTint: 'linear-gradient(135deg, #4b5563 0%, #9ca3af 100%)',
  },
  {
    id: 'kodak-warm',
    label: 'Kodak Warm',
    cssBase: 'contrast(1.06) saturate(1.18) sepia(0.2) brightness(1.02)',
    swatchTint: 'linear-gradient(135deg, #7c4a21 0%, #d99b52 100%)',
    overlay: { color: 'rgba(245, 166, 72, 0.22)', blend: 'soft-light', alpha: 0.7 },
  },
  {
    id: 'cine-teal',
    label: 'Cine Teal',
    cssBase: 'contrast(1.14) saturate(0.92) brightness(0.96)',
    swatchTint: 'linear-gradient(135deg, #163a47 0%, #d28a58 100%)',
    overlay: { color: 'rgba(24, 96, 118, 0.35)', blend: 'color', alpha: 0.5 },
    secondaryOverlay: { color: 'rgba(235, 148, 86, 0.16)', blend: 'soft-light', alpha: 0.65 },
  },
  {
    id: 'noir',
    label: 'Noir',
    cssBase: 'grayscale(1) contrast(1.28) brightness(0.96)',
    swatchTint: 'linear-gradient(135deg, #111315 0%, #9ca3af 100%)',
  },
  {
    id: 'matte-film',
    label: 'Matte Film',
    cssBase: 'contrast(0.88) saturate(0.82) brightness(1.06) sepia(0.08)',
    swatchTint: 'linear-gradient(135deg, #3e3a37 0%, #a59d93 100%)',
    overlay: { color: 'rgba(38, 36, 42, 0.25)', blend: 'lighten', alpha: 0.65 },
  },
  {
    id: 'fuji-fade',
    label: 'Fuji Fade',
    cssBase: 'contrast(1.04) saturate(0.95) hue-rotate(-6deg) brightness(1.04)',
    swatchTint: 'linear-gradient(135deg, #2b4a42 0%, #b5cab8 100%)',
    overlay: { color: 'rgba(92, 168, 134, 0.2)', blend: 'soft-light', alpha: 0.7 },
  },
  {
    id: 'sepia',
    label: 'Sepia',
    cssBase: 'sepia(0.88) contrast(1.06) brightness(0.97)',
    swatchTint: 'linear-gradient(135deg, #43321e 0%, #c6a57d 100%)',
  },
  {
    id: 'vivid',
    label: 'Vivid',
    cssBase: 'contrast(1.16) saturate(1.48) brightness(1.03)',
    swatchTint: 'linear-gradient(135deg, #8e3b2e 0%, #2a7886 100%)',
  },
  {
    id: 'vapor',
    label: 'Vapor',
    cssBase: 'contrast(1.08) saturate(1.18) hue-rotate(-14deg)',
    swatchTint: 'linear-gradient(135deg, #4a2a5b 0%, #c96f8f 100%)',
    overlay: { color: 'rgba(138, 86, 178, 0.28)', blend: 'soft-light', alpha: 0.75 },
    secondaryOverlay: { color: 'rgba(229, 118, 146, 0.16)', blend: 'screen', alpha: 0.45 },
  },
  {
    id: 'crt-retro',
    label: 'CRT Retro',
    cssBase: 'contrast(1.15) saturate(1.1) brightness(0.98)',
    swatchTint: 'linear-gradient(135deg, #1d2830 0%, #637c86 100%)',
    scanlines: true,
    chromatic: true,
  },
  {
    id: 'infrared',
    label: 'Infrared',
    cssBase: 'hue-rotate(155deg) saturate(1.35) contrast(1.18)',
    swatchTint: 'linear-gradient(135deg, #5e2234 0%, #d87a8c 100%)',
  },
  {
    id: 'duotone',
    label: 'Duotone',
    cssBase: 'grayscale(1) contrast(1.22)',
    swatchTint: 'linear-gradient(135deg, #1c222d 0%, #e09145 100%)',
    overlay: { color: '#e09145', blend: 'multiply', alpha: 0.85 },
    secondaryOverlay: { color: '#1c222d', blend: 'lighten', alpha: 0.65 },
  },
];

export const DEFAULT_ADJUSTMENTS: FilterAdjustments = {
  intensity: 100,
  brightness: 0,
  contrast: 0,
  saturation: 0,
  vignette: 18,
  grain: 0,
};

export function getFilterPreset(id: FilterId): FilterPreset {
  return FILTER_PRESETS.find((f) => f.id === id) ?? FILTER_PRESETS[0];
}

export function getTransitionPreset(id: TransitionId): TransitionPreset {
  return TRANSITION_PRESETS.find((t) => t.id === id) ?? TRANSITION_PRESETS[0];
}

export function getAspectPreset(id: AspectRatioId): AspectPreset {
  return ASPECT_PRESETS.find((a) => a.id === id) ?? ASPECT_PRESETS[0];
}

/** Build a CSS filter string blending a filter preset with user adjustments. */
export function buildCssFilter(
  preset: FilterPreset,
  adjustments: FilterAdjustments
): string {
  const parts: string[] = [];
  const t = Math.max(0, Math.min(1, adjustments.intensity / 100));

  if (preset.id !== 'natural' && preset.cssBase !== 'none' && t > 0) {
    // Interpolate numeric filter tokens toward their identity values
    const interpolated = preset.cssBase.replace(
      /([a-z-]+)\(([-\d.]+)(deg)?\)/g,
      (_match, fn: string, numStr: string, unit: string | undefined) => {
        const val = parseFloat(numStr);
        let identity = 1;
        if (fn === 'grayscale' || fn === 'sepia' || fn === 'hue-rotate') {
          identity = 0;
        }
        const blended = identity + (val - identity) * t;
        return `${fn}(${blended.toFixed(3)}${unit ?? ''})`;
      }
    );
    parts.push(interpolated);
  }

  if (adjustments.brightness !== 0) {
    parts.push(`brightness(${(1 + adjustments.brightness / 100).toFixed(2)})`);
  }
  if (adjustments.contrast !== 0) {
    parts.push(`contrast(${(1 + adjustments.contrast / 100).toFixed(2)})`);
  }
  if (adjustments.saturation !== 0) {
    parts.push(`saturate(${(1 + adjustments.saturation / 100).toFixed(2)})`);
  }

  return parts.length > 0 ? parts.join(' ') : 'none';
}

import type {
  ActiveTransitionState,
  CameraRole,
  CameraSlotConfig,
  FilterAdjustments,
  FilterId,
  FilterTarget,
  LayoutMode,
  PipPosition,
} from '../types';
import { buildCssFilter, getFilterPreset } from './presets';

export type DrawableSource =
  | HTMLVideoElement
  | HTMLCanvasElement
  | null;

export interface RenderFrameParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  timeMs: number;
  frontSource: DrawableSource;
  backSource: DrawableSource;
  frontConfig: CameraSlotConfig;
  backConfig: CameraSlotConfig;
  mainRole: CameraRole;
  layout: LayoutMode;
  pip: PipPosition;
  filterId: FilterId;
  filterTarget: FilterTarget;
  adjustments: FilterAdjustments;
  transition: ActiveTransitionState | null;
  dividerGap: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutQuint(t: number): number {
  return 1 - Math.pow(1 - t, 5);
}

function isSourceReady(src: DrawableSource): boolean {
  if (!src) return false;
  if (src instanceof HTMLVideoElement) {
    return src.readyState >= 2 && src.videoWidth > 0 && src.videoHeight > 0;
  }
  return src.width > 0 && src.height > 0;
}

function getSourceDims(src: DrawableSource): { w: number; h: number } {
  if (!src) return { w: 0, h: 0 };
  if (src instanceof HTMLVideoElement) {
    return { w: src.videoWidth, h: src.videoHeight };
  }
  return { w: src.width, h: src.height };
}

export function computePipRect(
  width: number,
  height: number,
  layout: LayoutMode,
  pip: PipPosition
): Rect | null {
  if (layout !== 'pip-rect' && layout !== 'pip-circle' && layout !== 'card-stack') {
    return null;
  }
  const minDim = Math.min(width, height);
  if (layout === 'pip-circle') {
    const size = Math.round(minDim * Math.max(0.2, Math.min(0.48, pip.scale * 1.15)));
    const margin = size / 2 + 18;
    const cx = Math.max(margin, Math.min(width - margin, pip.x * width));
    const cy = Math.max(margin, Math.min(height - margin, pip.y * height));
    return { x: cx - size / 2, y: cy - size / 2, w: size, h: size };
  }

  const aspect = layout === 'card-stack' ? (height > width ? 0.72 : 1.38) : width / height;
  const baseW =
    layout === 'card-stack'
      ? minDim * Math.max(0.28, Math.min(0.55, pip.scale * 1.5))
      : width * Math.max(0.2, Math.min(0.42, pip.scale * 1.08));
  const w = Math.round(baseW);
  const h = Math.round(w / (layout === 'card-stack' ? aspect : Math.max(0.6, Math.min(1.85, aspect))));
  const pad = 18;
  const cx = Math.max(w / 2 + pad, Math.min(width - w / 2 - pad, pip.x * width));
  const cy = Math.max(h / 2 + pad, Math.min(height - h / 2 - pad, pip.y * height));
  return { x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w, h };
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export class DualCamCompositor {
  private fromCanvas: HTMLCanvasElement;
  private fromCtx: CanvasRenderingContext2D;
  private toCanvas: HTMLCanvasElement;
  private toCtx: CanvasRenderingContext2D;
  private grainCanvas: HTMLCanvasElement;
  private lastGrainUpdate = 0;

  constructor() {
    this.fromCanvas = document.createElement('canvas');
    this.fromCtx = this.fromCanvas.getContext('2d')!;
    this.toCanvas = document.createElement('canvas');
    this.toCtx = this.toCanvas.getContext('2d')!;
    this.grainCanvas = document.createElement('canvas');
    this.grainCanvas.width = 160;
    this.grainCanvas.height = 160;
    this.generateGrain();
  }

  private ensureBuffers(width: number, height: number) {
    if (this.fromCanvas.width !== width || this.fromCanvas.height !== height) {
      this.fromCanvas.width = width;
      this.fromCanvas.height = height;
      this.toCanvas.width = width;
      this.toCanvas.height = height;
    }
  }

  private generateGrain() {
    const gCtx = this.grainCanvas.getContext('2d');
    if (!gCtx) return;
    const { width, height } = this.grainCanvas;
    const img = gCtx.createImageData(width, height);
    const data = img.data;
    for (let i = 0; i < data.length; i += 4) {
      const v = Math.floor(Math.random() * 255);
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 28;
    }
    gCtx.putImageData(img, 0, 0);
  }

  private drawSourceCover(
    ctx: CanvasRenderingContext2D,
    src: DrawableSource,
    rect: Rect,
    mirror: boolean,
    zoom: number,
    applyFilter: boolean,
    filterId: FilterId,
    adjustments: FilterAdjustments
  ) {
    const preset = getFilterPreset(filterId);
    const filterActive = applyFilter;
    const intensity = Math.max(0, Math.min(1, adjustments.intensity / 100));

    if (!isSourceReady(src)) {
      ctx.fillStyle = '#14161a';
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
      return;
    }

    const { w: sw, h: sh } = getSourceDims(src);
    const targetRatio = rect.w / rect.h;
    const sourceRatio = sw / sh;
    let cropW = sw;
    let cropH = sh;

    if (sourceRatio > targetRatio) {
      cropW = sh * targetRatio;
    } else {
      cropH = sw / targetRatio;
    }

    const z = Math.max(1, Math.min(2.5, zoom));
    cropW /= z;
    cropH /= z;
    const sx = (sw - cropW) / 2;
    const sy = (sh - cropH) / 2;

    ctx.save();
    if (filterActive && 'filter' in ctx) {
      const css = buildCssFilter(preset, adjustments);
      if (css !== 'none') {
        try {
          ctx.filter = css;
        } catch {
          // Ignore unsupported canvas filter syntax on older mobile WebKit
        }
      }
    }

    try {
      if (mirror) {
        ctx.translate(rect.x + rect.w, rect.y);
        ctx.scale(-1, 1);
        ctx.drawImage(src!, sx, sy, cropW, cropH, 0, 0, rect.w, rect.h);
      } else {
        ctx.drawImage(src!, sx, sy, cropW, cropH, rect.x, rect.y, rect.w, rect.h);
      }
    } catch {
      ctx.fillStyle = '#14161a';
      ctx.fillRect(0, 0, rect.w, rect.h);
    }
    ctx.restore();

    if (!filterActive) return;

    // Extra compositor-side filter passes (color grades, scanlines, RGB offset)
    if (preset.chromatic && intensity > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.16 * intensity;
      const shift = Math.round(4 * intensity);
      if (mirror) {
        ctx.translate(rect.x + rect.w, rect.y);
        ctx.scale(-1, 1);
        ctx.drawImage(src!, sx, sy, cropW, cropH, shift, 0, rect.w, rect.h);
        ctx.drawImage(src!, sx, sy, cropW, cropH, -shift, 0, rect.w, rect.h);
      } else {
        ctx.drawImage(src!, sx, sy, cropW, cropH, rect.x + shift, rect.y, rect.w, rect.h);
        ctx.drawImage(src!, sx, sy, cropW, cropH, rect.x - shift, rect.y, rect.w, rect.h);
      }
      ctx.restore();
    }

    if (preset.overlay && intensity > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = preset.overlay.blend;
      ctx.globalAlpha = preset.overlay.alpha * intensity;
      ctx.fillStyle = preset.overlay.color;
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
      ctx.restore();
    }

    if (preset.secondaryOverlay && intensity > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = preset.secondaryOverlay.blend;
      ctx.globalAlpha = preset.secondaryOverlay.alpha * intensity;
      ctx.fillStyle = preset.secondaryOverlay.color;
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
      ctx.restore();
    }

    if (preset.scanlines && intensity > 0.05) {
      ctx.save();
      ctx.fillStyle = `rgba(0, 0, 0, ${0.2 * intensity})`;
      for (let y = Math.floor(rect.y); y < rect.y + rect.h; y += 4) {
        ctx.fillRect(rect.x, y, rect.w, 2);
      }
      ctx.restore();
    }
  }

  private renderScene(
    ctx: CanvasRenderingContext2D,
    params: RenderFrameParams,
    mainRole: CameraRole,
    layout: LayoutMode
  ) {
    const {
      width,
      height,
      frontSource,
      backSource,
      frontConfig,
      backConfig,
      pip,
      filterId,
      filterTarget,
      adjustments,
      dividerGap,
    } = params;

    ctx.fillStyle = '#0b0c0e';
    ctx.fillRect(0, 0, width, height);

    const secondaryRole: CameraRole = mainRole === 'back' ? 'front' : 'back';
    const mainSrc = mainRole === 'front' ? frontSource : backSource;
    const secSrc = secondaryRole === 'front' ? frontSource : backSource;
    const mainCfg = mainRole === 'front' ? frontConfig : backConfig;
    const secCfg = secondaryRole === 'front' ? frontConfig : backConfig;

    const filterMain = filterTarget === 'both' || filterTarget === 'main';
    const filterSec = filterTarget === 'both' || filterTarget === 'secondary';
    const gap = Math.max(0, dividerGap);

    if (layout === 'solo') {
      this.drawSourceCover(
        ctx,
        mainSrc,
        { x: 0, y: 0, w: width, h: height },
        mainCfg.mirror,
        mainCfg.zoom,
        filterMain,
        filterId,
        adjustments
      );
      return;
    }

    if (layout === 'split-v') {
      const halfW = (width - gap) / 2;
      this.drawSourceCover(
        ctx,
        mainSrc,
        { x: 0, y: 0, w: halfW, h: height },
        mainCfg.mirror,
        mainCfg.zoom,
        filterMain,
        filterId,
        adjustments
      );
      this.drawSourceCover(
        ctx,
        secSrc,
        { x: halfW + gap, y: 0, w: halfW, h: height },
        secCfg.mirror,
        secCfg.zoom,
        filterSec,
        filterId,
        adjustments
      );
      return;
    }

    if (layout === 'split-h') {
      const halfH = (height - gap) / 2;
      this.drawSourceCover(
        ctx,
        mainSrc,
        { x: 0, y: 0, w: width, h: halfH },
        mainCfg.mirror,
        mainCfg.zoom,
        filterMain,
        filterId,
        adjustments
      );
      this.drawSourceCover(
        ctx,
        secSrc,
        { x: 0, y: halfH + gap, w: width, h: halfH },
        secCfg.mirror,
        secCfg.zoom,
        filterSec,
        filterId,
        adjustments
      );
      return;
    }

    // Main full-bleed background for PiP / Bubble / Card Stack
    this.drawSourceCover(
      ctx,
      mainSrc,
      { x: 0, y: 0, w: width, h: height },
      mainCfg.mirror,
      mainCfg.zoom,
      filterMain,
      filterId,
      adjustments
    );

    const pipRect = computePipRect(width, height, layout, pip);
    if (!pipRect) return;

    ctx.save();
    if (layout === 'card-stack') {
      const cx = pipRect.x + pipRect.w / 2;
      const cy = pipRect.y + pipRect.h / 2;
      ctx.translate(cx, cy);
      ctx.rotate(-0.045);
      ctx.translate(-cx, -cy);
    }

    // Soft grounding shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = '#0e0f11';
    if (layout === 'pip-circle') {
      ctx.beginPath();
      ctx.arc(
        pipRect.x + pipRect.w / 2,
        pipRect.y + pipRect.h / 2,
        pipRect.w / 2,
        0,
        Math.PI * 2
      );
      ctx.fill();
    } else {
      roundedRectPath(ctx, pipRect.x, pipRect.y, pipRect.w, pipRect.h, layout === 'card-stack' ? 18 : 14);
      ctx.fill();
    }
    ctx.restore();

    // Clip secondary feed
    ctx.save();
    if (layout === 'pip-circle') {
      ctx.beginPath();
      ctx.arc(
        pipRect.x + pipRect.w / 2,
        pipRect.y + pipRect.h / 2,
        pipRect.w / 2,
        0,
        Math.PI * 2
      );
      ctx.clip();
    } else {
      roundedRectPath(ctx, pipRect.x, pipRect.y, pipRect.w, pipRect.h, layout === 'card-stack' ? 18 : 14);
      ctx.clip();
    }

    this.drawSourceCover(
      ctx,
      secSrc,
      pipRect,
      secCfg.mirror,
      secCfg.zoom,
      filterSec,
      filterId,
      adjustments
    );
    ctx.restore();

    // Crisp rim outline
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = layout === 'card-stack' ? 3 : 2.5;
    if (layout === 'pip-circle') {
      ctx.beginPath();
      ctx.arc(
        pipRect.x + pipRect.w / 2,
        pipRect.y + pipRect.h / 2,
        pipRect.w / 2 - 1,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    } else {
      roundedRectPath(
        ctx,
        pipRect.x + 1,
        pipRect.y + 1,
        pipRect.w - 2,
        pipRect.h - 2,
        layout === 'card-stack' ? 17 : 13
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawTransition(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    tr: ActiveTransitionState,
    rawProgress: number
  ) {
    const t = Math.max(0, Math.min(1, rawProgress));
    const ease = easeInOutCubic(t);

    switch (tr.id) {
      case 'cut': {
        ctx.drawImage(this.toCanvas, 0, 0);
        break;
      }

      case 'crossfade': {
        ctx.drawImage(this.fromCanvas, 0, 0);
        ctx.save();
        ctx.globalAlpha = ease;
        ctx.drawImage(this.toCanvas, 0, 0);
        ctx.restore();
        break;
      }

      case 'wipe-left': {
        ctx.drawImage(this.fromCanvas, 0, 0);
        const splitX = Math.round(width * (1 - ease));
        ctx.save();
        ctx.beginPath();
        ctx.rect(splitX, 0, width - splitX, height);
        ctx.clip();
        ctx.drawImage(this.toCanvas, 0, 0);
        ctx.restore();
        // Subtle crisp optical wipe seam
        if (t > 0.02 && t < 0.98) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
          ctx.fillRect(splitX - 1, 0, 2, height);
        }
        break;
      }

      case 'wipe-up': {
        ctx.drawImage(this.fromCanvas, 0, 0);
        const splitY = Math.round(height * (1 - ease));
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, splitY, width, height - splitY);
        ctx.clip();
        ctx.drawImage(this.toCanvas, 0, 0);
        ctx.restore();
        if (t > 0.02 && t < 0.98) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
          ctx.fillRect(0, splitY - 1, width, 2);
        }
        break;
      }

      case 'zoom-morph': {
        // Outgoing zooms slightly out while incoming punches in smoothly
        ctx.save();
        const fromScale = 1 + ease * 0.24;
        ctx.translate(width / 2, height / 2);
        ctx.scale(fromScale, fromScale);
        ctx.globalAlpha = 1 - ease;
        ctx.drawImage(this.fromCanvas, -width / 2, -height / 2);
        ctx.restore();

        ctx.save();
        const toScale = 1.28 - ease * 0.28;
        ctx.translate(width / 2, height / 2);
        ctx.scale(toScale, toScale);
        ctx.globalAlpha = ease;
        ctx.drawImage(this.toCanvas, -width / 2, -height / 2);
        ctx.restore();
        break;
      }

      case 'flip-3d': {
        ctx.fillStyle = '#090a0c';
        ctx.fillRect(0, 0, width, height);
        const isFirstHalf = t < 0.5;
        const scaleX = Math.max(0.02, Math.abs(Math.cos(t * Math.PI)));
        const src = isFirstHalf ? this.fromCanvas : this.toCanvas;
        ctx.save();
        ctx.translate(width / 2, height / 2);
        ctx.scale(scaleX, 0.96 + scaleX * 0.04);
        ctx.drawImage(src, -width / 2, -height / 2);
        // Subtle shade as card turns edge-on
        ctx.fillStyle = `rgba(0, 0, 0, ${(1 - scaleX) * 0.55})`;
        ctx.fillRect(-width / 2, -height / 2, width, height);
        ctx.restore();
        break;
      }

      case 'iris': {
        ctx.drawImage(this.fromCanvas, 0, 0);
        const maxR = Math.hypot(width / 2, height / 2);
        const r = easeOutQuint(t) * maxR;
        ctx.save();
        ctx.beginPath();
        ctx.arc(width / 2, height / 2, r, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(this.toCanvas, 0, 0);
        ctx.restore();
        if (t > 0.02 && t < 0.96) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(width / 2, height / 2, r, 0, Math.PI * 2);
          ctx.stroke();
        }
        break;
      }

      case 'whip-pan': {
        const offset = Math.round(ease * width);
        ctx.save();
        ctx.drawImage(this.fromCanvas, -offset, 0);
        ctx.drawImage(this.toCanvas, width - offset, 0);
        // Motion blur streaks at peak velocity
        const vel = Math.sin(t * Math.PI);
        if (vel > 0.15) {
          ctx.globalAlpha = vel * 0.28;
          ctx.drawImage(this.fromCanvas, -offset + 18 * vel, 0);
          ctx.drawImage(this.toCanvas, width - offset - 18 * vel, 0);
          ctx.fillStyle = `rgba(255, 255, 255, ${vel * 0.16})`;
          for (let i = 0; i < 6; i++) {
            const sy = ((i + 0.5) / 6) * height;
            ctx.fillRect(0, sy, width, 2);
          }
        }
        ctx.restore();
        break;
      }

      case 'flash': {
        const src = t < 0.48 ? this.fromCanvas : this.toCanvas;
        ctx.drawImage(src, 0, 0);
        const peak = 1 - Math.abs((t - 0.48) / 0.52);
        const flashAlpha = Math.max(0, Math.pow(peak, 1.5));
        ctx.fillStyle = `rgba(255, 252, 246, ${flashAlpha * 0.95})`;
        ctx.fillRect(0, 0, width, height);
        break;
      }

      case 'glitch': {
        ctx.drawImage(t < 0.5 ? this.fromCanvas : this.toCanvas, 0, 0);
        const intensity = Math.sin(t * Math.PI);
        const slices = 10;
        const sliceH = Math.ceil(height / slices);
        for (let i = 0; i < slices; i++) {
          const seed = Math.sin(i * 71.3 + Math.floor(t * 24) * 19.7);
          const pickTo = seed > (0.5 - t) * 1.4;
          const shift = Math.round(seed * 48 * intensity);
          const y = i * sliceH;
          ctx.drawImage(
            pickTo ? this.toCanvas : this.fromCanvas,
            0,
            y,
            width,
            sliceH,
            shift,
            y,
            width,
            sliceH
          );
        }
        // Subtle RGB tint band
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = `rgba(229, 57, 53, ${intensity * 0.18})`;
        ctx.fillRect(0, height * (0.2 + 0.5 * t), width, 16);
        ctx.restore();
        break;
      }
    }
  }

  public render(params: RenderFrameParams): { transitionDone: boolean } {
    const { ctx, width, height, timeMs, transition, adjustments } = params;
    let transitionDone = false;

    if (transition) {
      this.ensureBuffers(width, height);
      const elapsed = timeMs - transition.startedAt;
      const progress = elapsed / Math.max(1, transition.durationMs);

      if (progress >= 1) {
        this.renderScene(ctx, params, transition.toMain, transition.toLayout);
        transitionDone = true;
      } else {
        this.renderScene(this.fromCtx, params, transition.fromMain, transition.fromLayout);
        this.renderScene(this.toCtx, params, transition.toMain, transition.toLayout);
        this.drawTransition(ctx, width, height, transition, progress);
      }
    } else {
      this.renderScene(ctx, params, params.mainRole, params.layout);
    }

    // Global subtle vignette
    if (adjustments.vignette > 0) {
      const amt = (adjustments.vignette / 100) * 0.72;
      const rad = ctx.createRadialGradient(
        width / 2,
        height / 2,
        Math.min(width, height) * 0.34,
        width / 2,
        height / 2,
        Math.hypot(width / 2, height / 2)
      );
      rad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      rad.addColorStop(1, `rgba(0, 0, 0, ${amt})`);
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, width, height);
    }

    // Film grain texture tile
    if (adjustments.grain > 0) {
      if (timeMs - this.lastGrainUpdate > 55) {
        this.generateGrain();
        this.lastGrainUpdate = timeMs;
      }
      const pattern = ctx.createPattern(this.grainCanvas, 'repeat');
      if (pattern) {
        ctx.save();
        ctx.globalAlpha = (adjustments.grain / 100) * 0.85;
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }
    }

    return { transitionDone };
  }

  public dispose() {
    this.fromCanvas.width = 0;
    this.fromCanvas.height = 0;
    this.toCanvas.width = 0;
    this.toCanvas.height = 0;
    this.grainCanvas.width = 0;
    this.grainCanvas.height = 0;
  }
}

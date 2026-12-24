import React, { useRef } from 'react';
import {
  ArrowLeftRight,
  Camera,
  FlipHorizontal,
  Grid2x2,
  Layers,
  RotateCcw,
  Sliders,
  Smartphone,
  Upload,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { downloadNativeAndroidProjectZip } from '../lib/androidProjectGenerator';
import {
  ASPECT_PRESETS,
  DEFAULT_ADJUSTMENTS,
  FILTER_PRESETS,
  LAYOUT_PRESETS,
  TRANSITION_PRESETS,
} from '../lib/presets';
import { PWAInstallButton } from './PWAInstallButton';
import type {
  DualCameraTier,
  DualCamHardwareMode,
  VideoDeviceOption,
} from '../hooks/useCameraDevices';
import type {
  AspectRatioId,
  CameraRole,
  CameraSlotConfig,
  FilterAdjustments,
  FilterId,
  FilterTarget,
  GridOverlay,
  InspectorTab,
  LayoutMode,
  PipPosition,
  TransitionId,
} from '../types';

interface InspectorPanelProps {
  activeTab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  // Filters
  filterId: FilterId;
  onFilterChange: (id: FilterId) => void;
  filterTarget: FilterTarget;
  onFilterTargetChange: (target: FilterTarget) => void;
  adjustments: FilterAdjustments;
  onAdjustmentsChange: (next: FilterAdjustments) => void;
  // Transitions
  transitionId: TransitionId;
  onTransitionSelect: (id: TransitionId, fireNow: boolean) => void;
  transitionDurationMs: number;
  onTransitionDurationChange: (ms: number) => void;
  onSwapWithTransition: () => void;
  onTriggerTransition: () => void;
  // Layout
  layout: LayoutMode;
  onLayoutChange: (mode: LayoutMode) => void;
  aspectRatio: AspectRatioId;
  onAspectChange: (id: AspectRatioId) => void;
  pip: PipPosition;
  onPipChange: (next: PipPosition) => void;
  dividerGap: number;
  onDividerGapChange: (gap: number) => void;
  gridOverlay: GridOverlay;
  onGridOverlayChange: (grid: GridOverlay) => void;
  isRecording: boolean;
  // Cameras
  frontConfig: CameraSlotConfig;
  backConfig: CameraSlotConfig;
  videoDevices: VideoDeviceOption[];
  camerasActive: boolean;
  bothCamerasLive: boolean;
  hardwareMode: DualCamHardwareMode;
  qualityTier: DualCameraTier;
  onQualityTierChange: (tier: DualCameraTier) => void;
  dualSyncActive: boolean;
  dualSyncIntervalMs: number;
  onDualSyncIntervalChange: (ms: number) => void;
  onToggleDualSync: () => void;
  onSnapFlip: () => void;
  isRequesting: boolean;
  onEnableCameras: (tierOverride?: DualCameraTier) => void;
  onStopCameras: () => void;
  onSlotDevice: (role: CameraRole, deviceId: string) => void;
  onSlotPreview: (role: CameraRole) => void;
  onSlotFile: (role: CameraRole, file: File) => void;
  onToggleMirror: (role: CameraRole) => void;
  onSetZoom: (role: CameraRole, zoom: number) => void;
  // Optional close handler for mobile sheet
  onClose?: () => void;
}

const TABS: { id: InspectorTab; label: string; Icon: React.FC<{ className?: string }> }[] = [
  { id: 'filters', label: 'Filters', Icon: Sliders },
  { id: 'transitions', label: 'Cut', Icon: Layers },
  { id: 'layout', label: 'Layout', Icon: Grid2x2 },
  { id: 'cameras', label: 'Cams', Icon: Camera },
];

function LayoutMiniIcon({ mode, active }: { mode: LayoutMode; active: boolean }) {
  const stroke = active ? '#F4F5F7' : '#858B96';
  const fill = active ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.08)';
  const accent = active ? 'rgba(229,57,53,0.45)' : 'rgba(255,255,255,0.16)';

  return (
    <svg width="36" height="24" viewBox="0 0 36 24" fill="none" aria-hidden="true">
      <rect x="1" y="1" width="34" height="22" rx="3" stroke={stroke} strokeWidth="1.4" />
      {mode === 'split-v' && (
        <>
          <rect x="2.5" y="2.5" width="14.7" height="19" rx="1.5" fill={fill} />
          <rect x="18.8" y="2.5" width="14.7" height="19" rx="1.5" fill={accent} />
        </>
      )}
      {mode === 'split-h' && (
        <>
          <rect x="2.5" y="2.5" width="31" height="8.7" rx="1.5" fill={fill} />
          <rect x="2.5" y="12.8" width="31" height="8.7" rx="1.5" fill={accent} />
        </>
      )}
      {mode === 'pip-rect' && (
        <>
          <rect x="2.5" y="2.5" width="31" height="19" rx="1.5" fill={fill} />
          <rect x="21" y="12.5" width="10.5" height="7" rx="1.5" fill={accent} stroke={stroke} strokeWidth="1.2" />
        </>
      )}
      {mode === 'pip-circle' && (
        <>
          <rect x="2.5" y="2.5" width="31" height="19" rx="1.5" fill={fill} />
          <circle cx="26.5" cy="15.5" r="4.8" fill={accent} stroke={stroke} strokeWidth="1.2" />
        </>
      )}
      {mode === 'solo' && (
        <rect x="2.5" y="2.5" width="31" height="19" rx="1.5" fill={fill} />
      )}
      {mode === 'card-stack' && (
        <>
          <rect x="2.5" y="2.5" width="31" height="19" rx="1.5" fill={fill} />
          <rect
            x="20"
            y="8"
            width="11"
            height="12"
            rx="1.8"
            transform="rotate(-5 25.5 14)"
            fill={accent}
            stroke={stroke}
            strokeWidth="1.2"
          />
        </>
      )}
    </svg>
  );
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (value: number) => void;
}

function SliderRow({
  label,
  value,
  min,
  max,
  step = 1,
  suffix = '',
  onChange,
}: SliderRowProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#9499A3]">{label}</span>
        <span className="font-mono tabular-nums text-[#E5E7EB]">
          {value > 0 && min < 0 ? `+${value}` : value}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="studio-slider w-full"
      />
    </div>
  );
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  activeTab,
  onTabChange,
  filterId,
  onFilterChange,
  filterTarget,
  onFilterTargetChange,
  adjustments,
  onAdjustmentsChange,
  transitionId,
  onTransitionSelect,
  transitionDurationMs,
  onTransitionDurationChange,
  onSwapWithTransition,
  onTriggerTransition,
  layout,
  onLayoutChange,
  aspectRatio,
  onAspectChange,
  pip,
  onPipChange,
  dividerGap,
  onDividerGapChange,
  gridOverlay,
  onGridOverlayChange,
  isRecording,
  frontConfig,
  backConfig,
  videoDevices,
  camerasActive,
  bothCamerasLive,
  hardwareMode,
  qualityTier,
  onQualityTierChange,
  dualSyncActive,
  dualSyncIntervalMs,
  onDualSyncIntervalChange,
  onToggleDualSync,
  onSnapFlip,
  isRequesting,
  onEnableCameras,
  onStopCameras,
  onSlotDevice,
  onSlotPreview,
  onSlotFile,
  onToggleMirror,
  onSetZoom,
  onClose,
}) => {
  const frontFileInputRef = useRef<HTMLInputElement | null>(null);
  const backFileInputRef = useRef<HTMLInputElement | null>(null);

  const isPipLayout =
    layout === 'pip-rect' || layout === 'pip-circle' || layout === 'card-stack';

  const snapPip = (corner: 'tl' | 'tr' | 'bl' | 'br') => {
    const x = corner === 'tl' || corner === 'bl' ? 0.18 : 0.82;
    const y = corner === 'tl' || corner === 'tr' ? 0.22 : 0.78;
    onPipChange({ ...pip, x, y });
  };

  const renderCameraSlot = (cfg: CameraSlotConfig) => {
    const fileRef = cfg.role === 'front' ? frontFileInputRef : backFileInputRef;
    return (
      <div
        key={cfg.role}
        className="py-4 first:pt-1 border-b border-white/8 last:border-b-0 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-medium text-[#F4F5F7] capitalize">
              {cfg.role === 'front' ? 'Front Camera' : 'Back Camera'}
            </h3>
            <p className="text-xs text-[#9499A3] truncate">{cfg.label}</p>
          </div>
          <span className="text-[11px] font-medium text-[#9499A3] whitespace-nowrap">
            {cfg.kind === 'camera' ? 'Live' : cfg.kind === 'file' ? 'Video Clip' : 'Preview'}
          </span>
        </div>

        {/* Device selector when hardware cameras exist */}
        {videoDevices.length > 0 && (
          <select
            value={cfg.kind === 'camera' && cfg.deviceId ? cfg.deviceId : ''}
            onChange={(e) => {
              if (e.target.value) onSlotDevice(cfg.role, e.target.value);
            }}
            aria-label={`Select device for ${cfg.role} camera`}
            className="w-full h-10 px-3 rounded-lg bg-[#1D2025] border border-white/10 text-xs text-[#F4F5F7] focus:outline-none focus:ring-2 focus:ring-[#E53935]"
          >
            <option value="">Choose camera device</option>
            {videoDevices.map((dev) => (
              <option key={dev.deviceId} value={dev.deviceId}>
                {dev.label}
              </option>
            ))}
          </select>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onToggleMirror(cfg.role)}
            className={`min-h-[40px] px-2.5 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              cfg.mirror
                ? 'bg-[#2C3038] border-white/25 text-white'
                : 'bg-[#1A1C21] border-white/8 text-[#9499A3] hover:text-white'
            }`}
          >
            <FlipHorizontal className="w-3.5 h-3.5 shrink-0" />
            <span>Mirror</span>
          </button>

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="min-h-[40px] px-2.5 rounded-lg border bg-[#1A1C21] hover:bg-[#24272E] border-white/8 text-xs font-medium text-[#E5E7EB] flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5 shrink-0" />
            <span>Load Clip</span>
          </button>

          <input
            ref={fileRef}
            type="file"
            accept="video/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onSlotFile(cfg.role, file);
              e.target.value = '';
            }}
          />
        </div>

        <SliderRow
          label="Lens Zoom"
          value={Number(cfg.zoom.toFixed(1))}
          min={1}
          max={2.4}
          step={0.1}
          suffix="x"
          onChange={(v) => onSetZoom(cfg.role, v)}
        />

        {cfg.kind !== 'preview' && (
          <button
            type="button"
            onClick={() => onSlotPreview(cfg.role)}
            className="text-xs text-[#9499A3] hover:text-white transition-colors"
          >
            Switch back to Studio Preview
          </button>
        )}
      </div>
    );
  };

  return (
    <aside className="flex flex-col h-full bg-[#141619] text-[#F4F5F7]">
      {/* Tab bar */}
      <div className="shrink-0 flex items-center border-b border-white/8 px-2 pt-2 gap-1">
        <div className="flex-1 grid grid-cols-4 gap-1" role="tablist" aria-label="Studio controls">
          {TABS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onTabChange(id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-1 rounded-t-lg border-b-2 transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#E53935] text-white bg-white/4'
                    : 'border-transparent text-[#8F95A0] hover:text-[#E5E7EB]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="text-[11px] font-medium">{label}</span>
              </button>
            );
          })}
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close controls"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#9499A3] hover:text-white hover:bg-white/6 mb-1"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Scrollable panel content */}
      <div className="flex-1 min-h-0 overflow-y-auto studio-scroll p-4 space-y-5">
        {activeTab === 'filters' && (
          <>
            {/* Target selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#9499A3]">Apply filter to</span>
                <button
                  type="button"
                  onClick={() => {
                    onFilterChange('natural');
                    onAdjustmentsChange(DEFAULT_ADJUSTMENTS);
                  }}
                  className="text-xs text-[#9499A3] hover:text-white flex items-center gap-1 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#1B1D22] rounded-lg border border-white/8">
                {(['both', 'main', 'secondary'] as FilterTarget[]).map((target) => {
                  const active = filterTarget === target;
                  return (
                    <button
                      key={target}
                      type="button"
                      onClick={() => onFilterTargetChange(target)}
                      className={`py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                        active ? 'bg-[#2C3038] text-white' : 'text-[#9499A3] hover:text-white'
                      }`}
                    >
                      {target === 'secondary' ? 'Second' : target}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Filter preset grid */}
            <div className="grid grid-cols-3 gap-2">
              {FILTER_PRESETS.map((preset) => {
                const active = filterId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onFilterChange(preset.id)}
                    className={`group rounded-lg overflow-hidden border text-left transition-all active:scale-[0.97] ${
                      active
                        ? 'border-white ring-1 ring-white/50 bg-[#23272E]'
                        : 'border-white/8 bg-[#191B20] hover:border-white/25'
                    }`}
                  >
                    <div
                      className="h-11 w-full relative"
                      style={{ background: preset.swatchTint }}
                    >
                      {preset.scanlines && (
                        <div
                          className="absolute inset-0 opacity-30"
                          style={{
                            backgroundImage:
                              'repeating-linear-gradient(to bottom, transparent 0px, transparent 2px, rgba(0,0,0,0.6) 2px, rgba(0,0,0,0.6) 4px)',
                          }}
                        />
                      )}
                    </div>
                    <div className="px-2 py-1.5">
                      <span
                        className={`block text-[11px] font-medium truncate ${
                          active ? 'text-white' : 'text-[#C2C7D0]'
                        }`}
                      >
                        {preset.label}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Fine tone sliders */}
            <div className="pt-3 border-t border-white/8 space-y-4">
              <SliderRow
                label="Filter Intensity"
                value={adjustments.intensity}
                min={0}
                max={100}
                suffix="%"
                onChange={(intensity) => onAdjustmentsChange({ ...adjustments, intensity })}
              />
              <SliderRow
                label="Brightness"
                value={adjustments.brightness}
                min={-40}
                max={40}
                onChange={(brightness) => onAdjustmentsChange({ ...adjustments, brightness })}
              />
              <SliderRow
                label="Contrast"
                value={adjustments.contrast}
                min={-40}
                max={40}
                onChange={(contrast) => onAdjustmentsChange({ ...adjustments, contrast })}
              />
              <SliderRow
                label="Saturation"
                value={adjustments.saturation}
                min={-100}
                max={100}
                onChange={(saturation) => onAdjustmentsChange({ ...adjustments, saturation })}
              />
              <SliderRow
                label="Vignette"
                value={adjustments.vignette}
                min={0}
                max={100}
                suffix="%"
                onChange={(vignette) => onAdjustmentsChange({ ...adjustments, vignette })}
              />
              <SliderRow
                label="Film Grain"
                value={adjustments.grain}
                min={0}
                max={100}
                suffix="%"
                onChange={(grain) => onAdjustmentsChange({ ...adjustments, grain })}
              />
            </div>
          </>
        )}

        {activeTab === 'transitions' && (
          <>
            <div className="space-y-2.5">
              <p className="text-xs text-[#9499A3] leading-relaxed">
                Tap any transition to preview or bake it live into your active recording.
              </p>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onSwapWithTransition}
                  className="min-h-[42px] px-3 rounded-lg bg-[#E53935] hover:bg-[#D32F2F] text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap active:scale-[0.98]"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                  <span>Swap Live</span>
                </button>
                <button
                  type="button"
                  onClick={onTriggerTransition}
                  className="min-h-[42px] px-3 rounded-lg bg-[#1F2329] hover:bg-[#292E36] border border-white/12 text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap active:scale-[0.98]"
                >
                  <span>Fire Cut</span>
                </button>
              </div>
            </div>

            {/* Duration control */}
            <div className="space-y-2">
              <span className="text-xs font-medium text-[#9499A3]">Transition Speed</span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#1B1D22] rounded-lg border border-white/8">
                {[
                  { label: '0.4s Fast', ms: 400 },
                  { label: '0.7s Std', ms: 700 },
                  { label: '1.2s Slow', ms: 1200 },
                ].map((opt) => {
                  const active = transitionDurationMs === opt.ms;
                  return (
                    <button
                      key={opt.ms}
                      type="button"
                      onClick={() => onTransitionDurationChange(opt.ms)}
                      className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        active ? 'bg-[#2C3038] text-white' : 'text-[#9499A3] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Transition cards */}
            <div className="grid grid-cols-2 gap-2">
              {TRANSITION_PRESETS.map((preset) => {
                const active = transitionId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onTransitionSelect(preset.id, true)}
                    className={`p-3 rounded-lg border text-left transition-all active:scale-[0.97] ${
                      active
                        ? 'bg-[#242830] border-white/45 text-white'
                        : 'bg-[#191B20] border-white/8 text-[#D1D5DB] hover:border-white/25'
                    }`}
                  >
                    <div className="text-xs font-medium text-white truncate">{preset.label}</div>
                    <div className="text-[11px] text-[#8F95A0] mt-0.5 line-clamp-1">
                      {preset.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {activeTab === 'layout' && (
          <>
            <div className="space-y-2.5">
              <span className="text-xs font-medium text-[#9499A3]">Dual Frame Layout</span>
              <div className="grid grid-cols-2 gap-2">
                {LAYOUT_PRESETS.map((preset) => {
                  const active = layout === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onLayoutChange(preset.id)}
                      className={`p-3 rounded-lg border flex flex-col items-start gap-2 transition-all active:scale-[0.97] ${
                        active
                          ? 'bg-[#242830] border-white/45 text-white'
                          : 'bg-[#191B20] border-white/8 text-[#B5BAC4] hover:border-white/25'
                      }`}
                    >
                      <LayoutMiniIcon mode={preset.id} active={active} />
                      <div className="flex items-center justify-between w-full gap-1">
                        <span className="text-xs font-medium truncate">{preset.label}</span>
                        <span className="text-[10px] font-mono text-[#7C828D]">{preset.hotkey}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Aspect Ratio (also visible on mobile here) */}
            <div className="pt-3 border-t border-white/8 space-y-2">
              <span className="text-xs font-medium text-[#9499A3]">Canvas Format</span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#1B1D22] rounded-lg border border-white/8">
                {ASPECT_PRESETS.map((preset) => {
                  const active = aspectRatio === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={isRecording}
                      onClick={() => onAspectChange(preset.id)}
                      className={`py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap disabled:opacity-40 ${
                        active ? 'bg-[#2C3038] text-white' : 'text-[#9499A3] hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Layout-specific options */}
            {isPipLayout && (
              <div className="pt-3 border-t border-white/8 space-y-4">
                <SliderRow
                  label="Overlay Size"
                  value={Math.round(pip.scale * 100)}
                  min={18}
                  max={44}
                  suffix="%"
                  onChange={(v) => onPipChange({ ...pip, scale: v / 100 })}
                />
                <div className="space-y-2">
                  <span className="text-xs font-medium text-[#9499A3]">Snap Corner</span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { id: 'tl', label: 'Top L' },
                        { id: 'tr', label: 'Top R' },
                        { id: 'bl', label: 'Bot L' },
                        { id: 'br', label: 'Bot R' },
                      ] as const
                    ).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => snapPip(c.id)}
                        className="min-h-[36px] rounded-md bg-[#1B1D22] hover:bg-[#262A31] border border-white/8 text-[11px] font-medium text-[#D1D5DB] transition-colors whitespace-nowrap"
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {(layout === 'split-v' || layout === 'split-h') && (
              <div className="pt-3 border-t border-white/8">
                <SliderRow
                  label="Split Gap"
                  value={dividerGap}
                  min={0}
                  max={24}
                  suffix="px"
                  onChange={onDividerGapChange}
                />
              </div>
            )}

            {/* Framing Grid */}
            <div className="pt-3 border-t border-white/8 space-y-2">
              <span className="text-xs font-medium text-[#9499A3]">Framing Guide (not recorded)</span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#1B1D22] rounded-lg border border-white/8">
                {(
                  [
                    { id: 'off', label: 'Off' },
                    { id: 'thirds', label: 'Thirds' },
                    { id: 'crosshair', label: 'Center' },
                  ] as const
                ).map((g) => {
                  const active = gridOverlay === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => onGridOverlayChange(g.id)}
                      className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        active ? 'bg-[#2C3038] text-white' : 'text-[#9499A3] hover:text-white'
                      }`}
                    >
                      {g.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {activeTab === 'cameras' && (
          <>
            <div className="space-y-3">
              {/* Stream quality selector specifically tuned for concurrent dual phone cameras */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#9499A3]">Dual Stream Bandwidth</span>
                  <span className="text-[#E5E7EB]">
                    {bothCamerasLive
                      ? 'Both Live'
                      : hardwareMode === 'single-blocked'
                      ? '1 Lens Lock'
                      : camerasActive
                      ? '1 Live'
                      : 'Preview'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1 p-1 bg-[#1B1D22] rounded-lg border border-white/8">
                  {(
                    [
                      { id: 'eco', label: 'Phone Eco (480p)' },
                      { id: 'hd', label: 'HD (720p)' },
                    ] as const
                  ).map((opt) => {
                    const active = qualityTier === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          onQualityTierChange(opt.id);
                          if (camerasActive) onEnableCameras(opt.id);
                        }}
                        className={`py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          active ? 'bg-[#2C3038] text-white' : 'text-[#9499A3] hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {camerasActive ? (
                <div className="space-y-2">
                  {hardwareMode === 'single-blocked' && (
                    <div className="space-y-2 p-2.5 rounded-lg bg-[#191C22] border border-white/10">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-white">Single-Lens Browser</span>
                        <span className="text-[#9499A3]">{dualSyncActive ? 'Syncing' : 'Manual'}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={onSnapFlip}
                          className="min-h-[38px] px-2.5 rounded-md bg-[#262A32] hover:bg-[#313640] text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                          <span>Snap Other</span>
                        </button>
                        <button
                          type="button"
                          onClick={onToggleDualSync}
                          className={`min-h-[38px] px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                            dualSyncActive
                              ? 'bg-[#E53935] text-white'
                              : 'bg-[#262A32] hover:bg-[#313640] text-white'
                          }`}
                        >
                          {dualSyncActive ? 'Stop Sync' : 'Auto Dual-Sync'}
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-1 pt-0.5">
                        {[
                          { label: '1.5s', ms: 1500 },
                          { label: '2.5s', ms: 2500 },
                          { label: '4.0s', ms: 4000 },
                        ].map((opt) => (
                          <button
                            key={opt.ms}
                            type="button"
                            onClick={() => onDualSyncIntervalChange(opt.ms)}
                            className={`py-1 rounded text-[11px] font-mono transition-colors ${
                              dualSyncIntervalMs === opt.ms
                                ? 'bg-[#343944] text-white'
                                : 'bg-[#131519] text-[#8F95A0] hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={onStopCameras}
                    className="w-full min-h-[42px] px-4 rounded-lg bg-[#1F2329] hover:bg-[#292E36] border border-white/12 text-white text-xs font-medium flex items-center justify-center gap-2 transition-colors"
                  >
                    <VideoOff className="w-4 h-4 shrink-0" />
                    <span>Stop Cameras</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isRequesting}
                  onClick={() => onEnableCameras(qualityTier)}
                  className="w-full min-h-[44px] px-4 rounded-lg bg-[#F4F5F7] hover:bg-white text-[#0E0F11] text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                >
                  <Video className="w-4 h-4 shrink-0" />
                  <span>{isRequesting ? 'Opening Both Lenses...' : 'Start Front & Back Cameras'}</span>
                </button>
              )}

              <p className="text-[11px] text-[#8F95A0] leading-relaxed">
                Phone Eco allocates lower ISP bandwidth first so both rear and selfie cameras stay open together on more Android and iOS devices.
              </p>
            </div>

            <div className="pt-2 border-t border-white/8">
              {renderCameraSlot(frontConfig)}
              {renderCameraSlot(backConfig)}
            </div>

            <div className="pt-3 border-t border-white/8 space-y-2">
              <PWAInstallButton variant="button" />
              <button
                type="button"
                onClick={downloadNativeAndroidProjectZip}
                className="w-full min-h-[42px] px-4 rounded-lg bg-[#1A1D23] hover:bg-[#242830] border border-white/10 text-[#E5E7EB] text-xs font-medium flex items-center justify-center gap-2 transition-colors"
              >
                <Smartphone className="w-4 h-4 shrink-0" />
                <span>Download Native Android Project (.zip)</span>
              </button>
              <p className="text-[11px] text-[#8F95A0] leading-relaxed">
                Includes Android 11+ Camera2 concurrent multi-camera Kotlin code and a GitHub Actions workflow to build the APK.
              </p>
            </div>
          </>
        )}
      </div>
    </aside>
  );
};

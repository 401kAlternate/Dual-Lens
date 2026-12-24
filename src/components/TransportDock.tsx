import React from 'react';
import {
  ArrowLeftRight,
  Camera,
  Grid2x2,
  Layers,
  Mic,
  MicOff,
  Pause,
  Play,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { ASPECT_PRESETS } from '../lib/presets';
import type { AspectRatioId, InspectorTab } from '../types';

interface TransportDockProps {
  isRecording: boolean;
  isPaused: boolean;
  onToggleRecord: () => void;
  onTogglePause: () => void;
  onSwapWithTransition: () => void;
  onTriggerTransition: () => void;
  onSnapshot: () => void;
  micMuted: boolean;
  micLevel: number;
  onToggleMic: () => void;
  aspectRatio: AspectRatioId;
  onAspectChange: (aspect: AspectRatioId) => void;
  activeTransitionName: string;
  onOpenMobileTab: (tab: InspectorTab) => void;
}

export const TransportDock: React.FC<TransportDockProps> = ({
  isRecording,
  isPaused,
  onToggleRecord,
  onTogglePause,
  onSwapWithTransition,
  onTriggerTransition,
  onSnapshot,
  micMuted,
  micLevel,
  onToggleMic,
  aspectRatio,
  onAspectChange,
  activeTransitionName,
  onOpenMobileTab,
}) => {
  return (
    <div className="shrink-0 bg-[#121417] border-t border-white/8 px-3 sm:px-5 pt-2.5 pb-safe">
      <div className="flex flex-col gap-2 max-w-[1440px] mx-auto">
        {/* Main shutter row */}
        <div className="flex items-center justify-between gap-2 sm:gap-4">
          {/* Left group: Mic toggle + Aspect ratio (desktop) */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onToggleMic}
              title={micMuted ? 'Unmute microphone (M)' : 'Mute microphone (M)'}
              aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
              className={`relative min-h-[46px] min-w-[46px] px-2.5 rounded-xl flex items-center justify-center gap-2 border transition-colors active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E53935] ${
                micMuted
                  ? 'bg-white/6 border-white/10 text-[#9499A3]'
                  : 'bg-[#1D2025] border-white/10 text-[#F4F5F7]'
              }`}
            >
              {micMuted ? <MicOff className="w-[18px] h-[18px] shrink-0" /> : <Mic className="w-[18px] h-[18px] shrink-0" />}
              <span className="hidden sm:flex items-end gap-[2px] h-4 w-3.5" aria-hidden="true">
                {[0.25, 0.55, 0.85].map((thresh, i) => (
                  <span
                    key={i}
                    className="w-[3px] rounded-full bg-white/85 transition-opacity duration-75"
                    style={{
                      height: `${45 + i * 25}%`,
                      opacity: !micMuted && micLevel > thresh * 0.45 ? 1 : 0.2,
                    }}
                  />
                ))}
              </span>
            </button>

            <div
              className="hidden md:flex items-center bg-[#1B1D22] p-1 rounded-lg border border-white/8"
              role="group"
              aria-label="Aspect ratio"
            >
              {ASPECT_PRESETS.map((preset) => {
                const active = aspectRatio === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={isRecording}
                    onClick={() => onAspectChange(preset.id)}
                    className={`px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 ${
                      active ? 'bg-[#2C3038] text-white' : 'text-[#9499A3] hover:text-white'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Center primary shutter controls */}
          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <button
              type="button"
              onClick={onSwapWithTransition}
              title="Swap cameras with active transition (S)"
              aria-label="Swap front and back cameras"
              className="min-h-[46px] min-w-[46px] px-3 rounded-xl bg-[#1D2025] hover:bg-[#262A31] border border-white/10 text-[#F4F5F7] flex items-center justify-center gap-2 transition-colors active:scale-95"
            >
              <ArrowLeftRight className="w-[18px] h-[18px] shrink-0" />
              <span className="hidden lg:inline text-xs font-medium whitespace-nowrap">Swap</span>
            </button>

            {/* Main Record / Stop Shutter */}
            <button
              type="button"
              onClick={onToggleRecord}
              aria-label={isRecording ? 'Stop recording' : 'Start recording'}
              title={isRecording ? 'Stop recording (Space)' : 'Start recording (Space)'}
              className="relative h-[64px] w-[64px] sm:h-[62px] sm:w-[62px] rounded-full border-[3.5px] border-white/90 flex items-center justify-center transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E53935] focus-visible:ring-offset-2 focus-visible:ring-offset-[#121417]"
            >
              <span
                className={`block bg-[#E53935] transition-all duration-150 ease-out ${
                  isRecording ? 'w-6 h-6 rounded-[6px]' : 'w-[48px] h-[48px] sm:w-[46px] sm:h-[46px] rounded-full'
                }`}
              />
            </button>

            {isRecording ? (
              <button
                type="button"
                onClick={onTogglePause}
                title={isPaused ? 'Resume recording (P)' : 'Pause recording (P)'}
                aria-label={isPaused ? 'Resume recording' : 'Pause recording'}
                className={`min-h-[46px] min-w-[46px] px-3 rounded-xl border flex items-center justify-center gap-2 transition-colors active:scale-95 ${
                  isPaused
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                    : 'bg-[#1D2025] hover:bg-[#262A31] border-white/10 text-[#F4F5F7]'
                }`}
              >
                {isPaused ? <Play className="w-[18px] h-[18px] shrink-0" /> : <Pause className="w-[18px] h-[18px] shrink-0" />}
                <span className="hidden lg:inline text-xs font-medium whitespace-nowrap">
                  {isPaused ? 'Resume' : 'Pause'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSnapshot}
                title="Take still snapshot"
                aria-label="Take still snapshot"
                className="min-h-[46px] min-w-[46px] px-3 rounded-xl bg-[#1D2025] hover:bg-[#262A31] border border-white/10 text-[#F4F5F7] flex items-center justify-center gap-2 transition-colors active:scale-95"
              >
                <Camera className="w-[18px] h-[18px] shrink-0" />
                <span className="hidden lg:inline text-xs font-medium whitespace-nowrap">Still</span>
              </button>
            )}
          </div>

          {/* Right group: Quick transition trigger */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onTriggerTransition}
              title={`Run ${activeTransitionName} transition (T)`}
              aria-label={`Run ${activeTransitionName} transition`}
              className="min-h-[46px] min-w-[46px] px-3 rounded-xl bg-[#1D2025] hover:bg-[#262A31] border border-white/10 text-[#F4F5F7] flex items-center justify-center gap-2 transition-colors active:scale-95"
            >
              <Sparkles className="w-[18px] h-[18px] shrink-0" />
              <span className="hidden sm:inline text-xs font-medium whitespace-nowrap max-w-[100px] truncate">
                {activeTransitionName}
              </span>
            </button>
          </div>
        </div>

        {/* Phone thumb-zone quick tool row (lg:hidden) */}
        <div className="lg:hidden grid grid-cols-4 gap-1.5 pt-1">
          {(
            [
              { id: 'filters', label: 'Filters', Icon: Sliders },
              { id: 'transitions', label: 'Transitions', Icon: Layers },
              { id: 'layout', label: 'Layout', Icon: Grid2x2 },
              { id: 'cameras', label: 'Cameras', Icon: Camera },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onOpenMobileTab(id)}
              className="min-h-[44px] rounded-lg bg-[#1A1D22] active:bg-[#262A33] text-[#D1D5DB] flex flex-col items-center justify-center gap-0.5 transition-colors"
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="text-[11px] font-medium whitespace-nowrap">{label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

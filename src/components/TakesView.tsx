import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Film,
  Trash2,
  ArrowLeft,
} from 'lucide-react';
import {
  downloadBlob,
  formatBytes,
  formatDurationShort,
  getExtensionForMime,
} from '../lib/recorder';
import type { RecordedTake } from '../types';

interface TakesViewProps {
  takes: RecordedTake[];
  onBackToStudio: () => void;
  onDeleteTake: (id: string) => void;
  onRenameTake: (id: string, nextTitle: string) => void;
}

export const TakesView: React.FC<TakesViewProps> = ({
  takes,
  onBackToStudio,
  onDeleteTake,
  onRenameTake,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(takes[0]?.id ?? null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');

  useEffect(() => {
    if (!selectedId && takes.length > 0) {
      setSelectedId(takes[0].id);
    } else if (selectedId && !takes.some((t) => t.id === selectedId)) {
      setSelectedId(takes[0]?.id ?? null);
    }
  }, [takes, selectedId]);

  const activeTake = takes.find((t) => t.id === selectedId) ?? null;

  const seekTo = (sec: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min(v.duration || sec, sec));
    v.play().catch(() => {});
  };

  const handleDownload = (take: RecordedTake) => {
    const ext = getExtensionForMime(take.mimeType);
    const safeName = take.title.trim().replace(/[^a-zA-Z0-9-_]+/g, '-').toLowerCase() || 'dualcam-take';
    downloadBlob(take.blob, `${safeName}.${ext}`);
  };

  if (takes.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#0E0F11]">
        <div className="w-12 h-12 rounded-xl bg-[#181A1F] border border-white/10 flex items-center justify-center mb-4">
          <Film className="w-5 h-5 text-[#9499A3]" />
        </div>
        <h2 className="font-display text-xl font-semibold text-white">No recordings yet</h2>
        <p className="text-sm text-[#9499A3] mt-1.5 max-w-sm">
          Hit the red shutter button in the studio to record dual camera takes with live transitions and filters.
        </p>
        <button
          type="button"
          onClick={onBackToStudio}
          className="mt-6 min-h-[44px] px-5 rounded-lg bg-[#F4F5F7] hover:bg-white text-[#0E0F11] text-sm font-medium inline-flex items-center gap-2 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Studio</span>
        </button>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row bg-[#0E0F11] overflow-hidden">
      {/* Left list of takes */}
      <div className="w-full lg:w-[320px] xl:w-[360px] shrink-0 border-b lg:border-b-0 lg:border-r border-white/8 bg-[#121417] flex flex-col max-h-[38vh] lg:max-h-full">
        <div className="px-4 py-3 border-b border-white/8 flex items-center justify-between">
          <span className="text-sm font-medium text-white">Recorded Takes</span>
          <span className="text-xs font-mono tabular-nums text-[#9499A3]">{takes.length}</span>
        </div>
        <div className="flex-1 overflow-y-auto studio-scroll divide-y divide-white/6">
          {takes.map((take) => {
            const selected = take.id === selectedId;
            return (
              <button
                key={take.id}
                type="button"
                onClick={() => {
                  setSelectedId(take.id);
                  setEditingTitle(false);
                }}
                className={`w-full p-3 flex items-center gap-3 text-left transition-colors ${
                  selected ? 'bg-[#1D2026]' : 'hover:bg-[#17191E]'
                }`}
              >
                <div className="w-20 h-12 rounded-md overflow-hidden bg-black shrink-0 border border-white/10">
                  {take.thumbnailUrl ? (
                    <img
                      src={take.thumbnailUrl}
                      alt={take.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Film className="w-4 h-4 text-[#6B7280]" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-white truncate">{take.title}</div>
                  <div className="flex items-center gap-1.5 text-xs text-[#9499A3] font-mono tabular-nums mt-0.5">
                    <span>{formatDurationShort(take.durationSec)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{take.aspectRatio}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatBytes(take.sizeBytes)}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right player stage */}
      {activeTake && (
        <div className="flex-1 min-h-0 flex flex-col overflow-y-auto studio-scroll p-4 sm:p-6 gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              {editingTitle ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (titleDraft.trim()) onRenameTake(activeTake.id, titleDraft.trim());
                    setEditingTitle(false);
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    autoFocus
                    type="text"
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    onBlur={() => {
                      if (titleDraft.trim()) onRenameTake(activeTake.id, titleDraft.trim());
                      setEditingTitle(false);
                    }}
                    className="h-9 px-3 rounded-lg bg-[#1A1D23] border border-white/20 text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#E53935]"
                  />
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setTitleDraft(activeTake.title);
                    setEditingTitle(true);
                  }}
                  title="Click to rename"
                  className="font-display text-xl font-semibold text-white hover:text-white/85 text-left truncate max-w-full"
                >
                  {activeTake.title}
                </button>
              )}
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#9499A3] font-mono tabular-nums mt-0.5">
                <span>{formatDurationShort(activeTake.durationSec)}</span>
                <span aria-hidden="true">·</span>
                <span>{activeTake.width}×{activeTake.height}</span>
                <span aria-hidden="true">·</span>
                <span>{formatBytes(activeTake.sizeBytes)}</span>
                <span aria-hidden="true">·</span>
                <span>{activeTake.markers.length} live cues</span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleDownload(activeTake)}
                className="min-h-[40px] px-4 rounded-lg bg-[#F4F5F7] hover:bg-white text-[#0E0F11] text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
              <button
                type="button"
                onClick={() => onDeleteTake(activeTake.id)}
                aria-label="Delete recording"
                className="min-h-[40px] min-w-[40px] rounded-lg bg-[#1B1E24] hover:bg-[#2A1C1D] border border-white/10 text-[#C2C7D0] hover:text-red-300 flex items-center justify-center transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="w-full max-w-4xl rounded-xl overflow-hidden bg-black border border-white/10">
            <video
              ref={videoRef}
              key={activeTake.url}
              src={activeTake.url}
              controls
              playsInline
              className="w-full max-h-[58vh] object-contain mx-auto block"
            />
          </div>

          {/* Recorded live transition / filter cue timeline */}
          {activeTake.markers.length > 0 && (
            <div className="w-full max-w-4xl space-y-2.5">
              <div className="text-xs font-medium text-[#9499A3]">
                Live cues captured during recording — click to jump
              </div>
              <div className="flex flex-wrap gap-2">
                {activeTake.markers.map((marker) => (
                  <button
                    key={marker.id}
                    type="button"
                    onClick={() => seekTo(marker.timeSec)}
                    className="min-h-[34px] px-3 rounded-lg bg-[#191C22] hover:bg-[#242830] border border-white/10 text-xs text-[#E5E7EB] inline-flex items-center gap-2 transition-colors"
                  >
                    <span className="font-mono tabular-nums text-[#9499A3]">
                      {formatDurationShort(marker.timeSec)}
                    </span>
                    <span aria-hidden="true" className="text-white/30">·</span>
                    <span>{marker.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

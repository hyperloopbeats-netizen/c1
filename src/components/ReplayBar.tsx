import React from 'react';
import { Pause, Play, SkipBack, SkipForward, X, Download } from 'lucide-react';
import type { ReplayRecording } from '../shared/types.ts';

interface ReplayBarProps {
  replay: ReplayRecording;
  timeMs: number;
  playing: boolean;
  speed: number;
  onTogglePlay: () => void;
  onSeek: (ms: number) => void;
  onSpeedChange: (speed: number) => void;
  onDownload: () => void;
  onExit: () => void;
}

function formatMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  const tenths = Math.floor((Math.max(0, ms) % 1000) / 100);
  return `${min}:${sec.toString().padStart(2, '0')}.${tenths}`;
}

export const ReplayBar: React.FC<ReplayBarProps> = ({
  replay,
  timeMs,
  playing,
  speed,
  onTogglePlay,
  onSeek,
  onSpeedChange,
  onDownload,
  onExit,
}) => {
  const duration = Math.max(100, replay.durationMs);

  return (
    <div className="pointer-events-auto absolute inset-x-4 bottom-4 z-20 mx-auto max-w-4xl rounded-xl border border-white/15 bg-[#121622]/92 px-4 py-3 shadow-2xl backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold text-amber-400 whitespace-nowrap">Replay</span>
          <span className="text-xs text-slate-400">·</span>
          <span className="text-xs font-medium text-white truncate max-w-[240px]">{replay.name}</span>
          <span className="text-xs text-slate-400 hidden sm:inline">·</span>
          <span className="text-xs text-slate-300 tabular-nums font-mono hidden sm:inline">
            {formatMs(timeMs)} / {formatMs(duration)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onDownload}
            className="flex items-center gap-1.5 rounded-md border border-white/12 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-white/10 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export</span>
          </button>
          <button
            type="button"
            onClick={onExit}
            className="flex items-center gap-1 rounded-md bg-white/10 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/20 cursor-pointer whitespace-nowrap"
          >
            <X className="h-3.5 w-3.5" />
            <span>Exit Replay</span>
          </button>
        </div>
      </div>

      {/* Timeline with event markers */}
      <div className="relative flex items-center gap-3">
        <button
          type="button"
          onClick={() => onSeek(Math.max(0, timeMs - 2000))}
          aria-label="Step back 2 seconds"
          className="rounded-md p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <SkipBack className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={playing ? 'Pause replay' : 'Play replay'}
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500 text-[#111520] hover:bg-amber-400 cursor-pointer shrink-0"
        >
          {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
        </button>

        <button
          type="button"
          onClick={() => onSeek(Math.min(duration, timeMs + 2000))}
          aria-label="Step forward 2 seconds"
          className="rounded-md p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <SkipForward className="h-4 w-4" />
        </button>

        <div className="relative flex-1 py-2">
          <input
            type="range"
            min={0}
            max={duration}
            step={50}
            value={Math.min(timeMs, duration)}
            onChange={(e) => onSeek(Number(e.target.value))}
            aria-label="Replay timeline"
            className="w-full accent-amber-500 cursor-pointer h-1.5 bg-slate-700 rounded-lg"
          />
          {/* Event marker ticks */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-2">
            {replay.events.map((ev, idx) => {
              const pct = Math.max(0, Math.min(100, (ev.t / duration) * 100));
              const c =
                ev.type === 'death'
                  ? '#EF4444'
                  : ev.type === 'checkpoint' || ev.type === 'stage_clear'
                  ? '#10B981'
                  : ev.type === 'agent'
                  ? '#3B82F6'
                  : '#F59E0B';
              return (
                <span
                  key={`${ev.t}-${idx}`}
                  title={ev.label}
                  className="absolute top-0 h-2 w-1 -translate-x-1/2 rounded-sm opacity-90"
                  style={{ left: `${pct}%`, backgroundColor: c }}
                />
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-[#0B0E17] p-0.5 shrink-0">
          {[0.5, 1, 2, 4].map((spd) => (
            <button
              key={spd}
              type="button"
              onClick={() => onSpeedChange(spd)}
              className={`rounded-md px-2 py-1 text-xs font-mono cursor-pointer transition-colors ${
                speed === spd ? 'bg-amber-500 text-[#111520] font-semibold' : 'text-slate-300 hover:text-white'
              }`}
            >
              {spd}x
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

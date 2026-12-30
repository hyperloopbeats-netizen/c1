import React, { useRef, useState } from 'react';
import {
  Bot,
  Send,
  Wrench,
  Activity,
  Film,
  Undo2,
  Grid,
  Save,
  Upload,
  Download,
  Trash2,
  RotateCcw,
  FastForward,
  Play,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { AGENT_ROSTER } from '../shared/types.ts';
import type {
  AgentDroneState,
  ChatMessage,
  DifficultyState,
  EditorTool,
  LevelData,
  OrchestratorAction,
  ReplaySummary,
  StudioBlueprint,
} from '../shared/types.ts';

export type SidebarTab = 'agents' | 'build' | 'balance' | 'replays';

interface StudioSidebarProps {
  tab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  // Agents & chat
  agents: AgentDroneState[];
  chat: ChatMessage[];
  orchestratorLog: OrchestratorAction[];
  orchestratorBusy: boolean;
  onSendChat: (text: string) => void;
  // Build
  mode: 'play' | 'build' | 'replay';
  onModeChange: (mode: 'play' | 'build') => void;
  editorTool: EditorTool;
  onToolChange: (tool: EditorTool) => void;
  snapToGrid: boolean;
  onToggleSnap: () => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  onUndo: () => void;
  onResetStage: () => void;
  onNextStage: () => void;
  level: LevelData;
  onChangeTheme: (theme: LevelData['theme']) => void;
  blueprints: StudioBlueprint[];
  onSaveBlueprint: (name: string) => void;
  onLoadBlueprint: (level: LevelData) => void;
  onDeleteBlueprint: (id: string) => void;
  onExportLevel: () => void;
  onImportLevel: (level: LevelData) => void;
  // Balance
  difficulty: DifficultyState;
  onToggleAutoDifficulty: (auto: boolean) => void;
  onManualDifficulty: (scale: number) => void;
  teamDeaths: number;
  teamStomps: number;
  // Replays
  recordingStats: { frameCount: number; eventCount: number };
  replays: ReplaySummary[];
  onWatchLiveReplay: () => void;
  onSaveReplay: (name: string) => void;
  onWatchSavedReplay: (id: string) => void;
  onDownloadSavedReplay: (id: string) => void;
  onDeleteReplay: (id: string) => void;
  onImportReplayFile: (file: File) => void;
}

const TOOL_GROUPS: Array<{ title: string; tools: Array<{ id: EditorTool; label: string }> }> = [
  {
    title: 'Edit',
    tools: [
      { id: 'select', label: 'Move' },
      { id: 'erase', label: 'Erase' },
    ],
  },
  {
    title: 'Platforms',
    tools: [
      { id: 'solid', label: 'Solid Block' },
      { id: 'bridge', label: 'Bridge' },
      { id: 'moving', label: 'Moving' },
      { id: 'crumble', label: 'Crumble' },
      { id: 'bounce', label: 'Bounce Pad' },
    ],
  },
  {
    title: 'Hazards & Flow',
    tools: [
      { id: 'spike', label: 'Spikes' },
      { id: 'lava', label: 'Lava Pit' },
      { id: 'wind', label: 'Wind Lift' },
    ],
  },
  {
    title: 'Enemies & Goals',
    tools: [
      { id: 'walker', label: 'Walker' },
      { id: 'flyer', label: 'Flyer' },
      { id: 'shard', label: 'Shard' },
      { id: 'checkpoint', label: 'Checkpoint' },
      { id: 'goal', label: 'Goal Portal' },
    ],
  },
];

const QUICK_PROMPTS = [
  'Build bounce stairs leading to a bonus shard island',
  'Add a moving platform bridge guarded by a flyer drone',
  'Place a wind updraft canyon with checkpoints',
  'Switch to blueprint theme and add crumble platforms',
];

export const StudioSidebar: React.FC<StudioSidebarProps> = (props) => {
  const [draft, setDraft] = useState('');
  const [bpName, setBpName] = useState('');
  const [repName, setRepName] = useState('');
  const levelFileRef = useRef<HTMLInputElement | null>(null);
  const replayFileRef = useRef<HTMLInputElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const submitChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    props.onSendChat(draft.trim());
    setDraft('');
    setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
  };

  const handleLevelFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as LevelData;
        if (parsed && Array.isArray(parsed.platforms)) {
          props.onImportLevel(parsed);
        }
      } catch {
        // invalid json
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Difficulty Sparkline SVG points
  const hist = props.difficulty.history;
  const sparkPoints = hist
    .map((pt, i) => {
      const x = hist.length > 1 ? (i / (hist.length - 1)) * 280 : 140;
      const y = 64 - ((pt.scale - 0.65) / (2.0 - 0.65)) * 56;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <aside className="flex h-full w-full flex-col border-l border-white/10 bg-[#171C29] text-slate-100 md:w-[360px] shrink-0">
      {/* Clean segmented tab switcher */}
      <div className="grid grid-cols-4 border-b border-white/10 bg-[#131722] p-1.5 gap-1">
        {(
          [
            { id: 'agents', label: 'Agents', icon: Bot },
            { id: 'build', label: 'Build', icon: Wrench },
            { id: 'balance', label: 'Scale', icon: Activity },
            { id: 'replays', label: 'Replays', icon: Film },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = props.tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => props.onTabChange(t.id)}
              className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active ? 'bg-amber-500 text-[#111520]' : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      {props.tab === 'agents' && (
        <div className="flex flex-1 flex-col min-h-0">
          {/* Compact 4-agent roster status */}
          <div className="border-b border-white/10 px-4 py-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">Studio Agent Team</span>
              {props.orchestratorBusy && (
                <span className="flex items-center gap-1.5 text-xs text-amber-400">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span>Building</span>
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2">
              {AGENT_ROSTER.map((meta) => {
                const live = props.agents.find((a) => a.role === meta.role);
                const busy = live && live.status !== 'idle';
                return (
                  <div key={meta.role} className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: meta.color, opacity: busy ? 1 : 0.65 }}
                      />
                      <span className="text-xs font-medium text-slate-200 truncate">{meta.name.split(' ')[0]}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate pl-3.5">
                      {busy ? live.currentTask : 'Ready'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Chat log */}
          <div className="studio-scroll flex-1 overflow-y-auto px-4 py-3 space-y-3">
            {props.chat.map((msg) => {
              const roleMeta = msg.agentRole ? AGENT_ROSTER.find((r) => r.role === msg.agentRole) : null;
              return (
                <div key={msg.id} className="space-y-0.5 text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className="font-semibold"
                      style={{
                        color:
                          msg.status === 'error'
                            ? '#FCA5A5'
                            : roleMeta?.color || (msg.senderType === 'player' ? '#FBBF24' : '#94A3B8'),
                      }}
                    >
                      {msg.senderName}
                    </span>
                    {msg.pipelineStep && (
                      <span className="text-[11px] text-slate-500">· {msg.pipelineStep}</span>
                    )}
                  </div>
                  <p
                    className={`leading-relaxed break-words ${
                      msg.status === 'error'
                        ? 'text-rose-300 flex items-start gap-1.5'
                        : 'text-slate-200'
                    }`}
                  >
                    {msg.status === 'error' && <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />}
                    <span>{msg.text}</span>
                  </p>
                </div>
              );
            })}
            <div ref={chatEndRef} />
          </div>

          {/* Quick studio prompts */}
          <div className="border-t border-white/10 px-4 pt-2.5 pb-1.5 flex gap-1.5 overflow-x-auto studio-scroll">
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp}
                type="button"
                onClick={() => props.onSendChat(qp)}
                className="shrink-0 rounded-md border border-white/10 bg-[#131722] px-2.5 py-1 text-[11px] text-slate-300 hover:border-amber-400/60 hover:text-white cursor-pointer whitespace-nowrap"
              >
                {qp.slice(0, 28)}…
              </button>
            ))}
          </div>

          {/* Command input */}
          <form onSubmit={submitChat} className="p-3 pt-2 flex items-center gap-2">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Ask AI agents to build or type /help..."
              className="flex-1 min-w-0 rounded-lg border border-white/12 bg-[#0F131D] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400/40"
            />
            <button
              type="submit"
              disabled={props.orchestratorBusy || !draft.trim()}
              aria-label="Send command"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-[#111520] hover:bg-amber-400 disabled:opacity-40 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}

      {props.tab === 'build' && (
        <div className="studio-scroll flex-1 overflow-y-auto px-4 py-4 space-y-5">
          {/* Play / Build switch */}
          <div className="flex items-center justify-between gap-2">
            <div className="grid grid-cols-2 flex-1 rounded-lg bg-[#0F131D] p-1 gap-1">
              <button
                type="button"
                onClick={() => props.onModeChange('play')}
                className={`rounded-md py-1.5 text-xs font-medium cursor-pointer ${
                  props.mode === 'play' ? 'bg-emerald-500 text-[#0B1410]' : 'text-slate-300 hover:text-white'
                }`}
              >
                Play
              </button>
              <button
                type="button"
                onClick={() => props.onModeChange('build')}
                className={`rounded-md py-1.5 text-xs font-medium cursor-pointer ${
                  props.mode === 'build' ? 'bg-amber-500 text-[#111520]' : 'text-slate-300 hover:text-white'
                }`}
              >
                Build Mode
              </button>
            </div>
            <button
              type="button"
              onClick={props.onUndo}
              title="Undo last edit"
              className="rounded-lg border border-white/12 p-2 text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Grid controls */}
          <div className="flex items-center gap-4 text-xs text-slate-300">
            <button
              type="button"
              onClick={props.onToggleSnap}
              className={`flex items-center gap-1.5 cursor-pointer ${props.snapToGrid ? 'text-amber-300' : 'text-slate-400'}`}
            >
              <Grid className="h-3.5 w-3.5" />
              <span>Snap 20px: {props.snapToGrid ? 'On' : 'Off'}</span>
            </button>
            <button
              type="button"
              onClick={props.onToggleGrid}
              className={`cursor-pointer ${props.showGrid ? 'text-amber-300' : 'text-slate-400'}`}
            >
              Grid Lines: {props.showGrid ? 'On' : 'Off'}
            </button>
          </div>

          {/* Tool Palette */}
          <div className="space-y-4">
            {TOOL_GROUPS.map((group) => (
              <div key={group.title} className="space-y-1.5">
                <div className="text-[11px] font-medium text-slate-400">{group.title}</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {group.tools.map((tool) => {
                    const active = props.editorTool === tool.id && props.mode === 'build';
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => {
                          props.onToolChange(tool.id);
                          props.onModeChange('build');
                        }}
                        className={`rounded-md border px-2.5 py-2 text-left text-xs font-medium transition-colors cursor-pointer whitespace-nowrap truncate ${
                          active
                            ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                            : 'border-white/10 bg-[#131722] text-slate-300 hover:bg-white/5 hover:text-white'
                        }`}
                      >
                        {tool.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Atmosphere Theme */}
          <div className="space-y-1.5 border-t border-white/10 pt-4">
            <div className="text-[11px] font-medium text-slate-400">Level Theme</div>
            <div className="grid grid-cols-2 gap-1.5">
              {(['sunset', 'alpine', 'foundry', 'blueprint'] as const).map((th) => (
                <button
                  key={th}
                  type="button"
                  onClick={() => props.onChangeTheme(th)}
                  className={`rounded-md border py-1.5 text-xs font-medium capitalize cursor-pointer ${
                    props.level.theme === th
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-white/10 text-slate-300 hover:text-white'
                  }`}
                >
                  {th}
                </button>
              ))}
            </div>
          </div>

          {/* Stage Actions */}
          <div className="grid grid-cols-2 gap-2 border-t border-white/10 pt-4">
            <button
              type="button"
              onClick={props.onResetStage}
              className="flex items-center justify-center gap-1.5 rounded-md border border-white/12 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Stage</span>
            </button>
            <button
              type="button"
              onClick={props.onNextStage}
              className="flex items-center justify-center gap-1.5 rounded-md border border-white/12 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
            >
              <FastForward className="h-3.5 w-3.5" />
              <span>Next Stage</span>
            </button>
          </div>

          {/* Blueprints Save / Import / Export */}
          <div className="space-y-2.5 border-t border-white/10 pt-4">
            <div className="text-[11px] font-medium text-slate-400">Saved Level Blueprints</div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                props.onSaveBlueprint(bpName.trim() || `${props.level.name} Copy`);
                setBpName('');
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                value={bpName}
                onChange={(e) => setBpName(e.target.value)}
                placeholder="Blueprint name"
                className="flex-1 min-w-0 rounded-md border border-white/12 bg-[#0F131D] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
              <button
                type="submit"
                className="flex items-center gap-1 rounded-md bg-amber-500 px-2.5 py-1.5 text-xs font-semibold text-[#111520] hover:bg-amber-400 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Save</span>
              </button>
            </form>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={props.onExportLevel}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-white/12 py-1.5 text-xs text-slate-300 hover:text-white hover:bg-white/5 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export JSON</span>
              </button>
              <button
                type="button"
                onClick={() => levelFileRef.current?.click()}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-white/12 py-1.5 text-xs text-slate-300 hover:text-white hover:bg-white/5 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Import JSON</span>
              </button>
              <input ref={levelFileRef} type="file" accept=".json" onChange={handleLevelFile} className="hidden" />
            </div>
            {props.blueprints.length > 0 && (
              <div className="space-y-1.5 pt-1">
                {props.blueprints.map((bp) => (
                  <div key={bp.id} className="flex items-center justify-between gap-2 rounded-md border border-white/8 bg-[#131722] px-2.5 py-2 text-xs">
                    <span className="truncate text-slate-200">{bp.name}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => props.onLoadBlueprint(bp.level)}
                        className="rounded px-2 py-0.5 text-[11px] font-medium text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        onClick={() => props.onDeleteBlueprint(bp.id)}
                        aria-label={`Delete ${bp.name}`}
                        className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {props.tab === 'balance' && (
        <div className="studio-scroll flex-1 overflow-y-auto px-4 py-4 space-y-5">
          <div className="space-y-1">
            <div className="text-xs text-slate-400">Dynamic Difficulty Multiplier</div>
            <div className="flex items-baseline justify-between">
              <span className="font-display text-3xl font-bold tabular-nums text-white">
                {props.difficulty.scale.toFixed(2)}x
              </span>
              <span className="text-sm font-semibold text-amber-400">{props.difficulty.tier}</span>
            </div>
          </div>

          {/* Sparkline chart */}
          <div className="rounded-lg border border-white/10 bg-[#131722] p-3">
            <div className="flex items-center justify-between text-[11px] text-slate-400 mb-2">
              <span>Adaptive Curve</span>
              <span className="font-mono">0.65x – 2.00x</span>
            </div>
            <svg viewBox="0 0 280 70" className="h-18 w-full overflow-visible">
              <line x1="0" y1="45" x2="280" y2="45" stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
              <line x1="0" y1="20" x2="280" y2="20" stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
              {sparkPoints && (
                <polyline
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                  points={sparkPoints}
                />
              )}
            </svg>
          </div>

          {/* Auto vs Manual */}
          <div className="space-y-3 border-t border-white/10 pt-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-200">Auto-Scale from Team Performance</span>
              <button
                type="button"
                onClick={() => props.onToggleAutoDifficulty(!props.difficulty.autoScale)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  props.difficulty.autoScale
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                    : 'bg-white/5 text-slate-300 border border-white/12'
                }`}
              >
                {props.difficulty.autoScale ? 'Active' : 'Manual'}
              </button>
            </div>
            <input
              type="range"
              min={0.65}
              max={2.0}
              step={0.05}
              value={props.difficulty.scale}
              onChange={(e) => props.onManualDifficulty(Number(e.target.value))}
              className="w-full accent-amber-500 cursor-pointer"
            />
          </div>

          {/* Live Team Telemetry */}
          <div className="grid grid-cols-2 gap-x-4 gap-y-4 border-t border-white/10 pt-4 text-xs">
            <div>
              <div className="text-slate-400">Deaths / min</div>
              <div className="font-mono text-lg font-semibold tabular-nums text-white mt-0.5">
                {props.difficulty.deathsPerMin.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-slate-400">Shards / min</div>
              <div className="font-mono text-lg font-semibold tabular-nums text-white mt-0.5">
                {props.difficulty.shardsPerMin.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-slate-400">Advance Rate</div>
              <div className="font-mono text-lg font-semibold tabular-nums text-white mt-0.5">
                {props.difficulty.progressRate.toFixed(0)} px/s
              </div>
            </div>
            <div>
              <div className="text-slate-400">Stomps · Falls</div>
              <div className="font-mono text-lg font-semibold tabular-nums text-white mt-0.5">
                {props.teamStomps} · {props.teamDeaths}
              </div>
            </div>
          </div>

          {/* Active Modifiers */}
          <div className="space-y-2 border-t border-white/10 pt-4 text-xs">
            <div className="text-[11px] font-medium text-slate-400">Active Gameplay Multipliers</div>
            <div className="flex justify-between">
              <span className="text-slate-300">Enemy Patrol Speed</span>
              <span className="font-mono tabular-nums text-white">{props.difficulty.enemySpeedMult.toFixed(2)}x</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-300">Moving Platform Speed</span>
              <span className="font-mono tabular-nums text-white">{props.difficulty.platformSpeedMult.toFixed(2)}x</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-300">Crumble Bridge Fuse</span>
              <span className="font-mono tabular-nums text-white">{props.difficulty.crumbleFuseMult.toFixed(2)}x</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-300">Score Bonus Multiplier</span>
              <span className="font-mono tabular-nums text-amber-300">{props.difficulty.scoreMult.toFixed(2)}x</span>
            </div>
          </div>
        </div>
      )}

      {props.tab === 'replays' && (
        <div className="studio-scroll flex-1 overflow-y-auto px-4 py-4 space-y-5">
          <div className="space-y-3 rounded-lg border border-white/10 bg-[#131722] p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-white">Live Session Recorder</span>
              <span className="font-mono tabular-nums text-emerald-300">
                {props.recordingStats.frameCount} frames
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              {props.recordingStats.eventCount} event markers captured automatically (builds, shards, deaths, AI actions).
            </p>
            <button
              type="button"
              onClick={props.onWatchLiveReplay}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 py-2 text-xs font-semibold text-[#111520] hover:bg-amber-400 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Watch Current Run</span>
            </button>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                props.onSaveReplay(repName.trim() || `${props.level.name} Run`);
                setRepName('');
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                value={repName}
                onChange={(e) => setRepName(e.target.value)}
                placeholder="Replay title"
                className="flex-1 min-w-0 rounded-md border border-white/12 bg-[#0F131D] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-md border border-white/15 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
              >
                Save
              </button>
            </form>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-slate-400">Saved Replays</span>
              <button
                type="button"
                onClick={() => replayFileRef.current?.click()}
                className="flex items-center gap-1 text-[11px] text-amber-300 hover:text-amber-200 cursor-pointer"
              >
                <Upload className="h-3 w-3" />
                <span>Import</span>
              </button>
              <input
                ref={replayFileRef}
                type="file"
                accept=".json"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) props.onImportReplayFile(file);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </div>

            {props.replays.length === 0 ? (
              <div className="rounded-lg border border-dashed border-white/12 px-3 py-6 text-center text-xs text-slate-400">
                No saved replays yet. Save the current run or import a replay JSON file.
              </div>
            ) : (
              <div className="space-y-2">
                {props.replays.map((rep) => (
                  <div key={rep.id} className="rounded-lg border border-white/10 bg-[#131722] p-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{rep.name}</div>
                        <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                          Stage {rep.stage} · {Math.round(rep.durationMs / 1000)}s · {rep.finalScore} pts
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => props.onDeleteReplay(rep.id)}
                        aria-label={`Delete replay ${rep.name}`}
                        className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => props.onWatchSavedReplay(rep.id)}
                        className="flex flex-1 items-center justify-center gap-1 rounded-md bg-white/10 py-1.5 text-xs font-medium text-white hover:bg-white/20 cursor-pointer"
                      >
                        <Play className="h-3 w-3" />
                        <span>Watch</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => props.onDownloadSavedReplay(rep.id)}
                        aria-label="Download replay"
                        className="rounded-md border border-white/12 px-2.5 py-1.5 text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  );
};

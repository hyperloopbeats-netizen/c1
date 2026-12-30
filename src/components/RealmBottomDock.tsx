import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Hammer,
  Coins,
  Bot,
  Globe,
  Send,
  ArrowUpCircle,
  Trash2,
  RefreshCw,
  Loader2,
  Eye,
  Package,
  ArrowLeftRight,
  Lock,
  CheckCircle2,
  Compass,
  Grid3x3,
  DoorOpen,
  Navigation,
  Users,
  Cpu,
  Sun,
  Moon,
  CloudRain,
  Pause,
  Play,
} from 'lucide-react';
import {
  BIOME_PALETTES,
  BUILDING_CATALOG,
  CONTINENTAL_TECHS,
  RESOURCE_META,
  WORKER_SECTORS,
  type BuildingCategory,
  type BuildingKind,
  type ChildVoidRosterItem,
  type ContinentalState,
  type DaemonSnapshot,
  type FoodPriority,
  type HabitatSanctuary,
  type PlayerRealm,
  type RationPolicy,
  type ResourceKey,
  type VillagerRosterItem,
  type WeatherKind,
  type WorkerAllocation,
} from '../shared/realmTypes.ts';
import {
  ALL_RESOURCE_KEYS,
  canAfford,
  computeBarterQuote,
  getUpgradeCost,
} from '../shared/realmGenerator.ts';
import { formatTimeOfDay } from '../shared/realmDaemons.ts';
import type { AtmosphereSummary, CameraPreset } from './RealmViewport.tsx';

export type RealmDockTab = 'build' | 'logistics' | 'economy' | 'trade' | 'continent' | 'daemons' | 'agents';

interface RealmBottomDockProps {
  realm: PlayerRealm;
  ownRealm: PlayerRealm;
  allRealms: PlayerRealm[];
  continent: ContinentalState;
  ownPlayerId: string;
  isOwnRealm: boolean;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  tab: RealmDockTab;
  onTabChange: (t: RealmDockTab) => void;
  buildKind: Exclude<BuildingKind, 'keep'> | null;
  onSelectBuildKind: (k: Exclude<BuildingKind, 'keep'> | null) => void;
  placementGrid: 'grid' | 'free';
  onTogglePlacementGrid: () => void;
  showInteriors: boolean;
  onToggleShowInteriors: () => void;
  onInspectBuilding: (id: string) => void;
  selectedBuildingId: string | null;
  onUpgradeBuilding: (id: string) => void;
  onDemolishBuilding: (id: string) => void;
  onClearSelection: () => void;
  onPolicyChange: (taxRate: number, rations: RationPolicy) => void;
  onFoodPriorityChange: (priority: FoodPriority) => void;
  onWorkerWeightsChange: (weights: WorkerAllocation) => void;
  villagerRoster: VillagerRosterItem[];
  childVoids: ChildVoidRosterItem[];
  sanctuaries: HabitatSanctuary[];
  followVillagerId: string | null;
  onFollowVillager: (id: string | null) => void;
  daemons: DaemonSnapshot[];
  atmosphere: AtmosphereSummary;
  clockPaused: boolean;
  onToggleClockPaused: () => void;
  onJumpTime: (hour: number) => void;
  weatherOverride: WeatherKind | 'auto';
  onWeatherChange: (w: WeatherKind | 'auto') => void;
  onMarketTrade: (mode: 'buy' | 'sell', resource: ResourceKey, amount: number) => void;
  onSendGift: (targetOwnerId: string, resource: ResourceKey, amount: number) => void;
  onBarter: (targetOwnerId: string, giveResource: ResourceKey, giveAmount: number, wantResource: ResourceKey) => void;
  onUnlockTech: (techId: string) => void;
  onSendAiCommand: (text: string) => void;
  aiBusy: boolean;
  onVisitRealm: (ownerId: string) => void;
  onRegenerateRealm: () => void;
  cameraPreset: CameraPreset;
  onCameraPreset: (p: CameraPreset) => void;
}

const BUILDABLE_KINDS: Array<Exclude<BuildingKind, 'keep'>> = [
  'condo',
  'farm',
  'quarters',
  'house',
  'bakery',
  'lumber',
  'quarry',
  'mine',
  'warehouse',
  'granary',
  'workshop',
  'market',
  'dock',
  'tower',
  'academy',
];

const BUILD_CATS: Array<{ id: 'all' | BuildingCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'housing', label: 'Housing' },
  { id: 'food', label: 'Food' },
  { id: 'extraction', label: 'Extract' },
  { id: 'storage', label: 'Storage' },
  { id: 'industry', label: 'Industry' },
  { id: 'civic', label: 'Civic' },
];

const AI_QUICK_COMMANDS = [
  'Build a condo unit block, café suites, and private family home',
  'Add garden condo units and a pantry building for residents',
  'Construct a live-work studio building and bay condos',
  'Switch to terracotta biome and add duplex townhomes',
];

function formatCost(cost: Partial<Record<ResourceKey, number>>): string {
  return ALL_RESOURCE_KEYS.filter((k) => (cost[k] ?? 0) > 0)
    .map((k) => `${cost[k]}${RESOURCE_META[k].short}`)
    .join(' ');
}

export const RealmBottomDock: React.FC<RealmBottomDockProps> = (props) => {
  const [aiDraft, setAiDraft] = useState('');
  const [buildFilter, setBuildFilter] = useState<'all' | BuildingCategory>('all');
  const [tradeTargetId, setTradeTargetId] = useState<string>('');
  const [giveRes, setGiveRes] = useState<ResourceKey>('food');
  const [giveAmt, setGiveAmt] = useState(25);
  const [wantRes, setWantRes] = useState<ResourceKey>('ore');

  const selectedBuilding = props.selectedBuildingId
    ? props.realm.buildings.find((b) => b.id === props.selectedBuildingId) ?? null
    : null;

  const submitAi = (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiDraft.trim()) return;
    props.onSendAiCommand(aiDraft.trim());
    setAiDraft('');
  };

  const eco = props.realm.economy;
  const logi = eco.logistics;
  const filteredKinds =
    buildFilter === 'all'
      ? BUILDABLE_KINDS
      : BUILDABLE_KINDS.filter((k) => BUILDING_CATALOG[k].category === buildFilter);

  const tradePartners = props.allRealms.filter((r) => r.ownerId !== props.ownPlayerId);
  const activePartner =
    tradePartners.find((r) => r.ownerId === tradeTargetId) ?? tradePartners[0] ?? null;

  const barterQuote = activePartner
    ? computeBarterQuote(giveRes, giveAmt, wantRes, activePartner, props.continent)
    : null;

  const spark = eco.history
    .map((pt, i) => {
      const x = eco.history.length > 1 ? (i / (eco.history.length - 1)) * 220 : 110;
      const maxG = Math.max(250, ...eco.history.map((h) => h.gold));
      const y = 44 - (pt.gold / maxG) * 38;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const eraPct = Math.max(
    4,
    Math.min(100, Math.round((props.continent.growthScore / Math.max(1, props.continent.nextEraScore)) * 100))
  );

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center px-3 pb-3">
      {/* Selected building floating action chip */}
      {selectedBuilding && props.isOwnRealm && (
        <div className="pointer-events-auto mb-2 flex flex-wrap items-center gap-3 rounded-lg border border-amber-400/40 bg-[#121622] px-3.5 py-2 text-xs text-slate-100 shadow-xl">
          <div>
            <span className="font-semibold text-white">
              {BUILDING_CATALOG[selectedBuilding.kind].name}
            </span>
            <span className="ml-2 font-mono text-amber-300">Lv {selectedBuilding.level}</span>
          </div>
          {(selectedBuilding.kind === 'keep' ||
            selectedBuilding.kind === 'condo' ||
            selectedBuilding.kind === 'farm' ||
            selectedBuilding.kind === 'house' ||
            selectedBuilding.kind === 'quarters') && (
            <button
              type="button"
              onClick={() => props.onInspectBuilding(selectedBuilding.id)}
              className="flex items-center gap-1 rounded-md border border-sky-400/40 bg-sky-500/15 px-2.5 py-1 text-xs font-medium text-sky-200 hover:bg-sky-500/25 cursor-pointer"
            >
              <DoorOpen className="h-3.5 w-3.5" />
              <span>{selectedBuilding.kind === 'keep' ? 'Inspect Home' : 'Inspect Unit'}</span>
            </button>
          )}
          {selectedBuilding.level < 3 && (() => {
            const cost = getUpgradeCost(selectedBuilding.kind, selectedBuilding.level);
            const ok = canAfford(eco.resources, cost);
            return (
              <button
                type="button"
                disabled={!ok}
                onClick={() => props.onUpgradeBuilding(selectedBuilding.id)}
                className="flex items-center gap-1 rounded-md bg-amber-500 px-2.5 py-1 text-xs font-semibold text-[#111520] hover:bg-amber-400 disabled:opacity-40 cursor-pointer"
              >
                <ArrowUpCircle className="h-3.5 w-3.5" />
                <span>Upgrade ({formatCost(cost)})</span>
              </button>
            );
          })()}
          {selectedBuilding.kind !== 'keep' && (
            <button
              type="button"
              onClick={() => props.onDemolishBuilding(selectedBuilding.id)}
              className="flex items-center gap-1 rounded-md border border-rose-400/35 px-2 py-1 text-xs text-rose-300 hover:bg-rose-500/20 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Demolish</span>
            </button>
          )}
          <button
            type="button"
            onClick={props.onClearSelection}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            Done
          </button>
        </div>
      )}

      {/* Collapse toggle tab */}
      <button
        type="button"
        onClick={props.onToggleCollapsed}
        className="pointer-events-auto flex items-center gap-1.5 rounded-t-lg border border-b-0 border-white/15 bg-[#121622] px-3.5 py-1 text-[11px] font-medium text-slate-300 hover:text-white cursor-pointer"
      >
        {props.collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        <span>{props.collapsed ? 'Show Controls' : 'Hide Controls'}</span>
      </button>

      {!props.collapsed && (
        <div className="pointer-events-auto w-full max-w-[1040px] rounded-xl border border-white/15 bg-[#121622]/96 shadow-2xl overflow-hidden">
          {/* Tab Strip + Camera Presets */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0D101A] px-3 py-1.5">
            <div className="flex items-center gap-1 overflow-x-auto">
              {(
                [
                  { id: 'build', label: 'Build', icon: Hammer },
                  { id: 'logistics', label: 'Logistics', icon: Package },
                  { id: 'economy', label: 'Economy', icon: Coins },
                  { id: 'trade', label: `Trade (${props.allRealms.length})`, icon: ArrowLeftRight },
                  { id: 'continent', label: `Era ${props.continent.era}`, icon: Compass },
                  { id: 'daemons', label: '10 Daemons', icon: Cpu },
                  { id: 'agents', label: 'AI Council', icon: Bot },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                const active = props.tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => props.onTabChange(t.id)}
                    className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                      active ? 'bg-amber-500 text-[#111520]' : 'text-slate-300 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={props.onTogglePlacementGrid}
                title="Toggle 4m locked grid or free placement (G)"
                className={`flex items-center gap-1 rounded px-2 py-1 font-medium cursor-pointer whitespace-nowrap border ${
                  props.placementGrid === 'grid'
                    ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                    : 'border-white/10 bg-[#171C2A] text-slate-300 hover:text-white'
                }`}
              >
                <Grid3x3 className="h-3 w-3" />
                <span>{props.placementGrid === 'grid' ? 'Grid 4m' : 'Free'}</span>
              </button>
              <button
                type="button"
                onClick={props.onToggleShowInteriors}
                title="Toggle cutaway roofs to view real building interiors"
                className={`flex items-center gap-1 rounded px-2 py-1 font-medium cursor-pointer whitespace-nowrap border ${
                  props.showInteriors
                    ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                    : 'border-white/10 bg-[#171C2A] text-slate-300 hover:text-white'
                }`}
              >
                <DoorOpen className="h-3 w-3" />
                <span>Interiors</span>
              </button>
              <div className="hidden lg:flex items-center gap-0.5 ml-1 pl-1.5 border-l border-white/10">
                {(['overview', 'courtyard', 'aerial', 'horizon'] as const).map((cp) => (
                  <button
                    key={cp}
                    type="button"
                    onClick={() => props.onCameraPreset(cp)}
                    className={`rounded px-1.5 py-1 capitalize cursor-pointer ${
                      props.cameraPreset === cp ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {cp}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="px-3.5 py-3">
            {/* BUILD TAB */}
            {props.tab === 'build' && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1 overflow-x-auto">
                    {BUILD_CATS.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setBuildFilter(cat.id)}
                        className={`rounded px-2 py-0.5 text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                          buildFilter === cat.id
                            ? 'bg-white/15 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                  {!props.isOwnRealm && (
                    <span className="text-[11px] text-amber-300">
                      Viewing {props.realm.realmName} — return to your realm to build.
                    </span>
                  )}
                </div>

                <div className="flex gap-2 overflow-x-auto studio-scroll pb-1">
                  {filteredKinds.map((kind) => {
                    const def = BUILDING_CATALOG[kind];
                    const affordable = canAfford(eco.resources, def.cost);
                    const active = props.buildKind === kind;
                    return (
                      <button
                        key={kind}
                        type="button"
                        disabled={!props.isOwnRealm}
                        onClick={() => props.onSelectBuildKind(active ? null : kind)}
                        className={`min-w-[126px] shrink-0 rounded-lg border p-2 text-left transition-colors cursor-pointer disabled:opacity-45 ${
                          active
                            ? 'border-amber-400 bg-amber-500/20 text-white'
                            : 'border-white/10 bg-[#171C2A] text-slate-200 hover:border-white/25'
                        }`}
                        title={def.shortDesc}
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-sm shrink-0" style={{ backgroundColor: def.accentColor }} />
                          <span className="text-[11px] font-semibold truncate">{def.shortName}</span>
                        </div>
                        <div className={`mt-1 font-mono text-[10px] tabular-nums ${affordable ? 'text-slate-300' : 'text-rose-400'}`}>
                          {formatCost(def.cost)}
                        </div>
                        <div className="mt-0.5 text-[9px] text-slate-400 truncate">
                          {def.popCap > 0 ? `+${def.popCap} pop ` : ''}
                          {def.storageBonus ? 'storage ' : ''}
                          {def.workers > 0 ? `${def.workers} wrk` : ''}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {props.buildKind && props.isOwnRealm && (
                  <div className="flex items-center justify-between text-[11px] text-amber-200">
                    <span>
                      Click on {props.buildKind === 'dock' ? 'shoreline or dry ground' : 'dry island terrain'} to place{' '}
                      {BUILDING_CATALOG[props.buildKind].name} ({props.placementGrid === 'grid' ? '4m grid snap · G for free' : 'free placement · G for grid'}).
                    </span>
                    <button
                      type="button"
                      onClick={() => props.onSelectBuildKind(null)}
                      className="text-slate-300 hover:text-white cursor-pointer"
                    >
                      Cancel Placement
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* LOGISTICS, FOOD PRIORITY & VILLAGER ROSTER TAB */}
            {props.tab === 'logistics' && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                  {/* Storage Capacity Bars */}
                  <div className="lg:col-span-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-200">Storage Vaults</span>
                      <span
                        className={`font-mono text-[10px] uppercase ${
                          logi.chainStatus === 'thriving'
                            ? 'text-emerald-400'
                            : logi.chainStatus === 'balanced'
                            ? 'text-sky-300'
                            : logi.chainStatus === 'strained'
                            ? 'text-amber-300'
                            : 'text-rose-400'
                        }`}
                      >
                        {logi.chainStatus} · {logi.sustainabilityScore}%
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-2.5 gap-y-1">
                      {ALL_RESOURCE_KEYS.map((k) => {
                        const val = Math.round(eco.resources[k]);
                        const cap = Math.max(1, eco.storageCap[k]);
                        const pct = Math.min(100, Math.round((val / cap) * 100));
                        const rate = eco.rates[k];
                        return (
                          <div key={k} className="space-y-0.5">
                            <div className="flex items-center justify-between text-[10px] tabular-nums">
                              <span className="text-slate-300">{RESOURCE_META[k].label}</span>
                              <span className={pct >= 98 ? 'font-mono text-amber-300' : 'font-mono text-slate-400'}>
                                {val}/{cap} ({rate >= 0 ? `+${rate}` : rate})
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded bg-[#0D101A] overflow-hidden">
                              <div
                                className="h-full transition-all"
                                style={{
                                  width: `${pct}%`,
                                  backgroundColor: pct >= 98 ? '#F59E0B' : RESOURCE_META[k].color,
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Worker Allocation Sliders */}
                  <div className="lg:col-span-4 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-200">Sector Workforce</span>
                      <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                        Pop {eco.population}/{eco.popCap} · Idle {logi.idleWorkers}
                      </span>
                    </div>
                    <div className="space-y-1">
                      {WORKER_SECTORS.map((sec) => {
                        const assigned = logi.workersAssigned[sec.id];
                        const needed = logi.workersNeeded[sec.id];
                        const eff = Math.round(logi.sectorEfficiency[sec.id] * 100);
                        return (
                          <div key={sec.id} className="grid grid-cols-12 items-center gap-1.5 text-[10px]">
                            <span className="col-span-3 text-slate-300 font-medium truncate" title={sec.hint}>
                              {sec.label}
                            </span>
                            <input
                              type="range"
                              min={5}
                              max={60}
                              disabled={!props.isOwnRealm}
                              value={eco.workerWeights[sec.id]}
                              onChange={(e) =>
                                props.onWorkerWeightsChange({
                                  ...eco.workerWeights,
                                  [sec.id]: Number(e.target.value),
                                })
                              }
                              className="col-span-5 h-1.5 accent-amber-500 cursor-pointer disabled:opacity-45"
                            />
                            <span className="col-span-2 text-right font-mono tabular-nums text-white">
                              {assigned}/{needed}
                            </span>
                            <span className="col-span-2 text-right font-mono tabular-nums text-emerald-300">
                              {eff}%
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Food Extraction → Refinement → Distribution Priority */}
                  <div className="lg:col-span-4 rounded-lg bg-[#0D101A] p-2 space-y-1.5 text-[10px]">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">Food Priority</span>
                      <span className="font-mono text-lime-300 tabular-nums">
                        Tools +{Math.round((logi.toolBonus - 1) * 100)}%
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {(
                        [
                          { id: 'workers_first', label: 'Workers' },
                          { id: 'balanced', label: 'Balanced' },
                          { id: 'growth_first', label: 'Growth' },
                          { id: 'stockpile', label: 'Stockpile' },
                        ] as const
                      ).map((fp) => (
                        <button
                          key={fp.id}
                          type="button"
                          disabled={!props.isOwnRealm}
                          onClick={() => props.onFoodPriorityChange(fp.id)}
                          className={`rounded py-1 font-medium cursor-pointer disabled:opacity-45 ${
                            eco.foodPriority === fp.id
                              ? 'bg-lime-500 text-[#0E170B]'
                              : 'bg-[#171C2A] text-slate-300 hover:text-white'
                          }`}
                        >
                          {fp.label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-4 gap-1 pt-0.5 text-center font-mono tabular-nums">
                      <div className="rounded bg-[#171C2A] py-1">
                        <div className="text-[9px] text-slate-400">Extract</div>
                        <div className="text-lime-300">+{eco.foodFlow.extracted}</div>
                      </div>
                      <div className="rounded bg-[#171C2A] py-1">
                        <div className="text-[9px] text-slate-400">Refine</div>
                        <div className="text-amber-300">+{eco.foodFlow.refined}</div>
                      </div>
                      <div className="rounded bg-[#171C2A] py-1">
                        <div className="text-[9px] text-slate-400">Spoil</div>
                        <div className="text-rose-300">-{eco.foodFlow.spoiled}</div>
                      </div>
                      <div className="rounded bg-[#171C2A] py-1">
                        <div className="text-[9px] text-slate-400">Net</div>
                        <div className={eco.foodFlow.netSurplus >= 0 ? 'text-emerald-300' : 'text-rose-400'}>
                          {eco.foodFlow.netSurplus >= 0 ? `+${eco.foodFlow.netSurplus}` : eco.foodFlow.netSurplus}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-300 font-mono tabular-nums">
                      <span>Workers fed: {Math.round(eco.foodFlow.workerFedRatio * 100)}%</span>
                      <span>Homes fed: {Math.round(eco.foodFlow.housingFedRatio * 100)}%</span>
                    </div>
                  </div>
                </div>

                {/* Live Tenants & Dependent Child Voids Roster */}
                <div className="flex items-center gap-2 overflow-x-auto studio-scroll pt-1 border-t border-white/10">
                  <div className="flex items-center gap-1 text-[10px] font-semibold text-slate-300 shrink-0 pr-1">
                    <Users className="h-3 w-3 text-sky-400" />
                    <span>
                      Tenants ({props.villagerRoster.length}) · Voids ({props.childVoids.length})
                    </span>
                  </div>
                  {props.villagerRoster.map((v) => {
                    const watching = props.followVillagerId === v.id;
                    const vCount = v.voidCount ?? 0;
                    return (
                      <div
                        key={v.id}
                        className={`min-w-[178px] shrink-0 rounded-md border px-2 py-1 flex items-center justify-between gap-2 text-[10px] ${
                          watching
                            ? 'border-sky-400 bg-sky-500/15'
                            : v.isPlayerTenant
                            ? 'border-amber-400/60 bg-amber-500/10'
                            : 'border-white/10 bg-[#171C2A]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 rounded-full shrink-0"
                              style={{ backgroundColor: v.tunicColor }}
                            />
                            <span className="font-semibold text-white truncate">
                              {v.name}
                              {v.isPlayerTenant ? ' (You)' : ''}
                            </span>
                            {v.unitCode && (
                              <span className="text-[9px] font-mono text-sky-300 shrink-0">{v.unitCode}</span>
                            )}
                          </div>
                          <div className="text-[9px] text-slate-300 truncate">
                            {v.activity}
                            {vCount > 0 ? ` · ${vCount} void${vCount > 1 ? 's' : ''}` : ''}
                          </div>
                          <div className="mt-0.5 h-1 w-full rounded bg-[#0D101A] overflow-hidden">
                            <div
                              className="h-full transition-all"
                              style={{ width: `${Math.min(100, v.loopStep * 10)}%`, backgroundColor: v.tunicColor }}
                            />
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => props.onFollowVillager(watching ? null : v.id)}
                          title={watching ? 'Stop following tenant' : 'Follow tenant camera'}
                          className={`rounded p-1 shrink-0 cursor-pointer ${
                            watching
                              ? 'bg-sky-400 text-[#0A1320]'
                              : 'bg-white/10 text-slate-200 hover:bg-white/20'
                          }`}
                        >
                          <Navigation className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ECONOMY TAB */}
            {props.tab === 'economy' && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">Tax Rate</span>
                    <span className="font-mono font-semibold tabular-nums text-amber-300">{eco.taxRate}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={30}
                    disabled={!props.isOwnRealm}
                    value={eco.taxRate}
                    onChange={(e) => props.onPolicyChange(Number(e.target.value), eco.rations)}
                    className="w-full accent-amber-500 cursor-pointer disabled:opacity-45"
                  />
                  <div className="flex items-center gap-1 pt-0.5">
                    {(['rationed', 'standard', 'feast'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        disabled={!props.isOwnRealm}
                        onClick={() => props.onPolicyChange(eco.taxRate, r)}
                        className={`flex-1 rounded-md py-1 text-[11px] font-medium capitalize cursor-pointer disabled:opacity-45 ${
                          eco.rations === r ? 'bg-amber-500 text-[#111520]' : 'bg-[#171C2A] text-slate-300 hover:text-white'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">Market Exchange</span>
                    <span className="font-mono text-emerald-300 tabular-nums">{eco.marketIndex.toFixed(2)}x</span>
                  </div>
                  <div className="grid grid-cols-5 gap-1 text-[10px]">
                    {(['wood', 'stone', 'ore', 'food', 'tools'] as const).map((res) => (
                      <div key={res} className="flex flex-col gap-1">
                        <button
                          type="button"
                          disabled={!props.isOwnRealm || eco.resources[res] < (res === 'tools' ? 5 : 20)}
                          onClick={() => props.onMarketTrade('sell', res, res === 'tools' ? 5 : 20)}
                          className="rounded border border-white/12 bg-[#171C2A] py-1 text-slate-200 hover:bg-white/10 disabled:opacity-40 cursor-pointer capitalize"
                        >
                          -{res.slice(0, 4)}
                        </button>
                        <button
                          type="button"
                          disabled={!props.isOwnRealm}
                          onClick={() => props.onMarketTrade('buy', res, res === 'tools' ? 5 : 20)}
                          className="rounded border border-white/10 py-1 text-slate-400 hover:text-white hover:bg-white/5 disabled:opacity-40 cursor-pointer"
                        >
                          +{res === 'tools' ? 5 : 20}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">Prosperity · Defense</span>
                    <span className="font-mono tabular-nums text-white">
                      {eco.prosperity} · {eco.defense}
                    </span>
                  </div>
                  <svg viewBox="0 0 220 48" className="h-12 w-full rounded-md bg-[#0D101A] p-1">
                    {spark && <polyline fill="none" stroke="#F59E0B" strokeWidth="2" points={spark} />}
                  </svg>
                  <div className="text-[10px] text-slate-400 font-mono tabular-nums">
                    +{eco.rates.gold}g · {eco.rates.wood}w · +{eco.rates.stone}s · {eco.rates.ore}o · {eco.rates.food}f · +{eco.rates.tools}t
                  </div>
                </div>
              </div>
            )}

            {/* TRADE & COMMUNITIES TAB (Players + AI Communities) */}
            {props.tab === 'trade' && (
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                {/* Barter Exchange Controls */}
                <div className="lg:col-span-5 rounded-lg border border-white/10 bg-[#0D101A] p-2.5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white flex items-center gap-1.5">
                      <ArrowLeftRight className="h-3.5 w-3.5 text-amber-400" />
                      Barter Caravan
                    </span>
                    <button
                      type="button"
                      onClick={props.onRegenerateRealm}
                      className="flex items-center gap-1 text-[10px] text-slate-300 hover:text-white cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      New Biome
                    </button>
                  </div>
                  {activePartner ? (
                    <>
                      <div className="flex items-center justify-between text-[11px] text-slate-300">
                        <span>
                          With <strong className="text-white">{activePartner.realmName}</strong>
                        </span>
                        <span className="font-mono text-emerald-300">Trust {activePartner.trustScore ?? 55}</span>
                      </div>
                      <div className="grid grid-cols-12 gap-1.5 items-center text-[11px]">
                        <input
                          type="number"
                          min={4}
                          max={200}
                          value={giveAmt}
                          onChange={(e) => setGiveAmt(Math.max(4, Math.min(200, Number(e.target.value) || 20)))}
                          className="col-span-3 rounded bg-[#171C2A] border border-white/12 px-1.5 py-1 font-mono text-white"
                        />
                        <select
                          value={giveRes}
                          onChange={(e) => setGiveRes(e.target.value as ResourceKey)}
                          className="col-span-4 rounded bg-[#171C2A] border border-white/12 px-1.5 py-1 text-white capitalize"
                        >
                          {ALL_RESOURCE_KEYS.map((k) => (
                            <option key={k} value={k}>
                              {RESOURCE_META[k].label}
                            </option>
                          ))}
                        </select>
                        <span className="col-span-1 text-center text-slate-400">⇄</span>
                        <select
                          value={wantRes}
                          onChange={(e) => setWantRes(e.target.value as ResourceKey)}
                          className="col-span-4 rounded bg-[#171C2A] border border-white/12 px-1.5 py-1 text-white capitalize"
                        >
                          {ALL_RESOURCE_KEYS.map((k) => (
                            <option key={k} value={k}>
                              {RESOURCE_META[k].label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="text-[11px] text-amber-200 font-mono">
                          Get {barterQuote?.receiveAmount ?? 0} {wantRes}
                        </span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            disabled={
                              giveRes === wantRes ||
                              props.ownRealm.economy.resources[giveRes] < giveAmt ||
                              activePartner.economy.resources[wantRes] < (barterQuote?.receiveAmount ?? 9999)
                            }
                            onClick={() => props.onBarter(activePartner.ownerId, giveRes, giveAmt, wantRes)}
                            className="rounded bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-[#111520] hover:bg-amber-400 disabled:opacity-40 cursor-pointer"
                          >
                            Barter
                          </button>
                          <button
                            type="button"
                            disabled={props.ownRealm.economy.resources[giveRes] < giveAmt}
                            onClick={() => props.onSendGift(activePartner.ownerId, giveRes, giveAmt)}
                            className="rounded border border-emerald-400/35 px-2 py-1 text-[11px] text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-40 cursor-pointer"
                          >
                            Gift
                          </button>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="text-xs text-slate-400">No neighboring communities yet.</div>
                  )}
                </div>

                {/* All Realms & AI Communities */}
                <div className="lg:col-span-7 flex gap-2 overflow-x-auto studio-scroll pb-1">
                  {props.allRealms.map((rm) => {
                    const viewing = rm.ownerId === props.realm.ownerId;
                    const isMine = rm.ownerId === props.ownPlayerId;
                    const selected = activePartner?.ownerId === rm.ownerId;
                    return (
                      <div
                        key={rm.ownerId}
                        onClick={() => !isMine && setTradeTargetId(rm.ownerId)}
                        className={`min-w-[195px] shrink-0 rounded-lg border p-2.5 flex flex-col justify-between gap-1.5 ${
                          viewing
                            ? 'border-amber-400 bg-amber-500/12'
                            : selected
                            ? 'border-sky-400/70 bg-sky-500/10'
                            : 'border-white/10 bg-[#171C2A]'
                        } ${!isMine ? 'cursor-pointer' : ''}`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: rm.bannerColor }} />
                              <span className="text-xs font-semibold text-white truncate">{rm.realmName}</span>
                            </div>
                            <span className="text-[9px] uppercase tracking-wide text-slate-400 shrink-0">
                              {isMine ? 'Yours' : rm.isAi ? 'AI' : 'Player'}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                            {BIOME_PALETTES[rm.biome]?.label} · Tier {rm.castleTier}
                          </div>
                          {rm.isAi && rm.aiSpecialty && rm.aiDemand && (
                            <div className="text-[10px] text-emerald-300 mt-1 font-mono">
                              +{rm.aiSpecialty} · wants {rm.aiDemand}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            props.onVisitRealm(rm.ownerId);
                          }}
                          className="flex w-full items-center justify-center gap-1 rounded bg-white/10 py-1 text-[11px] font-medium text-white hover:bg-white/20 cursor-pointer"
                        >
                          <Eye className="h-3 w-3" />
                          <span>{viewing ? 'Viewing' : 'Visit 3D'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* CONTINENT & BARTER TECH TREE TAB */}
            {props.tab === 'continent' && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <Globe className="h-4 w-4 text-sky-400" />
                    <span className="font-semibold text-white">
                      Era {props.continent.era}: {props.continent.eraName}
                    </span>
                    <span className="text-slate-400">
                      (+{Math.round((props.continent.globalBonusMult - 1) * 100)}% global output)
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-slate-300 tabular-nums">
                    Trades {props.continent.totalTrades} · Pop {props.continent.totalPopulation} · Growth{' '}
                    {props.continent.growthScore}/{props.continent.nextEraScore}
                  </div>
                </div>
                <div className="h-1.5 w-full rounded bg-[#0D101A] overflow-hidden">
                  <div className="h-full bg-amber-500 transition-all" style={{ width: `${eraPct}%` }} />
                </div>

                <div className="flex gap-2 overflow-x-auto studio-scroll pb-1">
                  {CONTINENTAL_TECHS.map((tech) => {
                    const unlocked = props.continent.unlockedTechs.includes(tech.id);
                    const enoughTrades = props.continent.totalTrades >= tech.minTrades;
                    const affordable = canAfford(props.ownRealm.economy.resources, tech.cost);
                    return (
                      <div
                        key={tech.id}
                        className={`min-w-[162px] shrink-0 rounded-lg border p-2 flex flex-col justify-between gap-1.5 ${
                          unlocked
                            ? 'border-emerald-400/50 bg-emerald-500/10'
                            : 'border-white/10 bg-[#171C2A]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-semibold text-white truncate">{tech.name}</span>
                            {unlocked ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                            ) : !enoughTrades ? (
                              <Lock className="h-3 w-3 text-slate-500 shrink-0" />
                            ) : null}
                          </div>
                          <div className="text-[10px] text-amber-300 font-medium mt-0.5">{tech.effectLabel}</div>
                          <div className="text-[9px] text-slate-400 font-mono mt-0.5">
                            {formatCost(tech.cost)} · {tech.minTrades} trd
                          </div>
                        </div>
                        {!unlocked && (
                          <button
                            type="button"
                            disabled={!enoughTrades || !affordable}
                            onClick={() => props.onUnlockTech(tech.id)}
                            className="w-full rounded bg-amber-500 py-1 text-[10px] font-semibold text-[#111520] hover:bg-amber-400 disabled:opacity-40 cursor-pointer"
                          >
                            {!enoughTrades ? `Need ${tech.minTrades} trades` : 'Unlock'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 10 DAEMONS, DAY/NIGHT & WEATHER TAB */}
            {props.tab === 'daemons' && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-semibold text-white flex items-center gap-1">
                      {props.atmosphere.phase === 'Night' ? (
                        <Moon className="h-3.5 w-3.5 text-sky-300" />
                      ) : (
                        <Sun className="h-3.5 w-3.5 text-amber-300" />
                      )}
                      Day {props.atmosphere.dayCount} · {formatTimeOfDay(props.atmosphere.timeOfDay)} ({props.atmosphere.phase})
                    </span>
                    <button
                      type="button"
                      onClick={props.onToggleClockPaused}
                      className="rounded border border-white/12 bg-[#171C2A] p-1 text-slate-200 hover:text-white cursor-pointer"
                      title={props.clockPaused ? 'Resume day/night clock' : 'Pause day/night clock'}
                    >
                      {props.clockPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                    </button>
                    {(
                      [
                        { label: 'Dawn', h: 6.3 },
                        { label: 'Noon', h: 12.5 },
                        { label: 'Dusk', h: 18.6 },
                        { label: 'Night', h: 22.0 },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.label}
                        type="button"
                        onClick={() => props.onJumpTime(t.h)}
                        className="rounded border border-white/10 bg-[#171C2A] px-2 py-0.5 text-[10px] text-slate-300 hover:text-white hover:border-amber-400/40 cursor-pointer"
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1 flex-wrap">
                    <CloudRain className="h-3.5 w-3.5 text-sky-300 mr-0.5" />
                    {(['auto', 'clear', 'breeze', 'overcast', 'rain', 'golden_mist'] as const).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => props.onWeatherChange(w)}
                        className={`rounded px-2 py-0.5 text-[10px] capitalize cursor-pointer ${
                          props.weatherOverride === w
                            ? 'bg-sky-500 text-[#09131F] font-semibold'
                            : 'bg-[#171C2A] text-slate-300 hover:text-white'
                        }`}
                      >
                        {w.replace('_', ' ')}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                  {props.daemons.map((dm) => (
                    <div
                      key={dm.id}
                      className="rounded-md border border-white/10 bg-[#0D101A] px-2 py-1.5 text-[10px]"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-semibold text-white truncate">{dm.name}</span>
                        <span
                          className="h-1.5 w-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: dm.status === 'recovering' ? '#F43F5E' : dm.color }}
                        />
                      </div>
                      <div className="text-[9px] text-slate-400 truncate">{dm.domain}</div>
                      <div className="mt-0.5 font-mono text-[9px] text-slate-200 truncate">{dm.metric}</div>
                    </div>
                  ))}
                </div>

                {props.sanctuaries.length > 0 && (
                  <div className="flex items-center gap-2 overflow-x-auto pt-1 border-t border-white/10 text-[10px]">
                    <span className="text-emerald-300 font-semibold shrink-0">Sanctuaries:</span>
                    {props.sanctuaries.map((hab) => (
                      <div
                        key={hab.id}
                        className="shrink-0 rounded border border-emerald-400/25 bg-emerald-500/10 px-2 py-0.5 flex items-center gap-2"
                      >
                        <span className="font-medium text-white">{hab.name}</span>
                        <span className="text-slate-300 font-mono">
                          {hab.species.join('/')} · cap {hab.carryingCapacity}
                          {hab.relocations > 0 ? ` · moved ${hab.relocations}×` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* AI COUNCIL TAB */}
            {props.tab === 'agents' && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                <div className="md:col-span-7 flex flex-col gap-2">
                  <div className="max-h-20 overflow-y-auto studio-scroll space-y-1 pr-1 text-xs">
                    {props.realm.log.slice(-5).map((entry) => (
                      <div key={entry.id} className="leading-snug">
                        <span
                          className={`font-semibold mr-1.5 ${
                            entry.status === 'error'
                              ? 'text-rose-400'
                              : entry.role === 'director'
                              ? 'text-emerald-400'
                              : entry.role === 'architect'
                              ? 'text-amber-400'
                              : entry.role === 'engineer'
                              ? 'text-blue-400'
                              : entry.role === 'qa'
                              ? 'text-rose-300'
                              : 'text-slate-200'
                          }`}
                        >
                          {entry.sender}:
                        </span>
                        <span className={entry.status === 'error' ? 'text-rose-300' : 'text-slate-300'}>{entry.text}</span>
                      </div>
                    ))}
                  </div>
                  <form onSubmit={submitAi} className="flex gap-2">
                    <input
                      type="text"
                      disabled={!props.isOwnRealm}
                      value={aiDraft}
                      onChange={(e) => setAiDraft(e.target.value)}
                      placeholder={
                        props.isOwnRealm
                          ? 'Command AI council (e.g. "build a mine, storehouse, and bakery")'
                          : 'Switch to your realm to issue commands'
                      }
                      className="flex-1 min-w-0 rounded-lg border border-white/12 bg-[#0D101A] px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!props.isOwnRealm || props.aiBusy || !aiDraft.trim()}
                      className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-[#111520] hover:bg-amber-400 disabled:opacity-40 cursor-pointer shrink-0"
                    >
                      {props.aiBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                      <span>Send</span>
                    </button>
                  </form>
                </div>

                <div className="md:col-span-5 flex flex-col justify-center gap-1.5">
                  <span className="text-[10px] font-medium text-slate-400">Quick Decrees</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {AI_QUICK_COMMANDS.map((cmd) => (
                      <button
                        key={cmd}
                        type="button"
                        disabled={!props.isOwnRealm || props.aiBusy}
                        onClick={() => props.onSendAiCommand(cmd)}
                        className="rounded-md border border-white/10 bg-[#171C2A] px-2 py-1.5 text-left text-[10px] leading-tight text-slate-300 hover:border-amber-400/50 hover:text-white disabled:opacity-40 cursor-pointer"
                      >
                        {cmd}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

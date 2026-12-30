import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Copy,
  Check,
  Coins,
  Trees,
  Mountain,
  Gem,
  Wheat,
  Hammer,
  Users,
  Sun,
  Moon,
  CloudRain,
  Navigation,
} from 'lucide-react';
import { PRESET_COLORS } from './shared/starterLevel.ts';
import type { ServerToClientMessage } from './shared/types.ts';
import { TitleScreen } from './components/TitleScreen.tsx';
import { RealmViewport, type AtmosphereSummary, type CameraPreset } from './components/RealmViewport.tsx';
import { RealmBottomDock, type RealmDockTab } from './components/RealmBottomDock.tsx';
import { createInitialContinent, createUniquePlayerRealm } from './shared/realmGenerator.ts';
import { formatTimeOfDay } from './shared/realmDaemons.ts';
import type {
  BuildingKind,
  ChildVoidRosterItem,
  ContinentalState,
  DaemonSnapshot,
  FoodPriority,
  HabitatSanctuary,
  PlayerRealm,
  RealmLogEntry,
  TenantProfile,
  VillagerRosterItem,
  WeatherKind,
} from './shared/realmTypes.ts';
import { studioAudio } from './lib/audio.ts';

function getStoredTenantProfile(): TenantProfile {
  try {
    const raw = localStorage.getItem('forgebound_tenant_profile');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<TenantProfile>;
      if (parsed && parsed.id && parsed.name) {
        return {
          id: parsed.id,
          name: parsed.name,
          unitCode: parsed.unitCode || 'PH-402',
          color: parsed.color || PRESET_COLORS[0],
          householdVoids: Math.max(0, Math.min(2, Number(parsed.householdVoids) || 0)),
        };
      }
    }
    const legacyRaw = localStorage.getItem('forgebound_profile');
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as { id?: string; name?: string; color?: string };
      return {
        id: legacy.id || `p-${Math.random().toString(36).slice(2, 9)}`,
        name: legacy.name || 'Alex',
        unitCode: 'PH-402',
        color: legacy.color || PRESET_COLORS[0],
        householdVoids: 1,
      };
    }
  } catch {
    // ignore storage errors
  }
  const id = `p-${Math.random().toString(36).slice(2, 9)}`;
  const color = PRESET_COLORS[Math.floor(Math.random() * PRESET_COLORS.length)];
  return { id, name: 'Alex', unitCode: 'MY-01', color, householdVoids: 1 };
}

function getRoomFromUrl(): string {
  const params = new URLSearchParams(window.location.search);
  return (params.get('room') || 'city-1').replace(/[^a-zA-Z0-9_-]/g, '') || 'city-1';
}

export default function App() {
  const [tenantProfile, setTenantProfile] = useState<TenantProfile>(() => getStoredTenantProfile());
  const [roomId, setRoomId] = useState(() => getRoomFromUrl());
  const [joined, setJoined] = useState(false);

  const [connected, setConnected] = useState(false);
  const [muted, setMuted] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // 3D Modern City & Tenant Experience state
  const [realms, setRealms] = useState<PlayerRealm[]>(() => [
    createUniquePlayerRealm(tenantProfile.id, tenantProfile.name, tenantProfile.color, roomId, 0),
  ]);
  const [continent, setContinent] = useState<ContinentalState>(() => createInitialContinent());
  const [viewingRealmId, setViewingRealmId] = useState<string>(tenantProfile.id);
  const [realmBuildKind, setRealmBuildKind] = useState<Exclude<BuildingKind, 'keep'> | null>(null);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [dockTab, setDockTab] = useState<RealmDockTab>('build');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [cameraTrigger, setCameraTrigger] = useState(0);
  const [realmAiBusy, setRealmAiBusy] = useState<Record<string, boolean>>({});
  const [placementGrid, setPlacementGrid] = useState<'grid' | 'free'>('grid');
  const [showInteriors, setShowInteriors] = useState(false);
  const [inspectBuildingId, setInspectBuildingId] = useState<string | null>(null);
  const [followVillagerId, setFollowVillagerId] = useState<string | null>(null);
  const [villagerRoster, setVillagerRoster] = useState<VillagerRosterItem[]>([]);
  const [childVoids, setChildVoids] = useState<ChildVoidRosterItem[]>([]);
  const [sanctuaries, setSanctuaries] = useState<HabitatSanctuary[]>([]);
  const [daemons, setDaemons] = useState<DaemonSnapshot[]>([]);
  const [atmosphere, setAtmosphere] = useState<AtmosphereSummary>({
    timeOfDay: 10.25,
    dayCount: 1,
    phase: 'Morning',
    weather: 'clear',
  });
  const [clockPaused, setClockPaused] = useState(false);
  const [timeJump, setTimeJump] = useState<{ hour: number; nonce: number } | null>(null);
  const [weatherOverride, setWeatherOverride] = useState<WeatherKind | 'auto'>('auto');
  const realmFxQueueRef = useRef<Array<{ x: number; z: number; color: string }>>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const sendRealmWs = useCallback((type: string, payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type, payload }));
    }
  }, []);

  // WebSocket lifecycle with auto-reconnect (city sync only)
  useEffect(() => {
    if (!joined) return;
    let disposed = false;
    let reconnectTimer = 0;

    const connect = () => {
      if (disposed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        ws.send(
          JSON.stringify({
            type: 'room:join',
            payload: {
              roomId,
              playerId: tenantProfile.id,
              name: tenantProfile.name,
              color: tenantProfile.color,
            },
          })
        );
      };

      ws.onmessage = (event) => {
        let msg: ServerToClientMessage;
        try {
          msg = JSON.parse(String(event.data)) as ServerToClientMessage;
        } catch {
          return;
        }

        const pl = msg.payload;
        const msgType = String(msg.type);

        if (msgType === 'realm:init') {
          const list = pl.realms as PlayerRealm[];
          if (Array.isArray(list) && list.length > 0) {
            setRealms(list);
            setViewingRealmId(String(pl.ownerId || tenantProfile.id));
          }
          if (pl.continent) setContinent(pl.continent as ContinentalState);
          return;
        }
        if (msgType === 'realm:update') {
          const updated = pl.realm as PlayerRealm;
          if (updated?.ownerId) {
            setRealms((prev) =>
              prev.some((r) => r.ownerId === updated.ownerId)
                ? prev.map((r) => (r.ownerId === updated.ownerId ? updated : r))
                : [...prev, updated]
            );
          }
          return;
        }
        if (msgType === 'realm:all_updated') {
          const list = pl.realms as PlayerRealm[];
          if (Array.isArray(list) && list.length > 0) setRealms(list);
          if (pl.continent) setContinent(pl.continent as ContinentalState);
          return;
        }
        if (msgType === 'realm:continent') {
          if (pl.continent) setContinent(pl.continent as ContinentalState);
          return;
        }
        if (msgType === 'realm:log') {
          const oid = String(pl.ownerId || '');
          const entry = pl.entry as RealmLogEntry;
          setRealms((prev) =>
            prev.map((r) => (r.ownerId === oid ? { ...r, log: [...r.log, entry].slice(-60) } : r))
          );
          if (entry?.status === 'ok' && entry.role === 'architect') studioAudio.agentBuild();
          return;
        }
        if (msgType === 'realm:fx') {
          realmFxQueueRef.current.push({
            x: Number(pl.x) || 0,
            z: Number(pl.z) || 0,
            color: String(pl.color || '#38BDF8'),
          });
          studioAudio.build();
          return;
        }
        if (msgType === 'realm:busy') {
          const oid = String(pl.ownerId || '');
          setRealmAiBusy((prev) => ({ ...prev, [oid]: Boolean(pl.busy) }));
          return;
        }
        if (msgType === 'error') {
          showToast(String(pl.message || 'District sync error'));
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (!disposed) {
          reconnectTimer = window.setTimeout(connect, 1800);
        }
      };
    };

    connect();
    return () => {
      disposed = true;
      window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [joined, roomId, tenantProfile.id, tenantProfile.name, tenantProfile.color, showToast]);

  // Global keyboard shortcuts (no accidental screen selection on Ctrl+A)
  useEffect(() => {
    if (!joined) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyA') {
        e.preventDefault();
        return;
      }
      if (e.code === 'KeyH') setDockCollapsed((c) => !c);
      if (e.code === 'KeyG') {
        setPlacementGrid((g) => {
          const next = g === 'grid' ? 'free' : 'grid';
          showToast(next === 'grid' ? 'Grid snap enabled (4m)' : 'Free placement enabled');
          return next;
        });
      }
      if (e.code === 'Escape') {
        setRealmBuildKind(null);
        setSelectedBuildingId(null);
        setInspectBuildingId(null);
        setFollowVillagerId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [joined, showToast]);

  const handleJoin = (opts: {
    name: string;
    unitCode: string;
    householdVoids: number;
    roomId: string;
    color: string;
  }) => {
    const nextProfile: TenantProfile = {
      id: tenantProfile.id,
      name: opts.name,
      unitCode: opts.unitCode,
      householdVoids: opts.householdVoids,
      color: opts.color,
    };
    setTenantProfile(nextProfile);
    setRoomId(opts.roomId);
    try {
      localStorage.setItem('forgebound_tenant_profile', JSON.stringify(nextProfile));
      localStorage.setItem(
        'forgebound_profile',
        JSON.stringify({ id: nextProfile.id, name: nextProfile.name, color: nextProfile.color })
      );
    } catch {
      // ignore
    }
    const url = new URL(window.location.href);
    url.searchParams.set('room', opts.roomId);
    window.history.replaceState({}, '', url.toString());
    setJoined(true);
  };

  const handleCopyInvite = () => {
    const url = new URL(window.location.href);
    url.searchParams.set('room', roomId);
    void navigator.clipboard?.writeText(url.toString());
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
    showToast('District invite link copied');
  };

  const handleFocusMyUnit = () => {
    const myTenant = villagerRoster.find((v) => v.isPlayerTenant);
    if (myTenant) {
      setInspectBuildingId(null);
      setFollowVillagerId(myTenant.id);
      showToast(`Following ${myTenant.name} · Unit ${myTenant.unitCode ?? tenantProfile.unitCode}`);
      return;
    }
    const myHome = realms
      .find((r) => r.ownerId === viewingRealmId)
      ?.buildings.find((b) => b.kind === 'keep' || b.kind === 'condo');
    if (myHome) {
      setFollowVillagerId(null);
      setInspectBuildingId(myHome.id);
      showToast(`Inspecting Mayor's Residence · ${tenantProfile.unitCode}`);
    }
  };

  if (!joined) {
    return (
      <TitleScreen
        defaultName={tenantProfile.name}
        defaultUnit={tenantProfile.unitCode}
        defaultVoids={tenantProfile.householdVoids}
        defaultRoom={roomId}
        defaultColor={tenantProfile.color}
        onJoin={handleJoin}
      />
    );
  }

  const activeRealm = realms.find((r) => r.ownerId === viewingRealmId) ?? realms[0];
  const ownRealm = realms.find((r) => r.ownerId === tenantProfile.id) ?? activeRealm;
  const isOwnRealm = activeRealm?.ownerId === tenantProfile.id;

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0D1320] text-slate-100 select-none">
      {/* Slim Top City Portal Header */}
      <header className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#0D1320] px-3 sm:px-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-display text-sm sm:text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            Forgebound Residences
          </span>
          <span className="text-slate-600 hidden sm:inline">·</span>
          <button
            type="button"
            onClick={handleCopyInvite}
            className="hidden sm:flex items-center gap-1.5 text-xs text-slate-300 hover:text-sky-300 cursor-pointer whitespace-nowrap"
            title="Copy district invite link"
          >
            <span className="font-mono">{roomId}</span>
            {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
          <span
            className="hidden md:inline-block h-1.5 w-1.5 rounded-full shrink-0"
            title={connected ? 'Live' : 'Reconnecting'}
            style={{ backgroundColor: connected ? '#10B981' : '#F59E0B' }}
          />
        </div>

        {/* Center Tenant & City summary */}
        <div className="hidden md:flex items-center gap-2 text-[11px] text-slate-300 whitespace-nowrap">
          <span className="font-semibold text-white">{activeRealm?.realmName}</span>
          <span className="text-slate-500">·</span>
          <span className="font-mono text-sky-300">
            {tenantProfile.name} · {tenantProfile.unitCode}
          </span>
          <span className="text-slate-500">·</span>
          <span>Era {continent.era}</span>
          <span className="text-slate-500">·</span>
          <span>{activeRealm?.buildings.length ?? 0} bldgs</span>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleFocusMyUnit}
            className="flex items-center gap-1.5 rounded-md bg-sky-500 px-2.5 py-1.5 text-xs font-semibold text-[#08121E] hover:bg-sky-400 cursor-pointer whitespace-nowrap transition-colors"
            title="Follow your resident tenant & dependent child voids"
          >
            <Navigation className="h-3.5 w-3.5" />
            <span>My Home</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !muted;
              setMuted(next);
              studioAudio.muted = next;
            }}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="rounded-md border border-white/10 p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Full-Viewport 3D Tenant Experience Simulator */}
      {activeRealm && (
        <main className="relative flex-1 min-h-0 overflow-hidden bg-[#1B2840]">
          <RealmViewport
            realm={activeRealm}
            continent={continent}
            tenantProfile={tenantProfile}
            isOwnRealm={isOwnRealm}
            buildKind={realmBuildKind}
            placementGrid={placementGrid}
            showInteriors={showInteriors}
            inspectBuildingId={inspectBuildingId}
            followVillagerId={followVillagerId}
            selectedBuildingId={selectedBuildingId}
            cameraPreset={cameraPreset}
            cameraTrigger={cameraTrigger}
            aiBusy={Boolean(realmAiBusy[activeRealm.ownerId])}
            clockPaused={clockPaused}
            timeJump={timeJump}
            weatherOverride={weatherOverride}
            fxQueueRef={realmFxQueueRef}
            onPlaceBuilding={(kind, x, z, rotation) => {
              sendRealmWs('realm:build', { kind, x, z, rotation });
            }}
            onSelectBuilding={(id) => {
              setSelectedBuildingId(id);
              if (!id) setInspectBuildingId(null);
            }}
            onVillagerRosterUpdate={setVillagerRoster}
            onVoidsUpdate={setChildVoids}
            onSanctuariesUpdate={setSanctuaries}
            onDaemonsUpdate={setDaemons}
            onAtmosphereUpdate={setAtmosphere}
          />

          {/* Compact upper translucent resource & storage HUD (no backdrop-filter over WebGL) */}
          <div className="pointer-events-none absolute inset-x-0 top-2.5 z-10 flex flex-col items-center gap-1.5 px-2.5">
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-xl border border-white/18 bg-[#0D1320]/72 px-3 py-1.5 text-[11px] text-slate-100 shadow-lg tabular-nums">
              <div className="flex items-center gap-1" title={`Gold stored: ${Math.round(activeRealm.economy.resources.gold)} / ${activeRealm.economy.storageCap.gold}`}>
                <Coins className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                <span className="font-mono font-semibold text-amber-200">{Math.round(activeRealm.economy.resources.gold)}</span>
                <span className="text-[9px] text-slate-400">/{activeRealm.economy.storageCap.gold}</span>
              </div>
              <div className="flex items-center gap-1" title={`Wood stored: ${Math.round(activeRealm.economy.resources.wood)} / ${activeRealm.economy.storageCap.wood}`}>
                <Trees className="h-3.5 w-3.5 text-orange-300 shrink-0" />
                <span className="font-mono font-semibold text-orange-200">{Math.round(activeRealm.economy.resources.wood)}</span>
                <span className="text-[9px] text-slate-400">/{activeRealm.economy.storageCap.wood}</span>
              </div>
              <div className="flex items-center gap-1" title={`Stone stored: ${Math.round(activeRealm.economy.resources.stone)} / ${activeRealm.economy.storageCap.stone}`}>
                <Mountain className="h-3.5 w-3.5 text-slate-200 shrink-0" />
                <span className="font-mono font-semibold text-white">{Math.round(activeRealm.economy.resources.stone)}</span>
                <span className="text-[9px] text-slate-400">/{activeRealm.economy.storageCap.stone}</span>
              </div>
              <div className="flex items-center gap-1" title={`Ore stored: ${Math.round(activeRealm.economy.resources.ore)} / ${activeRealm.economy.storageCap.ore}`}>
                <Gem className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                <span className="font-mono font-semibold text-sky-200">{Math.round(activeRealm.economy.resources.ore)}</span>
                <span className="text-[9px] text-slate-400">/{activeRealm.economy.storageCap.ore}</span>
              </div>
              <div className="flex items-center gap-1" title={`Food stored: ${Math.round(activeRealm.economy.resources.food)} / ${activeRealm.economy.storageCap.food}`}>
                <Wheat className="h-3.5 w-3.5 text-lime-300 shrink-0" />
                <span className="font-mono font-semibold text-lime-200">{Math.round(activeRealm.economy.resources.food)}</span>
                <span className="text-[9px] text-slate-400">/{activeRealm.economy.storageCap.food}</span>
              </div>
              <div className="flex items-center gap-1" title={`Tools stored: ${Math.round(activeRealm.economy.resources.tools)} / ${activeRealm.economy.storageCap.tools}`}>
                <Hammer className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                <span className="font-mono font-semibold text-amber-300">{Math.round(activeRealm.economy.resources.tools)}</span>
                <span className="text-[9px] text-slate-400">/{activeRealm.economy.storageCap.tools}</span>
              </div>
              <div className="flex items-center gap-1 border-l border-white/15 pl-2.5" title="Tenants / Condo Capacity & Child Voids">
                <Users className="h-3.5 w-3.5 text-indigo-300 shrink-0" />
                <span className="font-mono font-semibold text-white">
                  {activeRealm.economy.population}/{activeRealm.economy.popCap}
                </span>
                {childVoids.length > 0 && (
                  <span className="text-[9px] font-mono text-violet-300 ml-0.5">
                    +{childVoids.length}v
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setDockCollapsed(false);
                  setDockTab('daemons');
                }}
                className="flex items-center gap-1 border-l border-white/15 pl-2.5 text-[10px] text-slate-200 hover:text-white cursor-pointer"
                title="Open 10 Daemons, Time, Weather & Ecology Sanctuaries"
              >
                {atmosphere.weather === 'rain' ? (
                  <CloudRain className="h-3.5 w-3.5 text-sky-300" />
                ) : atmosphere.phase === 'Night' ? (
                  <Moon className="h-3.5 w-3.5 text-sky-300" />
                ) : (
                  <Sun className="h-3.5 w-3.5 text-amber-300" />
                )}
                <span className="font-mono">{formatTimeOfDay(atmosphere.timeOfDay)}</span>
                <span className="hidden sm:inline capitalize text-slate-300">· {atmosphere.weather.replace('_', ' ')}</span>
              </button>
            </div>
            {toast && (
              <div className="rounded-lg border border-sky-400/35 bg-[#101726]/92 px-3 py-1 text-xs font-medium text-sky-200 shadow-lg">
                {toast}
              </div>
            )}
          </div>

          <RealmBottomDock
            realm={activeRealm}
            ownRealm={ownRealm}
            allRealms={realms}
            continent={continent}
            ownPlayerId={tenantProfile.id}
            isOwnRealm={isOwnRealm}
            collapsed={dockCollapsed}
            onToggleCollapsed={() => setDockCollapsed((c) => !c)}
            tab={dockTab}
            onTabChange={setDockTab}
            buildKind={realmBuildKind}
            onSelectBuildKind={(k) => {
              setRealmBuildKind(k);
              if (k) {
                setSelectedBuildingId(null);
                setInspectBuildingId(null);
              }
            }}
            placementGrid={placementGrid}
            onTogglePlacementGrid={() => {
              setPlacementGrid((g) => {
                const next = g === 'grid' ? 'free' : 'grid';
                showToast(next === 'grid' ? 'Grid snap enabled (4m)' : 'Free placement enabled');
                return next;
              });
            }}
            showInteriors={showInteriors}
            onToggleShowInteriors={() => {
              setShowInteriors((v) => {
                const next = !v;
                if (!next) setInspectBuildingId(null);
                return next;
              });
            }}
            onInspectBuilding={(id) => {
              setFollowVillagerId(null);
              setInspectBuildingId(id);
              showToast('Cutaway lobby active — orbit to look inside');
            }}
            selectedBuildingId={selectedBuildingId}
            onUpgradeBuilding={(buildingId) => sendRealmWs('realm:upgrade', { buildingId })}
            onDemolishBuilding={(buildingId) => {
              sendRealmWs('realm:demolish', { buildingId });
              setSelectedBuildingId(null);
              if (inspectBuildingId === buildingId) setInspectBuildingId(null);
            }}
            onClearSelection={() => {
              setSelectedBuildingId(null);
              setInspectBuildingId(null);
            }}
            onPolicyChange={(taxRate, rations) => sendRealmWs('realm:policy', { taxRate, rations })}
            onFoodPriorityChange={(foodPriority: FoodPriority) =>
              sendRealmWs('realm:policy', { foodPriority })
            }
            onWorkerWeightsChange={(weights) => sendRealmWs('realm:workers', { weights })}
            villagerRoster={villagerRoster}
            childVoids={childVoids}
            sanctuaries={sanctuaries}
            followVillagerId={followVillagerId}
            onFollowVillager={(id) => {
              setInspectBuildingId(null);
              setFollowVillagerId(id);
              if (id) {
                const v = villagerRoster.find((x) => x.id === id);
                if (v) showToast(`Following ${v.name}${v.unitCode ? ` · Unit ${v.unitCode}` : ''}`);
              }
            }}
            daemons={daemons}
            atmosphere={atmosphere}
            clockPaused={clockPaused}
            onToggleClockPaused={() => setClockPaused((p) => !p)}
            onJumpTime={(hour) => setTimeJump({ hour, nonce: Date.now() })}
            weatherOverride={weatherOverride}
            onWeatherChange={setWeatherOverride}
            onMarketTrade={(mode, resource, amount) =>
              sendRealmWs('realm:trade', { targetOwnerId: 'market', mode, resource, amount })
            }
            onSendGift={(targetOwnerId, resource, amount) => {
              sendRealmWs('realm:trade', { targetOwnerId, resource, amount });
              showToast(`Dispatched ${amount} ${resource} caravan`);
            }}
            onBarter={(targetOwnerId, giveResource, giveAmount, wantResource) => {
              sendRealmWs('realm:barter', { targetOwnerId, giveResource, giveAmount, wantResource });
              showToast(`Barter caravan sent (${giveAmount} ${giveResource} ⇄ ${wantResource})`);
            }}
            onUnlockTech={(techId) => {
              sendRealmWs('realm:unlock_tech', { techId });
              showToast('Unlocked city tech!');
            }}
            onSendAiCommand={(text) => sendRealmWs('realm:chat', { text })}
            aiBusy={Boolean(realmAiBusy[activeRealm.ownerId])}
            onVisitRealm={(ownerId) => {
              setViewingRealmId(ownerId);
              setSelectedBuildingId(null);
              setInspectBuildingId(null);
              setFollowVillagerId(null);
              setRealmBuildKind(null);
              setCameraPreset('overview');
              setCameraTrigger((n) => n + 1);
            }}
            onRegenerateRealm={() => {
              sendRealmWs('realm:regenerate', {});
              setViewingRealmId(tenantProfile.id);
              setSelectedBuildingId(null);
              setInspectBuildingId(null);
              setFollowVillagerId(null);
              setCameraPreset('overview');
              setCameraTrigger((n) => n + 1);
              showToast('Generated a new coastal city');
            }}
            cameraPreset={cameraPreset}
            onCameraPreset={(p) => {
              setInspectBuildingId(null);
              setFollowVillagerId(null);
              setCameraPreset(p);
              setCameraTrigger((n) => n + 1);
            }}
          />
        </main>
      )}
    </div>
  );
}

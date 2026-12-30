import React, { useState } from 'react';
import { PRESET_COLORS } from '../shared/starterLevel.ts';
import { PenLine, FileText } from 'lucide-react';

interface TitleScreenProps {
  defaultName: string;
  defaultUnit: string;
  defaultVoids: number;
  defaultRoom: string;
  defaultColor: string;
  onJoin: (opts: {
    name: string;
    unitCode: string;
    householdVoids: number;
    roomId: string;
    color: string;
  }) => void;
}

const UNIT_PRESETS = ['MY-01', 'PH-02', '12B', '08A'];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  defaultName,
  defaultUnit,
  defaultVoids,
  defaultRoom,
  defaultColor,
  onJoin,
}) => {
  const [name, setName] = useState(defaultName);
  const [unitCode, setUnitCode] = useState(defaultUnit || 'MY-01');
  const [householdVoids, setHouseholdVoids] = useState<number>(
    Math.max(0, Math.min(2, defaultVoids || 0))
  );
  const [roomId, setRoomId] = useState(defaultRoom);
  const [color, setColor] = useState(defaultColor);
  const [imgFailed, setImgFailed] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim() || 'Alex';
    const cleanUnit = unitCode.trim().toUpperCase().slice(0, 8) || 'MY-01';
    const cleanRoom = roomId.trim().replace(/[^a-zA-Z0-9_-]/g, '') || 'city-1';
    onJoin({
      name: cleanName,
      unitCode: cleanUnit,
      householdVoids,
      roomId: cleanRoom,
      color,
    });
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0D1320] text-[#F1F5F9]">
      {/* City backdrop */}
      {!imgFailed && (
        <img
          src="/src/assets/images/condo_city_login_vista_1798604475373.jpg"
          alt="Modern coastal condo residences at dusk"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
      )}
      {imgFailed && (
        <div className="absolute inset-0 bg-gradient-to-br from-[#0F1B30] via-[#1F3A58] to-[#2B4257]" />
      )}
      <div className="absolute inset-0 bg-[#080D17]/72" />

      {/* Compact centered Residential Lease / Mayoral Charter Contract */}
      <div className="relative z-10 flex h-full w-full items-center justify-center p-4">
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-[420px] rounded-lg border border-stone-300/30 bg-[#F7F4EC] text-[#1C212B] shadow-2xl overflow-hidden"
        >
          {/* Contract Header */}
          <div className="border-b border-stone-300 bg-[#EFEAE0] px-5 py-3.5 flex items-center justify-between">
            <div>
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-stone-600">
                <FileText className="h-3.5 w-3.5 text-amber-700" />
                <span>Residential Charter &amp; Lease</span>
              </div>
              <h1 className="font-display text-xl font-bold tracking-tight text-stone-900 leading-tight mt-0.5">
                Forgebound Residences
              </h1>
            </div>
            <div className="text-right font-mono text-[10px] text-stone-500 leading-tight">
              <div>FORM MR-2</div>
              <div>BLOCK 00</div>
            </div>
          </div>

          <div className="px-5 py-4 space-y-3 text-xs">
            {/* Short Charter Clauses */}
            <div className="rounded border border-stone-300/80 bg-white/75 px-3 py-2 text-[11px] leading-snug text-stone-700 space-y-1">
              <p>
                <span className="font-semibold text-stone-900">1. Premises:</span> 2-story glass
                Mayor&apos;s Residence with private courtyard &amp; reflecting pool.
              </p>
              <p>
                <span className="font-semibold text-stone-900">2. District:</span> Square downtown
                condo blocks surrounded by private homes &amp; wildlife sanctuaries.
              </p>
            </div>

            {/* Tenant / Mayor + Unit */}
            <div className="grid grid-cols-12 gap-2.5">
              <div className="col-span-7 space-y-1">
                <label htmlFor="tenant-name" className="block text-[11px] font-semibold text-stone-700">
                  Mayor / Resident Name
                </label>
                <input
                  id="tenant-name"
                  type="text"
                  maxLength={20}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex"
                  className="w-full rounded border border-stone-300 bg-white px-2.5 py-1.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-500/25"
                />
              </div>
              <div className="col-span-5 space-y-1">
                <label htmlFor="unit-code" className="block text-[11px] font-semibold text-stone-700">
                  Suite No.
                </label>
                <input
                  id="unit-code"
                  type="text"
                  maxLength={8}
                  value={unitCode}
                  onChange={(e) => setUnitCode(e.target.value.toUpperCase())}
                  placeholder="MY-01"
                  className="w-full rounded border border-stone-300 bg-white px-2.5 py-1.5 text-sm font-mono uppercase text-stone-900 placeholder:text-stone-400 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-500/25"
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-[10px]">
              <span className="text-stone-500">Quick select:</span>
              {UNIT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setUnitCode(preset)}
                  className={`rounded px-1.5 py-0.5 font-mono cursor-pointer transition-colors ${
                    unitCode === preset
                      ? 'bg-stone-900 text-white font-semibold'
                      : 'bg-stone-200/80 text-stone-700 hover:bg-stone-300'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            {/* Child Voids & District Code */}
            <div className="grid grid-cols-12 gap-2.5">
              <div className="col-span-6 space-y-1">
                <span className="block text-[11px] font-semibold text-stone-700">
                  Child Voids
                </span>
                <div className="grid grid-cols-3 gap-1 text-[11px]">
                  {([0, 1, 2] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setHouseholdVoids(cnt)}
                      className={`rounded border py-1 font-medium cursor-pointer transition-colors ${
                        householdVoids === cnt
                          ? 'border-stone-900 bg-stone-900 text-white'
                          : 'border-stone-300 bg-white text-stone-700 hover:border-stone-500'
                      }`}
                    >
                      {cnt}
                    </button>
                  ))}
                </div>
              </div>
              <div className="col-span-6 space-y-1">
                <label htmlFor="district-code" className="block text-[11px] font-semibold text-stone-700">
                  District Code
                </label>
                <input
                  id="district-code"
                  type="text"
                  maxLength={32}
                  value={roomId}
                  onChange={(e) => setRoomId(e.target.value)}
                  placeholder="city-1"
                  className="w-full rounded border border-stone-300 bg-white px-2.5 py-1 text-xs font-mono text-stone-900 placeholder:text-stone-400 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-500/25"
                />
              </div>
            </div>

            {/* Residence Accent Color */}
            <div className="flex items-center justify-between pt-0.5">
              <span className="text-[11px] font-semibold text-stone-700">Residence Accent</span>
              <div className="flex items-center gap-1.5">
                {PRESET_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setColor(hex)}
                    aria-label={`Select color ${hex}`}
                    className={`h-5 w-5 rounded-full transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900 ${
                      color === hex ? 'scale-115 ring-2 ring-stone-900 ring-offset-1 ring-offset-[#F7F4EC]' : 'opacity-75 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            {/* Signature Line */}
            <div className="border-t border-dashed border-stone-300 pt-3 flex items-end justify-between gap-3">
              <div className="min-w-0 flex-1 border-b border-stone-400 pb-0.5">
                <div className="text-[9px] uppercase tracking-wider text-stone-500">Signature</div>
                <div className="font-display italic text-base text-stone-800 truncate leading-tight">
                  {name.trim() || 'Mayor'}
                </div>
              </div>
              <button
                type="submit"
                className="flex shrink-0 items-center gap-1.5 rounded bg-stone-900 px-4 py-2 text-xs font-semibold text-amber-50 transition-colors hover:bg-stone-800 active:bg-black cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                <PenLine className="h-3.5 w-3.5 text-amber-400" />
                <span>Sign &amp; Enter</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

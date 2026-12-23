import React, { useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  ArrowRight,
  ArrowLeft,
  Compass,
  Grid3x3,
  LayoutGrid,
  Truck
} from 'lucide-react';
import { VehicleType, YardSpot } from '../types';
import { calculatePricing, formatCurrency } from '../utils/pricing';
import topdownSemiImg from '../assets/images/topdown_semi_trailer_1798032960319.jpg';
import topdownTractorImg from '../assets/images/topdown_tractor_closed_1798032976899.jpg';
import topdownBoxTruckImg from '../assets/images/topdown_box_truck_1798032976905.jpg';
import topdownVanImg from '../assets/images/topdown_cargo_van_1798032962364.jpg';
import topdownCarImg from '../assets/images/topdown_sedan_car_1798032962338.jpg';

export type BayViewMode = 'block' | 'all' | 'occupied';

interface YardSector {
  label: string;
  short: string;
  start: number;
  end: number;
}

export function buildDynamicSectors(totalSpots: number): YardSector[] {
  const safeTotal = Math.max(1, totalSpots);
  if (safeTotal <= 100) {
    return [
      {
        label: `Setor A (001–${String(safeTotal).padStart(3, '0')})`,
        short: 'Setor A',
        start: 1,
        end: safeTotal
      }
    ];
  }

  const baseRanges: Array<{ short: string; start: number; end: number }> = [
    { short: 'Setor A', start: 1, end: 100 },
    { short: 'Setor B', start: 101, end: 250 },
    { short: 'Setor C', start: 251, end: 500 },
    { short: 'Setor D', start: 501, end: 750 },
    { short: 'Setor E', start: 751, end: 1000 }
  ];

  const sectors: YardSector[] = [];
  for (const r of baseRanges) {
    if (r.start > safeTotal) break;
    const clampedEnd = Math.min(r.end, safeTotal);
    sectors.push({
      label: `${r.short} (${String(r.start).padStart(3, '0')}–${String(clampedEnd).padStart(3, '0')})`,
      short: r.short,
      start: r.start,
      end: clampedEnd
    });
  }

  let cursor = 1001;
  let extraIndex = 1;
  while (cursor <= safeTotal) {
    const end = Math.min(safeTotal, cursor + 499);
    const short = `Setor F${extraIndex > 1 ? extraIndex : ''}`;
    sectors.push({
      label: `${short} (${cursor}–${end})`,
      short,
      start: cursor,
      end
    });
    cursor = end + 1;
    extraIndex += 1;
  }

  return sectors;
}

interface TruckBayVisualizerProps {
  spots: YardSpot[];
  selectedSpotNumber: number | null;
  onSelectSpot: (spot: YardSpot) => void;
  onEntrySpot: (spotNumber: number) => void;
  bayStartSpot: number;
  onChangeBayStart: (nextStart: number) => void;
  bayViewMode: BayViewMode;
  onChangeBayViewMode: (mode: BayViewMode) => void;
}

export const SLOTS_PER_BAY = 16; // 8 top stalls + 8 bottom stalls facing the central driving lane

/**
 * Photorealistic straight-down aerial vehicle photos parked inside each yard stall.
 */
const TopDownVehicle: React.FC<{
  type?: VehicleType;
  facing?: 'down' | 'up';
}> = ({ type, facing = 'down' }) => {
  const rotateClass = facing === 'up' ? 'rotate-180' : '';

  let src = topdownTractorImg;
  let alt = 'Caminhão Trator (Cavalo)';
  if (type === 'Carreta Semirreboque') {
    src = topdownSemiImg;
    alt = 'Carreta Semirreboque';
  } else if (type === 'Caminhão Truck' || type === 'Caminhão Toco/3/4') {
    src = topdownBoxTruckImg;
    alt = type;
  } else if (type === 'Van / Utilitário') {
    src = topdownVanImg;
    alt = 'Van / Utilitário';
  } else if (type === 'Veículo de Passeio') {
    src = topdownCarImg;
    alt = 'Veículo de Passeio';
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      className={`h-[78px] sm:h-[92px] w-auto object-contain mix-blend-truck select-none pointer-events-none ${rotateClass}`}
    />
  );
};

export const TruckBayVisualizer: React.FC<TruckBayVisualizerProps> = ({
  spots,
  selectedSpotNumber,
  onSelectSpot,
  onEntrySpot,
  bayStartSpot,
  onChangeBayStart,
  bayViewMode,
  onChangeBayViewMode
}) => {
  const totalSpotsCount = spots.length || 1;
  const sectors = useMemo(() => buildDynamicSectors(totalSpotsCount), [totalSpotsCount]);

  const maxStart = Math.max(1, totalSpotsCount - SLOTS_PER_BAY + 1);
  const safeStart = Math.max(1, Math.min(maxStart, bayStartSpot));
  const baySpots = spots.slice(safeStart - 1, safeStart - 1 + SLOTS_PER_BAY);
  const bayEndSpot = safeStart + baySpots.length - 1;
  const occupiedInBay = baySpots.filter(s => s.status === 'occupied').length;
  const activeSector = sectors.reduce((acc, s) => (safeStart >= s.start ? s : acc), sectors[0]);

  const occupiedAllSpots = useMemo(
    () => spots.filter(s => s.status === 'occupied' && !!s.currentVehicle),
    [spots]
  );

  const totalOccupiedCount = occupiedAllSpots.length;

  const halfCount = Math.ceil(baySpots.length / 2);
  const topRowSpots = baySpots.slice(0, Math.min(8, halfCount));
  const bottomRowSpots = baySpots.slice(Math.min(8, halfCount));

  const handlePrev = () => {
    onChangeBayStart(Math.max(1, safeStart - SLOTS_PER_BAY));
  };

  const handleNext = () => {
    onChangeBayStart(Math.min(maxStart, safeStart + SLOTS_PER_BAY));
  };

  const handleJumpToSectorBlock = (startSpot: number) => {
    onChangeBayStart(Math.min(maxStart, startSpot));
    onChangeBayViewMode('block');
  };

  const renderStall = (spot: YardSpot, facing: 'down' | 'up') => {
    const isOccupied = spot.status === 'occupied' && !!spot.currentVehicle;
    const isSelected = spot.spotNumber === selectedSpotNumber;
    const v = spot.currentVehicle;
    const pricing = isOccupied && v
      ? calculatePricing(v.entryTime, undefined, v.dailyRate)
      : null;

    if (isOccupied && v) {
      return (
        <button
          key={`stall-${spot.spotNumber}`}
          type="button"
          onClick={() => onSelectSpot(spot)}
          title={`Vaga #${String(spot.spotNumber).padStart(3, '0')} · ${v.plate} (${v.model})`}
          className={`group relative rounded-lg border p-1.5 sm:p-2 flex flex-col items-center justify-between transition-all duration-150 cursor-pointer min-h-[132px] sm:min-h-[148px] ${
            isSelected
              ? 'cargo-hatch-selected border-[#2589d8] ring-2 ring-[#2589d8]/25 z-10'
              : 'cargo-hatch-occupied border-[#65c18c] hover:border-[#0f7a47]'
          }`}
        >
          <div className="w-full flex items-center justify-between gap-1 leading-none">
            <span className="text-[9px] font-mono font-bold text-slate-600 tabular-nums">
              #{String(spot.spotNumber).padStart(3, '0')}
            </span>
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                isSelected ? 'bg-[#2589d8]' : 'bg-[#0f7a47]'
              }`}
            />
          </div>

          <div className="my-0.5 flex items-center justify-center group-hover:scale-[1.04] transition-transform">
            <TopDownVehicle type={v.vehicleType} facing={facing} />
          </div>

          <div className="w-full text-center leading-tight">
            <p className="text-[9px] sm:text-[10px] font-mono font-bold text-slate-900 truncate tracking-tight">
              {v.plate}
            </p>
            {pricing && (
              <p className="text-[8px] sm:text-[9px] font-mono text-[#0f7a47] font-semibold tabular-nums truncate">
                {formatCurrency(pricing.totalAccrued)}
              </p>
            )}
          </div>
        </button>
      );
    }

    return (
      <button
        key={`stall-${spot.spotNumber}`}
        type="button"
        onClick={() => {
          onSelectSpot(spot);
          onEntrySpot(spot.spotNumber);
        }}
        title={`Vaga #${String(spot.spotNumber).padStart(3, '0')} livre — clique para dar entrada`}
        className={`group relative rounded-lg border border-dashed p-1.5 sm:p-2 flex flex-col items-center justify-between transition-all duration-150 cursor-pointer min-h-[132px] sm:min-h-[148px] ${
          isSelected
            ? 'bg-white border-slate-900 ring-1 ring-slate-900/15 z-10'
            : 'bg-white/90 border-slate-300 hover:border-[#0f7a47] hover:bg-[#eaf6f0]/35'
        }`}
      >
        <div className="w-full flex items-center justify-between leading-none">
          <span className="text-[9px] font-mono font-medium text-slate-400 tabular-nums">
            #{String(spot.spotNumber).padStart(3, '0')}
          </span>
        </div>

        <span
          className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center transition-colors ${
            isSelected
              ? 'bg-slate-900 text-white'
              : 'bg-slate-100 text-slate-600 group-hover:bg-[#0f7a47] group-hover:text-white'
          }`}
        >
          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
        </span>

        <span className="text-[9px] font-medium text-slate-400 group-hover:text-[#0f7a47] transition-colors">
          Livre
        </span>
      </button>
    );
  };

  return (
    <section className="bg-white rounded-2xl border border-[#e6e8ec] overflow-hidden">
      {/* Compact Header Strip */}
      <div className="px-4 sm:px-5 py-3 border-b border-[#e6e8ec] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-wrap">
          <h2 className="text-sm font-bold text-slate-900 whitespace-nowrap">
            Planta do Pátio (Terreno)
          </h2>
          <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
            {bayViewMode === 'all'
              ? `Todas as ${totalSpotsCount.toLocaleString('pt-BR')} vagas · ${totalOccupiedCount} ocupadas`
              : bayViewMode === 'occupied'
              ? `${totalOccupiedCount} ${totalOccupiedCount === 1 ? 'veículo estacionado' : 'veículos estacionados'} no pátio`
              : `Vagas #${String(safeStart).padStart(3, '0')}–#${String(bayEndSpot).padStart(3, '0')} · ${occupiedInBay}/${baySpots.length} ocupadas`}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* View Mode Segmented Switcher */}
          <div className="inline-flex bg-[#f4f5f7] p-0.5 rounded-lg border border-[#e6e8ec]">
            <button
              type="button"
              onClick={() => onChangeBayViewMode('block')}
              title="Visualizar bloco detalhado com até 16 vagas e via de manobra"
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                bayViewMode === 'block'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Bloco ({baySpots.length})</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeBayViewMode('occupied')}
              title="Visualizar todos os veículos estacionados no pátio"
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                bayViewMode === 'occupied'
                  ? 'bg-white text-[#0f7a47] shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Truck className="w-3.5 h-3.5" />
              <span>Ocupadas ({totalOccupiedCount})</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeBayViewMode('all')}
              title={`Visualizar todo o terreno do pátio com as ${totalSpotsCount.toLocaleString('pt-BR')} vagas`}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                bayViewMode === 'all'
                  ? 'bg-white text-[#0f7a47] shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Grid3x3 className="w-3.5 h-3.5" />
              <span>Todo o Pátio</span>
            </button>
          </div>

          {bayViewMode === 'block' && totalSpotsCount > SLOTS_PER_BAY && (
            <>
              {sectors.length > 1 && (
                <select
                  aria-label="Selecionar setor do pátio"
                  value={activeSector.start}
                  onChange={e => onChangeBayStart(Number(e.target.value))}
                  className="px-2.5 py-1.5 bg-[#f4f5f7] border border-[#e6e8ec] rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0f7a47]/20 cursor-pointer"
                >
                  {sectors.map(sec => (
                    <option key={sec.start} value={sec.start}>
                      {sec.label}
                    </option>
                  ))}
                </select>
              )}

              <div className="inline-flex items-center border border-[#e6e8ec] rounded-lg overflow-hidden bg-white">
                <button
                  type="button"
                  onClick={handlePrev}
                  disabled={safeStart <= 1}
                  aria-label="Bloco anterior"
                  className="p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2 text-[11px] font-mono font-semibold text-slate-600 tabular-nums border-x border-[#e6e8ec]">
                  {String(safeStart).padStart(3, '0')}–{String(bayEndSpot).padStart(3, '0')}
                </span>
                <button
                  type="button"
                  onClick={handleNext}
                  disabled={bayEndSpot >= totalSpotsCount}
                  aria-label="Próximo bloco"
                  className="p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* MODE 1: Detailed Block Blueprint */}
      {bayViewMode === 'block' && (
        <div className="p-3 sm:p-5 bg-white">
          <div className="relative rounded-xl border-2 border-slate-300 bg-[#f6f7f9] p-2.5 sm:p-4 overflow-x-auto">
            <div className="hidden sm:flex items-center gap-1.5 absolute top-2 right-3 text-[10px] font-mono font-semibold text-slate-400 pointer-events-none select-none">
              <span>{activeSector.short}</span>
              <span aria-hidden="true">·</span>
              <Compass className="w-3.5 h-3.5 text-slate-400" />
              <span>N</span>
            </div>

            <div className="min-w-[680px] flex items-stretch gap-2.5 sm:gap-3.5">
              {/* Left Entrance Gatehouse / Portão Principal */}
              <div className="w-[54px] sm:w-[66px] shrink-0 flex flex-col justify-between items-center py-2">
                <div className="w-9 h-9 rounded-full bg-[#dff2e7] border border-[#9fd4b5] flex items-center justify-center" title="Área verde do terreno">
                  <div className="w-5 h-5 rounded-full bg-[#b5e4c9]" />
                </div>

                <div className="w-full rounded-lg bg-white border border-slate-300 p-1.5 text-center shadow-xs">
                  <div className="h-1 w-full rounded-full bg-[#0f7a47] mb-1.5" />
                  <p className="text-[8px] font-bold text-slate-800 uppercase tracking-wider leading-tight">
                    Portão
                  </p>
                  <p className="text-[7px] text-slate-400 leading-tight mt-0.5">
                    Guarita
                  </p>
                  <div className="h-1 w-full rounded-full bg-amber-400 mt-1.5" />
                </div>

                <div className="w-9 h-9 rounded-full bg-[#dff2e7] border border-[#9fd4b5] flex items-center justify-center" title="Área verde do terreno">
                  <div className="w-5 h-5 rounded-full bg-[#b5e4c9]" />
                </div>
              </div>

              {/* Main Lot Grid Area */}
              <div className="flex-1 flex flex-col gap-2.5 sm:gap-3">
                <div className="grid grid-cols-8 gap-1.5 sm:gap-2">
                  {topRowSpots.map(spot => renderStall(spot, 'down'))}
                </div>

                {/* Central Driving Aisle / Via de Manobra */}
                <div className="relative h-10 sm:h-11 rounded-lg bg-[#e8ecf1] border border-slate-200/90 flex items-center justify-between px-3 sm:px-5 select-none">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500">
                    <ArrowRight className="w-3.5 h-3.5 text-[#0f7a47]" />
                    <span className="uppercase tracking-wider text-[9px]">Entrada</span>
                  </div>

                  <div className="flex-1 mx-4 flex items-center gap-2">
                    <span className="flex-1 h-[2px] route-dashed" />
                    <span className="text-[9px] font-mono font-semibold text-slate-500 uppercase tracking-widest whitespace-nowrap px-2 bg-[#e8ecf1]">
                      Via de Manobra
                    </span>
                    <span className="flex-1 h-[2px] route-dashed" />
                  </div>

                  <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500">
                    <span className="uppercase tracking-wider text-[9px]">Saída</span>
                    <ArrowLeft className="w-3.5 h-3.5 text-slate-500" />
                  </div>
                </div>

                {bottomRowSpots.length > 0 && (
                  <div className="grid grid-cols-8 gap-1.5 sm:gap-2">
                    {bottomRowSpots.map(spot => renderStall(spot, 'up'))}
                  </div>
                )}
              </div>

              {/* Right Fence / Landscape Edge */}
              <div className="w-5 shrink-0 hidden sm:flex flex-col items-center justify-around py-3">
                <div className="w-4 h-4 rounded-full bg-[#dff2e7] border border-[#9fd4b5]" />
                <div className="w-px flex-1 my-2 bg-slate-300" />
                <div className="w-4 h-4 rounded-full bg-[#dff2e7] border border-[#9fd4b5]" />
              </div>
            </div>
          </div>

          <div className="mt-2.5 px-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-[3px] border border-[#65c18c] cargo-hatch-occupied inline-block" />
                Vaga ocupada
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-[3px] border border-[#2589d8] cargo-hatch-selected inline-block" />
                Selecionada
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-[3px] border border-dashed border-slate-300 bg-white inline-block" />
                Vaga livre (clique para dar entrada)
              </span>
            </div>
            <span className="text-slate-400 hidden sm:inline">
              Clique em um veículo estacionado para ver os detalhes à esquerda
            </span>
          </div>
        </div>
      )}

      {/* MODE 2: All Occupied Vehicles Across the Entire Yard */}
      {bayViewMode === 'occupied' && (
        <div className="p-3 sm:p-5 bg-white">
          <div className="rounded-xl border-2 border-slate-300 bg-[#f6f7f9] p-3 sm:p-4">
            <div className="flex items-center justify-between mb-3 px-1">
              <div className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0f7a47]" />
                <span>Todos os veículos estacionados no terreno</span>
              </div>
              <div className="hidden sm:flex items-center gap-1.5 text-[10px] font-mono font-semibold text-slate-400">
                <Compass className="w-3.5 h-3.5" />
                <span>N</span>
              </div>
            </div>

            {occupiedAllSpots.length === 0 ? (
              <div className="py-12 text-center bg-white rounded-xl border border-dashed border-slate-300">
                <p className="text-sm font-semibold text-slate-700">Nenhum veículo estacionado no momento</p>
                <p className="text-xs text-slate-400 mt-1">Clique em &ldquo;Dar Entrada&rdquo; ou mude para &ldquo;Todo o Pátio&rdquo;.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8 gap-2">
                {occupiedAllSpots.map(spot => renderStall(spot, 'down'))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODE 3: Complete Yard Terrain Overview (All Spots Grouped by Dynamic Sectors) */}
      {bayViewMode === 'all' && (
        <div className="p-3 sm:p-5 bg-white">
          <div className="relative rounded-xl border-2 border-slate-300 bg-[#f6f7f9] p-3 sm:p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <div className="px-2.5 py-1 rounded-md bg-white border border-slate-300 flex items-center gap-1.5 shadow-xs">
                  <span className="w-2 h-2 rounded-full bg-[#0f7a47]" />
                  <span className="text-[10px] font-bold text-slate-800 uppercase tracking-wider">
                    Portão / Guarita
                  </span>
                </div>
                <span className="text-xs font-medium text-slate-500">
                  Mapa completo do terreno — <strong className="text-slate-800">{totalOccupiedCount}</strong> ocupadas de{' '}
                  <strong className="text-slate-800">{totalSpotsCount.toLocaleString('pt-BR')}</strong> vagas
                </span>
              </div>

              <div className="flex items-center gap-1.5 text-[10px] font-mono font-semibold text-slate-400">
                <Compass className="w-3.5 h-3.5" />
                <span>Planta Geral · N</span>
              </div>
            </div>

            <div className="space-y-3.5">
              {sectors.map(sector => {
                const sectorSpots = spots.slice(sector.start - 1, sector.end);
                const sectorOccupied = sectorSpots.filter(s => s.status === 'occupied' && !!s.currentVehicle).length;

                return (
                  <div
                    key={sector.short}
                    className="rounded-lg bg-white border border-slate-200 p-2.5 sm:p-3"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-bold text-slate-900">{sector.label}</span>
                        <span
                          className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded tabular-nums ${
                            sectorOccupied > 0
                              ? 'bg-[#eaf6f0] text-[#0f7a47]'
                              : 'bg-slate-100 text-slate-400'
                          }`}
                        >
                          {sectorOccupied}/{sectorSpots.length} ocupadas
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleJumpToSectorBlock(sector.start)}
                        className="text-[11px] font-semibold text-[#0f7a47] hover:underline cursor-pointer whitespace-nowrap"
                      >
                        Ampliar bloco
                      </button>
                    </div>

                    <div className="grid grid-cols-10 sm:grid-cols-[repeat(20,minmax(0,1fr))] xl:grid-cols-[repeat(25,minmax(0,1fr))] gap-1">
                      {sectorSpots.map(spot => {
                        const isOccupied = spot.status === 'occupied' && !!spot.currentVehicle;
                        const isSelected = spot.spotNumber === selectedSpotNumber;
                        const v = spot.currentVehicle;

                        return (
                          <button
                            key={`map-${spot.spotNumber}`}
                            type="button"
                            onClick={() => {
                              if (isOccupied) {
                                onSelectSpot(spot);
                              } else {
                                onSelectSpot(spot);
                                onEntrySpot(spot.spotNumber);
                              }
                            }}
                            title={
                              isOccupied && v
                                ? `Vaga #${String(spot.spotNumber).padStart(3, '0')} · ${v.plate} (${v.model})`
                                : `Vaga #${String(spot.spotNumber).padStart(3, '0')} livre — clique para dar entrada`
                            }
                            className={`h-6 sm:h-7 rounded-[4px] border text-[8px] font-mono font-bold tabular-nums flex items-center justify-center transition-all cursor-pointer leading-none ${
                              isSelected
                                ? 'bg-[#2589d8] border-[#1b6fb3] text-white ring-2 ring-[#2589d8]/30 z-10'
                                : isOccupied
                                ? 'bg-[#0f7a47] border-[#0c653a] text-white hover:bg-[#0c653a]'
                                : 'bg-[#f8f9fb] border-slate-200 text-slate-400 hover:border-[#0f7a47] hover:text-[#0f7a47] hover:bg-[#eaf6f0]'
                            }`}
                          >
                            {spot.spotNumber}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <div className="flex items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-[3px] bg-[#0f7a47] border border-[#0c653a] inline-block" />
                  Vaga ocupada
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-[3px] bg-[#2589d8] border border-[#1b6fb3] inline-block" />
                  Selecionada
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-[3px] bg-[#f8f9fb] border border-slate-200 inline-block" />
                  Vaga livre (clique para dar entrada)
                </span>
              </div>
              <span className="text-slate-400 hidden sm:inline">
                Passe o mouse ou clique em qualquer vaga para inspecionar ou registrar entrada
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

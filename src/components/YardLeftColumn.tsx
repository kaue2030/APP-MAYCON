import React, { useMemo, useState, useEffect } from 'react';
import {
  ArrowRight,
  Clock,
  Edit3,
  ArrowRightLeft,
  Plus,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { VehicleRecord, YardSpot } from '../types';
import {
  calculatePricing,
  calculateYardTotals,
  formatCurrency,
  getBrazilDateKey,
  YARD_TIME_ZONE
} from '../utils/pricing';
import { formatDateTime } from '../utils/pdfGenerator';
import { VehicleIllustration } from './VehicleIllustration';
import driverAvatarImg from '../assets/images/driver_profile_avatar_1798032187817.jpg';

interface YardLeftColumnProps {
  spots: YardSpot[];
  history: VehicleRecord[];
  selectedSpot: YardSpot | null;
  onEditSpot: (spot: YardSpot) => void;
  onExitSpot: (spot: YardSpot) => void;
  onEntrySpot: (spotNumber?: number) => void;
  onFocusSpot: (spot: YardSpot) => void;
}

function shortTime(iso?: string): string {
  if (!iso) return '--:--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString('pt-BR', {
    timeZone: YARD_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit'
  });
}

function routeCode(label?: string, fallback = 'PAT'): string {
  if (!label || !label.trim()) return fallback;
  const cleaned = label.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return cleaned.slice(0, 3) || fallback;
}

export const YardLeftColumn: React.FC<YardLeftColumnProps> = ({
  spots,
  history,
  selectedSpot,
  onEditSpot,
  onExitSpot,
  onEntrySpot,
  onFocusSpot
}) => {
  const [referenceIso, setReferenceIso] = useState<string>(() => new Date().toISOString());
  const [showBillingMiniList, setShowBillingMiniList] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setReferenceIso(new Date().toISOString());
    }, 60_000);
    return () => clearInterval(timer);
  }, []);

  const totalSpots = spots.length || 1000;
  const occupiedSpots = useMemo(
    () => spots.filter(s => s.status === 'occupied' && !!s.currentVehicle),
    [spots]
  );
  const occupiedCount = occupiedSpots.length;
  const rawPct = totalSpots > 0 ? (occupiedCount / totalSpots) * 100 : 0;
  const displayPct = occupiedCount === 0 ? '0' : rawPct < 1 ? rawPct.toFixed(1) : Math.round(rawPct).toString();
  // Keep ring subtly visible even at small yard percentages (minimum 2.5% arc when occupied > 0)
  const ringPct = occupiedCount === 0 ? 0 : Math.max(2.5, Math.min(100, rawPct));
  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - ringPct / 100);

  const billing = useMemo(
    () => calculateYardTotals(spots, referenceIso),
    [spots, referenceIso]
  );

  // Active vehicle for the top inspector card
  const activeSpot = selectedSpot?.status === 'occupied' && selectedSpot.currentVehicle
    ? selectedSpot
    : occupiedSpots[0] || null;
  const activeVehicle = activeSpot?.currentVehicle || null;
  const activePricing = activeVehicle
    ? calculatePricing(activeVehicle.entryTime, referenceIso, activeVehicle.dailyRate)
    : null;

  // Build real recent activity feed from current entries and exited history
  const activityItems = useMemo(() => {
    const items: Array<{
      id: string;
      timeIso: string;
      text: string;
      spot?: YardSpot;
    }> = [];

    occupiedSpots.forEach(spot => {
      const v = spot.currentVehicle!;
      items.push({
        id: `in-${v.id}`,
        timeIso: v.entryTime,
        text: `${v.plate} entrou na Vaga #${String(spot.spotNumber).padStart(3, '0')}`,
        spot
      });
    });

    history.forEach(rec => {
      items.push({
        id: `out-${rec.id}`,
        timeIso: rec.exitTime || rec.entryTime,
        text: `${rec.plate} saiu da Vaga #${String(rec.spotNumber).padStart(3, '0')}`
      });
    });

    return items
      .sort((a, b) => new Date(b.timeIso).getTime() - new Date(a.timeIso).getTime())
      .slice(0, 5);
  }, [occupiedSpots, history]);

  // Today movement counts in Betim, MG - Brasil timezone (UTC-3)
  const localTodayKey = getBrazilDateKey(referenceIso);
  const isToday = (iso?: string) => {
    if (!iso) return false;
    return getBrazilDateKey(iso) === localTodayKey;
  };
  const todayEntries = occupiedSpots.filter(s => isToday(s.currentVehicle?.entryTime)).length +
                       history.filter(h => isToday(h.entryTime)).length;
  const todayExits = history.filter(h => isToday(h.exitTime)).length;

  return (
    <div className="flex flex-col gap-4 w-full lg:w-[320px] xl:w-[344px] shrink-0">
      {/* CARD 1: Truck / Vehicle Information */}
      <section className="bg-white rounded-2xl border border-[#e6e8ec] p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-bold text-slate-900">Informações do Veículo</h2>
          {activeSpot && (
            <span className="text-[11px] font-mono font-semibold text-slate-500 tabular-nums">
              #{String(activeSpot.spotNumber).padStart(3, '0')}
            </span>
          )}
        </div>

        {activeSpot && activeVehicle ? (
          <div className="space-y-4">
            {/* Driver row */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={driverAvatarImg}
                  alt={activeVehicle.driverName || 'Motorista'}
                  className="w-10 h-10 rounded-full object-cover border border-[#e6e8ec] shrink-0"
                  referrerPolicy="no-referrer"
                />
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-400 leading-none mb-1">Motorista</p>
                  <p className="text-sm font-bold text-slate-900 truncate">
                    {activeVehicle.driverName || 'Motorista não informado'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onEditSpot(activeSpot)}
                title="Editar veículo"
                className="w-8 h-8 rounded-full border border-[#e6e8ec] flex items-center justify-center text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer shrink-0"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Realistic Vehicle Studio Showcase */}
            <div className="bg-[#f8f9fb] rounded-xl border border-[#eef0f3] px-3 pt-2.5 pb-2 space-y-1.5">
              <div className="w-full h-24 flex items-center justify-center overflow-hidden">
                <VehicleIllustration
                  type={activeVehicle.vehicleType}
                  className="w-full h-full max-w-[240px]"
                />
              </div>
              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#eceef2]">
                <p className="text-xs font-bold text-slate-900 truncate">{activeVehicle.model}</p>
                <p className="text-[10px] text-slate-500 truncate shrink-0">
                  {activeVehicle.vehicleType || 'Veículo de carga'}
                </p>
              </div>
            </div>

            {/* 3-Column Metadata */}
            <div className="grid grid-cols-3 gap-2 pt-0.5">
              <div>
                <p className="text-[11px] text-slate-400">Placa</p>
                <p className="text-xs font-bold font-mono text-slate-900 mt-0.5 truncate">
                  {activeVehicle.plate}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Vaga</p>
                <p className="text-xs font-bold font-mono text-slate-900 mt-0.5 tabular-nums">
                  Vaga #{String(activeSpot.spotNumber).padStart(3, '0')}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Entrada</p>
                <p className="text-xs font-bold font-mono text-slate-900 mt-0.5 tabular-nums">
                  {shortTime(activeVehicle.entryTime)}
                </p>
              </div>
            </div>

            {/* Route graphic (Origin -> Destination) matching Horizon reference */}
            <div className="flex items-center gap-2.5 py-1">
              <div className="min-w-0 w-[86px]">
                <p className="text-xs font-extrabold text-slate-900 tracking-tight">
                  {routeCode(activeVehicle.companyName, 'ABM')}
                </p>
                <p className="text-[10px] text-slate-400 truncate">
                  {activeVehicle.companyName || 'Pátio A.B.M'}
                </p>
              </div>

              <div className="flex-1 flex items-center gap-1 min-w-[48px]">
                <span className="flex-1 h-[1.5px] route-dashed" />
                <span className="w-5 h-5 rounded-full bg-slate-900 text-white flex items-center justify-center shrink-0">
                  <ArrowRight className="w-3 h-3 stroke-[2.5]" />
                </span>
                <span className="flex-1 h-[1.5px] route-dashed" />
              </div>

              <div className="min-w-0 w-[86px] text-right">
                <p className="text-xs font-extrabold text-slate-900 tracking-tight">
                  {routeCode(activeVehicle.destination, 'DST')}
                </p>
                <p className="text-[10px] text-slate-400 truncate">
                  {activeVehicle.destination || 'No pátio'}
                </p>
              </div>
            </div>

            {activePricing && (
              <div className="flex items-center justify-between text-xs pt-2 border-t border-[#f0f1f4]">
                <span className="text-slate-500">
                  Acumulado ({activePricing.billedDays} {activePricing.billedDays === 1 ? 'diária' : 'diárias'})
                </span>
                <span className="font-mono font-bold text-[#0f7a47] tabular-nums">
                  {formatCurrency(activePricing.totalAccrued)}
                </span>
              </div>
            )}

            {/* Two side-by-side outline buttons matching reference */}
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onEditSpot(activeSpot)}
                className="px-3 py-2 rounded-xl border border-[#e6e8ec] bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors cursor-pointer"
              >
                Editar Dados
              </button>
              <button
                type="button"
                onClick={() => onExitSpot(activeSpot)}
                className="px-3 py-2 rounded-xl border border-[#e6e8ec] bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-slate-800 text-xs font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                <span>Dar Saída</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="py-6 text-center space-y-3">
            <VehicleIllustration type="Carreta Semirreboque" className="w-28 h-12 mx-auto opacity-80" />
            <div>
              <p className="text-xs font-bold text-slate-800">Nenhum veículo selecionado</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Registre uma nova entrada para acompanhar os dados do veículo aqui.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onEntrySpot()}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0f7a47] hover:bg-[#0c653a] text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Dar Primeira Entrada</span>
            </button>
          </div>
        )}
      </section>

      {/* CARD 2: Capacity & Load Circular Ring */}
      <section className="bg-white rounded-2xl border border-[#e6e8ec] p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-bold text-slate-900">Capacidade e Diárias</h2>
          <span className="text-[11px] text-slate-400 tabular-nums">
            +{todayEntries} / -{todayExits} hoje
          </span>
        </div>

        <div className="flex items-center gap-5">
          {/* Circular Ring Gauge */}
          <div className="relative w-[104px] h-[104px] shrink-0">
            <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
              <circle
                cx="50"
                cy="50"
                r={ringRadius}
                fill="none"
                stroke="#edf0f4"
                strokeWidth="7"
              />
              <circle
                cx="50"
                cy="50"
                r={ringRadius}
                fill="none"
                stroke="#2589d8"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringDashOffset}
                className="transition-all duration-300"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-lg font-extrabold text-slate-900 tabular-nums leading-none">
                {displayPct}%
              </span>
              <span className="text-[10px] text-slate-400 mt-1">Ocupação</span>
            </div>
          </div>

          {/* Right side metrics */}
          <div className="space-y-3 min-w-0">
            <div>
              <p className="text-[11px] text-slate-400">Veículos ativos</p>
              <p className="text-base font-extrabold text-slate-900 tabular-nums leading-tight">
                {occupiedCount}{' '}
                <span className="text-xs font-medium text-slate-400">vagas</span>
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Capacidade total</p>
              <p className="text-base font-extrabold text-slate-900 tabular-nums leading-tight">
                {totalSpots.toLocaleString('pt-BR')}{' '}
                <span className="text-xs font-medium text-slate-400">vagas</span>
              </p>
            </div>
          </div>
        </div>

        {/* Financial summary strip */}
        <div className="mt-4 pt-3.5 border-t border-[#f0f1f4] space-y-2.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-[11px] text-slate-400">A cobrar agora</p>
              <p className="text-sm font-extrabold text-[#0f7a47] font-mono tabular-nums mt-0.5">
                {formatCurrency(billing.totalAccrued)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Projeção 30d</p>
              <p className="text-sm font-bold text-slate-800 font-mono tabular-nums mt-0.5">
                {formatCurrency(billing.totalMonthly)}
              </p>
            </div>
          </div>

          {billing.vehicleCount > 0 && (
            <button
              type="button"
              onClick={() => setShowBillingMiniList(prev => !prev)}
              className="w-full py-1.5 px-2.5 rounded-lg bg-[#f4f5f7] hover:bg-[#ebedf0] text-slate-700 text-[11px] font-semibold flex items-center justify-between transition-colors cursor-pointer"
            >
              <span>
                Detalhar {billing.vehicleCount} {billing.vehicleCount === 1 ? 'veículo' : 'veículos'} ({formatCurrency(billing.totalDaily)}/dia)
              </span>
              {showBillingMiniList ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}

          {showBillingMiniList && billing.items.length > 0 && (
            <div className="max-h-44 overflow-y-auto divide-y divide-[#f0f1f4] border-t border-[#f0f1f4] pt-1">
              {billing.items.map(({ spot, vehicle, pricing }) => (
                <button
                  key={`mini-bill-${spot.spotNumber}`}
                  type="button"
                  onClick={() => onFocusSpot(spot)}
                  className="w-full py-1.5 flex items-center justify-between text-left hover:bg-slate-50 px-1 rounded transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-mono font-bold text-slate-900 truncate">
                      #{String(spot.spotNumber).padStart(3, '0')} · {vehicle.plate}
                    </p>
                    <p className="text-[10px] text-slate-400 tabular-nums">
                      {pricing.billedDays}d · {pricing.durationText}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono font-bold text-[#0f7a47] tabular-nums shrink-0">
                    {formatCurrency(pricing.totalAccrued)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* CARD 3: Activity Log Timeline */}
      <section className="bg-white rounded-2xl border border-[#e6e8ec] p-5">
        <h2 className="text-sm font-bold text-slate-900 mb-4">Atividade Recente</h2>

        {activityItems.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">
            Nenhuma movimentação registrada ainda.
          </p>
        ) : (
          <div className="relative space-y-4">
            <span
              className="absolute left-[13px] top-3 bottom-3 w-px bg-[#e6e8ec]"
              aria-hidden="true"
            />
            {activityItems.map(item => (
              <div
                key={item.id}
                onClick={() => item.spot && onFocusSpot(item.spot)}
                className={`relative flex items-start gap-3 ${item.spot ? 'cursor-pointer group' : ''}`}
              >
                <span className="relative z-10 w-7 h-7 rounded-full bg-[#f4f5f7] border border-[#e6e8ec] flex items-center justify-center text-slate-500 shrink-0 group-hover:border-[#0f7a47]/40 group-hover:text-[#0f7a47] transition-colors">
                  <Clock className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0 pt-0.5">
                  <p className="text-[10px] text-slate-400 font-mono tabular-nums">
                    {formatDateTime(item.timeIso)}
                  </p>
                  <p className="text-xs text-slate-700 leading-snug mt-0.5 group-hover:text-slate-900">
                    {item.text}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

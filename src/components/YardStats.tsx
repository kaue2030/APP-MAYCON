import React, { useState, useEffect, useMemo } from 'react';
import { YardSpot, VehicleRecord } from '../types';
import { calculateYardTotals, formatCurrency } from '../utils/pricing';
import { formatDateTime } from '../utils/pdfGenerator';
import {
  Truck,
  Clock,
  Percent,
  ShieldAlert,
  Calculator,
  ChevronDown,
  ChevronUp,
  Download,
  DollarSign,
  Edit3,
  ArrowRightLeft
} from 'lucide-react';

interface YardStatsProps {
  spots: YardSpot[];
  history: VehicleRecord[];
  onSelectSpotDetails?: (spot: YardSpot) => void;
  onSelectSpotExit?: (spot: YardSpot) => void;
  onOpenPDFModal?: () => void;
}

export const YardStats: React.FC<YardStatsProps> = ({
  spots,
  history,
  onSelectSpotDetails,
  onSelectSpotExit,
  onOpenPDFModal
}) => {
  const [referenceIso, setReferenceIso] = useState<string>(() => new Date().toISOString());
  const [isBreakdownOpen, setIsBreakdownOpen] = useState(false);

  // Recalculate automatically every minute as vehicles remain in the yard
  useEffect(() => {
    const timer = setInterval(() => {
      setReferenceIso(new Date().toISOString());
    }, 60_000);
    return () => clearInterval(timer);
  }, []);

  const total = spots.length || 1000;
  const occupied = spots.filter(s => s.status === 'occupied').length;
  const occupancyRate = total > 0 ? ((occupied / total) * 100).toFixed(0) : '0';

  // Today entries & exits (using local date)
  const nowDate = new Date(referenceIso);
  const localTodayKey = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}-${String(nowDate.getDate()).padStart(2, '0')}`;
  const isToday = (iso?: string) => {
    if (!iso) return false;
    const d = new Date(iso);
    if (isNaN(d.getTime())) return false;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return key === localTodayKey;
  };
  const todayEntries = spots.filter(s => isToday(s.currentVehicle?.entryTime)).length +
                       history.filter(h => isToday(h.entryTime)).length;
  const todayExits = history.filter(h => isToday(h.exitTime)).length;

  // Automatic calculation of all daily rates to be charged for every car currently in the yard
  const billing = useMemo(
    () => calculateYardTotals(spots, referenceIso),
    [spots, referenceIso]
  );

  return (
    <div className="space-y-4 mb-6">
      {/* Main Operational KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        
        {/* Vagas Ocupadas */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-rose-700">Ocupadas</span>
            <div className="w-7 h-7 rounded-lg bg-rose-50 flex items-center justify-center text-rose-600">
              <Truck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-1">
            <span className="text-2xl font-black text-rose-600">{occupied}</span>
            <span className="text-xs text-slate-500 ml-1">veículos</span>
          </div>
          <p className="text-[11px] text-rose-600/80 font-medium mt-1">
            No pátio atualmente
          </p>
        </div>

        {/* Taxa de Ocupação */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-amber-700">Ocupação</span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 flex items-center justify-center text-amber-600">
              <Percent className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-1">
            <span className="text-2xl font-black text-slate-900">{occupancyRate}%</span>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2 overflow-hidden">
            <div 
              className="bg-amber-500 h-1.5 rounded-full transition-all duration-300"
              style={{ width: `${occupancyRate}%` }}
            />
          </div>
        </div>

        {/* Entradas Hoje */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-700">Entradas Hoje</span>
            <div className="w-7 h-7 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-1">
            <span className="text-2xl font-black text-blue-600">{todayEntries}</span>
            <span className="text-xs text-slate-500 ml-1">registros</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">Movimento do dia</p>
        </div>

        {/* Saídas Hoje */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-purple-700">Saídas Hoje</span>
            <div className="w-7 h-7 rounded-lg bg-purple-50 flex items-center justify-center text-purple-600">
              <ShieldAlert className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-1">
            <span className="text-2xl font-black text-purple-600">{todayExits}</span>
            <span className="text-xs text-slate-500 ml-1">liberados</span>
          </div>
          <p className="text-[11px] text-purple-600 font-medium mt-1">Vagas liberadas</p>
        </div>

      </div>

      {/* Automatic Billing Summary for All Vehicles in the Yard */}
      <div className="bg-white rounded-2xl border border-emerald-200 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 bg-gradient-to-r from-emerald-950 via-slate-900 to-slate-900 text-white flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0 shadow-sm">
              <Calculator className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black tracking-tight text-white">
                Cálculo Automático das Diárias no Pátio
              </h2>
              <p className="text-xs text-emerald-200/90 mt-0.5">
                {billing.vehicleCount === 0
                  ? 'Nenhum veículo estacionado no pátio no momento'
                  : `${billing.vehicleCount} ${billing.vehicleCount === 1 ? 'veículo' : 'veículos'} no pátio • ${billing.totalBilledDays} ${billing.totalBilledDays === 1 ? 'diária acumulada' : 'diárias acumuladas'}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {billing.vehicleCount > 0 && (
              <button
                type="button"
                onClick={() => setIsBreakdownOpen(prev => !prev)}
                className="px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white font-bold text-xs rounded-xl border border-white/15 transition-colors cursor-pointer flex items-center gap-1.5"
              >
                {isBreakdownOpen ? (
                  <>
                    <ChevronUp className="w-4 h-4" />
                    <span>Ocultar Detalhes</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-4 h-4" />
                    <span>Ver Detalhamento ({billing.vehicleCount})</span>
                  </>
                )}
              </button>
            )}

            {onOpenPDFModal && (
              <button
                type="button"
                onClick={onOpenPDFModal}
                className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs rounded-xl shadow-sm transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <Download className="w-4 h-4 stroke-[2.5]" />
                <span>Exportar PDF</span>
              </button>
            )}
          </div>
        </div>

        {/* Totals Grid */}
        <div className="p-4 grid grid-cols-2 lg:grid-cols-4 gap-3 bg-emerald-50/40">
          {/* Total a Cobrar Agora */}
          <div className="bg-emerald-600 text-white p-3.5 rounded-xl shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">
                Total a Cobrar
              </span>
              <DollarSign className="w-4 h-4 text-emerald-100" />
            </div>
            <div className="mt-1.5">
              <span className="text-xl sm:text-2xl font-black tracking-tight">
                {formatCurrency(billing.totalAccrued)}
              </span>
            </div>
            <p className="text-[11px] text-emerald-100 font-medium mt-1">
              {billing.totalBilledDays} {billing.totalBilledDays === 1 ? 'diária' : 'diárias'} no total
            </p>
          </div>

          {/* Projeção 1 Dia */}
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 flex flex-col justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Total por Dia (1d)
            </span>
            <div className="mt-1.5">
              <span className="text-lg sm:text-xl font-black text-slate-900">
                {formatCurrency(billing.totalDaily)}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Soma das diárias ativas
            </p>
          </div>

          {/* Projeção 1 Semana */}
          <div className="bg-white p-3.5 rounded-xl border border-amber-200 flex flex-col justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
              Projeção Semana (7d)
            </span>
            <div className="mt-1.5">
              <span className="text-lg sm:text-xl font-black text-amber-900">
                {formatCurrency(billing.totalWeekly)}
              </span>
            </div>
            <p className="text-[11px] text-amber-700 mt-1">
              7 diárias por veículo
            </p>
          </div>

          {/* Projeção 1 Mês */}
          <div className="bg-white p-3.5 rounded-xl border border-emerald-200 flex flex-col justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
              Projeção Mês (30d)
            </span>
            <div className="mt-1.5">
              <span className="text-lg sm:text-xl font-black text-emerald-800">
                {formatCurrency(billing.totalMonthly)}
              </span>
            </div>
            <p className="text-[11px] text-emerald-700 mt-1">
              30 diárias por veículo
            </p>
          </div>
        </div>

        {/* Expandable Per-Vehicle Breakdown Table */}
        {isBreakdownOpen && billing.items.length > 0 && (
          <div className="border-t border-emerald-200 overflow-x-auto bg-white">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-100 text-slate-800 font-bold uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="p-3 pl-4">Vaga</th>
                  <th className="p-3">Placa</th>
                  <th className="p-3">Modelo / Empresa</th>
                  <th className="p-3">Entrada</th>
                  <th className="p-3">Permanência</th>
                  <th className="p-3 text-right">Diária</th>
                  <th className="p-3 text-center">Diárias</th>
                  <th className="p-3 text-right">Total a Cobrar</th>
                  {(onSelectSpotDetails || onSelectSpotExit) && (
                    <th className="p-3 pr-4 text-right">Ações</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {billing.items.map(({ spot, vehicle, pricing }) => (
                  <tr key={`billing-${spot.spotNumber}`} className="hover:bg-emerald-50/40 transition-colors">
                    <td className="p-3 pl-4 font-mono font-bold text-slate-900">
                      #{String(spot.spotNumber).padStart(3, '0')}
                    </td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 bg-slate-900 text-amber-400 rounded font-mono font-bold text-[11px]">
                        {vehicle.plate}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="font-bold text-slate-900">{vehicle.model}</div>
                      <div className="text-[11px] text-slate-500">{vehicle.companyName || 'Frota / Terceiro'}</div>
                    </td>
                    <td className="p-3 text-slate-600">{formatDateTime(vehicle.entryTime)}</td>
                    <td className="p-3 font-semibold text-amber-800">{pricing.durationText}</td>
                    <td className="p-3 text-right font-semibold text-slate-800">
                      {formatCurrency(pricing.dailyRate)}
                    </td>
                    <td className="p-3 text-center">
                      <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-bold text-[11px]">
                        {pricing.billedDays} {pricing.billedDays === 1 ? 'dia' : 'dias'}
                      </span>
                    </td>
                    <td className="p-3 text-right font-black text-emerald-700">
                      {formatCurrency(pricing.totalAccrued)}
                    </td>
                    {(onSelectSpotDetails || onSelectSpotExit) && (
                      <td className="p-3 pr-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {onSelectSpotDetails && (
                            <button
                              type="button"
                              onClick={() => onSelectSpotDetails(spot)}
                              title="Ver / Editar detalhes"
                              className="p-1.5 bg-slate-100 hover:bg-amber-100 text-slate-700 hover:text-amber-900 rounded-md transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {onSelectSpotExit && (
                            <button
                              type="button"
                              onClick={() => onSelectSpotExit(spot)}
                              title="Registrar saída e cobrança"
                              className="px-2 py-1 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-md text-[11px] transition-colors cursor-pointer inline-flex items-center gap-1"
                            >
                              <ArrowRightLeft className="w-3 h-3" />
                              <span>Saída</span>
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-emerald-50 border-t-2 border-emerald-200">
                <tr className="font-black text-emerald-950">
                  <td colSpan={5} className="p-3 pl-4 uppercase tracking-wider text-xs">
                    Total Geral ({billing.vehicleCount} {billing.vehicleCount === 1 ? 'veículo' : 'veículos'} no pátio)
                  </td>
                  <td className="p-3 text-right">{formatCurrency(billing.totalDaily)}/dia</td>
                  <td className="p-3 text-center">
                    {billing.totalBilledDays} {billing.totalBilledDays === 1 ? 'dia' : 'dias'}
                  </td>
                  <td className="p-3 text-right text-sm text-emerald-800">
                    {formatCurrency(billing.totalAccrued)}
                  </td>
                  {(onSelectSpotDetails || onSelectSpotExit) && <td className="p-3 pr-4" />}
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

import React, { useState, useMemo } from 'react';
import { YardSpot } from '../types';
import { formatDuration, formatDateTime } from '../utils/pdfGenerator';
import { formatCurrency, calculatePricing, calculateYardTotals } from '../utils/pricing';
import {
  Search,
  LayoutGrid,
  Grid3x3,
  List,
  Plus,
  Edit3,
  Trash2,
  ArrowRightLeft,
  AlertCircle,
  Paperclip,
  FileUp
} from 'lucide-react';
import { ConfirmModal } from './ConfirmModal';
import { VehicleIllustration } from './VehicleIllustration';
import { buildDynamicSectors } from './TruckBayVisualizer';

interface YardGridProps {
  spots: YardSpot[];
  selectedSpotNumber?: number | null;
  onFocusSpot?: (spot: YardSpot) => void;
  onSelectSpotEntry: (spotNumber: number) => void;
  onSelectSpotExit: (spot: YardSpot) => void;
  onSelectSpotDetails: (spot: YardSpot) => void;
  onDeleteActiveVehicle?: (spotNumber: number) => void;
  onOpenPDFModal?: () => void;
  onOpenImportReport?: () => void;
}

export const YardGrid: React.FC<YardGridProps> = ({
  spots,
  selectedSpotNumber = null,
  onFocusSpot,
  onSelectSpotEntry,
  onSelectSpotExit,
  onSelectSpotDetails,
  onDeleteActiveVehicle,
  onOpenImportReport
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'occupied' | 'free'>('all');
  const [rangeFilter, setRangeFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'cards' | 'matrix' | 'table'>('cards');
  const [sortBy, setSortBy] = useState<'spot' | 'occupied_first' | 'recent'>('occupied_first');
  const [currentPage, setCurrentPage] = useState(1);
  const [deletingSpot, setDeletingSpot] = useState<YardSpot | null>(null);
  const itemsPerPage = 24;

  const dynamicSectors = useMemo(() => buildDynamicSectors(spots.length), [spots.length]);
  const effectiveRangeFilter = useMemo(() => {
    if (rangeFilter === 'all') return 'all';
    const exists = dynamicSectors.some(s => `${s.start}-${s.end}` === rangeFilter);
    return exists ? rangeFilter : 'all';
  }, [rangeFilter, dynamicSectors]);

  const filteredSpots = useMemo(() => {
    const filtered = spots.filter(spot => {
      if (effectiveRangeFilter !== 'all') {
        const parts = effectiveRangeFilter.split('-');
        if (parts.length === 2) {
          const min = parseInt(parts[0], 10);
          const max = parseInt(parts[1], 10);
          if (!Number.isNaN(min) && !Number.isNaN(max)) {
            if (spot.spotNumber < min || spot.spotNumber > max) return false;
          }
        }
      }

      if (statusFilter === 'occupied' && spot.status !== 'occupied') return false;
      if (statusFilter === 'free' && spot.status !== 'free') return false;

      if (searchTerm.trim() !== '') {
        const term = searchTerm.toLowerCase();
        const numMatch =
          spot.spotNumber.toString() === term ||
          `vaga ${spot.spotNumber}`.includes(term) ||
          `vaga ${String(spot.spotNumber).padStart(3, '0')}`.includes(term) ||
          `#${String(spot.spotNumber).padStart(3, '0')}`.includes(term);

        if (spot.status === 'occupied' && spot.currentVehicle) {
          const v = spot.currentVehicle;
          return (
            numMatch ||
            v.plate.toLowerCase().includes(term) ||
            v.model.toLowerCase().includes(term) ||
            (v.companyName || '').toLowerCase().includes(term) ||
            (v.driverName || '').toLowerCase().includes(term) ||
            (v.notes || '').toLowerCase().includes(term)
          );
        }
        return numMatch;
      }

      return true;
    });

    if (viewMode === 'matrix') {
      return [...filtered].sort((a, b) => a.spotNumber - b.spotNumber);
    }

    return [...filtered].sort((a, b) => {
      if (sortBy === 'occupied_first') {
        const aOcc = a.status === 'occupied' ? 0 : 1;
        const bOcc = b.status === 'occupied' ? 0 : 1;
        if (aOcc !== bOcc) return aOcc - bOcc;
        return a.spotNumber - b.spotNumber;
      }
      if (sortBy === 'recent') {
        const aTime = a.currentVehicle ? new Date(a.currentVehicle.entryTime).getTime() : 0;
        const bTime = b.currentVehicle ? new Date(b.currentVehicle.entryTime).getTime() : 0;
        if (aTime !== bTime) return bTime - aTime;
        return a.spotNumber - b.spotNumber;
      }
      return a.spotNumber - b.spotNumber;
    });
  }, [spots, effectiveRangeFilter, statusFilter, searchTerm, sortBy, viewMode]);

  const filteredTotals = useMemo(() => calculateYardTotals(filteredSpots), [filteredSpots]);

  const totalPages = Math.ceil(filteredSpots.length / itemsPerPage);
  const paginatedSpots = viewMode === 'matrix'
    ? filteredSpots
    : filteredSpots.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  return (
    <section className="bg-white rounded-2xl border border-[#e6e8ec] overflow-hidden">
      {deletingSpot && (
        <div className="p-4 border-b border-[#e6e8ec] bg-[#fafbfc]">
          <ConfirmModal
            isOpen={!!deletingSpot}
            title="Excluir Veículo do Pátio"
            message={`Deseja realmente EXCLUIR o veículo de placa ${deletingSpot?.currentVehicle?.plate || ''} e liberar a Vaga #${deletingSpot?.spotNumber}?`}
            confirmLabel="Sim, Excluir e Liberar Vaga"
            cancelLabel="Cancelar"
            variant="danger"
            onConfirm={() => {
              if (deletingSpot && onDeleteActiveVehicle) {
                onDeleteActiveVehicle(deletingSpot.spotNumber);
                setDeletingSpot(null);
              }
            }}
            onClose={() => setDeletingSpot(null)}
          />
        </div>
      )}

      {/* Clean Toolbar Header matching Horizon reference */}
      <div className="px-4 sm:px-5 py-4 border-b border-[#e6e8ec] flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <h2 className="text-sm font-bold text-slate-900 whitespace-nowrap">
            Vagas e Veículos no Pátio
          </h2>
          <span className="text-xs text-slate-400 tabular-nums whitespace-nowrap hidden sm:inline">
            {filteredSpots.length} vagas
            {filteredTotals.vehicleCount > 0 && ` · ${formatCurrency(filteredTotals.totalAccrued)}`}
          </span>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          {/* Search Input */}
          <div className="relative min-w-[200px] flex-1 sm:flex-initial">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar placa, vaga ou modelo..."
              value={searchTerm}
              onChange={e => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full sm:w-56 pl-8 pr-3 py-1.5 bg-[#f4f5f7] border border-[#e6e8ec] rounded-lg text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0f7a47]/20 focus:border-[#0f7a47]"
            />
          </div>

          {/* Status Segmented Filter */}
          <div className="inline-flex bg-[#f4f5f7] p-0.5 rounded-lg border border-[#e6e8ec]">
            {([
              { id: 'all', label: 'Todas' },
              { id: 'occupied', label: 'Ocupadas' },
              { id: 'free', label: 'Livres' }
            ] as const).map(item => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setStatusFilter(item.id);
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === item.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Sort dropdown */}
          <select
            aria-label="Ordenar vagas"
            value={sortBy}
            onChange={e => {
              setSortBy(e.target.value as 'spot' | 'occupied_first' | 'recent');
              setCurrentPage(1);
            }}
            className="px-2.5 py-1.5 bg-white border border-[#e6e8ec] rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0f7a47]/20 cursor-pointer"
          >
            <option value="occupied_first">Ocupadas primeiro</option>
            <option value="spot">Ordem numérica</option>
            <option value="recent">Mais recentes</option>
          </select>

          {/* Range Selector */}
          <select
            aria-label="Filtrar setor"
            value={effectiveRangeFilter}
            onChange={e => {
              setRangeFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="px-2.5 py-1.5 bg-white border border-[#e6e8ec] rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0f7a47]/20 cursor-pointer"
          >
            <option value="all">Todos setores ({spots.length.toLocaleString('pt-BR')})</option>
            {dynamicSectors.map(sec => (
              <option key={sec.label} value={`${sec.start}-${sec.end}`}>
                {sec.label}
              </option>
            ))}
          </select>

          {/* View mode toggles */}
          <div className="inline-flex bg-[#f4f5f7] p-0.5 rounded-lg border border-[#e6e8ec]">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              title="Visão de Cards"
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                viewMode === 'cards' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('matrix')}
              title="Matriz de Vagas"
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                viewMode === 'matrix' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Grid3x3 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              title="Tabela Compacta"
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                viewMode === 'table' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>

          {onOpenImportReport && (
            <button
              type="button"
              onClick={onOpenImportReport}
              id="btn-ocupar-por-relatorio"
              title="Importar placas a partir de um relatório PDF/CSV"
              className="px-2.5 py-1.5 bg-white hover:bg-slate-50 border border-[#e6e8ec] text-slate-700 font-semibold text-xs rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <FileUp className="w-3.5 h-3.5 text-[#0f7a47]" />
              <span className="hidden sm:inline">Importar</span>
            </button>
          )}
        </div>
      </div>

      {/* VIEW 1: Clean Horizon Cards Deck */}
      {viewMode === 'cards' && (
        <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {paginatedSpots.map(spot => {
            const isOccupied = spot.status === 'occupied' && !!spot.currentVehicle;
            const isSelected = spot.spotNumber === selectedSpotNumber;
            const v = spot.currentVehicle;
            const pricing = isOccupied && v
              ? calculatePricing(v.entryTime, undefined, v.dailyRate)
              : null;

            return (
              <div
                key={`spot-card-${spot.spotNumber}`}
                id={`vaga-card-${spot.spotNumber}`}
                onClick={() => onFocusSpot?.(spot)}
                className={`rounded-xl border p-4 flex flex-col justify-between transition-all duration-150 bg-white ${
                  onFocusSpot ? 'cursor-pointer' : ''
                } ${
                  isSelected
                    ? 'border-[#2589d8] ring-2 ring-[#2589d8]/15'
                    : isOccupied
                    ? 'border-[#e6e8ec] hover:border-[#65c18c]'
                    : 'border-[#e6e8ec] hover:border-slate-400 cargo-hatch'
                }`}
              >
                {/* Card Top Line */}
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#f0f1f4]">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold text-slate-900 tabular-nums">
                        {isOccupied && v ? v.plate : `VAGA #${String(spot.spotNumber).padStart(3, '0')}`}
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                        {isOccupied ? `#${String(spot.spotNumber).padStart(3, '0')}` : ''}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {isOccupied && v ? v.model : 'Espaço livre no pátio'}
                    </p>
                  </div>

                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-md whitespace-nowrap shrink-0 ${
                      isOccupied
                        ? 'bg-[#eaf6f0] text-[#0f7a47]'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {isOccupied ? 'Ocupada' : 'Livre'}
                  </span>
                </div>

                {/* Vehicle Illustration + Metadata */}
                {isOccupied && v && pricing ? (
                  <div className="py-3 space-y-3 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] text-slate-400">Empresa</p>
                        <p className="text-xs font-semibold text-slate-800 truncate">
                          {v.companyName || 'Terceiro'}
                        </p>
                      </div>
                      <VehicleIllustration type={v.vehicleType} className="w-24 h-12 shrink-0" />
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-left">
                      <div>
                        <p className="text-[10px] text-slate-400">Permanência</p>
                        <p className="text-xs font-bold text-slate-800 tabular-nums mt-0.5">
                          {formatDuration(v.entryTime)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-400">Diária</p>
                        <p className="text-xs font-bold font-mono text-slate-800 tabular-nums mt-0.5">
                          {formatCurrency(pricing.dailyRate)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-400">Total</p>
                        <p className="text-xs font-bold font-mono text-[#0f7a47] tabular-nums mt-0.5">
                          {formatCurrency(pricing.totalAccrued)}
                        </p>
                      </div>
                    </div>

                    {v.attachments && v.attachments.length > 0 && (
                      <div className="flex items-center gap-1 text-[11px] text-slate-500">
                        <Paperclip className="w-3 h-3 text-slate-400" />
                        <span>{v.attachments.length} PDF anexado</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="py-4 flex flex-col items-center justify-center text-center flex-1">
                    <VehicleIllustration type="Caminhão Trator (Cavalo)" className="w-24 h-12 opacity-35 mb-1.5" />
                    <p className="text-[11px] text-slate-500">
                      Pronta para registrar entrada
                    </p>
                  </div>
                )}

                {/* Bottom Action Row matching reference "+ Assign to truck" button */}
                <div className="pt-2 flex items-center gap-1.5" onClick={e => e.stopPropagation()}>
                  {isOccupied ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onSelectSpotExit(spot)}
                        id={`btn-saida-vaga-${spot.spotNumber}`}
                        className="flex-1 py-2 px-3 rounded-lg border border-[#e6e8ec] bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-slate-800 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                        <span>Dar Saída</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectSpotDetails(spot)}
                        title="Ver / Editar detalhes"
                        className="py-2 px-2.5 rounded-lg border border-[#e6e8ec] bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {onDeleteActiveVehicle && (
                        <button
                          type="button"
                          onClick={() => setDeletingSpot(spot)}
                          title="Excluir veículo"
                          className="py-2 px-2.5 rounded-lg border border-[#e6e8ec] bg-white hover:bg-rose-50 hover:border-rose-200 text-slate-500 hover:text-rose-600 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelectSpotEntry(spot.spotNumber)}
                      id={`btn-entrada-vaga-${spot.spotNumber}`}
                      className="w-full py-2 px-3 rounded-lg border border-[#e6e8ec] bg-white hover:bg-[#0f7a47] hover:border-[#0f7a47] hover:text-white text-slate-800 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Dar entrada na vaga #{String(spot.spotNumber).padStart(3, '0')}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* VIEW 2: Clean Hatched Matrix Mode */}
      {viewMode === 'matrix' && (
        <div className="p-4 sm:p-5">
          <p className="text-xs text-slate-500 mb-3">
            Clique em qualquer vaga numerada para inspecionar ou registrar entrada:
          </p>
          <div className="grid grid-cols-5 sm:grid-cols-10 lg:grid-cols-12 xl:grid-cols-16 gap-1.5">
            {filteredSpots.map(spot => {
              const isOccupied = spot.status === 'occupied' && !!spot.currentVehicle;
              const isSelected = spot.spotNumber === selectedSpotNumber;
              const v = spot.currentVehicle;

              return (
                <button
                  key={`matrix-${spot.spotNumber}`}
                  type="button"
                  onClick={() => {
                    onFocusSpot?.(spot);
                    if (isOccupied) {
                      onSelectSpotDetails(spot);
                    } else {
                      onSelectSpotEntry(spot.spotNumber);
                    }
                  }}
                  title={
                    isOccupied && v
                      ? `Vaga ${spot.spotNumber}: ${v.plate} - ${v.model}`
                      : `Vaga ${spot.spotNumber}: Livre`
                  }
                  className={`aspect-square rounded-lg p-1 flex flex-col items-center justify-center border text-center transition-all cursor-pointer ${
                    isSelected
                      ? 'cargo-hatch-selected border-[#2589d8] text-slate-900 ring-1 ring-[#2589d8]/30'
                      : isOccupied
                      ? 'cargo-hatch-occupied border-[#65c18c] text-slate-900 hover:border-[#0f7a47]'
                      : 'bg-white border-[#e6e8ec] text-slate-400 hover:border-slate-500 hover:text-slate-700'
                  }`}
                >
                  <span className="text-[9px] font-mono tabular-nums opacity-70">
                    {String(spot.spotNumber).padStart(3, '0')}
                  </span>
                  {isOccupied && v ? (
                    <span className="text-[8px] font-mono font-bold truncate w-full leading-none mt-0.5 text-[#0f7a47]">
                      {v.plate.replace('-', '').slice(0, 5)}
                    </span>
                  ) : (
                    <span className="text-[9px] leading-none mt-0.5">+</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* VIEW 3: Compact Airy Table Mode */}
      {viewMode === 'table' && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-[#f7f8fa] text-slate-500 font-semibold border-b border-[#e6e8ec]">
              <tr>
                <th className="py-2.5 px-4">Vaga</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Placa</th>
                <th className="py-2.5 px-3">Modelo</th>
                <th className="py-2.5 px-3">Empresa</th>
                <th className="py-2.5 px-3">Entrada</th>
                <th className="py-2.5 px-3">Tempo</th>
                <th className="py-2.5 px-3 text-right">Total</th>
                <th className="py-2.5 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f1f4]">
              {paginatedSpots.map(spot => {
                const isOccupied = spot.status === 'occupied' && !!spot.currentVehicle;
                const v = spot.currentVehicle;
                const pricing = isOccupied && v ? calculatePricing(v.entryTime, undefined, v.dailyRate) : null;

                return (
                  <tr
                    key={`table-spot-${spot.spotNumber}`}
                    onClick={() => onFocusSpot?.(spot)}
                    className={`h-11 hover:bg-[#f7f8fa] transition-colors ${onFocusSpot ? 'cursor-pointer' : ''}`}
                  >
                    <td className="px-4 font-mono font-bold text-slate-900 tabular-nums">
                      #{String(spot.spotNumber).padStart(3, '0')}
                    </td>
                    <td className="px-3">
                      <span className={`text-[11px] font-semibold ${isOccupied ? 'text-[#0f7a47]' : 'text-slate-400'}`}>
                        {isOccupied ? 'Ocupada' : 'Livre'}
                      </span>
                    </td>
                    <td className="px-3 font-mono font-bold text-slate-900">
                      {isOccupied && v ? v.plate : '—'}
                    </td>
                    <td className="px-3 font-medium text-slate-800 truncate max-w-[160px]">
                      {isOccupied && v ? v.model : '—'}
                    </td>
                    <td className="px-3 text-slate-500 truncate max-w-[140px]">
                      {isOccupied && v ? v.companyName || '—' : '—'}
                    </td>
                    <td className="px-3 text-slate-500 tabular-nums whitespace-nowrap">
                      {isOccupied && v ? formatDateTime(v.entryTime) : '—'}
                    </td>
                    <td className="px-3 text-slate-700 tabular-nums whitespace-nowrap">
                      {isOccupied && v ? formatDuration(v.entryTime) : '—'}
                    </td>
                    <td className="px-3 text-right font-mono font-bold text-[#0f7a47] tabular-nums whitespace-nowrap">
                      {pricing ? formatCurrency(pricing.totalAccrued) : '—'}
                    </td>
                    <td className="px-4 text-right" onClick={e => e.stopPropagation()}>
                      {isOccupied ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onSelectSpotExit(spot)}
                            className="px-2.5 py-1 rounded-md border border-[#e6e8ec] hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-slate-700 font-semibold text-[11px] transition-colors cursor-pointer"
                          >
                            Saída
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectSpotDetails(spot)}
                            className="p-1.5 rounded-md border border-[#e6e8ec] hover:bg-slate-50 text-slate-600 transition-colors cursor-pointer"
                            title="Editar"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                          {onDeleteActiveVehicle && (
                            <button
                              type="button"
                              onClick={() => setDeletingSpot(spot)}
                              className="p-1.5 rounded-md border border-[#e6e8ec] hover:bg-rose-50 hover:text-rose-600 text-slate-500 transition-colors cursor-pointer"
                              title="Excluir"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelectSpotEntry(spot.spotNumber)}
                          className="px-2.5 py-1 rounded-md border border-[#e6e8ec] hover:bg-[#0f7a47] hover:border-[#0f7a47] hover:text-white text-slate-700 font-semibold text-[11px] transition-colors cursor-pointer"
                        >
                          Entrada
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {viewMode !== 'matrix' && totalPages > 1 && (
        <div className="px-5 py-3 bg-[#fafbfc] border-t border-[#e6e8ec] flex items-center justify-between text-xs">
          <span className="text-slate-500 tabular-nums">
            Página {currentPage} de {totalPages} · {filteredSpots.length} vagas
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={currentPage === 1}
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-lg border border-[#e6e8ec] bg-white font-medium text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 cursor-pointer"
            >
              Anterior
            </button>
            <button
              type="button"
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-lg border border-[#e6e8ec] bg-white font-medium text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 cursor-pointer"
            >
              Próxima
            </button>
          </div>
        </div>
      )}

      {filteredSpots.length === 0 && (
        <div className="p-12 text-center text-slate-500">
          <AlertCircle className="w-7 h-7 mx-auto text-slate-300 mb-2" />
          <p className="text-sm font-semibold text-slate-700">Nenhuma vaga encontrada</p>
          <p className="text-xs text-slate-400 mt-1">Ajuste a busca ou filtro de setor.</p>
        </div>
      )}

    </section>
  );
};

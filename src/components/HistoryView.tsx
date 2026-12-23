import React, { useMemo, useState } from 'react';
import { VehicleRecord } from '../types';
import { formatDateTime, formatDuration, generateVehicleReceiptPdf } from '../utils/pdfGenerator';
import { calculatePricing, formatCurrency, DEFAULT_DAILY_RATE, getBrazilDateKey } from '../utils/pricing';
import { Search, FileText, Download, Calendar, Trash2, Edit3, Paperclip } from 'lucide-react';
import { EditHistoryModal } from './EditHistoryModal';
import { ConfirmModal } from './ConfirmModal';

interface HistoryViewProps {
  history: VehicleRecord[];
  onOpenPDFModal: () => void;
  onClearHistory: () => void;
  onDeleteRecord?: (recordId: string) => void;
  onUpdateRecord?: (updatedRecord: VehicleRecord) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  history,
  onOpenPDFModal,
  onClearHistory,
  onDeleteRecord,
  onUpdateRecord
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDate, setSelectedDate] = useState<string>('all');
  const [editingRecord, setEditingRecord] = useState<VehicleRecord | null>(null);
  const [deletingRecord, setDeletingRecord] = useState<VehicleRecord | null>(null);
  const [isClearingAll, setIsClearingAll] = useState(false);

  const availableDates = useMemo(() => {
    const keys = new Set<string>();
    history.forEach(rec => {
      const k = getBrazilDateKey(rec.exitTime || rec.entryTime);
      if (k) keys.add(k);
    });
    return Array.from(keys).sort((a, b) => b.localeCompare(a));
  }, [history]);

  const formatDateKeyPtBr = (dateKey: string) => {
    const [y, m, d] = dateKey.split('-');
    return y && m && d ? `${d}/${m}/${y}` : dateKey;
  };

  const filteredHistory = history.filter(record => {
    if (selectedDate !== 'all') {
      const recKey = getBrazilDateKey(record.exitTime || record.entryTime);
      if (recKey !== selectedDate) return false;
    }
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      record.plate.toLowerCase().includes(term) ||
      record.model.toLowerCase().includes(term) ||
      (record.companyName || '').toLowerCase().includes(term) ||
      `vaga ${record.spotNumber}`.includes(term) ||
      (record.notes || '').toLowerCase().includes(term)
    );
  });

  const filteredSummary = useMemo(() => {
    return filteredHistory.reduce(
      (acc, rec) => {
        const pricing = calculatePricing(rec.entryTime, rec.exitTime, rec.dailyRate ?? DEFAULT_DAILY_RATE);
        const totalVal = typeof rec.totalAmount === 'number' ? rec.totalAmount : pricing.totalAccrued;
        return {
          days: acc.days + pricing.billedDays,
          total: acc.total + totalVal
        };
      },
      { days: 0, total: 0 }
    );
  }, [filteredHistory]);

  if (editingRecord) {
    return (
      <div className="bg-white rounded-2xl border border-[#e6e8ec] overflow-hidden">
        <EditHistoryModal
          inline
          isOpen
          record={editingRecord}
          onClose={() => setEditingRecord(null)}
          onSave={(updated) => {
            if (onUpdateRecord) {
              onUpdateRecord(updated);
            }
          }}
        />
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-[#e6e8ec] overflow-hidden">
      {(deletingRecord || isClearingAll) && (
        <div className="p-4 sm:p-5 border-b border-[#e6e8ec] bg-[#fafbfc] space-y-3">
          <ConfirmModal
            isOpen={!!deletingRecord}
            title="Excluir Registro do Histórico"
            message={`Deseja realmente EXCLUIR o registro do veículo placa ${deletingRecord?.plate}? Esta ação é permanente.`}
            confirmLabel="Sim, Excluir Registro"
            cancelLabel="Cancelar"
            variant="danger"
            onConfirm={() => {
              if (deletingRecord && onDeleteRecord) {
                onDeleteRecord(deletingRecord.id);
                setDeletingRecord(null);
              }
            }}
            onClose={() => setDeletingRecord(null)}
          />
          <ConfirmModal
            isOpen={isClearingAll}
            title="Limpar Todo o Histórico"
            message="Atenção: Tem certeza que deseja apagar TODOS os registros do histórico? Esta ação é irreversível."
            confirmLabel="Sim, Apagar Tudo"
            cancelLabel="Cancelar"
            variant="danger"
            onConfirm={() => {
              onClearHistory();
              setIsClearingAll(false);
            }}
            onClose={() => setIsClearingAll(false)}
          />
        </div>
      )}

      {/* Header */}
      <div className="p-4 sm:p-5 border-b border-[#e6e8ec] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Histórico de Entradas e Saídas
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {history.length} {history.length === 1 ? 'registro concluído' : 'registros concluídos'} no pátio
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <button
            onClick={onOpenPDFModal}
            className="px-3.5 py-2 bg-[#0f7a47] hover:bg-[#0c653a] text-white font-semibold text-xs rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Gerar PDF</span>
          </button>

          {history.length > 0 && (
            <button
              onClick={() => setIsClearingAll(true)}
              title="Limpar histórico de entrada"
              className="px-3 py-2 bg-white hover:bg-rose-50 border border-[#e6e8ec] hover:border-rose-200 text-slate-600 hover:text-rose-700 font-semibold text-xs rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Limpar Histórico</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="px-4 sm:px-5 py-3 border-b border-[#e6e8ec] bg-[#fafbfc] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 min-w-0">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar no histórico por placa, modelo, empresa ou vaga..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-white border border-[#e6e8ec] rounded-lg text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0f7a47]/20 focus:border-[#0f7a47]"
            />
          </div>

          {availableDates.length > 0 && (
            <div className="relative shrink-0">
              <Calendar className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <select
                value={selectedDate}
                onChange={e => setSelectedDate(e.target.value)}
                aria-label="Filtrar histórico por data"
                className="pl-8 pr-7 py-2 bg-white border border-[#e6e8ec] rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0f7a47]/20 focus:border-[#0f7a47] cursor-pointer"
              >
                <option value="all">Todas as datas ({history.length})</option>
                {availableDates.map(key => (
                  <option key={key} value={key}>
                    {formatDateKeyPtBr(key)}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {filteredHistory.length > 0 && (
          <div className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
            <span className="font-semibold text-slate-800">{filteredHistory.length}</span> reg. ·{' '}
            <span className="font-semibold text-slate-800">{filteredSummary.days}</span> diárias ·{' '}
            <span className="font-mono font-bold text-[#0f7a47]">{formatCurrency(filteredSummary.total)}</span>
          </div>
        )}
      </div>

      {/* History Table */}
      {filteredHistory.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-[#f7f8fa] text-slate-500 font-semibold border-b border-[#e6e8ec]">
              <tr>
                <th className="py-2.5 px-4">Vaga</th>
                <th className="py-2.5 px-3">Placa</th>
                <th className="py-2.5 px-3">Modelo</th>
                <th className="py-2.5 px-3">Empresa</th>
                <th className="py-2.5 px-3">Entrada</th>
                <th className="py-2.5 px-3">Saída</th>
                <th className="py-2.5 px-3">Tempo</th>
                <th className="py-2.5 px-3 text-right">Diária</th>
                <th className="py-2.5 px-3 text-right">Total</th>
                <th className="py-2.5 px-3">Obs.</th>
                <th className="py-2.5 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f1f4]">
              {filteredHistory.map((rec, idx) => {
                const pricing = calculatePricing(rec.entryTime, rec.exitTime, rec.dailyRate ?? DEFAULT_DAILY_RATE);
                const totalVal = typeof rec.totalAmount === 'number' ? rec.totalAmount : pricing.totalAccrued;
                return (
                <tr key={`hist-${rec.id || idx}`} className="h-11 hover:bg-[#f7f8fa] transition-colors">
                  <td className="px-4 font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                    #{String(rec.spotNumber).padStart(3, '0')}
                  </td>
                  <td className="px-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                    {rec.plate}
                  </td>
                  <td className="px-3 font-medium text-slate-900 truncate max-w-[160px]">
                    {rec.model}
                  </td>
                  <td className="px-3 text-slate-500 truncate max-w-[140px]">
                    {rec.companyName || '—'}
                  </td>
                  <td className="px-3 text-slate-500 tabular-nums whitespace-nowrap">
                    {formatDateTime(rec.entryTime)}
                  </td>
                  <td className="px-3 text-slate-700 tabular-nums whitespace-nowrap">
                    {formatDateTime(rec.exitTime)}
                  </td>
                  <td className="px-3 text-slate-600 tabular-nums whitespace-nowrap">
                    {formatDuration(rec.entryTime, rec.exitTime)}
                  </td>
                  <td className="px-3 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                    {formatCurrency(pricing.dailyRate)}
                  </td>
                  <td className="px-3 text-right font-mono font-bold text-[#0f7a47] tabular-nums whitespace-nowrap">
                    {formatCurrency(totalVal)}
                  </td>
                  <td className="px-3 text-slate-500 max-w-[180px]">
                    <div className="truncate">{rec.notes || rec.cargoDescription || '—'}</div>
                    {rec.attachments && rec.attachments.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setEditingRecord(rec)}
                        className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-semibold text-[#0f7a47] hover:underline cursor-pointer"
                        title="Ver ou editar PDFs anexados"
                      >
                        <Paperclip className="w-3 h-3" />
                        <span>{rec.attachments.length} PDF</span>
                      </button>
                    )}
                  </td>
                  <td className="px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        onClick={() => generateVehicleReceiptPdf(rec)}
                        title="Baixar Comprovante em PDF"
                        className="p-1.5 rounded-md border border-[#e6e8ec] bg-white hover:bg-[#eaf6f0] text-slate-600 hover:text-[#0f7a47] transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setEditingRecord(rec)}
                        title="Editar Placa e Dados"
                        className="p-1.5 rounded-md border border-[#e6e8ec] bg-white hover:bg-slate-50 text-slate-600 transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setDeletingRecord(rec)}
                        title="Excluir Placa do Histórico"
                        className="p-1.5 rounded-md border border-[#e6e8ec] bg-white hover:bg-rose-50 hover:border-rose-200 text-slate-500 hover:text-rose-600 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-12 text-center text-slate-500">
          <FileText className="w-8 h-8 mx-auto text-slate-300 mb-2" />
          <p className="text-sm font-semibold text-slate-700">Nenhum histórico encontrado</p>
          <p className="text-xs text-slate-400 mt-1">Os registros de saída concluídos aparecerão listados aqui.</p>
        </div>
      )}

    </div>
  );
};

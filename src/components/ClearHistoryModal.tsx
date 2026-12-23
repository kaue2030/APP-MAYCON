import React, { useState } from 'react';
import { Trash2, ArrowLeft, AlertTriangle, FileText, Truck, ShieldAlert } from 'lucide-react';

interface ClearHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  historyCount: number;
  occupiedCount: number;
  onClearHistoryOnly: () => void;
  onClearActiveEntriesOnly: () => void;
  onClearAll: () => void;
}

export const ClearHistoryModal: React.FC<ClearHistoryModalProps> = ({
  isOpen,
  onClose,
  historyCount,
  occupiedCount,
  onClearHistoryOnly,
  onClearActiveEntriesOnly,
  onClearAll
}) => {
  const [clearScope, setClearScope] = useState<'history' | 'active' | 'all'>('history');

  if (!isOpen) return null;

  const handleConfirm = () => {
    if (clearScope === 'history') {
      onClearHistoryOnly();
    } else if (clearScope === 'active') {
      onClearActiveEntriesOnly();
    } else {
      onClearAll();
    }
    onClose();
  };

  return (
    <section className="bg-white rounded-2xl w-full border border-[#e6e8ec] overflow-hidden">
      {/* Header */}
      <div className="px-4 sm:px-6 py-4 bg-white border-b border-[#e6e8ec] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-[#e6e8ec] bg-white hover:bg-[#f4f5f7] text-slate-600 hover:text-slate-900 transition-colors cursor-pointer shrink-0"
            title="Voltar"
            aria-label="Voltar"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
            <Trash2 className="w-5 h-5 stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 tracking-tight truncate">Limpar Histórico de Entrada</h3>
            <p className="text-xs text-slate-500 truncate">Selecione os registros que deseja apagar</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 rounded-lg border border-[#e6e8ec] bg-white hover:bg-[#f4f5f7] text-slate-600 hover:text-slate-900 text-xs font-semibold transition-colors cursor-pointer shrink-0"
        >
          Voltar
        </button>
      </div>

      {/* Content */}
      <div className="p-4 sm:p-6 space-y-4">
          
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-800">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>
              <strong>Atenção:</strong> Um ponto de restauração local será salvo automaticamente antes da limpeza. Para guardar também os arquivos PDF, baixe uma cópia em <strong>Backup (.json)</strong> antes de confirmar.
            </span>
          </div>

          <div className="space-y-2.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
              Opções de Limpeza
            </label>

            {/* Option 1: Only History */}
            <label
              className={`p-3.5 rounded-xl border flex items-start gap-3 cursor-pointer transition-all ${
                clearScope === 'history'
                  ? 'bg-rose-50/70 border-rose-300 ring-2 ring-rose-500/20'
                  : 'bg-white border-slate-200 hover:bg-slate-50'
              }`}
            >
              <input
                type="radio"
                name="clearScope"
                value="history"
                checked={clearScope === 'history'}
                onChange={() => setClearScope('history')}
                className="mt-1 text-rose-600 focus:ring-rose-500"
              />
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-slate-700" />
                  <span className="text-xs font-bold text-slate-900">
                    Limpar Apenas Histórico de Movimentações ({historyCount} registros)
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Apaga todos os registros arquivados no histórico de entradas/saídas. Os veículos atualmente no pátio continuam intactos.
                </p>
              </div>
            </label>

            {/* Option 2: Active Entries in Yard */}
            <label
              className={`p-3.5 rounded-xl border flex items-start gap-3 cursor-pointer transition-all ${
                clearScope === 'active'
                  ? 'bg-rose-50/70 border-rose-300 ring-2 ring-rose-500/20'
                  : 'bg-white border-slate-200 hover:bg-slate-50'
              }`}
            >
              <input
                type="radio"
                name="clearScope"
                value="active"
                checked={clearScope === 'active'}
                onChange={() => setClearScope('active')}
                className="mt-1 text-rose-600 focus:ring-rose-500"
              />
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <Truck className="w-4 h-4 text-slate-700" />
                  <span className="text-xs font-bold text-slate-900">
                    Limpar Entradas Ativas do Pátio ({occupiedCount} veículos)
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Libera todas as vagas atualmente ocupadas no pátio. Os veículos ativos são removidos sem gerar registro de saída.
                </p>
              </div>
            </label>

            {/* Option 3: All */}
            <label
              className={`p-3.5 rounded-xl border flex items-start gap-3 cursor-pointer transition-all ${
                clearScope === 'all'
                  ? 'bg-rose-50/70 border-rose-300 ring-2 ring-rose-500/20'
                  : 'bg-white border-slate-200 hover:bg-slate-50'
              }`}
            >
              <input
                type="radio"
                name="clearScope"
                value="all"
                checked={clearScope === 'all'}
                onChange={() => setClearScope('all')}
                className="mt-1 text-rose-600 focus:ring-rose-500"
              />
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-600" />
                  <span className="text-xs font-bold text-rose-900">
                    Limpar Tudo (Histórico + Entradas Ativas do Pátio)
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Zera completamente o pátio: todas as vagas são liberadas e todo o histórico é excluído.
                </p>
              </div>
            </label>

          </div>

        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-[#f8f9fb] border-t border-[#e6e8ec] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white border border-[#e6e8ec] hover:bg-slate-50 text-slate-700 font-semibold text-xs rounded-xl transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Confirmar Limpeza</span>
          </button>
        </div>
    </section>
  );
};

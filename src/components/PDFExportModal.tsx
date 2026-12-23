import React, { useState, useMemo } from 'react';
import { PDFExportOptions, YardSpot, VehicleRecord } from '../types';
import { calculatePricing, formatCurrency, DEFAULT_DAILY_RATE } from '../utils/pricing';
import { ArrowLeft, Download, DollarSign, FileSpreadsheet } from 'lucide-react';

interface PDFExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGeneratePDF: (options: PDFExportOptions) => void;
  onGenerateExcel?: (options: PDFExportOptions) => Promise<void> | void;
  occupiedCount: number;
  historyCount: number;
  spots?: YardSpot[];
  history?: VehicleRecord[];
}

export const PDFExportModal: React.FC<PDFExportModalProps> = ({
  isOpen,
  onClose,
  onGeneratePDF,
  onGenerateExcel,
  occupiedCount,
  historyCount,
  spots = [],
  history = []
}) => {
  const [companyName, setCompanyName] = useState('A.B.M TRANSPORTADORA');
  const [reportTitle, setReportTitle] = useState('RELATÓRIO DE CONTROLE DE PÁTIO DE VEÍCULOS');
  const [reportScope, setReportScope] = useState<'current_yard' | 'history' | 'all'>('all');
  const [includeSignature, setIncludeSignature] = useState(true);
  const [includeFinancials, setIncludeFinancials] = useState(true);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  const scopeSummary = useMemo(() => {
    let totalVehicles = 0;
    let totalDays = 0;
    let totalAmount = 0;

    if (reportScope === 'current_yard' || reportScope === 'all') {
      spots.forEach(s => {
        if (s.status === 'occupied' && s.currentVehicle) {
          const p = calculatePricing(
            s.currentVehicle.entryTime,
            undefined,
            s.currentVehicle.dailyRate ?? DEFAULT_DAILY_RATE
          );
          totalVehicles += 1;
          totalDays += p.billedDays;
          totalAmount += p.totalAccrued;
        }
      });
    }

    if (reportScope === 'history' || reportScope === 'all') {
      history.forEach(h => {
        const p = calculatePricing(
          h.entryTime,
          h.exitTime,
          h.dailyRate ?? DEFAULT_DAILY_RATE
        );
        const amt = typeof h.totalAmount === 'number' ? h.totalAmount : p.totalAccrued;
        totalVehicles += 1;
        totalDays += p.billedDays;
        totalAmount += amt;
      });
    }

    return { totalVehicles, totalDays, totalAmount };
  }, [reportScope, spots, history]);

  if (!isOpen) return null;

  const handleConfirmPDF = () => {
    onGeneratePDF({
      companyName,
      reportTitle,
      reportScope,
      includeSignature,
      includeFinancials
    });
    onClose();
  };

  const handleConfirmExcel = async () => {
    if (!onGenerateExcel || isExportingExcel) return;
    setIsExportingExcel(true);
    try {
      await onGenerateExcel({
        companyName,
        reportTitle,
        reportScope,
        includeSignature,
        includeFinancials
      });
      onClose();
    } finally {
      setIsExportingExcel(false);
    }
  };

  return (
    <section className="bg-white rounded-2xl border border-[#e6e8ec] w-full overflow-hidden">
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
          <div className="w-10 h-10 rounded-xl bg-[#eaf6f0] border border-[#cde8d9] text-[#0f7a47] flex items-center justify-center shrink-0">
            <Download className="w-5 h-5 stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold tracking-tight text-slate-900 truncate">Exportar Relatório (PDF e Excel)</h3>
            <p className="text-xs text-slate-500 truncate">Estilo documento corporativo preto e branco para impressão e auditoria</p>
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

      {/* Form Options */}
      <div className="p-4 sm:p-6 space-y-5 text-xs text-slate-800">

          {/* Logo Banner Preview (matches black-on-white corporate PDF letterhead) */}
          <div className="rounded-xl overflow-hidden border border-[#e6e8ec] bg-white p-3 flex items-center justify-center">
            <img
              src="/assets/aistudio/Logotipo_ABM_Transportes_y_Log_stica_ddce9e00.png"
              alt="ABM Transportes e Logística"
              className="h-16 w-auto max-w-full object-contain grayscale invert contrast-200"
            />
          </div>
          
          {/* Company Name */}
          <div>
            <label className="block font-extrabold uppercase text-slate-700 mb-1">
              Nome da Empresa / Cabeçalho *
            </label>
            <input
              type="text"
              value={companyName}
              onChange={e => setCompanyName(e.target.value)}
              placeholder="Ex: Nome da Empresa ou Pátio"
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold text-sm text-slate-900 focus:ring-2 focus:ring-amber-500"
            />
          </div>

          {/* Subtitle / Title */}
          <div>
            <label className="block font-semibold uppercase text-slate-700 mb-1">
              Título do Documento
            </label>
            <input
              type="text"
              value={reportTitle}
              onChange={e => setReportTitle(e.target.value)}
              className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl font-medium text-xs text-slate-900 focus:ring-2 focus:ring-amber-500"
            />
          </div>

          {/* Scope Selector */}
          <div>
            <label className="block font-extrabold uppercase text-slate-700 mb-2">
              Conteúdo do Relatório
            </label>
            <div className="space-y-2">
              
              <label className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                reportScope === 'current_yard'
                  ? 'bg-amber-50 border-amber-300 ring-1 ring-amber-300'
                  : 'bg-white border-slate-200 hover:bg-slate-50'
              }`}>
                <input
                  type="radio"
                  name="reportScope"
                  checked={reportScope === 'current_yard'}
                  onChange={() => setReportScope('current_yard')}
                  className="mt-0.5 accent-amber-600"
                />
                <div>
                  <span className="font-bold text-slate-900 block text-xs">
                    Veículos Atualmente no Pátio ({occupiedCount} Ocupados)
                  </span>
                  <span className="text-slate-500 text-[11px] block mt-0.5">
                    Gera a lista completa com número da vaga, placas, modelos e tempos de permanência atuais.
                  </span>
                </div>
              </label>

              <label className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                reportScope === 'history'
                  ? 'bg-amber-50 border-amber-300 ring-1 ring-amber-300'
                  : 'bg-white border-slate-200 hover:bg-slate-50'
              }`}>
                <input
                  type="radio"
                  name="reportScope"
                  checked={reportScope === 'history'}
                  onChange={() => setReportScope('history')}
                  className="mt-0.5 accent-amber-600"
                />
                <div>
                  <span className="font-bold text-slate-900 block text-xs">
                    Histórico de Saídas Concluídas ({historyCount} Registros)
                  </span>
                  <span className="text-slate-500 text-[11px] block mt-0.5">
                    Gera a auditoria de movimentações passadas com horário de entrada e saída.
                  </span>
                </div>
              </label>

              <label className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                reportScope === 'all'
                  ? 'bg-amber-50 border-amber-300 ring-1 ring-amber-300'
                  : 'bg-white border-slate-200 hover:bg-slate-50'
              }`}>
                <input
                  type="radio"
                  name="reportScope"
                  checked={reportScope === 'all'}
                  onChange={() => setReportScope('all')}
                  className="mt-0.5 accent-amber-600"
                />
                <div>
                  <span className="font-bold text-slate-900 block text-xs">
                    Relatório Geral Completo (Pátio + Histórico)
                  </span>
                  <span className="text-slate-500 text-[11px] block mt-0.5">
                    Combina o pátio ativo e o histórico total de saídas em um único arquivo PDF.
                  </span>
                </div>
              </label>

            </div>
          </div>

          {/* Scope Financial Preview */}
          {(spots.length > 0 || history.length > 0) && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <DollarSign className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-emerald-900 block">
                    Prévia do Relatório Selecionado
                  </span>
                  <span className="text-xs font-semibold text-slate-700">
                    {scopeSummary.totalVehicles} {scopeSummary.totalVehicles === 1 ? 'veículo' : 'veículos'} • {scopeSummary.totalDays} {scopeSummary.totalDays === 1 ? 'diária' : 'diárias'}
                  </span>
                </div>
              </div>
              <div className="text-right">
                <span className="text-[10px] font-bold uppercase text-emerald-800 block">Total Geral</span>
                <span className="text-sm font-black text-emerald-900">{formatCurrency(scopeSummary.totalAmount)}</span>
              </div>
            </div>
          )}

          {/* Additional Options */}
          <div className="pt-1 space-y-2.5">
            <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={includeFinancials}
                onChange={e => setIncludeFinancials(e.target.checked)}
                className="w-4 h-4 rounded-md accent-amber-600"
              />
              <span>Incluir valores financeiros (Diária, Diárias Faturadas e Total R$)</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={includeSignature}
                onChange={e => setIncludeSignature(e.target.checked)}
                className="w-4 h-4 rounded-md accent-amber-600"
              />
              <span>Incluir campo de assinatura para Vistoriador / Operador de Pátio</span>
            </label>
          </div>

          {/* Footer Actions */}
          <div className="pt-4 border-t border-[#e6e8ec] flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white border border-[#e6e8ec] hover:bg-slate-50 text-slate-700 font-semibold text-xs rounded-xl transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            {onGenerateExcel && (
              <button
                type="button"
                disabled={isExportingExcel}
                onClick={handleConfirmExcel}
                id="btn-gerar-excel-final"
                className="px-5 py-2 bg-slate-900 hover:bg-black disabled:opacity-60 text-white font-semibold text-xs rounded-xl transition-colors cursor-pointer flex items-center gap-2"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>{isExportingExcel ? 'Gerando Excel...' : 'Exportar Excel Completo (.xlsx)'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleConfirmPDF}
              id="btn-gerar-pdf-final"
              className="px-5 py-2 bg-[#0f7a47] hover:bg-[#0c653a] text-white font-semibold text-xs rounded-xl transition-colors cursor-pointer flex items-center gap-2"
            >
              <Download className="w-4 h-4 stroke-[2.2]" />
              <span>Gerar PDF (P&B)</span>
            </button>
          </div>

        </div>
    </section>
  );
};

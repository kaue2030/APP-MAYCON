import React, { useState, useEffect } from 'react';
import { VehicleRecord, PdfAttachment } from '../types';
import {
  formatCurrency,
  calculatePricing,
  DEFAULT_DAILY_RATE,
  MIN_DAILY_RATE,
  validateDailyRate,
  toLocalDatetimeInputValue,
  fromLocalDatetimeInputValue
} from '../utils/pricing';
import {
  ArrowLeft,
  Save,
  Edit3,
  Calendar,
  Truck,
  DollarSign,
  Calculator,
  AlertCircle,
  X
} from 'lucide-react';
import { PdfAttachmentField } from './PdfAttachmentField';

interface EditHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  record: VehicleRecord | null;
  onSave: (updatedRecord: VehicleRecord) => void;
  /** When true, renders embedded inside the page layout instead of a floating modal overlay */
  inline?: boolean;
}

export const EditHistoryModal: React.FC<EditHistoryModalProps> = ({
  isOpen,
  onClose,
  record,
  onSave,
  inline = false
}) => {
  const [plate, setPlate] = useState('');
  const [model, setModel] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [entryTime, setEntryTime] = useState('');
  const [exitTime, setExitTime] = useState('');
  const [dailyRate, setDailyRate] = useState<number>(DEFAULT_DAILY_RATE);
  const [totalAmount, setTotalAmount] = useState<number>(0);
  const [notes, setNotes] = useState('');
  const [attachments, setAttachments] = useState<PdfAttachment[]>([]);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (record) {
      setPlate(record.plate || '');
      setModel(record.model || '');
      setCompanyName(record.companyName || '');
      setEntryTime(record.entryTime ? toLocalDatetimeInputValue(record.entryTime) : '');
      setExitTime(record.exitTime ? toLocalDatetimeInputValue(record.exitTime) : '');
      const rate = record.dailyRate ?? DEFAULT_DAILY_RATE;
      setDailyRate(rate);
      if (typeof record.totalAmount === 'number') {
        setTotalAmount(record.totalAmount);
      } else {
        const pricing = calculatePricing(record.entryTime, record.exitTime, rate);
        setTotalAmount(pricing.totalAccrued);
      }
      setNotes(record.notes || '');
      setAttachments(record.attachments || []);
      setErrorMsg('');
    }
  }, [record]);

  if (!isOpen || !record) return null;

  const handleRecalculate = () => {
    const startIso = fromLocalDatetimeInputValue(entryTime, record.entryTime);
    const endIso = exitTime ? fromLocalDatetimeInputValue(exitTime, record.exitTime) : undefined;
    const pricing = calculatePricing(startIso, endIso, dailyRate);
    setTotalAmount(pricing.totalAccrued);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!plate.trim()) {
      setErrorMsg('Por favor, informe a placa do veículo.');
      return;
    }

    const rateValidation = validateDailyRate(dailyRate);
    if (!rateValidation.isValid) {
      setErrorMsg(rateValidation.error || 'Insira um valor válido. O valor mínimo da diária é de R$ 2,00.');
      return;
    }

    const startIso = fromLocalDatetimeInputValue(entryTime, record.entryTime);
    const endIso = exitTime ? fromLocalDatetimeInputValue(exitTime, record.exitTime) : undefined;
    if (endIso && new Date(endIso).getTime() < new Date(startIso).getTime()) {
      setErrorMsg('A data/hora de saída não pode ser anterior à data/hora de entrada.');
      return;
    }

    const updated: VehicleRecord = {
      ...record,
      plate: plate.toUpperCase().trim(),
      model: model.trim() || 'Caminhão',
      companyName: companyName.trim(),
      entryTime: startIso,
      exitTime: endIso,
      dailyRate: Math.max(MIN_DAILY_RATE, dailyRate),
      totalAmount: typeof totalAmount === 'number' && !isNaN(totalAmount) && totalAmount >= 0 ? totalAmount : 0,
      notes: notes.trim(),
      attachments
    };

    onSave(updated);
    onClose();
  };

  const safeRate = isNaN(dailyRate) ? 0 : dailyRate;
  const isInvalidRate = isNaN(dailyRate) || dailyRate < MIN_DAILY_RATE;

  const panelContent = (
    <div
      className={
        inline
          ? 'bg-white w-full overflow-hidden'
          : 'bg-white rounded-2xl max-w-2xl w-full border border-[#e6e8ec] shadow-xl overflow-hidden my-8'
      }
      onClick={inline ? undefined : e => e.stopPropagation()}
    >
      {/* Horizon Header */}
      <div className="px-4 sm:px-6 py-4 bg-white border-b border-[#e6e8ec] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {inline && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl border border-[#e6e8ec] bg-white hover:bg-[#f4f5f7] text-slate-600 hover:text-slate-900 transition-colors cursor-pointer shrink-0"
              title="Voltar ao histórico"
              aria-label="Voltar ao histórico"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="w-10 h-10 rounded-xl bg-[#eaf6f0] border border-[#cde8d9] flex items-center justify-center text-[#0f7a47] shrink-0">
            <Edit3 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 tracking-tight truncate">
              Editar Registro de Histórico
            </h3>
            <p className="text-xs text-slate-500 truncate tabular-nums">
              Placa original: <span className="font-mono font-bold text-[#0f7a47]">{record.plate}</span> · Vaga #{String(record.spotNumber).padStart(3, '0')}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className={
            inline
              ? 'px-3 py-1.5 rounded-lg border border-[#e6e8ec] bg-white hover:bg-[#f4f5f7] text-slate-600 hover:text-slate-900 text-xs font-semibold transition-colors cursor-pointer shrink-0 inline-flex items-center gap-1.5'
              : 'text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-[#f4f5f7] transition-colors cursor-pointer shrink-0'
          }
          aria-label="Fechar edição"
        >
          {inline ? (
            <>
              <X className="w-3.5 h-3.5" />
              <span>Voltar</span>
            </>
          ) : (
            <X className="w-5 h-5" />
          )}
        </button>
      </div>

      {/* Integrated Horizon Form */}
      <form
        onSubmit={handleSubmit}
        className={`p-4 sm:p-6 space-y-5 ${inline ? '' : 'max-h-[80vh] overflow-y-auto'}`}
      >
        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Section 1: Vehicle Identification */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Placa do Veículo *
            </label>
            <div className="relative">
              <Truck className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                required
                value={plate}
                onChange={e => setPlate(e.target.value.toUpperCase())}
                placeholder="ABC1D23"
                className="w-full pl-9 pr-3 py-2.5 bg-[#f8f9fb] border border-[#e6e8ec] rounded-xl font-mono font-bold text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-[#0f7a47] focus:ring-2 focus:ring-[#0f7a47]/15 uppercase transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Modelo
            </label>
            <input
              type="text"
              value={model}
              onChange={e => setModel(e.target.value)}
              placeholder="Ex: Scania R450"
              className="w-full px-3.5 py-2.5 bg-[#f8f9fb] border border-[#e6e8ec] rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-[#0f7a47] focus:ring-2 focus:ring-[#0f7a47]/15 font-medium transition-colors"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Empresa / Frota
            </label>
            <input
              type="text"
              value={companyName}
              onChange={e => setCompanyName(e.target.value)}
              placeholder="Nome da empresa ou frota"
              className="w-full px-3.5 py-2.5 bg-[#f8f9fb] border border-[#e6e8ec] rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-[#0f7a47] focus:ring-2 focus:ring-[#0f7a47]/15 transition-colors"
            />
          </div>
        </div>

        {/* Section 2: Dates & Billing side-by-side on desktop */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Entry & Exit Times */}
          <div className="bg-[#f8f9fb] p-4 rounded-xl border border-[#e6e8ec] space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
              <Calendar className="w-4 h-4 text-[#0f7a47]" />
              <span>Datas e Horários</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Entrada
                </label>
                <input
                  type="datetime-local"
                  value={entryTime}
                  onChange={e => setEntryTime(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#e6e8ec] rounded-lg text-xs font-medium text-slate-900 tabular-nums focus:outline-none focus:border-[#0f7a47] focus:ring-2 focus:ring-[#0f7a47]/15"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Saída
                </label>
                <input
                  type="datetime-local"
                  value={exitTime}
                  onChange={e => setExitTime(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#e6e8ec] rounded-lg text-xs font-medium text-slate-900 tabular-nums focus:outline-none focus:border-[#0f7a47] focus:ring-2 focus:ring-[#0f7a47]/15"
                />
              </div>
            </div>
          </div>

          {/* Billing */}
          <div className="bg-[#f8f9fb] p-4 rounded-xl border border-[#e6e8ec] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <DollarSign className="w-4 h-4 text-[#0f7a47]" />
                <span>Cobrança e Valores</span>
              </div>
              <button
                type="button"
                onClick={handleRecalculate}
                className="text-[11px] font-semibold text-[#0f7a47] hover:text-[#0c653a] hover:bg-[#eaf6f0] px-2 py-1 rounded-md transition-colors flex items-center gap-1 cursor-pointer"
              >
                <Calculator className="w-3.5 h-3.5" />
                <span>Recalcular</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="block text-[11px] font-medium text-slate-500 mb-1">
                  Diária (R$/dia) *
                </span>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                    R$
                  </span>
                  <input
                    type="number"
                    min={MIN_DAILY_RATE}
                    step="0.5"
                    value={isNaN(dailyRate) ? '' : dailyRate}
                    onChange={e => setDailyRate(parseFloat(e.target.value))}
                    className={`w-full pl-9 pr-3 py-2 bg-white border rounded-lg text-xs font-bold font-mono tabular-nums focus:outline-none focus:ring-2 ${
                      isInvalidRate
                        ? 'border-rose-300 text-rose-700 focus:ring-rose-200'
                        : 'border-[#e6e8ec] text-slate-900 focus:border-[#0f7a47] focus:ring-[#0f7a47]/15'
                    }`}
                  />
                </div>
                {isInvalidRate && (
                  <p className="text-[10px] text-rose-600 font-semibold mt-1">
                    Valor mínimo: R$ 2,00
                  </p>
                )}
              </div>

              <div>
                <span className="block text-[11px] font-medium text-slate-500 mb-1">
                  Total Final (R$)
                </span>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#0f7a47]">
                    R$
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={isNaN(totalAmount) ? '' : totalAmount}
                    onChange={e => {
                      const val = parseFloat(e.target.value);
                      setTotalAmount(isNaN(val) ? 0 : Math.max(0, val));
                    }}
                    className="w-full pl-9 pr-3 py-2 bg-white border border-[#cde8d9] rounded-lg text-xs font-bold font-mono text-[#0f7a47] tabular-nums focus:outline-none focus:border-[#0f7a47] focus:ring-2 focus:ring-[#0f7a47]/15"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-[#e6e8ec] tabular-nums">
              <span>Semana (7d): <strong className="text-slate-700 font-mono">{formatCurrency(safeRate * 7)}</strong></span>
              <span>Mês (30d): <strong className="text-slate-700 font-mono">{formatCurrency(safeRate * 30)}</strong></span>
            </div>
          </div>
        </div>

        {/* Section 3: Notes & PDF Attachments */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Observações / Carga
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Anotações de inspeção, avarias ou tipo de carga..."
              className="w-full px-3.5 py-2.5 bg-[#f8f9fb] border border-[#e6e8ec] rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-[#0f7a47] focus:ring-2 focus:ring-[#0f7a47]/15 transition-colors resize-y"
            />
          </div>

          <PdfAttachmentField
            attachments={attachments}
            onChange={setAttachments}
            label="Relatórios em PDF Anexados"
            category="vehicle_exit"
            spotNumber={record.spotNumber}
            plate={plate.trim().toUpperCase() || record.plate}
            vehicleId={record.id}
            compact
          />
        </div>

        {/* Footer Actions */}
        <div className="pt-4 border-t border-[#e6e8ec] flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-[#e6e8ec] bg-white hover:bg-[#f4f5f7] text-slate-700 font-semibold text-xs rounded-xl transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="px-5 py-2 bg-[#0f7a47] hover:bg-[#0c653a] text-white font-semibold text-xs rounded-xl transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Salvar Alterações</span>
          </button>
        </div>
      </form>
    </div>
  );

  return panelContent;
};

import React, { useState, useEffect } from 'react';
import { YardSpot, PdfAttachment } from '../types';
import { formatDateTime, formatDuration, generateVehicleReceiptPdf } from '../utils/pdfGenerator';
import { createPdfAttachmentFromBlob } from '../utils/pdfStorage';
import { calculatePricing, formatCurrency, DEFAULT_DAILY_RATE, MIN_DAILY_RATE, validateDailyRate, toLocalDatetimeInputValue, fromLocalDatetimeInputValue } from '../utils/pricing';
import { ArrowLeft, ArrowRightLeft, Clock, Check, AlertTriangle, AlertCircle, DollarSign, Calendar, Download } from 'lucide-react';
import { PdfAttachmentField } from './PdfAttachmentField';

interface ExitModalProps {
  isOpen: boolean;
  onClose: () => void;
  spot: YardSpot | null;
  onSubmitExit: (
    spotNumber: number,
    exitNotes?: string,
    finalAmount?: number,
    dailyRate?: number,
    exitTime?: string,
    entryTime?: string,
    attachments?: PdfAttachment[]
  ) => void;
}

export const ExitModal: React.FC<ExitModalProps> = ({
  isOpen,
  onClose,
  spot,
  onSubmitExit
}) => {
  const [exitNotes, setExitNotes] = useState('');
  const [entryTime, setEntryTime] = useState('');
  const [exitTime, setExitTime] = useState('');
  const [dailyRate, setDailyRate] = useState<number>(DEFAULT_DAILY_RATE);
  const [totalAmount, setTotalAmount] = useState<number>(0);
  const [isCustomAmount, setIsCustomAmount] = useState(false);
  const [attachments, setAttachments] = useState<PdfAttachment[]>([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (spot && spot.currentVehicle) {
      const v = spot.currentVehicle;
      const rate = v.dailyRate ?? DEFAULT_DAILY_RATE;
      setDailyRate(rate);
      const initialEntry = toLocalDatetimeInputValue(v.entryTime);
      const initialExit = toLocalDatetimeInputValue(new Date());
      setEntryTime(initialEntry);
      setExitTime(initialExit);
      const entryIso = fromLocalDatetimeInputValue(initialEntry, v.entryTime);
      const exitIso = fromLocalDatetimeInputValue(initialExit);
      const pricingCalc = calculatePricing(entryIso, exitIso, rate);
      setTotalAmount(pricingCalc.totalAccrued);
      setIsCustomAmount(false);
      setExitNotes('');
      setAttachments(v.attachments || []);
      setErrorMsg('');
      setIsSubmitting(false);
    }
  }, [spot, isOpen]);

  if (!isOpen || !spot || !spot.currentVehicle) return null;

  const vehicle = spot.currentVehicle;
  const currentEntryIso = fromLocalDatetimeInputValue(entryTime, vehicle.entryTime);
  const currentExitIso = fromLocalDatetimeInputValue(exitTime);
  const pricing = calculatePricing(currentEntryIso, currentExitIso, dailyRate);
  const durationText = formatDuration(currentEntryIso, currentExitIso);

  const handleEntryTimeChange = (newVal: string) => {
    setEntryTime(newVal);
    if (!isCustomAmount) {
      const entryIso = fromLocalDatetimeInputValue(newVal, vehicle.entryTime);
      const exitIso = fromLocalDatetimeInputValue(exitTime);
      const updatedPricing = calculatePricing(entryIso, exitIso, dailyRate);
      setTotalAmount(updatedPricing.totalAccrued);
    }
  };

  const handleExitTimeChange = (newVal: string) => {
    setExitTime(newVal);
    if (!isCustomAmount) {
      const entryIso = fromLocalDatetimeInputValue(entryTime, vehicle.entryTime);
      const exitIso = fromLocalDatetimeInputValue(newVal);
      const updatedPricing = calculatePricing(entryIso, exitIso, dailyRate);
      setTotalAmount(updatedPricing.totalAccrued);
    }
  };

  const handleConfirmExit = async (alsoGeneratePdf: boolean = false) => {
    if (isSubmitting) return;
    setErrorMsg('');

    const rateValidation = validateDailyRate(dailyRate);
    if (!rateValidation.isValid) {
      setErrorMsg(rateValidation.error || 'Insira um valor válido. O valor mínimo da diária é de R$ 2,00.');
      return;
    }

    if (new Date(currentExitIso).getTime() < new Date(currentEntryIso).getTime()) {
      setErrorMsg('A data/hora de saída não pode ser anterior à data/hora de entrada.');
      return;
    }

    const finalVal = isCustomAmount ? Math.max(0, totalAmount || 0) : pricing.totalAccrued;
    let finalAttachments = [...attachments];

    setIsSubmitting(true);
    try {
      if (alsoGeneratePdf) {
        const { blob, fileName } = generateVehicleReceiptPdf({
          ...vehicle,
          entryTime: currentEntryIso,
          exitTime: currentExitIso,
          dailyRate,
          totalAmount: finalVal,
          status: 'exited',
          notes: exitNotes ? (vehicle.notes ? `${vehicle.notes} | Saída: ${exitNotes}` : `Saída: ${exitNotes}`) : vehicle.notes
        });
        const receiptAttachment = await createPdfAttachmentFromBlob(blob, fileName, {
          category: 'vehicle_exit',
          vehicleId: vehicle.id,
          spotNumber: spot.spotNumber,
          plate: vehicle.plate
        });
        finalAttachments = [...finalAttachments, receiptAttachment];
      }
      onSubmitExit(spot.spotNumber, exitNotes, finalVal, dailyRate, currentExitIso, currentEntryIso, finalAttachments);
      setExitNotes('');
      onClose();
    } catch {
      setErrorMsg('Não foi possível gerar ou salvar o comprovante em PDF. Tente confirmar a saída novamente.');
    } finally {
      setIsSubmitting(false);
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
          <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
            <ArrowRightLeft className="w-5 h-5 stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 tracking-tight truncate">Registrar Saída de Veículo</h3>
            <p className="text-xs text-slate-500 truncate">Liberação da Vaga #{String(spot.spotNumber).padStart(3, '0')}</p>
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
      <div className="p-4 sm:p-6 space-y-5">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
          
          {/* Vehicle Info Box */}
          <div className="bg-[#f8f9fb] border border-[#e6e8ec] text-slate-900 p-4 rounded-xl space-y-3">
            <div className="flex items-center justify-between border-b border-[#e6e8ec] pb-2">
              <span className="text-xs text-slate-500 font-mono font-semibold tabular-nums">VAGA #{String(spot.spotNumber).padStart(3, '0')}</span>
              <span className="px-2.5 py-0.5 bg-[#eaf6f0] text-[#0f7a47] border border-[#cde8d9] font-mono font-bold text-sm rounded-md tracking-wider">
                {vehicle.plate}
              </span>
            </div>

            <div>
              <h4 className="font-bold text-base text-slate-900">{vehicle.model}</h4>
              <p className="text-xs text-slate-500">{vehicle.vehicleType}</p>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-[#e6e8ec]">
              <div>
                <span className="text-slate-400 block text-[10px]">MOTORISTA</span>
                <span className="font-semibold text-slate-800">{vehicle.driverName || 'Não informado'}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">EMPRESA</span>
                <span className="font-semibold text-slate-800">{vehicle.companyName || '-'}</span>
              </div>
            </div>
          </div>

          {/* Time Analysis Card with Editable Entry and Exit */}
          <div className="bg-amber-50 border border-amber-300/80 p-4 rounded-xl space-y-3 text-xs">
            <div className="flex items-center justify-between pb-1 border-b border-amber-200/80">
              <span className="font-extrabold text-amber-950 uppercase flex items-center gap-1.5 text-[11px]">
                <Clock className="w-3.5 h-3.5 text-amber-700" />
                <span>Datas e Horários (Entrada e Saída)</span>
              </span>
              <span className="text-[10px] text-amber-800 font-semibold">
                Altere caso precise corrigir
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Entrada */}
              <div className="bg-white p-2.5 rounded-lg border border-amber-200">
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[10px] font-bold text-slate-700 uppercase flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-slate-500" />
                    Data/Hora de Entrada:
                  </label>
                  <button
                    type="button"
                    onClick={() => handleEntryTimeChange(toLocalDatetimeInputValue(vehicle.entryTime))}
                    className="text-[10px] text-amber-700 hover:text-amber-900 font-semibold underline cursor-pointer"
                    title="Restaurar data original de entrada"
                  >
                    Original
                  </button>
                </div>
                <input
                  type="datetime-local"
                  required
                  value={entryTime}
                  onChange={e => handleEntryTimeChange(e.target.value)}
                  className="w-full px-2 py-1 bg-slate-50 border border-slate-300 rounded text-xs font-bold text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                />
              </div>

              {/* Saída */}
              <div className="bg-white p-2.5 rounded-lg border border-rose-200">
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[10px] font-bold text-rose-800 uppercase flex items-center gap-1">
                    <Clock className="w-3 h-3 text-rose-600" />
                    Data/Hora de Saída:
                  </label>
                  <button
                    type="button"
                    onClick={() => handleExitTimeChange(toLocalDatetimeInputValue(new Date()))}
                    className="text-[10px] text-rose-700 hover:text-rose-900 font-bold underline cursor-pointer"
                    title="Definir horário atual"
                  >
                    Agora
                  </button>
                </div>
                <input
                  type="datetime-local"
                  required
                  value={exitTime}
                  onChange={e => handleExitTimeChange(e.target.value)}
                  className="w-full px-2 py-1 bg-rose-50/50 border border-rose-300 rounded text-xs font-bold text-rose-950 focus:outline-hidden focus:ring-1 focus:ring-rose-500"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-amber-200/80 flex items-center justify-between text-xs">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-slate-800">Tempo Total em Pátio:</span>
                <span className="font-extrabold text-amber-950 bg-amber-200/90 px-2 py-0.5 rounded-md border border-amber-300">
                  {durationText}
                </span>
              </div>
              <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100/80 px-2 py-0.5 rounded-md border border-emerald-200">
                {pricing.billedDays} {pricing.billedDays === 1 ? 'diária' : 'diárias'}
              </span>
            </div>
          </div>

          {/* CÁLCULO FINANCEIRO: DIÁRIA, SEMANA, MÊS & COBRANÇA DE SAÍDA */}
          <div className="bg-gradient-to-br from-emerald-50 via-slate-50 to-amber-50/40 p-4 rounded-xl border-2 border-emerald-500/30 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-black">
                  <DollarSign className="w-4 h-4 stroke-[2.5]" />
                </div>
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-emerald-950">
                    Cálculo de Diárias & Cobrança
                  </h4>
                  <p className="text-[10px] text-slate-600 font-medium">
                    {pricing.billedDays} {pricing.billedDays === 1 ? 'diária faturada' : 'diárias faturadas'} ({durationText})
                  </p>
                </div>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-slate-500 font-bold block uppercase">Diária Aplicada</span>
                <span className="text-xs font-black text-slate-900">{formatCurrency(dailyRate)}/dia</span>
              </div>
            </div>

            {/* Demonstrativo Calculado: Dia, Semana, Mês */}
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="bg-white p-2 rounded-lg border border-slate-200">
                <span className="text-[10px] font-bold text-slate-500 uppercase block">1 Dia</span>
                <span className="font-black text-slate-800 text-xs">{formatCurrency(pricing.dailyRate)}</span>
              </div>
              <div className="bg-white p-2 rounded-lg border border-slate-200">
                <span className="text-[10px] font-bold text-slate-500 uppercase block">1 Semana (7d)</span>
                <span className="font-black text-amber-800 text-xs">{formatCurrency(pricing.weeklyRate)}</span>
              </div>
              <div className="bg-white p-2 rounded-lg border border-slate-200">
                <span className="text-[10px] font-bold text-slate-500 uppercase block">1 Mês (30d)</span>
                <span className="font-black text-emerald-800 text-xs">{formatCurrency(pricing.monthlyRate)}</span>
              </div>
            </div>

            {/* Total Cobrado Field */}
            <div className="bg-white p-3 rounded-xl border border-emerald-300 flex items-center justify-between gap-3">
              <div>
                <span className="text-xs font-black text-emerald-950 block uppercase">
                  Valor Total a Cobrar:
                </span>
                <span className="text-[10px] text-slate-500 font-medium">
                  {isCustomAmount ? 'Valor ajustado manualmente' : `Calculado: ${pricing.billedDays} diária(s) × ${formatCurrency(dailyRate)}`}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative w-36">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 font-bold text-slate-500 text-xs">R$</span>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={isNaN(totalAmount) ? '' : totalAmount}
                    onChange={e => {
                      setIsCustomAmount(true);
                      const val = parseFloat(e.target.value);
                      setTotalAmount(isNaN(val) ? 0 : Math.max(0, val));
                    }}
                    className="w-full pl-8 pr-2 py-1.5 bg-emerald-50/50 border border-emerald-400 rounded-lg text-sm font-black text-emerald-900 focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                {isCustomAmount && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsCustomAmount(false);
                      setTotalAmount(pricing.totalAccrued);
                    }}
                    className="text-[10px] text-slate-500 hover:text-slate-800 underline cursor-pointer"
                  >
                    Resetar
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Exit Notes */}
          <div>
            <label className="block text-xs font-semibold uppercase text-slate-700 mb-1">
              Observações no Checklist de Saída (Opcional)
            </label>
            <input
              type="text"
              placeholder="Ex: Lacrado, notas fiscais entregues, sem avarias..."
              value={exitNotes}
              onChange={e => setExitNotes(e.target.value)}
              className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 focus:ring-2 focus:ring-rose-500"
            />
          </div>

          {/* Anexos PDF na Saída */}
          <PdfAttachmentField
            attachments={attachments}
            onChange={setAttachments}
            label="Anexar Relatório em PDF na Saída (Opcional)"
            category="vehicle_exit"
            spotNumber={spot.spotNumber}
            plate={vehicle.plate}
            vehicleId={vehicle.id}
            compact
          />

          {/* Warning */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              Ao confirmar a saída, a <strong>Vaga #{spot.spotNumber}</strong> ficará livre imediatamente e este registro será movido para o <strong>Histórico de Movimentações</strong>.
            </span>
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-700 font-semibold text-sm rounded-xl transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => handleConfirmExit(true)}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-white font-bold text-sm rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-1.5"
              title="Confirmar saída e baixar comprovante em PDF"
            >
              <Download className="w-4 h-4 stroke-[2.5]" />
              <span>{isSubmitting ? 'Salvando...' : 'Confirmar + PDF'}</span>
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => handleConfirmExit(false)}
              id="btn-confirmar-saida-modal"
              className="px-5 py-2 bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white font-bold text-sm rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-2"
            >
              <Check className="w-4 h-4 stroke-[2.5]" />
              <span>{isSubmitting ? 'Confirmando...' : 'Confirmar Saída'}</span>
            </button>
          </div>

        </div>
    </section>
  );
};

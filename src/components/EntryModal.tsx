import React, { useState, useEffect } from 'react';
import { VehicleType, VehicleRecord, PdfAttachment } from '../types';
import { formatCurrency, DEFAULT_DAILY_RATE, MIN_DAILY_RATE, validateDailyRate, toLocalDatetimeInputValue, fromLocalDatetimeInputValue } from '../utils/pricing';
import { ArrowLeft, Truck, Calendar, Check, AlertCircle, DollarSign, Clock } from 'lucide-react';
import { PdfAttachmentField } from './PdfAttachmentField';

interface EntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  preselectedSpotNumber?: number;
  availableSpots: number[]; // 1 to 1000
  onSubmitEntry: (vehicle: Omit<VehicleRecord, 'id' | 'status'>) => void;
}

export const EntryModal: React.FC<EntryModalProps> = ({
  isOpen,
  onClose,
  preselectedSpotNumber,
  availableSpots,
  onSubmitEntry
}) => {
  const [spotNumber, setSpotNumber] = useState<number>(1);
  const [plate, setPlate] = useState('');
  const [model, setModel] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [entryTime, setEntryTime] = useState('');
  const [dailyRate, setDailyRate] = useState<number>(DEFAULT_DAILY_RATE);
  const [notes, setNotes] = useState('');
  const [attachments, setAttachments] = useState<PdfAttachment[]>([]);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (isOpen) {
      if (preselectedSpotNumber && availableSpots.includes(preselectedSpotNumber)) {
        setSpotNumber(preselectedSpotNumber);
      } else if (availableSpots.length > 0) {
        setSpotNumber(availableSpots[0]);
      }
      setPlate('');
      setModel('');
      setCompanyName('');
      setEntryTime(toLocalDatetimeInputValue(new Date()));
      setDailyRate(DEFAULT_DAILY_RATE);
      setNotes('');
      setAttachments([]);
      setErrorMsg('');
    }
  }, [isOpen, preselectedSpotNumber, availableSpots]);

  if (!isOpen) return null;

  const handlePlateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Auto uppercase and formatting
    let val = e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (val.length > 8) val = val.slice(0, 8);
    setPlate(val);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!plate.trim()) {
      setErrorMsg('Por favor, informe a placa do veículo.');
      return;
    }
    if (!model.trim()) {
      setErrorMsg('Por favor, informe o modelo do veículo.');
      return;
    }
    if (!spotNumber || !availableSpots.includes(spotNumber)) {
      setErrorMsg('A vaga selecionada não está disponível.');
      return;
    }

    const rateValidation = validateDailyRate(dailyRate);
    if (!rateValidation.isValid) {
      setErrorMsg(rateValidation.error || 'Insira um valor válido. O valor mínimo é de R$ 2,00 por diária.');
      return;
    }

    const entryIso = fromLocalDatetimeInputValue(entryTime);

    const syncedAttachments = attachments.map(a => ({
      ...a,
      spotNumber,
      plate: plate.trim().toUpperCase()
    }));

    onSubmitEntry({
      spotNumber,
      plate: plate.trim(),
      model: model.trim(),
      companyName: companyName.trim() || 'Frota / Terceiro',
      entryTime: entryIso,
      dailyRate: Math.max(MIN_DAILY_RATE, dailyRate),
      notes: notes.trim(),
      attachments: syncedAttachments
    });

    onClose();
  };

  const weeklyCalc = (dailyRate || 0) * 7;
  const monthlyCalc = (dailyRate || 0) * 30;

  return (
    <section className="bg-white rounded-2xl border border-[#e6e8ec] w-full overflow-hidden">
      {/* Panel Header */}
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
            <Truck className="w-5 h-5 stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 tracking-tight truncate">Nova Entrada de Veículo</h3>
            <p className="text-xs text-slate-500 truncate">Controle de Vagas do Pátio</p>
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

      {/* Form */}
      <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-5">

          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Vaga Selection */}
          <div className="bg-amber-50/70 p-4 rounded-xl border border-amber-200">
            <label className="block text-xs font-bold uppercase tracking-wider text-amber-900 mb-1.5">
              Escolha a Vaga
            </label>
            <div className="flex items-center gap-3">
              <select
                value={spotNumber}
                onChange={e => setSpotNumber(Number(e.target.value))}
                className="w-full sm:w-64 px-3.5 py-2 bg-white border border-amber-300 rounded-xl text-sm font-bold text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
              >
                {availableSpots.map(num => (
                  <option key={`opt-spot-${num}`} value={num}>
                    VAGA #{String(num).padStart(3, '0')} (Livre)
                  </option>
                ))}
              </select>
              <span className="text-xs text-amber-800 font-medium">
                {availableSpots.length} vagas livres
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            
            {/* Placa */}
            <div>
              <label className="block text-xs font-extrabold uppercase text-slate-700 mb-1">
                Placa do Veículo *
              </label>
              <div className="relative">
                <input
                  type="text"
                  placeholder="Ex: ABC1D23 ou ABC-1234"
                  value={plate}
                  onChange={handlePlateChange}
                  required
                  className="w-full px-3.5 py-2.5 bg-[#f8f9fb] text-slate-900 font-mono font-bold text-base rounded-xl border border-[#e6e8ec] tracking-wider focus:outline-hidden focus:ring-2 focus:ring-[#0f7a47]/20 focus:border-[#0f7a47] placeholder-slate-400 uppercase"
                />
              </div>
            </div>

            {/* Modelo */}
            <div>
              <label className="block text-xs font-extrabold uppercase text-slate-700 mb-1">
                Modelo do Veículo *
              </label>
              <input
                type="text"
                placeholder="Ex: Volvo FH 540, Scania R450..."
                value={model}
                onChange={e => setModel(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 font-semibold focus:ring-2 focus:ring-amber-500"
              />
            </div>

          </div>

          {/* Empresa / Cliente */}
          <div>
            <label className="block text-xs font-semibold uppercase text-slate-700 mb-1">
              Empresa / Cliente / Frota
            </label>
            <input
              type="text"
              placeholder="Ex: Frota Própria, Transportadora ou Cliente"
              value={companyName}
              onChange={e => setCompanyName(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 focus:ring-2 focus:ring-amber-500"
            />
          </div>

          {/* Data e Hora de Entrada */}
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-black uppercase text-slate-700 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-amber-600" />
                <span>Data e Hora de Entrada *</span>
              </label>
              <button
                type="button"
                onClick={() => setEntryTime(toLocalDatetimeInputValue(new Date()))}
                className="text-[11px] text-amber-700 hover:text-amber-800 font-bold flex items-center gap-1 cursor-pointer bg-white px-2 py-0.5 rounded border border-amber-200 hover:border-amber-300"
              >
                <Clock className="w-3 h-3 text-amber-600" />
                <span>Agora</span>
              </button>
            </div>
            <input
              type="datetime-local"
              required
              value={entryTime}
              onChange={e => setEntryTime(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
            />
          </div>

          {/* Valor da Diária & Cálculos (Dia, Semana, Mês) */}
          <div className="bg-gradient-to-br from-amber-50/90 to-amber-100/50 p-4 rounded-xl border border-amber-300/80 space-y-3">
            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-amber-950 flex items-center gap-1.5">
                <DollarSign className="w-4 h-4 text-amber-700" />
                <span>Valor da Diária (R$ por dia) *</span>
              </label>
              <p className="text-[11px] text-amber-900 font-medium mt-0.5">
                Define o valor por diária para cálculo automático por dia, semana ou mês. <strong className="font-bold text-amber-950 uppercase">VALOR MÍNIMO DE 2 REAIS</strong>
              </p>
            </div>

            {/* Input */}
            <div>
              <div className="flex items-center gap-3">
                <div className="relative w-full sm:w-56">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 font-bold text-sm">
                    R$
                  </span>
                  <input
                    type="number"
                    min={MIN_DAILY_RATE}
                    step="0.5"
                    value={isNaN(dailyRate) ? '' : dailyRate}
                    onChange={e => setDailyRate(parseFloat(e.target.value))}
                    required
                    className={`w-full pl-10 pr-3 py-2 bg-white border rounded-xl text-base font-extrabold focus:ring-2 focus:outline-hidden ${
                      isNaN(dailyRate) || dailyRate < MIN_DAILY_RATE
                        ? 'border-rose-400 text-rose-900 focus:ring-rose-500'
                        : 'border-amber-400 text-slate-900 focus:ring-amber-500'
                    }`}
                  />
                </div>
                <span className="text-xs font-semibold text-amber-900">
                  / diária (24 horas)
                </span>
              </div>

              {/* Validation Warning when less than 2 reais */}
              {(isNaN(dailyRate) || dailyRate < MIN_DAILY_RATE) && (
                <div className="mt-1.5 flex items-center gap-1.5 text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-lg">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>Insira um valor válido. Mínimo de 2 reais (R$ 2,00).</span>
                </div>
              )}
            </div>

            {/* Live Calculation Cards for Dia, Semana, Mês */}
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-amber-300/60 text-center">
              <div className="bg-white/90 p-2 rounded-lg border border-amber-200">
                <span className="text-[10px] font-bold text-slate-500 uppercase block">1 Dia (Diária)</span>
                <span className="text-sm font-black text-slate-900">{formatCurrency(dailyRate)}</span>
              </div>
              <div className="bg-white/90 p-2 rounded-lg border border-amber-200">
                <span className="text-[10px] font-bold text-slate-500 uppercase block">1 Semana (7d)</span>
                <span className="text-sm font-black text-amber-800">{formatCurrency(weeklyCalc)}</span>
              </div>
              <div className="bg-white/90 p-2 rounded-lg border border-amber-200">
                <span className="text-[10px] font-bold text-slate-500 uppercase block">1 Mês (30d)</span>
                <span className="text-sm font-black text-emerald-800">{formatCurrency(monthlyCalc)}</span>
              </div>
            </div>
          </div>

          {/* Observações / Carga */}
          <div>
            <label className="block text-xs font-semibold uppercase text-slate-700 mb-1">
              Descrição da Carga ou Observações
            </label>
            <textarea
              rows={2}
              placeholder="Ex: Carga paletizada, lacre 48921, saída prevista para 18h..."
              value={notes}
              onChange={e => setNotes(e.target.value)}
              className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 focus:ring-2 focus:ring-amber-500"
            />
          </div>

          {/* Anexar Relatório em PDF */}
          <PdfAttachmentField
            attachments={attachments}
            onChange={setAttachments}
            category="vehicle_entry"
            spotNumber={spotNumber}
            plate={plate.trim().toUpperCase() || undefined}
          />

          {/* Footer Actions */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-sm rounded-xl transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              id="btn-confirmar-entrada"
              className="px-6 py-2 bg-[#0f7a47] hover:bg-[#0c653a] text-white font-semibold text-sm rounded-xl transition-all cursor-pointer flex items-center gap-2"
            >
              <Check className="w-4 h-4 stroke-[2.5]" />
              <span>Confirmar Entrada na Vaga #{spotNumber}</span>
            </button>
          </div>

        </form>
    </section>
  );
};

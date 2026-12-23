import React, { useState, useEffect } from 'react';
import { YardSpot, VehicleRecord, PdfAttachment } from '../types';
import { formatDateTime, formatDuration, generateVehicleReceiptPdf } from '../utils/pdfGenerator';
import { formatCurrency, calculatePricing, DEFAULT_DAILY_RATE, MIN_DAILY_RATE, validateDailyRate, toLocalDatetimeInputValue, fromLocalDatetimeInputValue } from '../utils/pricing';
import { X, Edit2, Truck, User, Calendar, MapPin, Tag, ArrowRightLeft, Save, AlertCircle, Trash2, DollarSign, Calculator, Clock, Download } from 'lucide-react';
import { ConfirmModal } from './ConfirmModal';
import { PdfAttachmentField } from './PdfAttachmentField';

interface SpotDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  spot: YardSpot | null;
  availableSpots: number[]; // Free spots for relocating
  onUpdateVehicle: (updatedVehicle: VehicleRecord) => void;
  onRelocateVehicle: (currentSpot: number, newSpot: number) => void;
  onOpenExitModal: (spot: YardSpot) => void;
  onDeleteVehicle?: (spotNumber: number) => void;
}

export const SpotDetailsModal: React.FC<SpotDetailsModalProps> = ({
  isOpen,
  onClose,
  spot,
  availableSpots,
  onUpdateVehicle,
  onRelocateVehicle,
  onOpenExitModal,
  onDeleteVehicle
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [isRelocating, setIsRelocating] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [targetSpot, setTargetSpot] = useState<number>(1);
  const [selectedPeriodTab, setSelectedPeriodTab] = useState<'all' | 'day' | 'week' | 'month' | 'accrued'>('all');

  // Edit fields
  const [plate, setPlate] = useState('');
  const [model, setModel] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [entryTime, setEntryTime] = useState('');
  const [dailyRate, setDailyRate] = useState<number>(DEFAULT_DAILY_RATE);
  const [notes, setNotes] = useState('');
  const [editErrorMsg, setEditErrorMsg] = useState('');

  useEffect(() => {
    if (spot && spot.currentVehicle) {
      const v = spot.currentVehicle;
      setPlate(v.plate);
      setModel(v.model);
      setCompanyName(v.companyName || '');
      setEntryTime(toLocalDatetimeInputValue(v.entryTime));
      setDailyRate(v.dailyRate ?? DEFAULT_DAILY_RATE);
      setNotes(v.notes || '');
      setEditErrorMsg('');
      setIsEditing(false);
      setIsRelocating(false);
      if (availableSpots.length > 0) {
        setTargetSpot(availableSpots[0]);
      }
    }
  }, [spot, availableSpots]);

  if (!isOpen || !spot || !spot.currentVehicle) return null;

  const vehicle = spot.currentVehicle;
  const currentDailyRate = vehicle.dailyRate ?? DEFAULT_DAILY_RATE;
  const pricing = calculatePricing(vehicle.entryTime, undefined, currentDailyRate);

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    setEditErrorMsg('');

    if (!plate.trim()) {
      setEditErrorMsg('Por favor, informe a placa do veículo.');
      return;
    }
    if (!model.trim()) {
      setEditErrorMsg('Por favor, informe o modelo do veículo.');
      return;
    }

    const rateValidation = validateDailyRate(dailyRate);
    if (!rateValidation.isValid) {
      setEditErrorMsg(rateValidation.error || 'Insira um valor válido. O valor mínimo da diária é de R$ 2,00.');
      return;
    }

    const entryIso = fromLocalDatetimeInputValue(entryTime, vehicle.entryTime);

    const updated: VehicleRecord = {
      ...vehicle,
      plate: plate.toUpperCase().trim(),
      model: model.trim(),
      companyName: companyName.trim(),
      entryTime: entryIso,
      dailyRate: Math.max(MIN_DAILY_RATE, dailyRate),
      notes: notes.trim()
    };
    onUpdateVehicle(updated);
    setEditErrorMsg('');
    setIsEditing(false);
  };

  const handleConfirmRelocate = () => {
    if (targetSpot && availableSpots.includes(targetSpot)) {
      onRelocateVehicle(spot.spotNumber, targetSpot);
      onClose();
    }
  };

  return (
    <section className="bg-white rounded-2xl border border-[#e6e8ec] w-full overflow-hidden">
      {/* Header */}
      <div className="px-4 sm:px-6 py-4 bg-white border-b border-[#e6e8ec] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="px-2.5 py-1 bg-[#eaf6f0] border border-[#cde8d9] text-[#0f7a47] font-mono font-bold text-xs rounded-lg tabular-nums shrink-0">
            VAGA #{String(spot.spotNumber).padStart(3, '0')}
          </span>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 font-mono tracking-tight truncate">{vehicle.plate}</h3>
            <p className="text-xs text-slate-500 truncate">{vehicle.model}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 rounded-lg border border-[#e6e8ec] bg-white hover:bg-[#f4f5f7] text-slate-600 hover:text-slate-900 text-xs font-semibold transition-colors cursor-pointer shrink-0 inline-flex items-center gap-1.5"
        >
          <X className="w-3.5 h-3.5" />
          <span>Voltar</span>
        </button>
      </div>

      <div className="p-4 sm:p-6 space-y-5">
        {/* Inline Delete Confirmation */}
        <ConfirmModal
          isOpen={isConfirmingDelete}
          title="Excluir Veículo e Liberar Vaga"
          message={`Tem certeza que deseja EXCLUIR a placa ${vehicle?.plate} e cancelar o registro da Vaga #${spot.spotNumber}?`}
          confirmLabel="Sim, Excluir Placa"
          cancelLabel="Cancelar"
          variant="danger"
          onConfirm={() => {
            if (onDeleteVehicle) {
              onDeleteVehicle(spot.spotNumber);
              setIsConfirmingDelete(false);
              onClose();
            }
          }}
          onClose={() => setIsConfirmingDelete(false)}
        />

          {/* VIEW MODE */}
          {!isEditing && !isRelocating && (
            <div className="space-y-4">
              
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-400 block font-semibold uppercase text-[10px]">Placa:</span>
                  <span className="text-sm font-mono font-extrabold text-slate-900">{vehicle.plate}</span>
                </div>
                <div>
                  <span className="text-slate-400 block font-semibold uppercase text-[10px]">Modelo:</span>
                  <span className="font-bold text-slate-800">{vehicle.model}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400 block font-semibold uppercase text-[10px]">Empresa / Frota:</span>
                  <span className="font-semibold text-slate-800">{vehicle.companyName || '-'}</span>
                </div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Entrada no Pátio:</span>
                  <span className="font-semibold text-slate-800">{formatDateTime(vehicle.entryTime)}</span>
                </div>
                <div className="flex items-center justify-between text-amber-900 pt-2 border-t border-slate-100">
                  <span className="font-bold text-slate-900">Tempo de Permanência:</span>
                  <span className="font-extrabold bg-amber-100 px-2.5 py-0.5 rounded-md text-amber-900">
                    {formatDuration(vehicle.entryTime)}
                  </span>
                </div>
              </div>

              {/* CARD DE VALORES: DIÁRIA, SEMANA, MÊS E TOTAL ACUMULADO */}
              <div className="bg-gradient-to-br from-amber-500/10 via-amber-400/5 to-slate-50 p-4 rounded-2xl border border-amber-300 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center font-black">
                      <DollarSign className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-black uppercase tracking-wider text-amber-950">
                        Valores & Cobrança da Diária
                      </h4>
                      <p className="text-[11px] text-slate-600 font-medium">
                        Cálculo automático de permanência no pátio
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 bg-amber-600 text-white font-extrabold text-xs rounded-lg shadow-xs">
                    {formatCurrency(pricing.dailyRate)} / dia
                  </span>
                </div>

                {/* Grid Comparativo: Dia, Semana, Mês e Acumulado Atual */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-center">
                  <div className="bg-white p-2.5 rounded-xl border border-amber-200 shadow-xs">
                    <span className="text-[10px] font-bold text-slate-500 uppercase block mb-0.5">1 Dia (Diária)</span>
                    <span className="text-sm font-black text-slate-900">{formatCurrency(pricing.dailyRate)}</span>
                    <span className="text-[9px] text-slate-400 block mt-0.5">24 horas</span>
                  </div>

                  <div className="bg-white p-2.5 rounded-xl border border-amber-200 shadow-xs">
                    <span className="text-[10px] font-bold text-slate-500 uppercase block mb-0.5">1 Semana</span>
                    <span className="text-sm font-black text-amber-800">{formatCurrency(pricing.weeklyRate)}</span>
                    <span className="text-[9px] text-amber-700 font-semibold block mt-0.5">7 dias</span>
                  </div>

                  <div className="bg-white p-2.5 rounded-xl border border-amber-200 shadow-xs">
                    <span className="text-[10px] font-bold text-slate-500 uppercase block mb-0.5">1 Mês</span>
                    <span className="text-sm font-black text-emerald-800">{formatCurrency(pricing.monthlyRate)}</span>
                    <span className="text-[9px] text-emerald-700 font-semibold block mt-0.5">30 dias</span>
                  </div>

                  <div className="bg-gradient-to-br from-amber-500 to-amber-600 text-white p-2.5 rounded-xl shadow-xs">
                    <span className="text-[10px] font-bold text-amber-100 uppercase block mb-0.5">Acumulado Hoje</span>
                    <span className="text-sm font-black text-white">{formatCurrency(pricing.totalAccrued)}</span>
                    <span className="text-[9px] text-amber-200 font-bold block mt-0.5">
                      {pricing.billedDays} {pricing.billedDays === 1 ? 'diária' : 'diárias'}
                    </span>
                  </div>
                </div>
              </div>

              {vehicle.notes && (
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                  <span className="text-slate-400 block font-bold uppercase text-[10px] mb-1">Observações / Carga:</span>
                  <p className="text-slate-700 font-medium">{vehicle.notes}</p>
                </div>
              )}

              {/* PDF Attachments for this Vehicle */}
              <PdfAttachmentField
                attachments={vehicle.attachments || []}
                onChange={(updatedList: PdfAttachment[]) => {
                  onUpdateVehicle({
                    ...vehicle,
                    attachments: updatedList
                  });
                }}
                label="Relatórios em PDF Anexados"
                category="vehicle_entry"
                spotNumber={spot.spotNumber}
                plate={vehicle.plate}
                vehicleId={vehicle.id}
                compact
              />

              {/* Action Buttons */}
              <div className="pt-3 border-t border-slate-200 flex flex-wrap gap-2">
                <button
                  onClick={() => setIsEditing(true)}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Editar Dados</span>
                </button>

                <button
                  onClick={() => setIsRelocating(true)}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>Trocar Vaga</span>
                </button>

                <button
                  onClick={() => generateVehicleReceiptPdf(vehicle)}
                  className="px-3.5 py-2 bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-xs rounded-xl border border-amber-300 transition-colors cursor-pointer flex items-center gap-1.5"
                  title="Baixar relatório individual em PDF deste veículo"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Relatório PDF</span>
                </button>

                {onDeleteVehicle && (
                  <button
                    onClick={() => setIsConfirmingDelete(true)}
                    className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs rounded-xl border border-rose-200 transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Excluir Placa</span>
                  </button>
                )}

                <button
                  onClick={() => {
                    onClose();
                    onOpenExitModal(spot);
                  }}
                  className="ml-auto px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Truck className="w-3.5 h-3.5" />
                  <span>Dar Saída</span>
                </button>
              </div>

            </div>
          )}

          {/* EDIT MODE */}
          {isEditing && (
            <form onSubmit={handleSaveEdit} className="space-y-4">
              <h4 className="text-sm font-extrabold text-slate-900">Editar Cadastro do Veículo</h4>
              {editErrorMsg && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{editErrorMsg}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Placa</label>
                  <input
                    type="text"
                    value={plate}
                    onChange={e => setPlate(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 border rounded-lg font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Modelo</label>
                  <input
                    type="text"
                    value={model}
                    onChange={e => setModel(e.target.value)}
                    className="w-full px-3 py-2 border rounded-lg"
                  />
                </div>
              </div>

              <div className="text-xs">
                <label className="block font-semibold text-slate-700 mb-1">Empresa / Frota</label>
                <input
                  type="text"
                  value={companyName}
                  onChange={e => setCompanyName(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg"
                />
              </div>

              {/* Data e Hora de Entrada */}
              <div className="text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-bold text-slate-700 uppercase text-[10px] flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-amber-600" />
                    Data e Hora de Entrada *
                  </label>
                  <button
                    type="button"
                    onClick={() => setEntryTime(toLocalDatetimeInputValue(new Date()))}
                    className="text-[10px] text-amber-700 hover:text-amber-800 font-bold underline cursor-pointer"
                  >
                    Agora
                  </button>
                </div>
                <input
                  type="datetime-local"
                  required
                  value={entryTime}
                  onChange={e => setEntryTime(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-amber-500"
                />
              </div>

              {/* Valor da Diária Edit */}
              <div className="bg-amber-50 p-3 rounded-xl border border-amber-300 space-y-2">
                <label className="block font-bold text-amber-950 uppercase text-[10px] flex items-center gap-1">
                  <DollarSign className="w-3.5 h-3.5 text-amber-700" />
                  Valor da Diária (R$/dia) * (mínimo R$ 2,00)
                </label>

                <div className="flex items-center gap-2">
                  <div className="relative w-36">
                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 font-bold text-slate-500 text-xs">R$</span>
                    <input
                      type="number"
                      min={MIN_DAILY_RATE}
                      step="0.5"
                      value={isNaN(dailyRate) ? '' : dailyRate}
                      onChange={e => setDailyRate(parseFloat(e.target.value))}
                      className={`w-full pl-8 pr-2 py-1.5 bg-white border rounded-lg text-xs font-black ${
                        isNaN(dailyRate) || dailyRate < MIN_DAILY_RATE
                          ? 'border-rose-400 text-rose-900'
                          : 'border-amber-400 text-slate-900'
                      }`}
                    />
                  </div>
                  <span className="text-[11px] text-amber-900 font-semibold">
                    Semana: {formatCurrency(isNaN(dailyRate) ? 0 : dailyRate * 7)} • Mês: {formatCurrency(isNaN(dailyRate) ? 0 : dailyRate * 30)}
                  </span>
                </div>
                {(isNaN(dailyRate) || dailyRate < MIN_DAILY_RATE) && (
                  <p className="text-[10px] text-rose-600 font-bold mt-1">
                    Insira um valor válido. Mínimo de 2 reais (R$ 2,00).
                  </p>
                )}
              </div>

              <div className="text-xs">
                <label className="block font-semibold text-slate-700 mb-1">Observações</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg"
                />
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-3 py-1.5 bg-slate-100 text-slate-700 font-semibold text-xs rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#0f7a47] hover:bg-[#0c653a] text-white font-semibold text-xs rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Salvar Alterações</span>
                </button>
              </div>
            </form>
          )}

          {/* RELOCATE MODE */}
          {isRelocating && (
            <div className="space-y-4">
              <h4 className="text-sm font-extrabold text-slate-900">Mover Veículo para Outra Vaga</h4>
              <p className="text-xs text-slate-600">
                Transferir o veículo da <strong>Vaga #{spot.spotNumber}</strong> para uma nova vaga livre:
              </p>

              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200">
                <label className="block text-xs font-bold text-amber-900 mb-1">Selecione a Nova Vaga Livre:</label>
                <select
                  value={targetSpot}
                  onChange={e => setTargetSpot(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg text-sm font-bold"
                >
                  {availableSpots.map(num => (
                    <option key={`target-opt-${num}`} value={num}>
                      VAGA #{String(num).padStart(3, '0')} (Livre)
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  onClick={() => setIsRelocating(false)}
                  className="px-3 py-1.5 bg-slate-100 text-slate-700 font-semibold text-xs rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleConfirmRelocate}
                  className="px-4 py-1.5 bg-amber-600 text-white font-bold text-xs rounded-lg"
                >
                  Confirmar Transferência de Vaga
                </button>
              </div>
            </div>
          )}

        </div>
    </section>
  );
};

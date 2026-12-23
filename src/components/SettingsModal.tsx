import React, { useState, useEffect, useMemo } from 'react';
import {
  Settings,
  ArrowLeft,
  Check,
  AlertCircle,
  ShieldCheck,
  Minus,
  Plus,
  LayoutGrid,
  Truck
} from 'lucide-react';
import { YardSpot } from '../types';
import {
  MIN_YARD_CAPACITY,
  MAX_YARD_CAPACITY,
  getHighestOccupiedSpot
} from '../utils/storage';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  spots: YardSpot[];
  currentCapacity: number;
  onSaveCapacity: (nextCapacity: number) => { ok: boolean; error?: string };
  onOpenBackupModal: () => void;
}

const CAPACITY_PRESETS = [50, 100, 200, 500, 1000, 2000];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  spots,
  currentCapacity,
  onSaveCapacity,
  onOpenBackupModal
}) => {
  const [capacityInput, setCapacityInput] = useState<string>(String(currentCapacity));
  const [errorMsg, setErrorMsg] = useState('');

  const occupiedSpots = useMemo(
    () => spots.filter(s => s.status === 'occupied'),
    [spots]
  );
  const highestOccupied = useMemo(() => getHighestOccupiedSpot(spots), [spots]);
  const effectiveMin = Math.max(MIN_YARD_CAPACITY, occupiedSpots.length);

  useEffect(() => {
    if (isOpen) {
      setCapacityInput(String(currentCapacity));
      setErrorMsg('');
    }
  }, [isOpen, currentCapacity]);

  if (!isOpen) return null;

  const parsedValue = parseInt(capacityInput, 10);
  const isValidNumber = !Number.isNaN(parsedValue) && parsedValue >= MIN_YARD_CAPACITY && parsedValue <= MAX_YARD_CAPACITY;
  const isBelowOccupiedCount = !Number.isNaN(parsedValue) && parsedValue < occupiedSpots.length;
  const overflowCount = isValidNumber && !isBelowOccupiedCount
    ? occupiedSpots.filter(s => s.spotNumber > parsedValue).length
    : 0;
  const delta = isValidNumber ? parsedValue - currentCapacity : 0;

  const handleStep = (step: number) => {
    const base = Number.isNaN(parsedValue) ? currentCapacity : parsedValue;
    const next = Math.max(MIN_YARD_CAPACITY, Math.min(MAX_YARD_CAPACITY, base + step));
    setCapacityInput(String(next));
    setErrorMsg('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (Number.isNaN(parsedValue)) {
      setErrorMsg('Informe um número inteiro válido de vagas.');
      return;
    }

    if (parsedValue < MIN_YARD_CAPACITY || parsedValue > MAX_YARD_CAPACITY) {
      setErrorMsg(`A quantidade de vagas deve estar entre ${MIN_YARD_CAPACITY} e ${MAX_YARD_CAPACITY.toLocaleString('pt-BR')}.`);
      return;
    }

    const result = onSaveCapacity(parsedValue);
    if (!result.ok) {
      setErrorMsg(result.error || 'Não foi possível atualizar a quantidade de vagas.');
      return;
    }
    onClose();
  };

  return (
    <section className="bg-white rounded-2xl w-full border border-[#e6e8ec] overflow-hidden flex flex-col">
      {/* Clean Light Horizon Header */}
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
          <div className="w-10 h-10 rounded-xl bg-[#eaf6f0] border border-[#cde8d9] flex items-center justify-center text-[#0f7a47] shrink-0">
            <Settings className="w-5 h-5 stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 tracking-tight truncate">
              Configurações do Pátio
            </h3>
            <p className="text-xs text-slate-500 truncate">
              Ajuste a capacidade total de vagas disponíveis
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Voltar"
          className="px-3 py-1.5 rounded-lg border border-[#e6e8ec] bg-white hover:bg-[#f4f5f7] text-slate-600 hover:text-slate-900 text-xs font-semibold transition-colors cursor-pointer shrink-0"
        >
          Voltar
        </button>
      </div>

      <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-5">
          {/* Current Status Strip */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="p-3 rounded-xl bg-[#f8f9fb] border border-[#e6e8ec]">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <LayoutGrid className="w-3.5 h-3.5 text-slate-400" />
                <span>Total Atual</span>
              </div>
              <p className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">
                {currentCapacity.toLocaleString('pt-BR')}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-[#f8f9fb] border border-[#e6e8ec]">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <Truck className="w-3.5 h-3.5 text-[#0f7a47]" />
                <span>Ocupadas</span>
              </div>
              <p className="text-lg font-extrabold text-[#0f7a47] tabular-nums mt-0.5">
                {occupiedSpots.length.toLocaleString('pt-BR')}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-[#f8f9fb] border border-[#e6e8ec]">
              <div className="text-[11px] font-medium text-slate-500">
                Maior Ocupada
              </div>
              <p className="text-lg font-extrabold font-mono text-slate-900 tabular-nums mt-0.5">
                {highestOccupied > 0 ? `#${String(highestOccupied).padStart(3, '0')}` : '—'}
              </p>
            </div>
          </div>

          {/* Capacity Input Control */}
          <div className="space-y-3">
            <label
              htmlFor="input-yard-capacity"
              className="block text-xs font-bold text-slate-800"
            >
              Quantidade total de vagas no pátio
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleStep(-10)}
                aria-label="Diminuir 10 vagas"
                className="w-10 h-10 rounded-xl border border-[#e6e8ec] bg-white hover:bg-[#f4f5f7] text-slate-700 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <Minus className="w-4 h-4" />
              </button>

              <input
                id="input-yard-capacity"
                type="number"
                min={MIN_YARD_CAPACITY}
                max={MAX_YARD_CAPACITY}
                step={1}
                value={capacityInput}
                onChange={e => {
                  setCapacityInput(e.target.value);
                  setErrorMsg('');
                }}
                className={`flex-1 h-10 px-3.5 rounded-xl border bg-white text-center font-mono font-bold text-base tabular-nums focus:outline-none focus:ring-2 ${
                  isBelowOccupiedCount || (capacityInput !== '' && !isValidNumber)
                    ? 'border-rose-300 text-rose-700 focus:ring-rose-200'
                    : 'border-[#e6e8ec] text-slate-900 focus:border-[#0f7a47] focus:ring-[#0f7a47]/20'
                }`}
              />

              <button
                type="button"
                onClick={() => handleStep(10)}
                aria-label="Aumentar 10 vagas"
                className="w-10 h-10 rounded-xl border border-[#e6e8ec] bg-white hover:bg-[#f4f5f7] text-slate-700 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-400 mr-1">Atalhos:</span>
              {CAPACITY_PRESETS.map(preset => {
                const isSelected = parsedValue === preset;
                const willRelocate = preset >= occupiedSpots.length && preset < highestOccupied;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setCapacityInput(String(preset));
                      setErrorMsg('');
                    }}
                    title={
                      willRelocate
                        ? `Definir ${preset.toLocaleString('pt-BR')} vagas (realocará veículos acima da vaga #${preset})`
                        : `Definir ${preset.toLocaleString('pt-BR')} vagas`
                    }
                    className={`px-2.5 py-1 rounded-lg border text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#eaf6f0] border-[#65c18c] text-[#0f7a47]'
                        : 'bg-white border-[#e6e8ec] text-slate-700 hover:border-[#65c18c] hover:text-[#0f7a47] hover:bg-[#eaf6f0]/40'
                    }`}
                  >
                    {preset.toLocaleString('pt-BR')}
                  </button>
                );
              })}
            </div>

            {/* Subtle delta feedback */}
            {isValidNumber && !isBelowOccupiedCount && delta !== 0 && (
              <p className="text-xs text-slate-500 tabular-nums">
                {delta > 0
                  ? `Serão adicionadas +${delta.toLocaleString('pt-BR')} novas vagas livres (${currentCapacity + 1}–${parsedValue}).`
                  : `O pátio será ajustado para ${parsedValue.toLocaleString('pt-BR')} vagas (${Math.abs(delta).toLocaleString('pt-BR')} a menos).`}
              </p>
            )}

            <p className="text-[11px] text-slate-400 tabular-nums">
              Permitido de {effectiveMin.toLocaleString('pt-BR')} até {MAX_YARD_CAPACITY.toLocaleString('pt-BR')} vagas.
            </p>
          </div>

          {/* Relocation Info Notice */}
          {!errorMsg && !isBelowOccupiedCount && overflowCount > 0 && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                {overflowCount === 1
                  ? `1 veículo estacionado acima da vaga #${parsedValue} será realocado automaticamente para a primeira vaga livre.`
                  : `${overflowCount} veículos estacionados acima da vaga #${parsedValue} serão realocados automaticamente para as primeiras vagas livres.`}
              </span>
            </div>
          )}

          {/* Inline Error or Warning */}
          {(errorMsg || isBelowOccupiedCount) && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>
                {errorMsg ||
                  `Não é possível reduzir para ${parsedValue} vagas: há ${occupiedSpots.length} veículos estacionados atualmente.`}
              </span>
            </div>
          )}

          {/* Shortcut to Backup */}
          <div className="p-3.5 rounded-xl bg-[#f8f9fb] border border-[#e6e8ec] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <ShieldCheck className="w-4 h-4 text-[#0f7a47] shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800 truncate">
                  Cópia de Segurança (Backup)
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  Exporte ou restaure todos os dados e PDFs
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenBackupModal();
              }}
              className="px-3 py-1.5 rounded-lg bg-white border border-[#e6e8ec] hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer shrink-0"
            >
              Abrir
            </button>
          </div>

          {/* Footer */}
          <div className="pt-3 border-t border-[#e6e8ec] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[#e6e8ec] bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!isValidNumber || isBelowOccupiedCount}
              className="px-5 py-2 rounded-xl bg-[#0f7a47] hover:bg-[#0c653a] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Salvar Capacidade</span>
            </button>
          </div>
        </form>
    </section>
  );
};

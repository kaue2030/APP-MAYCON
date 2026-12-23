import React, { useState, useEffect } from 'react';
import { formatCurrency, DEFAULT_DAILY_RATE, MIN_DAILY_RATE, validateDailyRate } from '../utils/pricing';
import { X, Layers, Plus, Trash2, AlertCircle, FileText, CheckCircle2, Sparkles, DollarSign } from 'lucide-react';

interface BatchVehicleInput {
  id: string;
  plate: string;
  model: string;
  companyName?: string;
  dailyRate?: number;
  notes?: string;
}

interface BatchEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  availableSpots: number[];
  onSubmitBatch: (vehicles: { spotNumber: number; plate: string; model: string; companyName?: string; dailyRate?: number; notes?: string }[]) => void;
}

export const BatchEntryModal: React.FC<BatchEntryModalProps> = ({
  isOpen,
  onClose,
  availableSpots,
  onSubmitBatch
}) => {
  const [activeTab, setActiveTab] = useState<'grid' | 'paste'>('grid');
  
  // List of vehicles in the batch editor
  const [rows, setRows] = useState<BatchVehicleInput[]>([
    { id: '1', plate: '', model: '' },
    { id: '2', plate: '', model: '' },
    { id: '3', plate: '', model: '' }
  ]);

  const [defaultCompany, setDefaultCompany] = useState('Frota Própria');
  const [defaultDailyRate, setDefaultDailyRate] = useState<number>(DEFAULT_DAILY_RATE);
  const [pasteText, setPasteText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (isOpen) {
      setRows([
        { id: '1', plate: '', model: '' },
        { id: '2', plate: '', model: '' },
        { id: '3', plate: '', model: '' }
      ]);
      setDefaultDailyRate(DEFAULT_DAILY_RATE);
      setPasteText('');
      setErrorMsg('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // Add a new empty row
  const handleAddRow = () => {
    setRows(prev => [
      ...prev,
      { id: Date.now().toString() + Math.random().toString(36).substring(2, 5), plate: '', model: '' }
    ]);
  };

  // Remove a row
  const handleRemoveRow = (id: string) => {
    if (rows.length === 1) {
      setRows([{ id: '1', plate: '', model: '' }]);
      return;
    }
    setRows(prev => prev.filter(r => r.id !== id));
  };

  // Update a row field
  const handleRowChange = (id: string, field: 'plate' | 'model' | 'companyName', value: string) => {
    setRows(prev =>
      prev.map(r => (r.id === id ? { ...r, [field]: value } : r))
    );
  };

  // Parse multi-line pasted text
  // Supports formats like:
  // ABC1D23 - Volvo FH 540
  // ABC-1234, Scania R450
  // XYZ9876 Mercedes Actros
  const handleProcessPaste = () => {
    if (!pasteText.trim()) return;

    const lines = pasteText.split('\n').filter(l => l.trim().length > 0);
    const parsed: BatchVehicleInput[] = lines.map((line, idx) => {
      // Split by common delimiters like -, comma, tab or multiple spaces
      const cleanLine = line.trim();
      let plate = '';
      let model = '';

      // Try splitting by hyphen or comma first
      if (cleanLine.includes('-')) {
        const parts = cleanLine.split('-');
        plate = parts[0].trim();
        model = parts.slice(1).join('-').trim();
      } else if (cleanLine.includes(',')) {
        const parts = cleanLine.split(',');
        plate = parts[0].trim();
        model = parts.slice(1).join(',').trim();
      } else if (cleanLine.includes(';')) {
        const parts = cleanLine.split(';');
        plate = parts[0].trim();
        model = parts.slice(1).join(';').trim();
      } else {
        // Space separated: first word plate, rest model
        const spaceIdx = cleanLine.indexOf(' ');
        if (spaceIdx > 0) {
          plate = cleanLine.substring(0, spaceIdx).trim();
          model = cleanLine.substring(spaceIdx + 1).trim();
        } else {
          plate = cleanLine;
          model = 'Caminhão';
        }
      }

      return {
        id: `paste-${idx}-${Date.now()}`,
        plate: plate.toUpperCase(),
        model: model || 'Caminhão'
      };
    });

    if (parsed.length > 0) {
      setRows(parsed);
      setActiveTab('grid');
      setPasteText('');
      setErrorMsg('');
    }
  };

  // Validate and submit batch
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    // Filter valid rows with at least a plate and model
    const validRows = rows.filter(r => r.plate.trim().length >= 3 && r.model.trim().length >= 2);

    if (validRows.length === 0) {
      setErrorMsg('Preencha ao menos uma placa e modelo válidos para dar entrada.');
      return;
    }

    if (validRows.length > availableSpots.length) {
      setErrorMsg(`Você informou ${validRows.length} veículos, mas existem apenas ${availableSpots.length} vagas livres no pátio.`);
      return;
    }

    const rateValidation = validateDailyRate(defaultDailyRate);
    if (!rateValidation.isValid) {
      setErrorMsg(rateValidation.error || 'Insira um valor válido. O valor mínimo da diária é de R$ 2,00.');
      return;
    }

    // Map to batch payload with assigned spot numbers
    const rateToUse = Math.max(MIN_DAILY_RATE, defaultDailyRate);
    const batchPayload = validRows.map((r, index) => ({
      spotNumber: availableSpots[index],
      plate: r.plate.toUpperCase().trim(),
      model: r.model.trim(),
      companyName: (r.companyName || defaultCompany).trim(),
      dailyRate: r.dailyRate && r.dailyRate >= MIN_DAILY_RATE ? r.dailyRate : rateToUse
    }));

    onSubmitBatch(batchPayload);
    onClose();
  };

  const validRowCount = rows.filter(r => r.plate.trim().length >= 3 && r.model.trim().length >= 2).length;

  return (
    <section className="bg-white rounded-2xl w-full border border-[#e6e8ec] overflow-hidden flex flex-col">
      {/* Header */}
      <div className="bg-white px-4 sm:px-6 py-4 flex items-center justify-between gap-3 border-b border-[#e6e8ec]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-[#e6e8ec] bg-white hover:bg-[#f4f5f7] text-slate-600 hover:text-slate-900 transition-colors cursor-pointer shrink-0"
            title="Voltar"
            aria-label="Voltar"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="w-10 h-10 rounded-xl bg-[#eaf6f0] border border-[#cde8d9] flex items-center justify-center text-[#0f7a47] shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 tracking-tight truncate">Entrada em Lote de Veículos</h2>
            <p className="text-xs text-slate-500 truncate">
              Adicione múltiplos veículos simultaneamente no pátio ({availableSpots.length} vagas livres)
            </p>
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

      {/* Tab Selection */}
      <div className="bg-[#f8f9fb] px-4 sm:px-6 py-2.5 border-b border-[#e6e8ec] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-[#e6e8ec]">
            <button
              type="button"
              onClick={() => setActiveTab('grid')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'grid'
                  ? 'bg-[#0f7a47] text-white'
                  : 'text-slate-600 hover:bg-[#f4f5f7]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Tabela Manual ({rows.length} linhas)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('paste')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'paste'
                  ? 'bg-[#0f7a47] text-white'
                  : 'text-slate-600 hover:bg-[#f4f5f7]'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Colar Vários de Uma Vez</span>
            </button>
          </div>

          <div className="text-xs font-semibold text-slate-600 hidden sm:block">
            Empresa Padrão: <span className="font-extrabold text-slate-900">{defaultCompany}</span>
          </div>
        </div>

        {/* Body Form */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4">
          
          {/* Configuração de Empresa e Diária Padrão do Lote */}
          <div className="bg-amber-50/90 border border-amber-200 rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase text-amber-900 mb-1">
                Empresa Padrão do Lote
              </label>
              <input
                type="text"
                value={defaultCompany}
                onChange={e => setDefaultCompany(e.target.value)}
                placeholder="Ex: Frota Própria"
                className="w-full px-3 py-1.5 bg-white border border-amber-300 rounded-lg text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-amber-500"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-bold uppercase text-amber-900 flex items-center gap-1">
                  <DollarSign className="w-3.5 h-3.5 text-amber-700" />
                  <span>Diária Padrão (R$/dia) *</span>
                </label>
                <span className="text-[10px] text-amber-800 font-semibold">
                  Mínimo R$ 2,00 • Semana: {formatCurrency(defaultDailyRate * 7)}
                </span>
              </div>
              <div className="relative">
                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 text-xs font-bold">R$</span>
                <input
                  type="number"
                  min={MIN_DAILY_RATE}
                  step="0.5"
                  value={isNaN(defaultDailyRate) ? '' : defaultDailyRate}
                  onChange={e => setDefaultDailyRate(parseFloat(e.target.value))}
                  className={`w-full pl-8 pr-2.5 py-1.5 bg-white border rounded-lg text-xs font-extrabold focus:ring-2 ${
                    isNaN(defaultDailyRate) || defaultDailyRate < MIN_DAILY_RATE
                      ? 'border-rose-400 text-rose-900 focus:ring-rose-500'
                      : 'border-amber-300 text-slate-900 focus:ring-amber-500'
                  }`}
                />
              </div>
              {(isNaN(defaultDailyRate) || defaultDailyRate < MIN_DAILY_RATE) && (
                <p className="text-[10px] text-rose-600 font-bold mt-1">
                  Insira um valor válido. Mínimo de 2 reais (R$ 2,00).
                </p>
              )}
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {activeTab === 'grid' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-extrabold uppercase text-slate-500 px-1">
                <span>Lista de Veículos a Cadastrar</span>
                <span className="text-emerald-600">{validRowCount} veículos válidos</span>
              </div>

              <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                {rows.map((row, index) => {
                  const assignedSpot = availableSpots[index];
                  return (
                    <div
                      key={row.id}
                      className="flex items-center gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200 hover:border-slate-300 transition-colors"
                    >
                      {/* Allocated spot badge */}
                      <div className="w-20 shrink-0 text-center">
                        <span className="text-[10px] block font-bold uppercase text-slate-400">Vaga</span>
                        <span className={`text-xs font-extrabold font-mono px-2 py-0.5 rounded-md ${
                          assignedSpot ? 'bg-amber-100 text-amber-800 border border-amber-200' : 'bg-rose-100 text-rose-700'
                        }`}>
                          {assignedSpot ? `#${String(assignedSpot).padStart(3, '0')}` : 'Sem Vaga'}
                        </span>
                      </div>

                      {/* Placa */}
                      <div className="w-32 sm:w-36 shrink-0">
                        <input
                          type="text"
                          placeholder="Placa (Ex: ABC1D23)"
                          value={row.plate}
                          onChange={e => handleRowChange(row.id, 'plate', e.target.value.toUpperCase())}
                          className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold uppercase text-slate-900 focus:ring-2 focus:ring-amber-500"
                        />
                      </div>

                      {/* Modelo */}
                      <div className="flex-1">
                        <input
                          type="text"
                          placeholder="Modelo (Ex: Volvo FH 540)"
                          value={row.model}
                          onChange={e => handleRowChange(row.id, 'model', e.target.value)}
                          className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-amber-500"
                        />
                      </div>

                      {/* Remove Row Button */}
                      <button
                        type="button"
                        onClick={() => handleRemoveRow(row.id)}
                        title="Remover linha"
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Add row button */}
              <button
                type="button"
                onClick={handleAddRow}
                className="w-full py-2.5 border-2 border-dashed border-slate-300 hover:border-amber-500 text-slate-600 hover:text-amber-700 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer bg-slate-50/50 hover:bg-amber-50/30"
              >
                <Plus className="w-4 h-4" />
                <span>+ Adicionar Mais Uma Linha</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-extrabold uppercase text-slate-700 mb-1">
                  Cole o Texto com Múltiplas Placas e Modelos
                </label>
                <p className="text-xs text-slate-500 mb-2">
                  Você pode colar um texto no formato <b>"PLACA - MODELO"</b> (ex: <code className="bg-slate-100 px-1 py-0.5 rounded text-amber-800">ABC1D23 - Volvo FH 540</code>) ou separado por vírgula/espaço.
                </p>
                <textarea
                  rows={8}
                  placeholder={`Cole as linhas aqui, por exemplo:\nABC1D23 - Volvo FH 540\nXYZ9876 - Scania R450\nJKL1234 - Mercedes Actros`}
                  value={pasteText}
                  onChange={e => setPasteText(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono text-slate-900 focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <button
                type="button"
                onClick={handleProcessPaste}
                disabled={!pasteText.trim()}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                <span>Interpretar e Carregar em Lote</span>
              </button>
            </div>
          )}

          {/* Modal Footer */}
          <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-3">
            <div className="text-xs font-bold text-slate-500">
              {validRowCount} veículos selecionados
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold text-xs rounded-xl transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={validRowCount === 0 || validRowCount > availableSpots.length}
                className="px-5 py-2 bg-[#0f7a47] hover:bg-[#0c653a] text-white font-semibold text-xs rounded-xl transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Confirmar Entrada de {validRowCount} Veículos</span>
              </button>
            </div>
          </div>

        </form>
    </section>
  );
};

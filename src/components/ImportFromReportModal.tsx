import React, { useState, useEffect, useRef, useMemo } from 'react';
import { PdfAttachment, YardSpot } from '../types';
import {
  ParsedVehicleFromReport,
  parsePdfReportBlob,
  parseTextReport
} from '../utils/reportImporter';
import {
  createPdfAttachmentFromFile,
  getPdfBlob,
  formatFileSize,
  isPdfFile
} from '../utils/pdfStorage';
import {
  DEFAULT_DAILY_RATE,
  MIN_DAILY_RATE,
  calculatePricing,
  formatCurrency,
  toLocalDatetimeInputValue,
  fromLocalDatetimeInputValue
} from '../utils/pricing';
import { formatDateTime } from '../utils/pdfGenerator';
import {
  X,
  Upload,
  FileText,
  Paperclip,
  Check,
  AlertCircle,
  Trash2,
  Plus,
  Loader2,
  ClipboardPaste,
  Truck,
  DollarSign
} from 'lucide-react';

export type ConflictStrategy = 'next_free' | 'overwrite' | 'skip';

export interface OccupiedVehiclePayload {
  spotNumber: number;
  plate: string;
  model: string;
  companyName: string;
  entryTime: string;
  dailyRate: number;
  notes: string;
  attachment?: PdfAttachment;
}

interface ImportFromReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  spots: YardSpot[];
  attachedPdfs: PdfAttachment[];
  initialAttachment?: PdfAttachment | null;
  onNewPdfAttached: (attachment: PdfAttachment) => void;
  onOccupySpots: (
    vehicles: OccupiedVehiclePayload[],
    options: { clearYardFirst: boolean; conflictStrategy: ConflictStrategy }
  ) => void;
}

export const ImportFromReportModal: React.FC<ImportFromReportModalProps> = ({
  isOpen,
  onClose,
  spots,
  attachedPdfs,
  initialAttachment,
  onNewPdfAttached,
  onOccupySpots
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const parseRequestIdRef = useRef(0);
  const [sourceTab, setSourceTab] = useState<'upload' | 'attached' | 'paste'>('upload');
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const [sourceAttachment, setSourceAttachment] = useState<PdfAttachment | null>(null);
  const [sourceName, setSourceName] = useState('');
  const [parsedRows, setParsedRows] = useState<ParsedVehicleFromReport[]>([]);
  const [pasteText, setPasteText] = useState('');
  const [defaultDailyRate, setDefaultDailyRate] = useState<number>(DEFAULT_DAILY_RATE);

  const [conflictStrategy, setConflictStrategy] = useState<ConflictStrategy>('next_free');
  const [clearYardFirst, setClearYardFirst] = useState(false);
  const [linkPdfToVehicles, setLinkPdfToVehicles] = useState(true);

  const occupiedSpotSet = useMemo(() => {
    const set = new Set<number>();
    if (!clearYardFirst) {
      spots.forEach(s => {
        if (s.status === 'occupied') set.add(s.spotNumber);
      });
    }
    return set;
  }, [spots, clearYardFirst]);

  // Reset state when opening
  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setInfoMsg('');
    setParsedRows([]);
    setSourceAttachment(null);
    setSourceName('');
    setPasteText('');
    setClearYardFirst(false);
    setConflictStrategy('next_free');
    setLinkPdfToVehicles(true);
    setDefaultDailyRate(DEFAULT_DAILY_RATE);

    if (initialAttachment) {
      setSourceTab('attached');
      handleParseAttachedPdf(initialAttachment);
    } else if (attachedPdfs.length > 0) {
      setSourceTab('attached');
    } else {
      setSourceTab('upload');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialAttachment]);

  const handleParseAttachedPdf = async (att: PdfAttachment) => {
    const reqId = ++parseRequestIdRef.current;
    setErrorMsg('');
    setInfoMsg('');
    setIsParsing(true);
    try {
      const blob = await getPdfBlob(att.id);
      if (reqId !== parseRequestIdRef.current) return;
      if (!blob) {
        setErrorMsg(`Arquivo "${att.name}" não encontrado no armazenamento local.`);
        return;
      }
      const result = await parsePdfReportBlob(blob, att.name);
      if (reqId !== parseRequestIdRef.current) return;
      setSourceAttachment(att);
      setSourceName(att.name);
      setParsedRows(result.vehicles);

      if (result.vehicles.length === 0) {
        setErrorMsg(
          'Nenhuma placa de veículo foi identificada automaticamente neste PDF. Verifique se o PDF contém texto selecionável (não é imagem escaneada) ou use a aba "Colar Texto".'
        );
      } else {
        setInfoMsg(
          `${result.vehicles.length} ${result.vehicles.length === 1 ? 'veículo encontrado' : 'veículos encontrados'} em "${att.name}" (${result.pageCount} ${result.pageCount === 1 ? 'página' : 'páginas'}). Revise antes de confirmar.`
        );
      }
    } catch {
      if (reqId === parseRequestIdRef.current) {
        setErrorMsg(`Não foi possível ler o arquivo PDF "${att.name}".`);
      }
    } finally {
      if (reqId === parseRequestIdRef.current) {
        setIsParsing(false);
      }
    }
  };

  const handleUploadFile = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    setErrorMsg('');
    setInfoMsg('');
    setIsParsing(true);

    try {
      if (isPdfFile(file)) {
        // Save the attached PDF in the repository too
        const attachment = await createPdfAttachmentFromFile(file, { category: 'yard_report' });
        onNewPdfAttached(attachment);
        setSourceAttachment(attachment);
        setSourceName(file.name);

        const result = await parsePdfReportBlob(file, file.name);
        setParsedRows(result.vehicles);
        if (result.vehicles.length === 0) {
          setErrorMsg(
            'PDF anexado com sucesso, mas nenhuma placa foi identificada automaticamente. Se for um PDF escaneado (imagem), adicione as placas manualmente abaixo ou use a aba "Colar Texto".'
          );
        } else {
          setInfoMsg(
            `PDF anexado e lido! ${result.vehicles.length} ${result.vehicles.length === 1 ? 'veículo identificado' : 'veículos identificados'}.`
          );
        }
      } else {
        // Support CSV / TXT files
        const text = await file.text();
        setSourceAttachment(null);
        setSourceName(file.name);
        const result = parseTextReport(text, file.name);
        setParsedRows(result.vehicles);
        if (result.vehicles.length === 0) {
          setErrorMsg('Nenhuma placa encontrada neste arquivo.');
        } else {
          setInfoMsg(`${result.vehicles.length} veículos carregados de "${file.name}".`);
        }
      }
    } catch {
      setErrorMsg('Erro ao processar o arquivo do relatório. Verifique o formato e tente novamente.');
    } finally {
      setIsParsing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleParsePaste = () => {
    if (!pasteText.trim()) {
      setErrorMsg('Cole o texto do relatório antes de extrair os veículos.');
      return;
    }
    setErrorMsg('');
    const result = parseTextReport(pasteText, 'Texto do relatório');
    setSourceAttachment(null);
    setSourceName('Texto colado');
    setParsedRows(result.vehicles);
    if (result.vehicles.length === 0) {
      setErrorMsg('Nenhuma placa de veículo válida (ex: ABC-1234 ou ABC1D23) foi encontrada no texto.');
    } else {
      setInfoMsg(`${result.vehicles.length} veículos extraídos do texto.`);
    }
  };

  // Compute resolved spot assignments so user sees exact final spots before confirming
  const resolvedAssignments = useMemo(() => {
    const used = new Set<number>(conflictStrategy === 'overwrite' ? [] : Array.from(occupiedSpotSet));
    let nextFreeCursor = 1;

    const getNextFree = (): number | null => {
      while (nextFreeCursor <= 1000 && used.has(nextFreeCursor)) {
        nextFreeCursor++;
      }
      if (nextFreeCursor > 1000) return null;
      return nextFreeCursor;
    };

    const map = new Map<string, { resolvedSpot: number | null; status: 'free' | 'auto' | 'overwrite' | 'skip' | 'full' }>();

    for (const row of parsedRows) {
      if (!row.selected) continue;

      const desired = row.spotNumber && row.spotNumber >= 1 && row.spotNumber <= 1000 ? row.spotNumber : undefined;

      if (desired && !used.has(desired)) {
        const wasOccupiedInYard = occupiedSpotSet.has(desired);
        used.add(desired);
        map.set(row.id, {
          resolvedSpot: desired,
          status: wasOccupiedInYard && conflictStrategy === 'overwrite' ? 'overwrite' : 'free'
        });
      } else if (desired && used.has(desired)) {
        if (conflictStrategy === 'skip') {
          map.set(row.id, { resolvedSpot: desired, status: 'skip' });
        } else if (conflictStrategy === 'overwrite') {
          used.add(desired);
          map.set(row.id, { resolvedSpot: desired, status: 'overwrite' });
        } else {
          const next = getNextFree();
          if (next) {
            used.add(next);
            map.set(row.id, { resolvedSpot: next, status: 'auto' });
          } else {
            map.set(row.id, { resolvedSpot: null, status: 'full' });
          }
        }
      } else {
        const next = getNextFree();
        if (next) {
          used.add(next);
          map.set(row.id, { resolvedSpot: next, status: 'auto' });
        } else {
          map.set(row.id, { resolvedSpot: null, status: 'full' });
        }
      }
    }

    return map;
  }, [parsedRows, occupiedSpotSet, conflictStrategy]);

  const activePayloads: OccupiedVehiclePayload[] = useMemo(() => {
    const list: OccupiedVehiclePayload[] = [];
    for (const row of parsedRows) {
      if (!row.selected || !row.plate.trim()) continue;
      const assignment = resolvedAssignments.get(row.id);
      if (!assignment || !assignment.resolvedSpot || assignment.status === 'skip' || assignment.status === 'full') {
        continue;
      }
      const safeRate =
        typeof row.dailyRate === 'number' && !isNaN(row.dailyRate) && row.dailyRate >= MIN_DAILY_RATE
          ? row.dailyRate
          : Math.max(MIN_DAILY_RATE, defaultDailyRate || DEFAULT_DAILY_RATE);

      list.push({
        spotNumber: assignment.resolvedSpot,
        plate: row.plate.trim().toUpperCase(),
        model: row.model.trim() || 'Veículo Importado',
        companyName: row.companyName.trim() || 'Frota / Terceiro',
        entryTime: row.entryTime || new Date().toISOString(),
        dailyRate: safeRate,
        notes: row.notes.trim(),
        attachment: linkPdfToVehicles && sourceAttachment
          ? {
              ...sourceAttachment,
              spotNumber: assignment.resolvedSpot,
              plate: row.plate.trim().toUpperCase()
            }
          : undefined
      });
    }
    return list;
  }, [parsedRows, resolvedAssignments, defaultDailyRate, linkPdfToVehicles, sourceAttachment]);

  const estimatedTotal = useMemo(() => {
    return activePayloads.reduce((sum, item) => {
      const pricing = calculatePricing(item.entryTime, undefined, item.dailyRate);
      return sum + pricing.totalAccrued;
    }, 0);
  }, [activePayloads]);

  const updateRow = (id: string, patch: Partial<ParsedVehicleFromReport>) => {
    setParsedRows(prev => prev.map(r => (r.id === id ? { ...r, ...patch } : r)));
  };

  const removeRow = (id: string) => {
    setParsedRows(prev => prev.filter(r => r.id !== id));
  };

  const addEmptyRow = () => {
    setParsedRows(prev => [
      ...prev,
      {
        id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        selected: true,
        spotNumber: undefined,
        plate: '',
        model: 'Caminhão',
        companyName: 'Frota / Terceiro',
        entryTime: new Date().toISOString(),
        dailyRate: Math.max(MIN_DAILY_RATE, defaultDailyRate || DEFAULT_DAILY_RATE),
        notes: ''
      }
    ]);
  };

  const toggleAllRows = (checked: boolean) => {
    setParsedRows(prev => prev.map(r => ({ ...r, selected: checked })));
  };

  const handleConfirm = () => {
    if (isNaN(defaultDailyRate) || defaultDailyRate < MIN_DAILY_RATE) {
      setErrorMsg('Insira um valor válido. O valor mínimo da diária é de R$ 2,00.');
      return;
    }
    if (activePayloads.length === 0) {
      setErrorMsg('Nenhum veículo válido selecionado para ocupar vagas.');
      return;
    }
    onOccupySpots(activePayloads, { clearYardFirst, conflictStrategy });
    onClose();
  };

  if (!isOpen) return null;

  const allSelected = parsedRows.length > 0 && parsedRows.every(r => r.selected);

  return (
    <section className="bg-white rounded-2xl border border-[#e6e8ec] w-full flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-4 sm:px-6 py-4 bg-white flex items-center justify-between gap-3 border-b border-[#e6e8ec]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#eaf6f0] border border-[#cde8d9] text-[#0f7a47] flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5 stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold tracking-tight text-slate-900 truncate">
              Ocupar Vagas a Partir de Relatório Anexado
            </h3>
            <p className="text-xs text-slate-500 truncate">
              Leia um relatório PDF, CSV ou TXT e ocupe automaticamente as vagas do pátio
            </p>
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

      {/* Body */}
      <div className="p-4 sm:p-5 space-y-4 text-xs text-slate-800">
          {/* Source Selector Tabs */}
          <div className="flex flex-wrap items-center gap-2 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => setSourceTab('upload')}
              className={`px-3.5 py-2 rounded-lg font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
                sourceTab === 'upload'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Upload className="w-3.5 h-3.5 text-amber-600" />
              <span>Anexar Novo Relatório (PDF / CSV / TXT)</span>
            </button>

            <button
              type="button"
              onClick={() => setSourceTab('attached')}
              className={`px-3.5 py-2 rounded-lg font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
                sourceTab === 'attached'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Paperclip className="w-3.5 h-3.5 text-amber-600" />
              <span>Usar PDF Já Anexado ({attachedPdfs.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setSourceTab('paste')}
              className={`px-3.5 py-2 rounded-lg font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
                sourceTab === 'paste'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ClipboardPaste className="w-3.5 h-3.5 text-amber-600" />
              <span>Colar Texto do Relatório</span>
            </button>
          </div>

          {/* Tab: Upload File */}
          {sourceTab === 'upload' && (
            <div
              onDragOver={e => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={e => {
                e.preventDefault();
                setIsDragging(false);
                handleUploadFile(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-5 text-center transition-all cursor-pointer ${
                isDragging
                  ? 'border-amber-500 bg-amber-50'
                  : 'border-slate-300 bg-slate-50 hover:border-amber-400 hover:bg-amber-50/40'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.csv,.txt,application/pdf,text/csv,text/plain"
                onChange={e => handleUploadFile(e.target.files)}
                className="hidden"
              />
              {isParsing ? (
                <div className="flex flex-col items-center gap-2 py-2">
                  <Loader2 className="w-7 h-7 text-amber-600 animate-spin" />
                  <p className="font-bold text-slate-800">Lendo veículos do relatório...</p>
                </div>
              ) : (
                <>
                  <Upload className="w-7 h-7 mx-auto text-amber-600 mb-1.5" />
                  <p className="font-extrabold text-slate-900">
                    Clique ou arraste o relatório em PDF, CSV ou TXT aqui
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Se for PDF, ele também ficará salvo automaticamente em <strong>Relatórios PDF Anexados</strong>.
                  </p>
                </>
              )}
            </div>
          )}

          {/* Tab: Already Attached PDFs */}
          {sourceTab === 'attached' && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
              {attachedPdfs.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
                  {attachedPdfs.map(att => {
                    const isSelected = sourceAttachment?.id === att.id;
                    return (
                      <button
                        key={att.id}
                        type="button"
                        disabled={isParsing}
                        onClick={() => handleParseAttachedPdf(att)}
                        className={`text-left p-2.5 rounded-xl border transition-all flex items-center justify-between gap-2 cursor-pointer ${
                          isSelected
                            ? 'bg-amber-50 border-amber-400 ring-1 ring-amber-400'
                            : 'bg-white border-slate-200 hover:border-amber-300'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center shrink-0">
                            <FileText className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 truncate">{att.name}</p>
                            <p className="text-[10px] text-slate-500">
                              {formatFileSize(att.size)} • {formatDateTime(att.uploadedAt)}
                            </p>
                          </div>
                        </div>
                        <span className="text-[10px] font-extrabold text-amber-800 bg-amber-100 px-2 py-1 rounded-md shrink-0">
                          {isParsing && isSelected ? 'Lendo...' : isSelected ? 'Carregado' : 'Ler PDF'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-4 text-slate-500">
                  <Paperclip className="w-6 h-6 mx-auto text-slate-300 mb-1" />
                  <p className="font-semibold text-slate-700">Nenhum PDF anexado ainda</p>
                  <p className="text-[11px] mt-0.5">Use a aba "Anexar Novo Relatório" para enviar um arquivo PDF.</p>
                </div>
              )}
            </div>
          )}

          {/* Tab: Paste Text */}
          {sourceTab === 'paste' && (
            <div className="space-y-2">
              <textarea
                rows={4}
                value={pasteText}
                onChange={e => setPasteText(e.target.value)}
                placeholder={'Cole as linhas do relatório aqui. Exemplo:\nVAGA 001  LOG-1A23  Volvo FH 540  Frota Própria  21/12/2026 08:00  R$ 2,00\nVAGA 004; RTM-8B45; Scania R450; TransRios; 21/12/2026 09:30; R$ 2,00'}
                className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl font-mono text-xs text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleParsePaste}
                  className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-lg cursor-pointer"
                >
                  Extrair Veículos do Texto
                </button>
              </div>
            </div>
          )}

          {/* Feedback messages */}
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
          {infoMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 font-semibold flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{infoMsg}</span>
            </div>
          )}

          {/* Import Rules Bar */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-amber-50/70 border border-amber-200 rounded-xl p-3.5">
            <div>
              <label className="block text-[10px] font-bold uppercase text-amber-950 mb-1">
                Se a vaga do relatório já estiver ocupada:
              </label>
              <select
                value={conflictStrategy}
                onChange={e => setConflictStrategy(e.target.value as ConflictStrategy)}
                className="w-full px-2.5 py-1.5 bg-white border border-amber-300 rounded-lg font-semibold text-xs text-slate-900"
              >
                <option value="next_free">Alocar na próxima vaga livre</option>
                <option value="overwrite">Substituir o veículo da vaga</option>
                <option value="skip">Ignorar vaga já ocupada</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-amber-950 mb-1 flex items-center gap-1">
                <DollarSign className="w-3 h-3" />
                Diária padrão (mínimo R$ 2,00):
              </label>
              <div className="relative">
                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 font-bold">R$</span>
                <input
                  type="number"
                  min={MIN_DAILY_RATE}
                  step="0.5"
                  value={isNaN(defaultDailyRate) ? '' : defaultDailyRate}
                  onChange={e => {
                    const val = parseFloat(e.target.value);
                    setDefaultDailyRate(val);
                  }}
                  className={`w-full pl-8 pr-2.5 py-1.5 bg-white border rounded-lg font-bold text-xs ${
                    isNaN(defaultDailyRate) || defaultDailyRate < MIN_DAILY_RATE
                      ? 'border-rose-400 text-rose-900'
                      : 'border-amber-300 text-slate-900'
                  }`}
                />
              </div>
              {(isNaN(defaultDailyRate) || defaultDailyRate < MIN_DAILY_RATE) && (
                <p className="text-[10px] text-rose-600 font-bold mt-1">
                  Insira um valor válido. Mínimo de 2 reais (R$ 2,00).
                </p>
              )}
            </div>

            <div className="flex flex-col justify-center gap-1.5">
              <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={clearYardFirst}
                  onChange={e => setClearYardFirst(e.target.checked)}
                  className="w-3.5 h-3.5 accent-rose-600"
                />
                <span>Liberar pátio atual antes de ocupar</span>
              </label>
              {sourceAttachment && (
                <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={linkPdfToVehicles}
                    onChange={e => setLinkPdfToVehicles(e.target.checked)}
                    className="w-3.5 h-3.5 accent-amber-600"
                  />
                  <span>Vincular este PDF às vagas ocupadas</span>
                </label>
              )}
            </div>
          </div>

          {/* Parsed Vehicles Table */}
          <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
            <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-extrabold text-slate-800">
                <Truck className="w-4 h-4 text-amber-600" />
                <span>
                  Veículos do Relatório {sourceName ? `(${sourceName})` : ''}
                </span>
              </div>
              <button
                type="button"
                onClick={addEmptyRow}
                className="px-2.5 py-1 bg-white hover:bg-amber-50 border border-slate-300 text-slate-800 font-bold text-[11px] rounded-lg flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-emerald-600" />
                <span>Adicionar Linha</span>
              </button>
            </div>

            {parsedRows.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-bold uppercase text-[10px] border-b border-slate-200">
                    <tr>
                      <th className="p-2.5 pl-3 w-8">
                        <input
                          type="checkbox"
                          checked={allSelected}
                          onChange={e => toggleAllRows(e.target.checked)}
                          className="accent-amber-600"
                        />
                      </th>
                      <th className="p-2.5 w-24">Vaga</th>
                      <th className="p-2.5 w-28">Placa</th>
                      <th className="p-2.5 min-w-[140px]">Modelo</th>
                      <th className="p-2.5 min-w-[130px]">Empresa</th>
                      <th className="p-2.5 w-44">Entrada</th>
                      <th className="p-2.5 w-24">Diária (R$)</th>
                      <th className="p-2.5 w-28 text-center">Destino</th>
                      <th className="p-2.5 pr-3 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {parsedRows.map(row => {
                      const assignment = resolvedAssignments.get(row.id);
                      return (
                        <tr
                          key={row.id}
                          className={`hover:bg-slate-50 ${!row.selected ? 'opacity-50 bg-slate-50/50' : ''}`}
                        >
                          <td className="p-2 pl-3">
                            <input
                              type="checkbox"
                              checked={row.selected}
                              onChange={e => updateRow(row.id, { selected: e.target.checked })}
                              className="accent-amber-600"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              min={1}
                              max={spots.length || 1000}
                              placeholder="Auto"
                              value={row.spotNumber ?? ''}
                              onChange={e => {
                                const val = parseInt(e.target.value, 10);
                                updateRow(row.id, {
                                  spotNumber: isNaN(val) ? undefined : Math.min(spots.length || 1000, Math.max(1, val))
                                });
                              }}
                              className="w-full px-2 py-1 border border-slate-300 rounded font-mono font-bold text-slate-900"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={row.plate}
                              onChange={e => updateRow(row.id, { plate: e.target.value.toUpperCase() })}
                              placeholder="ABC-1234"
                              className="w-full px-2 py-1 border border-slate-300 rounded font-mono font-bold uppercase text-slate-900"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={row.model}
                              onChange={e => updateRow(row.id, { model: e.target.value })}
                              className="w-full px-2 py-1 border border-slate-300 rounded text-slate-900"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={row.companyName}
                              onChange={e => updateRow(row.id, { companyName: e.target.value })}
                              className="w-full px-2 py-1 border border-slate-300 rounded text-slate-700"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="datetime-local"
                              value={toLocalDatetimeInputValue(row.entryTime)}
                              onChange={e =>
                                updateRow(row.id, {
                                  entryTime: fromLocalDatetimeInputValue(e.target.value, row.entryTime)
                                })
                              }
                              className="w-full px-1.5 py-1 border border-slate-300 rounded text-[11px] text-slate-800"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              min={MIN_DAILY_RATE}
                              step="0.5"
                              value={isNaN(row.dailyRate) ? '' : row.dailyRate}
                              onChange={e => updateRow(row.id, { dailyRate: parseFloat(e.target.value) })}
                              className={`w-full px-2 py-1 border rounded font-bold ${
                                isNaN(row.dailyRate) || row.dailyRate < MIN_DAILY_RATE
                                  ? 'border-rose-400 text-rose-900 bg-rose-50'
                                  : 'border-slate-300 text-slate-900'
                              }`}
                            />
                          </td>
                          <td className="p-2 text-center">
                            {!row.selected && (
                              <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-600 text-[10px] font-bold">
                                {row.isExitedInReport ? 'Saída (no PDF)' : 'Desmarcado'}
                              </span>
                            )}
                            {row.selected && assignment?.status === 'free' && (
                              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                Vaga #{String(assignment.resolvedSpot).padStart(3, '0')}
                              </span>
                            )}
                            {row.selected && assignment?.status === 'auto' && (
                              <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold">
                                Auto #{String(assignment.resolvedSpot).padStart(3, '0')}
                              </span>
                            )}
                            {row.selected && assignment?.status === 'overwrite' && (
                              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                                Subst. #{String(assignment.resolvedSpot).padStart(3, '0')}
                              </span>
                            )}
                            {row.selected && assignment?.status === 'skip' && (
                              <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">
                                Ignorar
                              </span>
                            )}
                            {row.selected && assignment?.status === 'full' && (
                              <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                                Lotado
                              </span>
                            )}
                          </td>
                          <td className="p-2 pr-3 text-right">
                            <button
                              type="button"
                              onClick={() => removeRow(row.id)}
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                              title="Remover linha"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-8 text-center text-slate-500">
                <FileText className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                <p className="font-semibold text-slate-700">Nenhum veículo carregado para visualização</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Selecione um PDF anexado, envie um novo relatório ou cole o texto acima.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-700">
            <span className="font-bold text-slate-900">{activePayloads.length}</span>{' '}
            {activePayloads.length === 1 ? 'vaga será ocupada' : 'vagas serão ocupadas'}
            {activePayloads.length > 0 && (
              <span className="ml-2 text-emerald-800 font-extrabold">
                • Total calculado: {formatCurrency(estimatedTotal)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold text-xs rounded-xl transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={activePayloads.length === 0 || isParsing}
              onClick={handleConfirm}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-extrabold text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Check className="w-4 h-4 stroke-[2.5]" />
              <span>
                Ocupar {activePayloads.length} {activePayloads.length === 1 ? 'Vaga' : 'Vagas'} no Pátio
              </span>
            </button>
          </div>
        </div>
    </section>
  );
};

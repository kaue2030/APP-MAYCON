import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ShieldCheck,
  X,
  Download,
  Upload,
  History,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Truck,
  FileText,
  Paperclip,
  HardDrive,
  RotateCcw,
  Trash2,
  Clock,
  Layers,
  Loader2
} from 'lucide-react';
import { PdfAttachment, VehicleRecord, YardSpot } from '../types';
import {
  ABMBackupPayload,
  BACKUP_FORMAT_ID,
  BACKUP_SCHEMA_VERSION,
  LocalBackupSnapshotMeta,
  RestoreMode,
  collectAllPdfAttachments,
  createLocalSnapshot,
  deleteLocalSnapshot,
  exportBackupToFile,
  formatBackupDateTime,
  getBackupAgeStatus,
  getLastManualBackupAt,
  getLocalSnapshotById,
  listLocalSnapshots,
  parseAndValidateBackupFile,
  triggerJsonDownload
} from '../utils/backupStorage';
import { formatFileSize } from '../utils/pdfStorage';

interface BackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  spots: YardSpot[];
  history: VehicleRecord[];
  generalPdfAttachments: PdfAttachment[];
  onRestoreBackup: (
    payload: ABMBackupPayload,
    mode: RestoreMode,
    sourceLabel: string
  ) => Promise<void>;
  onBackupCompleted: (exportedAt: string, fileName: string, sizeBytes: number) => void;
  onNotify: (text: string, type: 'success' | 'info' | 'error') => void;
}

type BackupTab = 'export' | 'restore' | 'snapshots';

export const BackupModal: React.FC<BackupModalProps> = ({
  isOpen,
  onClose,
  spots,
  history,
  generalPdfAttachments,
  onRestoreBackup,
  onBackupCompleted,
  onNotify
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<BackupTab>('export');
  const [includePdfs, setIncludePdfs] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [isSavingSnapshot, setIsSavingSnapshot] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [lastManualBackup, setLastManualBackup] = useState<string | null>(null);

  // Restore tab state
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [restoreError, setRestoreError] = useState('');
  const [restoreWarnings, setRestoreWarnings] = useState<string[]>([]);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [parsedBackup, setParsedBackup] = useState<ABMBackupPayload | null>(null);
  const [restoreMode, setRestoreMode] = useState<RestoreMode>('replace');

  // Snapshots tab state
  const [snapshots, setSnapshots] = useState<LocalBackupSnapshotMeta[]>([]);
  const [loadingSnapshots, setLoadingSnapshots] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmRestoreSnapId, setConfirmRestoreSnapId] = useState<string | null>(null);

  const occupiedCount = useMemo(
    () => spots.filter(s => s.status === 'occupied').length,
    [spots]
  );

  const allPdfs = useMemo(
    () => collectAllPdfAttachments(spots, history, generalPdfAttachments),
    [spots, history, generalPdfAttachments]
  );

  const totalPdfBytes = useMemo(
    () => allPdfs.reduce((sum, att) => sum + (att.size || 0), 0),
    [allPdfs]
  );

  const backupAgeStatus = getBackupAgeStatus(lastManualBackup);

  const refreshSnapshots = async () => {
    setLoadingSnapshots(true);
    try {
      const list = await listLocalSnapshots();
      setSnapshots(list);
    } finally {
      setLoadingSnapshots(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setLastManualBackup(getLastManualBackupAt());
      setRestoreError('');
      setRestoreWarnings([]);
      setParsedBackup(null);
      setSelectedFileName('');
      setConfirmDeleteId(null);
      setConfirmRestoreSnapId(null);
      refreshSnapshots();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleExportDownload = async () => {
    setIsExporting(true);
    try {
      const result = await exportBackupToFile(
        spots,
        history,
        generalPdfAttachments,
        includePdfs
      );
      setLastManualBackup(result.exportedAt);
      onBackupCompleted(result.exportedAt, result.fileName, result.sizeBytes);
    } catch {
      onNotify('Não foi possível gerar o arquivo de cópia de segurança.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleCreateManualSnapshot = async () => {
    setIsSavingSnapshot(true);
    try {
      const snap = await createLocalSnapshot(
        spots,
        history,
        generalPdfAttachments,
        'manual',
        'Ponto Manual do Usuário'
      );
      await refreshSnapshots();
      if (snap) {
        onNotify('Ponto de restauração local criado com sucesso!', 'success');
      }
    } catch {
      onNotify('Erro ao criar ponto de restauração local.', 'error');
    } finally {
      setIsSavingSnapshot(false);
    }
  };

  const handleBackupFileSelected = async (file: File | null) => {
    if (!file) return;
    setRestoreError('');
    setRestoreWarnings([]);
    setParsedBackup(null);
    setSelectedFileName(file.name);
    setIsParsing(true);
    try {
      const result = await parseAndValidateBackupFile(file);
      if (!result.valid || !result.backup) {
        setRestoreError(result.error || 'Arquivo de backup inválido.');
        return;
      }
      setParsedBackup(result.backup);
      setRestoreWarnings(result.warnings);
    } finally {
      setIsParsing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleConfirmFileRestore = async () => {
    if (!parsedBackup) return;
    setIsRestoring(true);
    try {
      await onRestoreBackup(parsedBackup, restoreMode, selectedFileName || 'arquivo de backup');
      setParsedBackup(null);
      setSelectedFileName('');
      setRestoreWarnings([]);
      await refreshSnapshots();
      onClose();
    } catch {
      setRestoreError('Ocorreu um erro ao restaurar os dados do backup.');
    } finally {
      setIsRestoring(false);
    }
  };

  const handleRestoreFromSnapshot = async (id: string) => {
    setIsRestoring(true);
    try {
      const snap = await getLocalSnapshotById(id);
      if (!snap) {
        onNotify('Ponto de restauração não encontrado.', 'error');
        return;
      }
      const payload: ABMBackupPayload = {
        format: BACKUP_FORMAT_ID,
        version: BACKUP_SCHEMA_VERSION,
        exportedAt: snap.createdAt,
        appName: 'A.B.M Transportadora - Controle de Pátio',
        includePdfs: false,
        stats: {
          occupiedSpots: snap.occupiedCount,
          freeSpots: Math.max(0, snap.data.spots.length - snap.occupiedCount),
          historyCount: snap.historyCount,
          pdfCount: snap.pdfCount,
          embeddedPdfCount: 0
        },
        data: {
          spots: snap.data.spots,
          history: snap.data.history,
          generalPdfAttachments: snap.data.generalPdfAttachments
        }
      };
      await onRestoreBackup(payload, 'replace', `ponto local (${snap.label})`);
      setConfirmRestoreSnapId(null);
      await refreshSnapshots();
      onClose();
    } catch {
      onNotify('Falha ao restaurar o ponto local selecionado.', 'error');
    } finally {
      setIsRestoring(false);
    }
  };

  const handleDownloadSnapshot = async (id: string) => {
    const snap = await getLocalSnapshotById(id);
    if (!snap) {
      onNotify('Ponto de restauração não encontrado.', 'error');
      return;
    }
    const payload: ABMBackupPayload = {
      format: BACKUP_FORMAT_ID,
      version: BACKUP_SCHEMA_VERSION,
      exportedAt: snap.createdAt,
      appName: 'A.B.M Transportadora - Controle de Pátio',
      includePdfs: false,
      stats: {
        occupiedSpots: snap.occupiedCount,
        freeSpots: Math.max(0, snap.data.spots.length - snap.occupiedCount),
        historyCount: snap.historyCount,
        pdfCount: snap.pdfCount,
        embeddedPdfCount: 0
      },
      data: {
        spots: snap.data.spots,
        history: snap.data.history,
        generalPdfAttachments: snap.data.generalPdfAttachments
      }
    };
    triggerJsonDownload(payload);
    onNotify('Cópia do ponto local baixada em .json.', 'info');
  };

  const handleDeleteSnapshot = async (id: string) => {
    await deleteLocalSnapshot(id);
    setConfirmDeleteId(null);
    await refreshSnapshots();
    onNotify('Ponto de restauração removido.', 'info');
  };

  const getReasonBadgeClasses = (reason: LocalBackupSnapshotMeta['reason']) => {
    switch (reason) {
      case 'before_clear':
      case 'before_reset':
        return 'bg-rose-100 text-rose-800 border-rose-200';
      case 'before_restore':
        return 'bg-amber-100 text-amber-900 border-amber-200';
      case 'manual':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'auto':
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <section className="bg-white rounded-2xl w-full border border-[#e6e8ec] overflow-hidden flex flex-col">
      {/* Header */}
      <div className="px-4 sm:px-6 py-4 bg-white border-b border-[#e6e8ec] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#eaf6f0] border border-[#cde8d9] flex items-center justify-center text-[#0f7a47] shrink-0">
            <ShieldCheck className="w-5 h-5 stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 tracking-tight truncate">Cópia de Segurança (Backup)</h3>
            <p className="text-xs text-slate-500 truncate">Exporte, restaure ou recupere pontos salvos do pátio</p>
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

      {/* Internal Tabs */}
      <div className="px-4 sm:px-6 pt-2.5 bg-[#f8f9fb] border-b border-[#e6e8ec] flex items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('export')}
            className={`px-3.5 py-2 rounded-t-xl text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'export'
                ? 'border-[#0f7a47] text-[#0f7a47] bg-white'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar Backup</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('restore')}
            className={`px-3.5 py-2 rounded-t-xl text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'restore'
                ? 'border-[#0f7a47] text-[#0f7a47] bg-white'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Restaurar Arquivo</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('snapshots');
              refreshSnapshots();
            }}
            className={`px-3.5 py-2 rounded-t-xl text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'snapshots'
                ? 'border-[#0f7a47] text-[#0f7a47] bg-white'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Pontos Locais</span>
            <span className="ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] bg-[#eaf6f0] text-[#0f7a47] font-bold tabular-nums">
              {snapshots.length}
            </span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1">

          {/* TAB 1: EXPORT */}
          {activeTab === 'export' && (
            <>
              {/* Backup Status Alert */}
              <div className={`p-3.5 rounded-xl border flex items-start gap-2.5 text-xs ${
                backupAgeStatus === 'recent'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}>
                {backupAgeStatus === 'recent' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div className="flex-1">
                  <p className="font-bold">
                    {backupAgeStatus === 'recent'
                      ? `Última cópia externa baixada em ${formatBackupDateTime(lastManualBackup)}`
                      : backupAgeStatus === 'stale'
                      ? `Última cópia externa antiga (${formatBackupDateTime(lastManualBackup)})`
                      : 'Nenhuma cópia externa foi baixada ainda'}
                  </p>
                  <p className="text-[11px] opacity-85 mt-0.5">
                    Os dados ficam salvos apenas neste navegador. Baixe um arquivo <strong>.json</strong> regularmente para proteger contra limpeza de cache ou troca de computador.
                  </p>
                </div>
              </div>

              {/* Current Data Summary */}
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="flex items-center gap-1.5 text-slate-500 text-[11px] font-semibold">
                    <Truck className="w-3.5 h-3.5 text-slate-700" />
                    <span>Vagas Ocupadas</span>
                  </div>
                  <p className="text-xl font-extrabold text-slate-900 tabular-nums mt-1">{occupiedCount}</p>
                  <p className="text-[10px] text-slate-500 tabular-nums">de {spots.length.toLocaleString('pt-BR')} vagas</p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="flex items-center gap-1.5 text-slate-500 text-[11px] font-semibold">
                    <FileText className="w-3.5 h-3.5 text-slate-700" />
                    <span>Histórico</span>
                  </div>
                  <p className="text-xl font-extrabold text-slate-900 mt-1">{history.length}</p>
                  <p className="text-[10px] text-slate-500">saídas registradas</p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="flex items-center gap-1.5 text-slate-500 text-[11px] font-semibold">
                    <Paperclip className="w-3.5 h-3.5 text-slate-700" />
                    <span>PDFs Anexados</span>
                  </div>
                  <p className="text-xl font-extrabold text-slate-900 mt-1">{allPdfs.length}</p>
                  <p className="text-[10px] text-slate-500">{formatFileSize(totalPdfBytes)}</p>
                </div>
              </div>

              {/* Include PDFs Toggle */}
              <label className="p-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 transition-colors flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includePdfs}
                  onChange={e => setIncludePdfs(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded accent-emerald-600 cursor-pointer"
                />
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      Incluir arquivos PDF anexados no backup
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {allPdfs.length > 0 ? `~${formatFileSize(totalPdfBytes)}` : '0 KB'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Recomendado para levar todos os manifestos e relatórios anexados junto ao transferir os dados para outro dispositivo.
                  </p>
                </div>
              </label>

              {/* Actions */}
              <div className="grid sm:grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={handleExportDownload}
                  className="w-full px-4 py-2.5 bg-[#0f7a47] hover:bg-[#0c653a] disabled:opacity-50 text-white font-semibold text-xs rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isExporting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>{isExporting ? 'Gerando Backup...' : 'Baixar Backup Completo (.json)'}</span>
                </button>

                <button
                  type="button"
                  disabled={isSavingSnapshot}
                  onClick={handleCreateManualSnapshot}
                  className="w-full px-4 py-2.5 bg-white hover:bg-[#f4f5f7] disabled:opacity-50 text-slate-800 border border-[#e6e8ec] font-semibold text-xs rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isSavingSnapshot ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <HardDrive className="w-4 h-4 text-[#0f7a47]" />
                  )}
                  <span>{isSavingSnapshot ? 'Salvando Ponto...' : 'Salvar Ponto Local Agora'}</span>
                </button>
              </div>
            </>
          )}

          {/* TAB 2: RESTORE FROM FILE */}
          {activeTab === 'restore' && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={e => handleBackupFileSelected(e.target.files?.[0] || null)}
                className="hidden"
              />

              <div
                onDragOver={e => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={e => {
                  e.preventDefault();
                  setIsDragging(false);
                  handleBackupFileSelected(e.dataTransfer.files?.[0] || null);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-xl p-6 text-center transition-all cursor-pointer ${
                  isDragging
                    ? 'border-amber-500 bg-amber-50'
                    : 'border-slate-300 bg-slate-50/70 hover:border-amber-400 hover:bg-amber-50/30'
                }`}
              >
                {isParsing ? (
                  <Loader2 className="w-7 h-7 mx-auto text-amber-600 animate-spin mb-2" />
                ) : (
                  <Upload className="w-7 h-7 mx-auto text-amber-600 mb-2" />
                )}
                <p className="text-xs font-extrabold text-slate-800">
                  {selectedFileName
                    ? `Arquivo selecionado: ${selectedFileName}`
                    : 'Arraste um arquivo .json de backup aqui ou clique para selecionar'}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Apenas arquivos de cópia de segurança gerados pela A.B.M Transportadora
                </p>
              </div>

              {restoreError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{restoreError}</span>
                </div>
              )}

              {restoreWarnings.length > 0 && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-1">
                  {restoreWarnings.map((warn, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>{warn}</span>
                    </div>
                  ))}
                </div>
              )}

              {parsedBackup && (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-emerald-900 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        Backup válido pronto para restaurar
                      </span>
                      <span className="text-[11px] font-semibold text-emerald-800">
                        {formatBackupDateTime(parsedBackup.exportedAt)}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="bg-white rounded-lg p-2 border border-emerald-100">
                        <p className="text-sm font-extrabold text-slate-900">{parsedBackup.stats.occupiedSpots}</p>
                        <p className="text-[10px] text-slate-500">Vagas ocupadas</p>
                      </div>
                      <div className="bg-white rounded-lg p-2 border border-emerald-100">
                        <p className="text-sm font-extrabold text-slate-900">{parsedBackup.stats.historyCount}</p>
                        <p className="text-[10px] text-slate-500">Registros no histórico</p>
                      </div>
                      <div className="bg-white rounded-lg p-2 border border-emerald-100">
                        <p className="text-sm font-extrabold text-slate-900">{parsedBackup.stats.embeddedPdfCount}</p>
                        <p className="text-[10px] text-slate-500">PDFs embutidos</p>
                      </div>
                    </div>
                  </div>

                  {/* Mode selection */}
                  <div className="space-y-2">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      Modo de Restauração
                    </label>
                    <label
                      className={`p-3 rounded-xl border flex items-start gap-2.5 cursor-pointer transition-all ${
                        restoreMode === 'replace'
                          ? 'bg-amber-50/70 border-amber-300 ring-2 ring-amber-500/20'
                          : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="restoreMode"
                        checked={restoreMode === 'replace'}
                        onChange={() => setRestoreMode('replace')}
                        className="mt-0.5 accent-amber-600"
                      />
                      <div>
                        <p className="text-xs font-bold text-slate-900">Substituir tudo pelo backup</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Salva um ponto de segurança automático do estado atual e depois aplica exatamente os dados do arquivo.
                        </p>
                      </div>
                    </label>

                    <label
                      className={`p-3 rounded-xl border flex items-start gap-2.5 cursor-pointer transition-all ${
                        restoreMode === 'merge'
                          ? 'bg-amber-50/70 border-amber-300 ring-2 ring-amber-500/20'
                          : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="restoreMode"
                        checked={restoreMode === 'merge'}
                        onChange={() => setRestoreMode('merge')}
                        className="mt-0.5 accent-amber-600"
                      />
                      <div>
                        <p className="text-xs font-bold text-slate-900 flex items-center gap-1">
                          <Layers className="w-3.5 h-3.5 text-slate-700" />
                          <span>Mesclar com os dados atuais</span>
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Mantém o que já existe hoje e adiciona apenas vagas livres, registros de histórico e PDFs ausentes.
                        </p>
                      </div>
                    </label>
                  </div>

                  <button
                    type="button"
                    disabled={isRestoring}
                    onClick={handleConfirmFileRestore}
                    className="w-full px-4 py-3 bg-amber-600 hover:bg-amber-500 disabled:bg-amber-400 text-white font-bold text-xs rounded-xl shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isRestoring ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <RotateCcw className="w-4 h-4" />
                    )}
                    <span>
                      {isRestoring
                        ? 'Restaurando Dados...'
                        : restoreMode === 'replace'
                        ? 'Confirmar Restauração Completa'
                        : 'Confirmar Mesclagem de Dados'}
                    </span>
                  </button>
                </div>
              )}
            </>
          )}

          {/* TAB 3: LOCAL SNAPSHOTS */}
          {activeTab === 'snapshots' && (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                <div className="flex items-start gap-2">
                  <Clock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                  <span>
                    O sistema salva automaticamente até <strong>15 pontos de restauração</strong> no navegador (antes de limpezas, restaurações e periodicamente). Os arquivos binários PDF ficam apenas nos backups <strong>.json</strong> baixados.
                  </span>
                </div>
              </div>

              {loadingSnapshots ? (
                <div className="p-8 text-center text-slate-500 text-xs flex flex-col items-center gap-2">
                  <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
                  <span>Carregando pontos locais...</span>
                </div>
              ) : snapshots.length === 0 ? (
                <div className="p-10 text-center text-slate-500">
                  <HardDrive className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                  <p className="text-xs font-bold text-slate-700">Nenhum ponto de restauração salvo ainda</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Use o botão "Salvar Ponto Local Agora" na aba Exportar ou continue usando o pátio para geração automática.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                  {snapshots.map(snap => (
                    <div key={snap.id} className="p-3.5 bg-white hover:bg-slate-50/80 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center flex-wrap gap-2">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${getReasonBadgeClasses(snap.reason)}`}>
                            {snap.label}
                          </span>
                          <span className="text-xs font-bold text-slate-900">
                            {formatBackupDateTime(snap.createdAt)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {snap.occupiedCount} vagas ocupadas • {snap.historyCount} no histórico • {snap.pdfCount} ref. PDF • {formatFileSize(snap.sizeBytes)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {confirmRestoreSnapId === snap.id ? (
                          <>
                            <button
                              type="button"
                              disabled={isRestoring}
                              onClick={() => handleRestoreFromSnapshot(snap.id)}
                              className="px-2.5 py-1.5 bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold rounded-lg transition-colors cursor-pointer"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRestoreSnapId(null)}
                              className="px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </>
                        ) : confirmDeleteId === snap.id ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleDeleteSnapshot(snap.id)}
                              className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold rounded-lg transition-colors cursor-pointer"
                            >
                              Excluir
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer"
                            >
                              Voltar
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(null);
                                setConfirmRestoreSnapId(snap.id);
                              }}
                              className="px-2.5 py-1.5 bg-[#0f7a47] hover:bg-[#0c653a] text-white text-[11px] font-semibold rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Restaurar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadSnapshot(snap.id)}
                              title="Baixar este ponto em JSON"
                              className="p-1.5 bg-slate-100 hover:bg-emerald-100 text-slate-700 hover:text-emerald-800 rounded-lg transition-colors cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmRestoreSnapId(null);
                                setConfirmDeleteId(snap.id);
                              }}
                              title="Excluir ponto local"
                              className="p-1.5 bg-slate-100 hover:bg-rose-100 text-slate-600 hover:text-rose-700 rounded-lg transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-[#f8f9fb] border-t border-[#e6e8ec] flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white border border-[#e6e8ec] hover:bg-slate-50 text-slate-700 font-semibold text-xs rounded-xl transition-colors cursor-pointer"
          >
            Fechar
          </button>
        </div>
    </section>
  );
};

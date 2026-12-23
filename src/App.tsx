import React, { useState, useEffect, useMemo, useRef } from 'react';
import { YardSpot, VehicleRecord, PDFExportOptions, PdfAttachment } from './types';
import {
  loadYardSpots,
  saveYardSpots,
  loadYardHistory,
  saveYardHistory,
  getFormattedLastSaved,
  resetToSampleData,
  clearAllYardData,
  loadYardCapacity,
  saveYardCapacity,
  resizeYardSpots,
  DEFAULT_YARD_CAPACITY
} from './utils/storage';
import {
  loadGeneralPdfAttachments,
  saveGeneralPdfAttachments,
  deletePdfBlob,
  clearAllPdfBlobs,
  formatFileSize,
  ensureSeededHistoricalReports
} from './utils/pdfStorage';
import {
  ABMBackupPayload,
  RestoreMode,
  createLocalSnapshot,
  getBackupAgeStatus,
  getLastManualBackupAt,
  maybeCreateAutoSnapshot,
  mergeBackupData,
  restorePdfBlobsFromBackup
} from './utils/backupStorage';
import { generateABMPdfReport } from './utils/pdfGenerator';
import { generateABMExcelReport } from './utils/excelGenerator';
import { DEFAULT_DAILY_RATE } from './utils/pricing';

import { SidebarRail } from './components/SidebarRail';
import { TopBar } from './components/TopBar';
import { YardLeftColumn } from './components/YardLeftColumn';
import { TruckBayVisualizer, BayViewMode } from './components/TruckBayVisualizer';
import { YardGrid } from './components/YardGrid';
import { HistoryView } from './components/HistoryView';
import { PdfReportsView } from './components/PdfReportsView';
import { EntryModal } from './components/EntryModal';
import { BatchEntryModal } from './components/BatchEntryModal';
import { ExitModal } from './components/ExitModal';
import { SpotDetailsModal } from './components/SpotDetailsModal';
import { PDFExportModal } from './components/PDFExportModal';
import { ImportFromReportModal, OccupiedVehiclePayload } from './components/ImportFromReportModal';
import { ConfirmModal } from './components/ConfirmModal';
import { ClearHistoryModal } from './components/ClearHistoryModal';
import { BackupModal } from './components/BackupModal';
import { SettingsModal } from './components/SettingsModal';

import { CheckCircle2, AlertCircle, Info, Plus, Layers, Truck, FileText, Paperclip } from 'lucide-react';

export default function App() {
  const [spots, setSpots] = useState<YardSpot[]>([]);
  const [history, setHistory] = useState<VehicleRecord[]>([]);
  const [generalPdfAttachments, setGeneralPdfAttachments] = useState<PdfAttachment[]>([]);
  const [lastSavedTime, setLastSavedTime] = useState<string>('Agora');
  const [activeTab, setActiveTab] = useState<'yard' | 'history' | 'pdfs'>('yard');

  // Modal states
  const [isEntryModalOpen, setIsEntryModalOpen] = useState(false);
  const [selectedSpotForEntry, setSelectedSpotForEntry] = useState<number | undefined>(undefined);

  const [isBatchEntryModalOpen, setIsBatchEntryModalOpen] = useState(false);

  const [isExitModalOpen, setIsExitModalOpen] = useState(false);
  const [selectedSpotForExit, setSelectedSpotForExit] = useState<YardSpot | null>(null);

  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const [selectedSpotForDetails, setSelectedSpotForDetails] = useState<YardSpot | null>(null);

  const [isPDFModalOpen, setIsPDFModalOpen] = useState(false);
  const [isImportReportModalOpen, setIsImportReportModalOpen] = useState(false);
  const [selectedPdfForImport, setSelectedPdfForImport] = useState<PdfAttachment | null>(null);
  const [isConfirmingReset, setIsConfirmingReset] = useState(false);
  const [isClearHistoryModalOpen, setIsClearHistoryModalOpen] = useState(false);
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [yardCapacity, setYardCapacity] = useState<number>(DEFAULT_YARD_CAPACITY);
  const [hasRecentBackup, setHasRecentBackup] = useState(false);
  const [focusedSpotNumber, setFocusedSpotNumber] = useState<number | null>(null);
  const [bayStartSpot, setBayStartSpot] = useState<number>(1);
  const [bayViewMode, setBayViewMode] = useState<BayViewMode>('block');
  const hasLoadedRef = useRef(false);

  // Toast alert
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'info' | 'error' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (text: string, type: 'success' | 'info' | 'error' = 'success') => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToastMessage({ text, type });
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 4000);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const cleanupOrphanedPdfBlobs = (
    removedIds: string[],
    nextGeneral: PdfAttachment[],
    nextSpots: YardSpot[],
    nextHistory: VehicleRecord[]
  ) => {
    if (removedIds.length === 0) return;
    const stillUsed = new Set<string>();
    nextGeneral.forEach(a => stillUsed.add(a.id));
    nextSpots.forEach(s => s.currentVehicle?.attachments?.forEach(a => stillUsed.add(a.id)));
    nextHistory.forEach(h => h.attachments?.forEach(a => stillUsed.add(a.id)));

    Array.from(new Set(removedIds)).forEach(id => {
      if (!stillUsed.has(id)) {
        deletePdfBlob(id);
      }
    });
  };

  // Initial Load
  useEffect(() => {
    const loadedCapacity = loadYardCapacity();
    const loadedSpots = loadYardSpots(loadedCapacity);
    const loadedHistory = loadYardHistory();
    const loadedPdfs = loadGeneralPdfAttachments();
    setYardCapacity(loadedSpots.length);
    setSpots(loadedSpots);
    setHistory(loadedHistory);
    setGeneralPdfAttachments(loadedPdfs);
    setLastSavedTime(getFormattedLastSaved());
    setHasRecentBackup(getBackupAgeStatus(getLastManualBackupAt()) === 'recent');
    hasLoadedRef.current = true;
    void maybeCreateAutoSnapshot(loadedSpots, loadedHistory, loadedPdfs);
    void ensureSeededHistoricalReports(loadedPdfs).then(updatedPdfs => {
      if (updatedPdfs) {
        setGeneralPdfAttachments(updatedPdfs);
      }
    });
  }, []);

  // Rolling automatic local safety snapshots when data changes
  useEffect(() => {
    if (!hasLoadedRef.current) return;
    void maybeCreateAutoSnapshot(spots, history, generalPdfAttachments);
  }, [spots, history, generalPdfAttachments]);

  // Compute available free spots (numbers 1 to 100)
  const availableSpots = useMemo(() => {
    return spots
      .filter(s => s.status === 'free')
      .map(s => s.spotNumber)
      .sort((a, b) => a - b);
  }, [spots]);

  // Handler: Open Entry Modal for a spot or first available
  const handleOpenEntry = (spotNumber?: number) => {
    if (availableSpots.length === 0) {
      showToast('Atenção: O pátio está 100% lotado! Libere uma vaga para dar nova entrada.', 'error');
      return;
    }
    setSelectedSpotForEntry(spotNumber);
    setIsEntryModalOpen(true);
  };

  // Handler: Submit Entry
  const handleSubmitEntry = (vehicleData: Omit<VehicleRecord, 'id' | 'status'>) => {
    const newRecord: VehicleRecord = {
      ...vehicleData,
      id: `veh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      status: 'active'
    };

    const updatedSpots = spots.map(spot => {
      if (spot.spotNumber === vehicleData.spotNumber) {
        return {
          ...spot,
          status: 'occupied' as const,
          currentVehicle: newRecord
        };
      }
      return spot;
    });

    setSpots(updatedSpots);
    saveYardSpots(updatedSpots);
    setLastSavedTime(getFormattedLastSaved());

    showToast(`Veículo ${newRecord.plate} (${newRecord.model}) registrado na VAGA #${String(newRecord.spotNumber).padStart(3, '0')} com sucesso!`, 'success');
  };

  // Handler: Open Batch Entry Modal
  const handleOpenBatchEntry = () => {
    if (availableSpots.length === 0) {
      showToast('Atenção: O pátio está 100% lotado! Libere vagas antes de dar entrada em lote.', 'error');
      return;
    }
    setIsBatchEntryModalOpen(true);
  };

  // Handler: Submit Batch Entry
  const handleSubmitBatchEntry = (
    batchVehicles: { spotNumber: number; plate: string; model: string; companyName?: string; dailyRate?: number; notes?: string }[]
  ) => {
    const nowIso = new Date().toISOString();
    
    // Map of spot numbers to new vehicles
    const batchMap = new Map<number, VehicleRecord>();
    batchVehicles.forEach(item => {
      batchMap.set(item.spotNumber, {
        id: `veh-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        spotNumber: item.spotNumber,
        plate: item.plate,
        model: item.model,
        companyName: item.companyName || 'Transportadora / Terceiro',
        entryTime: nowIso,
        dailyRate: item.dailyRate ?? DEFAULT_DAILY_RATE,
        status: 'active',
        notes: item.notes
      });
    });

    const updatedSpots = spots.map(spot => {
      if (batchMap.has(spot.spotNumber)) {
        return {
          ...spot,
          status: 'occupied' as const,
          currentVehicle: batchMap.get(spot.spotNumber)
        };
      }
      return spot;
    });

    setSpots(updatedSpots);
    saveYardSpots(updatedSpots);
    setLastSavedTime(getFormattedLastSaved());

    showToast(`Sucesso! ${batchVehicles.length} veículos cadastrados em lote no pátio.`, 'success');
  };

  // Handler: Open Exit Modal
  const handleOpenExit = (spot: YardSpot) => {
    setSelectedSpotForExit(spot);
    setIsExitModalOpen(true);
  };

  // Handler: Confirm Exit
  const handleSubmitExit = (
    spotNumber: number,
    exitNotes?: string,
    finalAmount?: number,
    dailyRate?: number,
    customExitTime?: string,
    customEntryTime?: string,
    attachments?: PdfAttachment[]
  ) => {
    const targetSpot = spots.find(s => s.spotNumber === spotNumber);
    if (!targetSpot || !targetSpot.currentVehicle) return;

    const vehicle = targetSpot.currentVehicle;
    const nowIso = new Date().toISOString();
    const effectiveExitTime = customExitTime || nowIso;
    const effectiveEntryTime = customEntryTime || vehicle.entryTime;
    const effectiveDailyRate = typeof dailyRate === 'number' ? dailyRate : (vehicle.dailyRate ?? DEFAULT_DAILY_RATE);

    const exitedRecord: VehicleRecord = {
      ...vehicle,
      entryTime: effectiveEntryTime,
      exitTime: effectiveExitTime,
      dailyRate: effectiveDailyRate,
      totalAmount: typeof finalAmount === 'number' ? finalAmount : undefined,
      attachments: attachments ?? vehicle.attachments,
      status: 'exited',
      notes: exitNotes ? (vehicle.notes ? `${vehicle.notes} | Saída: ${exitNotes}` : `Saída: ${exitNotes}`) : vehicle.notes
    };

    // Free the spot
    const updatedSpots = spots.map(s => {
      if (s.spotNumber === spotNumber) {
        return {
          spotNumber,
          status: 'free' as const
        };
      }
      return s;
    });

    // Add to history
    const updatedHistory = [exitedRecord, ...history];

    const removedAttachmentIds = (vehicle.attachments || [])
      .filter(oldAtt => !(attachments ?? vehicle.attachments ?? []).some(a => a.id === oldAtt.id))
      .map(a => a.id);

    setSpots(updatedSpots);
    setHistory(updatedHistory);
    saveYardSpots(updatedSpots);
    saveYardHistory(updatedHistory);
    cleanupOrphanedPdfBlobs(removedAttachmentIds, generalPdfAttachments, updatedSpots, updatedHistory);
    setLastSavedTime(getFormattedLastSaved());

    showToast(`Saída do veículo ${vehicle.plate} confirmada! Vaga #${String(spotNumber).padStart(3, '0')} agora está LIVRE.`, 'info');
  };

  // Handler: Update Vehicle Details
  const handleUpdateVehicle = (updatedVehicle: VehicleRecord) => {
    const previousSpot = spots.find(s => s.spotNumber === updatedVehicle.spotNumber);
    const removedIds = (previousSpot?.currentVehicle?.attachments || [])
      .filter(oldAtt => !(updatedVehicle.attachments || []).some(a => a.id === oldAtt.id))
      .map(a => a.id);

    const updatedSpots = spots.map(s => {
      if (s.spotNumber === updatedVehicle.spotNumber) {
        return {
          ...s,
          currentVehicle: updatedVehicle
        };
      }
      return s;
    });

    setSpots(updatedSpots);
    saveYardSpots(updatedSpots);
    cleanupOrphanedPdfBlobs(removedIds, generalPdfAttachments, updatedSpots, history);
    setLastSavedTime(getFormattedLastSaved());
    showToast(`Cadastro do veículo ${updatedVehicle.plate} atualizado com sucesso.`, 'success');
  };

  // Handler: Relocate Vehicle to another spot
  const handleRelocateVehicle = (currentSpotNum: number, newSpotNum: number) => {
    const currentSpot = spots.find(s => s.spotNumber === currentSpotNum);
    if (!currentSpot || !currentSpot.currentVehicle) return;

    const vehicle = { ...currentSpot.currentVehicle, spotNumber: newSpotNum };

    const updatedSpots = spots.map(s => {
      if (s.spotNumber === currentSpotNum) {
        return { spotNumber: currentSpotNum, status: 'free' as const };
      }
      if (s.spotNumber === newSpotNum) {
        return { spotNumber: newSpotNum, status: 'occupied' as const, currentVehicle: vehicle };
      }
      return s;
    });

    setSpots(updatedSpots);
    saveYardSpots(updatedSpots);
    setLastSavedTime(getFormattedLastSaved());
    showToast(`Veículo ${vehicle.plate} transferido da Vaga #${currentSpotNum} para a Vaga #${newSpotNum}.`, 'info');
  };

  // Handler: Delete Active Vehicle from Yard (Free spot without history)
  const handleDeleteActiveVehicle = (spotNumber: number) => {
    const targetSpot = spots.find(s => s.spotNumber === spotNumber);
    const plate = targetSpot?.currentVehicle?.plate || '';
    const removedIds = (targetSpot?.currentVehicle?.attachments || []).map(a => a.id);

    const updatedSpots = spots.map(s => {
      if (s.spotNumber === spotNumber) {
        return { spotNumber, status: 'free' as const };
      }
      return s;
    });

    setSpots(updatedSpots);
    saveYardSpots(updatedSpots);
    cleanupOrphanedPdfBlobs(removedIds, generalPdfAttachments, updatedSpots, history);
    setLastSavedTime(getFormattedLastSaved());
    showToast(`Placa ${plate} e registro da Vaga #${String(spotNumber).padStart(3, '0')} foram excluídos com sucesso.`, 'info');
  };

  // Handler: Delete single record from history
  const handleDeleteHistoryRecord = (recordId: string) => {
    const targetRecord = history.find(r => r.id === recordId);
    const removedIds = (targetRecord?.attachments || []).map(a => a.id);
    const updatedHistory = history.filter(r => r.id !== recordId);

    setHistory(updatedHistory);
    saveYardHistory(updatedHistory);
    cleanupOrphanedPdfBlobs(removedIds, generalPdfAttachments, spots, updatedHistory);
    setLastSavedTime(getFormattedLastSaved());
    showToast(`Registro de placa ${targetRecord?.plate || ''} removido do histórico.`, 'info');
  };

  // Handler: Update single history record
  const handleUpdateHistoryRecord = (updatedRecord: VehicleRecord) => {
    const prevRecord = history.find(r => r.id === updatedRecord.id);
    const removedIds = (prevRecord?.attachments || [])
      .filter(oldAtt => !(updatedRecord.attachments || []).some(a => a.id === oldAtt.id))
      .map(a => a.id);
    const updatedHistory = history.map(r => r.id === updatedRecord.id ? updatedRecord : r);

    setHistory(updatedHistory);
    saveYardHistory(updatedHistory);
    cleanupOrphanedPdfBlobs(removedIds, generalPdfAttachments, spots, updatedHistory);
    setLastSavedTime(getFormattedLastSaved());
    showToast(`Histórico do veículo ${updatedRecord.plate} atualizado com sucesso.`, 'success');
  };

  // Handler: Reset sample data
  const handleResetData = () => {
    setIsConfirmingReset(true);
  };

  const executeResetData = () => {
    void createLocalSnapshot(spots, history, generalPdfAttachments, 'before_reset', 'Antes de Restaurar Exemplos');
    const { spots: resSpots, history: resHist } = resetToSampleData(yardCapacity);
    setSpots(resSpots);
    setHistory(resHist);
    setLastSavedTime(getFormattedLastSaved());
    showToast('Dados restaurados para os exemplos (um ponto local foi salvo automaticamente).', 'info');
  };

  // Handlers: Clear History / Entries
  const handleClearHistoryOnly = () => {
    void createLocalSnapshot(spots, history, generalPdfAttachments, 'before_clear', 'Antes de Limpar Histórico');
    const removedIds = history.flatMap(h => (h.attachments || []).map(a => a.id));
    setHistory([]);
    saveYardHistory([]);
    cleanupOrphanedPdfBlobs(removedIds, generalPdfAttachments, spots, []);
    setLastSavedTime(getFormattedLastSaved());
    showToast('Histórico limpo com sucesso (ponto de recuperação salvo em Backup).', 'info');
  };

  const handleClearActiveEntriesOnly = () => {
    void createLocalSnapshot(spots, history, generalPdfAttachments, 'before_clear', 'Antes de Limpar Pátio');
    const removedIds = spots.flatMap(s => (s.currentVehicle?.attachments || []).map(a => a.id));
    const clearedSpots = spots.map(s => ({
      spotNumber: s.spotNumber,
      status: 'free' as const
    }));
    setSpots(clearedSpots);
    saveYardSpots(clearedSpots);
    cleanupOrphanedPdfBlobs(removedIds, generalPdfAttachments, clearedSpots, history);
    setLastSavedTime(getFormattedLastSaved());
    showToast('Entradas ativas liberadas (ponto de recuperação salvo em Backup).', 'info');
  };

  const handleClearAllData = () => {
    void createLocalSnapshot(spots, history, generalPdfAttachments, 'before_clear', 'Antes de Limpar Tudo');
    const { spots: emptySpots, history: emptyHistory } = clearAllYardData(yardCapacity);
    setSpots(emptySpots);
    setHistory(emptyHistory);
    setGeneralPdfAttachments([]);
    saveGeneralPdfAttachments([]);
    clearAllPdfBlobs();
    setLastSavedTime(getFormattedLastSaved());
    showToast('Pátio, histórico e PDFs limpos (registros salvos em Pontos Locais no Backup).', 'info');
  };

  // Handler: Restore from Backup JSON or Local Snapshot
  const handleRestoreBackup = async (
    payload: ABMBackupPayload,
    mode: RestoreMode,
    sourceLabel: string
  ) => {
    await createLocalSnapshot(
      spots,
      history,
      generalPdfAttachments,
      'before_restore',
      'Antes de Restaurar Backup'
    );

    const restoredPdfCount = await restorePdfBlobsFromBackup(payload.data.pdfBlobs);

    if (mode === 'merge') {
      const merged = mergeBackupData(
        { spots, history, generalPdfAttachments },
        {
          spots: payload.data.spots,
          history: payload.data.history,
          generalPdfAttachments: payload.data.generalPdfAttachments
        }
      );
      setSpots(merged.spots);
      setHistory(merged.history);
      setGeneralPdfAttachments(merged.generalPdfAttachments);
      saveYardSpots(merged.spots);
      saveYardHistory(merged.history);
      saveGeneralPdfAttachments(merged.generalPdfAttachments);
      setLastSavedTime(getFormattedLastSaved());
      showToast(
        `Mesclagem concluída de ${sourceLabel}: +${merged.addedSpots} vagas, +${merged.addedHistory} histórico${restoredPdfCount > 0 ? `, ${restoredPdfCount} PDFs restaurados` : ''}.`,
        'success'
      );
    } else {
      const nextCap = payload.data.spots.length;
      saveYardCapacity(nextCap);
      setYardCapacity(nextCap);
      setSpots(payload.data.spots);
      setHistory(payload.data.history);
      setGeneralPdfAttachments(payload.data.generalPdfAttachments);
      saveYardSpots(payload.data.spots);
      saveYardHistory(payload.data.history);
      saveGeneralPdfAttachments(payload.data.generalPdfAttachments);
      setLastSavedTime(getFormattedLastSaved());
      showToast(
        `Backup restaurado de ${sourceLabel}: ${payload.stats.occupiedSpots} vagas, ${payload.stats.historyCount} no histórico${restoredPdfCount > 0 ? ` e ${restoredPdfCount} PDFs` : ''}.`,
        'success'
      );
    }
  };

  // Handlers: PDF Attachments Repository
  const handleAddGeneralPdfAttachments = (newItems: PdfAttachment[]) => {
    const updated = [...newItems, ...generalPdfAttachments];
    setGeneralPdfAttachments(updated);
    saveGeneralPdfAttachments(updated);
    setLastSavedTime(getFormattedLastSaved());
    showToast(`${newItems.length} ${newItems.length === 1 ? 'relatório em PDF anexado' : 'relatórios em PDF anexados'} com sucesso!`, 'success');
  };

  const handleRemovePdfAttachment = async (attachment: PdfAttachment) => {
    await deletePdfBlob(attachment.id);

    // Remove from general list if present
    if (generalPdfAttachments.some(a => a.id === attachment.id)) {
      const updatedGen = generalPdfAttachments.filter(a => a.id !== attachment.id);
      setGeneralPdfAttachments(updatedGen);
      saveGeneralPdfAttachments(updatedGen);
    }

    // Remove from active spots if present
    let spotsChanged = false;
    const updatedSpots = spots.map(spot => {
      if (spot.currentVehicle?.attachments?.some(a => a.id === attachment.id)) {
        spotsChanged = true;
        return {
          ...spot,
          currentVehicle: {
            ...spot.currentVehicle,
            attachments: spot.currentVehicle.attachments.filter(a => a.id !== attachment.id)
          }
        };
      }
      return spot;
    });
    if (spotsChanged) {
      setSpots(updatedSpots);
      saveYardSpots(updatedSpots);
    }

    // Remove from history if present
    let historyChanged = false;
    const updatedHistory = history.map(rec => {
      if (rec.attachments?.some(a => a.id === attachment.id)) {
        historyChanged = true;
        return {
          ...rec,
          attachments: rec.attachments.filter(a => a.id !== attachment.id)
        };
      }
      return rec;
    });
    if (historyChanged) {
      setHistory(updatedHistory);
      saveYardHistory(updatedHistory);
    }

    setLastSavedTime(getFormattedLastSaved());
    showToast(`Relatório PDF "${attachment.name}" removido.`, 'info');
  };

  // Handler: Open Import From Report Modal
  const handleOpenImportReport = (attachment?: PdfAttachment) => {
    setSelectedPdfForImport(attachment || null);
    setIsImportReportModalOpen(true);
  };

  // Handler: Occupy yard spots directly from parsed report
  const handleOccupyFromReport = (
    vehicles: OccupiedVehiclePayload[],
    options: { clearYardFirst: boolean }
  ) => {
    const vehicleBySpot = new Map<number, VehicleRecord>();
    vehicles.forEach((item, idx) => {
      const vehId = `veh-imp-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`;
      vehicleBySpot.set(item.spotNumber, {
        id: vehId,
        spotNumber: item.spotNumber,
        plate: item.plate,
        model: item.model,
        companyName: item.companyName,
        entryTime: item.entryTime,
        dailyRate: item.dailyRate,
        status: 'active',
        notes: item.notes || undefined,
        attachments: item.attachment ? [{ ...item.attachment, vehicleId: vehId }] : undefined
      });
    });

    const updatedSpots = spots.map(spot => {
      const incoming = vehicleBySpot.get(spot.spotNumber);
      if (incoming) {
        return {
          spotNumber: spot.spotNumber,
          status: 'occupied' as const,
          currentVehicle: incoming
        };
      }
      if (options.clearYardFirst) {
        return {
          spotNumber: spot.spotNumber,
          status: 'free' as const
        };
      }
      return spot;
    });

    setSpots(updatedSpots);
    saveYardSpots(updatedSpots);
    setLastSavedTime(getFormattedLastSaved());
    setActiveTab('yard');
    showToast(
      `${vehicles.length} ${vehicles.length === 1 ? 'vaga ocupada' : 'vagas ocupadas'} com sucesso a partir do relatório!`,
      'success'
    );
  };

  // Handler: Generate PDF
  const handleGeneratePDF = (options: PDFExportOptions) => {
    try {
      generateABMPdfReport(spots, history, options);
      showToast('Relatório PDF corporativo (preto e branco) gerado e baixado com sucesso!', 'success');
    } catch {
      showToast('Não foi possível gerar o relatório em PDF. Tente novamente.', 'error');
    }
  };

  // Handler: Generate Complete Excel (.xlsx)
  const handleGenerateExcel = async (options: PDFExportOptions) => {
    try {
      const { fileName } = await generateABMExcelReport(spots, history, options);
      showToast(`Relatório Excel completo "${fileName}" gerado e baixado com sucesso!`, 'success');
    } catch {
      showToast('Não foi possível gerar o arquivo Excel. Tente novamente.', 'error');
    }
  };

  const occupiedCount = spots.filter(s => s.status === 'occupied').length;
  const allAttachedPdfs = useMemo(() => {
    const fromSpots = spots
      .filter(s => s.status === 'occupied' && s.currentVehicle?.attachments?.length)
      .flatMap(s => s.currentVehicle!.attachments!);
    const fromHistory = history
      .filter(h => h.attachments?.length)
      .flatMap(h => h.attachments!);
    const combined = [...generalPdfAttachments, ...fromSpots, ...fromHistory];
    const seen = new Set<string>();
    return combined
      .filter(att => {
        if (seen.has(att.id)) return false;
        seen.add(att.id);
        return true;
      })
      .sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());
  }, [generalPdfAttachments, spots, history]);
  const totalPdfAttachmentsCount = allAttachedPdfs.length;

  const syncedSpotForDetails = useMemo(() => {
    if (!selectedSpotForDetails) return null;
    return spots.find(s => s.spotNumber === selectedSpotForDetails.spotNumber) || selectedSpotForDetails;
  }, [spots, selectedSpotForDetails]);

  const focusedSpot = useMemo(() => {
    if (focusedSpotNumber !== null) {
      const match = spots.find(s => s.spotNumber === focusedSpotNumber);
      if (match) return match;
    }
    return spots.find(s => s.status === 'occupied' && !!s.currentVehicle) || null;
  }, [spots, focusedSpotNumber]);

  const handleSaveCapacity = (nextCapacity: number): { ok: boolean; error?: string } => {
    void createLocalSnapshot(spots, history, generalPdfAttachments, 'before_clear', 'Antes de Redimensionar Pátio');
    const result = resizeYardSpots(spots, nextCapacity);
    if (result.error) {
      return { ok: false, error: result.error };
    }
    setSpots(result.spots);
    setYardCapacity(result.capacity);
    setBayStartSpot(prev => Math.min(prev, Math.max(1, result.capacity - 15)));
    if (focusedSpotNumber && focusedSpotNumber > result.capacity) {
      setFocusedSpotNumber(null);
    }
    setLastSavedTime(getFormattedLastSaved());
    const relocatedSuffix =
      result.relocatedCount && result.relocatedCount > 0
        ? ` (${result.relocatedCount} ${result.relocatedCount === 1 ? 'veículo realocado' : 'veículos realocados'} para vagas livres)`
        : '';
    showToast(`Capacidade do pátio atualizada para ${result.capacity.toLocaleString('pt-BR')} vagas${relocatedSuffix}!`, 'success');
    return { ok: true };
  };

  const hasOpenPanel =
    isEntryModalOpen ||
    isBatchEntryModalOpen ||
    isExitModalOpen ||
    isDetailsModalOpen ||
    isPDFModalOpen ||
    isImportReportModalOpen ||
    isClearHistoryModalOpen ||
    isBackupModalOpen ||
    isSettingsModalOpen;

  const closeAllPanels = () => {
    setIsEntryModalOpen(false);
    setIsBatchEntryModalOpen(false);
    setIsExitModalOpen(false);
    setIsDetailsModalOpen(false);
    setIsPDFModalOpen(false);
    setIsImportReportModalOpen(false);
    setSelectedPdfForImport(null);
    setIsConfirmingReset(false);
    setIsClearHistoryModalOpen(false);
    setIsBackupModalOpen(false);
    setIsSettingsModalOpen(false);
  };

  const openPanel = (opener: () => void) => {
    closeAllPanels();
    opener();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectTab = (tab: 'yard' | 'history' | 'pdfs') => {
    closeAllPanels();
    setActiveTab(tab);
  };

  const handleOpenFullYard = () => {
    closeAllPanels();
    setActiveTab('yard');
    setBayViewMode('all');
    setFocusedSpotNumber(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFocusSpot = (spot: YardSpot) => {
    setFocusedSpotNumber(spot.spotNumber);
    // Keep the yard blueprint showing the sector block containing this spot
    const blockIndex = Math.floor((spot.spotNumber - 1) / 16);
    const maxStart = Math.max(1, spots.length - 15);
    setBayStartSpot(Math.min(maxStart, blockIndex * 16 + 1));
  };

  return (
    <div className="min-h-screen bg-[#f4f5f7] text-slate-900 font-sans antialiased flex flex-col lg:flex-row selection:bg-[#0f7a47] selection:text-white">
      {/* Slim Left Icon Navigation Rail */}
      <SidebarRail
        activeTab={activeTab}
        setActiveTab={handleSelectTab}
        onOpenEntryModal={() => openPanel(() => handleOpenEntry())}
        onOpenBatchEntryModal={() => openPanel(handleOpenBatchEntry)}
        onOpenImportReport={() => openPanel(() => handleOpenImportReport())}
        onOpenPDFModal={() => openPanel(() => setIsPDFModalOpen(true))}
        onOpenBackupModal={() => openPanel(() => setIsBackupModalOpen(true))}
        onOpenSettingsModal={() => openPanel(() => setIsSettingsModalOpen(true))}
        onOpenClearHistoryModal={() => openPanel(() => setIsClearHistoryModalOpen(true))}
        onResetData={() => {
          closeAllPanels();
          handleResetData();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        hasRecentBackup={hasRecentBackup}
        totalPdfAttachmentsCount={totalPdfAttachmentsCount}
      />

      {/* Right Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Crisp White Top Breadcrumb Bar */}
        <TopBar
          activeTab={activeTab}
          selectedPlate={focusedSpot?.currentVehicle?.plate}
          selectedSpotNumber={focusedSpot?.spotNumber}
          totalSpots={spots.length || yardCapacity}
          isFullYardView={activeTab === 'yard' && bayViewMode === 'all'}
          lastSavedTime={lastSavedTime}
          hasRecentBackup={hasRecentBackup}
          onOpenFullYard={handleOpenFullYard}
          onOpenSettingsModal={() => openPanel(() => setIsSettingsModalOpen(true))}
          onOpenBackupModal={() => openPanel(() => setIsBackupModalOpen(true))}
          onOpenPDFModal={() => openPanel(() => setIsPDFModalOpen(true))}
        />

        {/* Main Workspace Container */}
        <main className="flex-1 w-full max-w-[1600px] mx-auto px-4 sm:px-6 py-5 space-y-5">
          {/* Inline Notification Banner (no floating popup) */}
          {toastMessage && (
            <div
              role="status"
              className={`px-4 py-3 rounded-xl border flex items-center gap-2.5 ${
                toastMessage.type === 'error'
                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                  : toastMessage.type === 'info'
                  ? 'bg-slate-900 text-white border-slate-800'
                  : 'bg-[#eaf6f0] text-[#0f7a47] border-[#cde8d9]'
              }`}
            >
              {toastMessage.type === 'error' ? (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              ) : toastMessage.type === 'info' ? (
                <Info className="w-4 h-4 text-sky-300 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[#0f7a47] shrink-0" />
              )}
              <p className="text-xs font-semibold leading-snug">{toastMessage.text}</p>
            </div>
          )}

          {/* Inline Reset Confirmation Banner */}
          <ConfirmModal
            isOpen={isConfirmingReset}
            title="Restaurar Dados de Exemplo"
            message="Deseja restaurar os dados de exemplo do pátio? As alterações atuais serão redefinidas."
            confirmLabel="Sim, Restaurar Exemplos"
            cancelLabel="Cancelar"
            variant="warning"
            onConfirm={() => {
              executeResetData();
              setIsConfirmingReset(false);
            }}
            onClose={() => setIsConfirmingReset(false)}
          />

          {/* Sub-Header Context Row matching Horizon reference */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center flex-wrap gap-2.5">
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 truncate">
                  {activeTab === 'yard'
                    ? focusedSpot?.currentVehicle
                      ? `${focusedSpot.currentVehicle.plate} · Vaga #${String(focusedSpot.spotNumber).padStart(3, '0')}`
                      : 'Controle de Pátio'
                    : activeTab === 'history'
                    ? 'Histórico de Movimentações'
                    : 'Relatórios PDF Anexados'}
                </h1>
                {activeTab === 'yard' && (
                  <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
                    {occupiedCount} ocupadas · {availableSpots.length} livres
                  </span>
                )}
              </div>

              {/* Clean typographic view switcher */}
              <div className="flex items-center gap-4 mt-2 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => handleSelectTab('yard')}
                  className={`inline-flex items-center gap-1.5 pb-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'yard' && !hasOpenPanel
                      ? 'border-[#0f7a47] text-[#0f7a47]'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <Truck className="w-3.5 h-3.5" />
                  <span>Pátio ({occupiedCount})</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectTab('history')}
                  className={`inline-flex items-center gap-1.5 pb-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'history' && !hasOpenPanel
                      ? 'border-[#0f7a47] text-[#0f7a47]'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Histórico ({history.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectTab('pdfs')}
                  className={`inline-flex items-center gap-1.5 pb-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'pdfs' && !hasOpenPanel
                      ? 'border-[#0f7a47] text-[#0f7a47]'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  <span>PDFs ({totalPdfAttachmentsCount})</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                id="btn-entrada-em-lote"
                onClick={() => openPanel(handleOpenBatchEntry)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-[#e6e8ec] text-xs font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                <Layers className="w-3.5 h-3.5 text-slate-600" />
                <span>Entrada em Lote</span>
              </button>

              <button
                type="button"
                id="btn-nova-entrada"
                onClick={() => openPanel(() => handleOpenEntry())}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0f7a47] hover:bg-[#0c653a] text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Dar Entrada</span>
              </button>
            </div>
          </div>

          {/* Inline Action Panels (no floating modal windows) */}
          {isEntryModalOpen && (
            <EntryModal
              isOpen={isEntryModalOpen}
              onClose={() => setIsEntryModalOpen(false)}
              preselectedSpotNumber={selectedSpotForEntry}
              availableSpots={availableSpots}
              onSubmitEntry={handleSubmitEntry}
            />
          )}

          {isBatchEntryModalOpen && (
            <BatchEntryModal
              isOpen={isBatchEntryModalOpen}
              onClose={() => setIsBatchEntryModalOpen(false)}
              availableSpots={availableSpots}
              onSubmitBatch={handleSubmitBatchEntry}
            />
          )}

          {isExitModalOpen && (
            <ExitModal
              isOpen={isExitModalOpen}
              onClose={() => setIsExitModalOpen(false)}
              spot={selectedSpotForExit}
              onSubmitExit={handleSubmitExit}
            />
          )}

          {isDetailsModalOpen && (
            <SpotDetailsModal
              isOpen={isDetailsModalOpen}
              onClose={() => setIsDetailsModalOpen(false)}
              spot={syncedSpotForDetails}
              availableSpots={availableSpots}
              onUpdateVehicle={handleUpdateVehicle}
              onRelocateVehicle={handleRelocateVehicle}
              onOpenExitModal={spot => openPanel(() => handleOpenExit(spot))}
              onDeleteVehicle={handleDeleteActiveVehicle}
            />
          )}

          {isPDFModalOpen && (
            <PDFExportModal
              isOpen={isPDFModalOpen}
              onClose={() => setIsPDFModalOpen(false)}
              onGeneratePDF={handleGeneratePDF}
              onGenerateExcel={handleGenerateExcel}
              occupiedCount={occupiedCount}
              historyCount={history.length}
              spots={spots}
              history={history}
            />
          )}

          {isImportReportModalOpen && (
            <ImportFromReportModal
              isOpen={isImportReportModalOpen}
              onClose={() => {
                setIsImportReportModalOpen(false);
                setSelectedPdfForImport(null);
              }}
              spots={spots}
              attachedPdfs={allAttachedPdfs}
              initialAttachment={selectedPdfForImport}
              onNewPdfAttached={att => handleAddGeneralPdfAttachments([att])}
              onOccupySpots={handleOccupyFromReport}
            />
          )}

          {isClearHistoryModalOpen && (
            <ClearHistoryModal
              isOpen={isClearHistoryModalOpen}
              onClose={() => setIsClearHistoryModalOpen(false)}
              historyCount={history.length}
              occupiedCount={occupiedCount}
              onClearHistoryOnly={handleClearHistoryOnly}
              onClearActiveEntriesOnly={handleClearActiveEntriesOnly}
              onClearAll={handleClearAllData}
            />
          )}

          {isBackupModalOpen && (
            <BackupModal
              isOpen={isBackupModalOpen}
              onClose={() => setIsBackupModalOpen(false)}
              spots={spots}
              history={history}
              generalPdfAttachments={generalPdfAttachments}
              onRestoreBackup={handleRestoreBackup}
              onBackupCompleted={(_exportedAt, fileName, sizeBytes) => {
                setHasRecentBackup(true);
                showToast(
                  `Cópia de segurança "${fileName}" (${formatFileSize(sizeBytes)}) baixada com sucesso!`,
                  'success'
                );
              }}
              onNotify={showToast}
            />
          )}

          {isSettingsModalOpen && (
            <SettingsModal
              isOpen={isSettingsModalOpen}
              onClose={() => setIsSettingsModalOpen(false)}
              spots={spots}
              currentCapacity={spots.length || yardCapacity}
              onSaveCapacity={handleSaveCapacity}
              onOpenBackupModal={() => openPanel(() => setIsBackupModalOpen(true))}
            />
          )}

          {/* Tab 1: Signature 2-Column Horizon Workspace */}
          {!hasOpenPanel && activeTab === 'yard' && (
            <div className="flex flex-col lg:flex-row items-start gap-5">
              {/* Left Column: Vehicle Info + Capacity Ring + Activity Log */}
              <YardLeftColumn
                spots={spots}
                history={history}
                selectedSpot={focusedSpot}
                onEditSpot={spot => openPanel(() => {
                  setSelectedSpotForDetails(spot);
                  setIsDetailsModalOpen(true);
                })}
                onExitSpot={spot => openPanel(() => handleOpenExit(spot))}
                onEntrySpot={spotNum => openPanel(() => handleOpenEntry(spotNum))}
                onFocusSpot={handleFocusSpot}
              />

              {/* Right Column: Interactive Yard Aerial Map + Card Deck / Matrix / Table */}
              <div className="flex-1 min-w-0 w-full space-y-5">
                <TruckBayVisualizer
                  spots={spots}
                  selectedSpotNumber={focusedSpot?.spotNumber ?? null}
                  onSelectSpot={handleFocusSpot}
                  onEntrySpot={spotNum => openPanel(() => handleOpenEntry(spotNum))}
                  bayStartSpot={bayStartSpot}
                  onChangeBayStart={setBayStartSpot}
                  bayViewMode={bayViewMode}
                  onChangeBayViewMode={setBayViewMode}
                />

                <YardGrid
                  spots={spots}
                  selectedSpotNumber={focusedSpot?.spotNumber ?? null}
                  onFocusSpot={handleFocusSpot}
                  onSelectSpotEntry={spotNum => openPanel(() => handleOpenEntry(spotNum))}
                  onSelectSpotExit={spot => openPanel(() => handleOpenExit(spot))}
                  onSelectSpotDetails={spot => openPanel(() => {
                    setSelectedSpotForDetails(spot);
                    setIsDetailsModalOpen(true);
                  })}
                  onDeleteActiveVehicle={handleDeleteActiveVehicle}
                  onOpenPDFModal={() => openPanel(() => setIsPDFModalOpen(true))}
                  onOpenImportReport={() => openPanel(() => handleOpenImportReport())}
                />
              </div>
            </div>
          )}

          {/* Tab 2: Histórico */}
          {!hasOpenPanel && activeTab === 'history' && (
            <HistoryView
              history={history}
              onOpenPDFModal={() => openPanel(() => setIsPDFModalOpen(true))}
              onClearHistory={() => openPanel(() => setIsClearHistoryModalOpen(true))}
              onDeleteRecord={handleDeleteHistoryRecord}
              onUpdateRecord={handleUpdateHistoryRecord}
            />
          )}

          {/* Tab 3: Relatórios PDF Anexados */}
          {!hasOpenPanel && activeTab === 'pdfs' && (
            <PdfReportsView
              generalAttachments={generalPdfAttachments}
              spots={spots}
              history={history}
              onAddGeneralAttachments={handleAddGeneralPdfAttachments}
              onRemoveAttachment={handleRemovePdfAttachment}
              onOpenExportModal={() => openPanel(() => setIsPDFModalOpen(true))}
              onOccupyFromReport={att => openPanel(() => handleOpenImportReport(att))}
            />
          )}
        </main>

        {/* Quiet Minimalist Footer */}
        <footer className="bg-white border-t border-[#e6e8ec] text-slate-500 text-xs py-3.5 px-4 sm:px-6 mt-auto">
          <div className="max-w-[1600px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
            <span>A.B.M Transportadora · Controle de Pátio</span>
            <div className="flex items-center gap-3 text-[11px] tabular-nums">
              <span>Salvo localmente às {lastSavedTime}</span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => openPanel(() => setIsBackupModalOpen(true))}
                className="text-[#0f7a47] hover:underline font-semibold cursor-pointer"
              >
                Gerenciar Backup
              </button>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}

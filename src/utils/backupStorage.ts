import { PdfAttachment, SpotStatus, VehicleRecord, VehicleType, YardSpot } from '../types';
import { DEFAULT_DAILY_RATE, MIN_DAILY_RATE, YARD_TIME_ZONE } from './pricing';
import { getPdfBlob, savePdfBlob } from './pdfStorage';
import { DEFAULT_YARD_CAPACITY, MAX_YARD_CAPACITY, clampYardCapacity } from './storage';

const BACKUP_DB_NAME = 'ABM_TRANSPORTADORA_BACKUP_DB';
const BACKUP_DB_VERSION = 1;
const SNAPSHOTS_STORE = 'snapshots';
const LAST_BACKUP_KEY = 'ABM_TRANSPORTADORA_LAST_BACKUP_V1';
const LAST_AUTO_SNAPSHOT_KEY = 'ABM_TRANSPORTADORA_LAST_AUTO_SNAPSHOT_V1';
const MAX_SNAPSHOTS = 15;
const MAX_BACKUP_FILE_BYTES = 100 * 1024 * 1024; // 100 MB safety cap
const AUTO_SNAPSHOT_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes

const VALID_SPOT_STATUSES = new Set<SpotStatus>(['free', 'occupied', 'reserved']);
const VALID_VEHICLE_TYPES = new Set<VehicleType>([
  'Caminhão Trator (Cavalo)',
  'Carreta Semirreboque',
  'Caminhão Toco/3/4',
  'Caminhão Truck',
  'Van / Utilitário',
  'Veículo de Passeio',
  'Outro'
]);
const VALID_PDF_CATEGORIES = new Set<NonNullable<PdfAttachment['category']>>([
  'yard_report',
  'vehicle_entry',
  'vehicle_exit',
  'general'
]);

export const BACKUP_FORMAT_ID = 'ABM_TRANSPORTADORA_BACKUP';
export const BACKUP_SCHEMA_VERSION = 1;

export interface ABMBackupPayload {
  format: typeof BACKUP_FORMAT_ID;
  version: number;
  exportedAt: string;
  appName: string;
  includePdfs: boolean;
  stats: {
    occupiedSpots: number;
    freeSpots: number;
    historyCount: number;
    pdfCount: number;
    embeddedPdfCount: number;
  };
  data: {
    spots: YardSpot[];
    history: VehicleRecord[];
    generalPdfAttachments: PdfAttachment[];
    pdfBlobs?: Record<string, string>; // attachmentId -> base64 string
  };
}

export type SnapshotReason = 'auto' | 'manual' | 'before_clear' | 'before_reset' | 'before_restore';

export interface LocalBackupSnapshotMeta {
  id: string;
  createdAt: string;
  reason: SnapshotReason;
  label: string;
  occupiedCount: number;
  historyCount: number;
  pdfCount: number;
  sizeBytes: number;
}

export interface LocalBackupSnapshot extends LocalBackupSnapshotMeta {
  data: {
    spots: YardSpot[];
    history: VehicleRecord[];
    generalPdfAttachments: PdfAttachment[];
  };
}

export interface ParsedBackupResult {
  valid: boolean;
  error?: string;
  backup?: ABMBackupPayload;
  warnings: string[];
}

export type RestoreMode = 'replace' | 'merge';

const memorySnapshots = new Map<string, LocalBackupSnapshot>();

function openBackupDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(BACKUP_DB_NAME, BACKUP_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(SNAPSHOTS_STORE)) {
        db.createObjectStore(SNAPSHOTS_STORE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toSafeString(value: unknown, maxLength = 2000): string | undefined {
  if (typeof value !== 'string') return undefined;
  return value.slice(0, maxLength);
}

function toSafeIsoString(value: unknown, fallback?: string): string {
  if (typeof value === 'string' && value.trim()) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  return fallback || new Date().toISOString();
}

function toSafeNumber(value: unknown, fallback: number, min?: number, max?: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  let result = num;
  if (typeof min === 'number' && result < min) result = min;
  if (typeof max === 'number' && result > max) result = max;
  return result;
}

function sanitizePdfAttachment(raw: unknown): PdfAttachment | null {
  if (!isPlainObject(raw)) return null;
  const id = toSafeString(raw.id, 120)?.trim();
  const name = toSafeString(raw.name, 260)?.trim();
  if (!id || !name) return null;

  const categoryRaw = typeof raw.category === 'string' ? raw.category : undefined;
  const category = categoryRaw && VALID_PDF_CATEGORIES.has(categoryRaw as NonNullable<PdfAttachment['category']>)
    ? (categoryRaw as PdfAttachment['category'])
    : 'general';

  const spotNum = typeof raw.spotNumber === 'number' && Number.isInteger(raw.spotNumber) && raw.spotNumber >= 1 && raw.spotNumber <= MAX_YARD_CAPACITY
    ? raw.spotNumber
    : undefined;

  return {
    id,
    name,
    size: toSafeNumber(raw.size, 0, 0),
    uploadedAt: toSafeIsoString(raw.uploadedAt),
    vehicleId: toSafeString(raw.vehicleId, 120),
    spotNumber: spotNum,
    plate: toSafeString(raw.plate, 32),
    category
  };
}

function sanitizeVehicleRecord(raw: unknown, fallbackStatus: 'active' | 'exited', fallbackSpot?: number): VehicleRecord | null {
  if (!isPlainObject(raw)) return null;
  const plate = toSafeString(raw.plate, 32)?.trim();
  if (!plate) return null;

  const id = toSafeString(raw.id, 120)?.trim() || `veh-rest-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const spotNumber = Math.round(toSafeNumber(raw.spotNumber, fallbackSpot ?? 1, 1, MAX_YARD_CAPACITY));
  const vehicleTypeRaw = typeof raw.vehicleType === 'string' ? raw.vehicleType : undefined;
  const vehicleType = vehicleTypeRaw && VALID_VEHICLE_TYPES.has(vehicleTypeRaw as VehicleType)
    ? (vehicleTypeRaw as VehicleType)
    : undefined;

  const dailyRate = toSafeNumber(raw.dailyRate, DEFAULT_DAILY_RATE, MIN_DAILY_RATE);
  const status: 'active' | 'exited' = raw.status === 'exited' ? 'exited' : raw.status === 'active' ? 'active' : fallbackStatus;

  const attachments = Array.isArray(raw.attachments)
    ? raw.attachments.map(sanitizePdfAttachment).filter((item): item is PdfAttachment => item !== null)
    : undefined;

  const totalAmount = raw.totalAmount !== undefined && raw.totalAmount !== null
    ? toSafeNumber(raw.totalAmount, 0, 0)
    : undefined;

  const exitTime = raw.exitTime !== undefined && raw.exitTime !== null && typeof raw.exitTime === 'string'
    ? toSafeIsoString(raw.exitTime)
    : undefined;

  return {
    id,
    spotNumber,
    plate,
    model: toSafeString(raw.model, 120) || 'Veículo',
    vehicleType,
    driverName: toSafeString(raw.driverName, 160),
    driverDocument: toSafeString(raw.driverDocument, 64),
    companyName: toSafeString(raw.companyName, 160),
    destination: toSafeString(raw.destination, 200),
    cargoDescription: toSafeString(raw.cargoDescription, 300),
    entryTime: toSafeIsoString(raw.entryTime),
    exitTime,
    status,
    notes: toSafeString(raw.notes, 2000),
    dailyRate,
    totalAmount,
    attachments: attachments && attachments.length > 0 ? attachments : undefined
  };
}

function sanitizeSpotsArray(rawSpots: unknown): YardSpot[] {
  const byNumber = new Map<number, YardSpot>();
  let maxSpotSeen = 0;

  if (Array.isArray(rawSpots)) {
    rawSpots.forEach(item => {
      if (!isPlainObject(item)) return;
      const num = Number(item.spotNumber);
      if (!Number.isInteger(num) || num < 1 || num > MAX_YARD_CAPACITY) return;
      if (num > maxSpotSeen) maxSpotSeen = num;

      const statusRaw = typeof item.status === 'string' ? item.status : 'free';
      let status: SpotStatus = VALID_SPOT_STATUSES.has(statusRaw as SpotStatus)
        ? (statusRaw as SpotStatus)
        : 'free';

      const vehicle = status === 'occupied' || item.currentVehicle
        ? sanitizeVehicleRecord(item.currentVehicle, 'active', num)
        : null;

      if (status === 'occupied' && !vehicle) {
        status = 'free';
      }

      if (vehicle) {
        byNumber.set(num, {
          spotNumber: num,
          status: 'occupied',
          currentVehicle: { ...vehicle, spotNumber: num, status: 'active' }
        });
      } else {
        byNumber.set(num, {
          spotNumber: num,
          status: status === 'reserved' ? 'reserved' : 'free',
          reservedFor: status === 'reserved' ? toSafeString(item.reservedFor, 160) : undefined
        });
      }
    });
  }

  const inferredLength = Array.isArray(rawSpots) && rawSpots.length > 0
    ? clampYardCapacity(Math.max(rawSpots.length, maxSpotSeen))
    : DEFAULT_YARD_CAPACITY;

  return Array.from({ length: inferredLength }, (_, index) => {
    const spotNumber = index + 1;
    return byNumber.get(spotNumber) || { spotNumber, status: 'free' };
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('Falha ao ler arquivo PDF'));
    reader.readAsDataURL(blob);
  });
}

function base64ToBlob(base64: string, mimeType = 'application/pdf'): Blob {
  const binary = atob(base64);
  const length = binary.length;
  const bytes = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export function collectAllPdfAttachments(
  spots: YardSpot[],
  history: VehicleRecord[],
  generalPdfAttachments: PdfAttachment[]
): PdfAttachment[] {
  const seen = new Set<string>();
  const result: PdfAttachment[] = [];

  const add = (att: PdfAttachment) => {
    if (!seen.has(att.id)) {
      seen.add(att.id);
      result.push(att);
    }
  };

  generalPdfAttachments.forEach(add);
  spots.forEach(spot => spot.currentVehicle?.attachments?.forEach(add));
  history.forEach(rec => rec.attachments?.forEach(add));
  return result;
}

export function getLastManualBackupAt(): string | null {
  try {
    return localStorage.getItem(LAST_BACKUP_KEY);
  } catch {
    return null;
  }
}

export function markManualBackupNow(): string {
  const iso = new Date().toISOString();
  try {
    localStorage.setItem(LAST_BACKUP_KEY, iso);
  } catch {
    // Ignore storage quota errors
  }
  return iso;
}

export function formatBackupDateTime(iso: string | null): string {
  if (!iso) return 'Nunca realizado';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Data inválida';
    return d.toLocaleString('pt-BR', {
      timeZone: YARD_TIME_ZONE,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return 'Data inválida';
  }
}

export function getBackupAgeStatus(lastBackupIso: string | null): 'none' | 'recent' | 'stale' {
  if (!lastBackupIso) return 'none';
  const time = new Date(lastBackupIso).getTime();
  if (Number.isNaN(time)) return 'none';
  const diffDays = (Date.now() - time) / (1000 * 60 * 60 * 24);
  return diffDays >= 3 ? 'stale' : 'recent';
}

export async function buildBackupPayload(
  spots: YardSpot[],
  history: VehicleRecord[],
  generalPdfAttachments: PdfAttachment[],
  includePdfs: boolean
): Promise<ABMBackupPayload> {
  const allPdfs = collectAllPdfAttachments(spots, history, generalPdfAttachments);
  const occupiedSpots = spots.filter(s => s.status === 'occupied').length;
  const pdfBlobs: Record<string, string> = {};
  let embeddedPdfCount = 0;

  if (includePdfs && allPdfs.length > 0) {
    for (const att of allPdfs) {
      const blob = await getPdfBlob(att.id);
      if (blob) {
        pdfBlobs[att.id] = await blobToBase64(blob);
        embeddedPdfCount++;
      }
    }
  }

  return {
    format: BACKUP_FORMAT_ID,
    version: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    appName: 'A.B.M Transportadora - Controle de Pátio',
    includePdfs,
    stats: {
      occupiedSpots,
      freeSpots: Math.max(0, spots.length - occupiedSpots),
      historyCount: history.length,
      pdfCount: allPdfs.length,
      embeddedPdfCount
    },
    data: {
      spots,
      history,
      generalPdfAttachments,
      ...(includePdfs ? { pdfBlobs } : {})
    }
  };
}

function buildBackupFilename(dateIso?: string): string {
  const d = dateIso ? new Date(dateIso) : new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}`;
  return `abm-backup-patio-${stamp}.json`;
}

export function triggerJsonDownload(payload: ABMBackupPayload, filename?: string): number {
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename || buildBackupFilename(payload.exportedAt);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return blob.size;
}

export async function exportBackupToFile(
  spots: YardSpot[],
  history: VehicleRecord[],
  generalPdfAttachments: PdfAttachment[],
  includePdfs: boolean
): Promise<{ fileName: string; sizeBytes: number; embeddedPdfCount: number; totalPdfCount: number; exportedAt: string }> {
  const payload = await buildBackupPayload(spots, history, generalPdfAttachments, includePdfs);
  const fileName = buildBackupFilename(payload.exportedAt);
  const sizeBytes = triggerJsonDownload(payload, fileName);
  markManualBackupNow();
  return {
    fileName,
    sizeBytes,
    embeddedPdfCount: payload.stats.embeddedPdfCount,
    totalPdfCount: payload.stats.pdfCount,
    exportedAt: payload.exportedAt
  };
}

export async function parseAndValidateBackupFile(file: File): Promise<ParsedBackupResult> {
  const warnings: string[] = [];

  if (file.size > MAX_BACKUP_FILE_BYTES) {
    return {
      valid: false,
      error: 'O arquivo selecionado excede o limite máximo de 100 MB.',
      warnings
    };
  }

  let rawText = '';
  try {
    rawText = await file.text();
  } catch {
    return {
      valid: false,
      error: 'Não foi possível ler o arquivo selecionado.',
      warnings
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      valid: false,
      error: 'Arquivo inválido. Selecione um arquivo de backup .json gerado pelo sistema.',
      warnings
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      valid: false,
      error: 'Estrutura de backup inválida.',
      warnings
    };
  }

  if (parsed.format !== BACKUP_FORMAT_ID) {
    return {
      valid: false,
      error: 'Este arquivo JSON não é uma cópia de segurança válida da A.B.M Transportadora.',
      warnings
    };
  }

  if (!isPlainObject(parsed.data)) {
    return {
      valid: false,
      error: 'O arquivo de backup não contém o bloco de dados esperado.',
      warnings
    };
  }

  const rawData = parsed.data;
  if (!Array.isArray(rawData.spots) || !Array.isArray(rawData.history)) {
    return {
      valid: false,
      error: 'O arquivo de backup não contém listas válidas de vagas e histórico.',
      warnings
    };
  }
  const spots = sanitizeSpotsArray(rawData.spots);
  const history = rawData.history
    .map(item => sanitizeVehicleRecord(item, 'exited'))
    .filter((item): item is VehicleRecord => item !== null);

  const generalPdfAttachments = Array.isArray(rawData.generalPdfAttachments)
    ? rawData.generalPdfAttachments
        .map(sanitizePdfAttachment)
        .filter((item): item is PdfAttachment => item !== null)
    : [];

  const allReferencedIds = new Set(
    collectAllPdfAttachments(spots, history, generalPdfAttachments).map(a => a.id)
  );

  const sanitizedPdfBlobs: Record<string, string> = {};
  if (isPlainObject(rawData.pdfBlobs)) {
    Object.entries(rawData.pdfBlobs).forEach(([key, value]) => {
      if (!allReferencedIds.has(key)) return;
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') return;
      if (typeof value !== 'string' || value.length === 0) return;
      sanitizedPdfBlobs[key] = value;
    });
  }

  const embeddedPdfCount = Object.keys(sanitizedPdfBlobs).length;
  if (allReferencedIds.size > 0 && embeddedPdfCount === 0) {
    warnings.push(
      `Este backup possui ${allReferencedIds.size} ${allReferencedIds.size === 1 ? 'registro de PDF' : 'registros de PDF'}, mas sem os arquivos binários embutidos.`
    );
  } else if (embeddedPdfCount < allReferencedIds.size) {
    warnings.push(
      `Apenas ${embeddedPdfCount} de ${allReferencedIds.size} arquivos PDF estão embutidos neste backup.`
    );
  }

  const occupiedSpots = spots.filter(s => s.status === 'occupied').length;
  const backup: ABMBackupPayload = {
    format: BACKUP_FORMAT_ID,
    version: typeof parsed.version === 'number' ? parsed.version : BACKUP_SCHEMA_VERSION,
    exportedAt: toSafeIsoString(parsed.exportedAt),
    appName: toSafeString(parsed.appName, 160) || 'A.B.M Transportadora - Controle de Pátio',
    includePdfs: Boolean(parsed.includePdfs) || embeddedPdfCount > 0,
    stats: {
      occupiedSpots,
      freeSpots: Math.max(0, spots.length - occupiedSpots),
      historyCount: history.length,
      pdfCount: allReferencedIds.size,
      embeddedPdfCount
    },
    data: {
      spots,
      history,
      generalPdfAttachments,
      pdfBlobs: embeddedPdfCount > 0 ? sanitizedPdfBlobs : undefined
    }
  };

  return { valid: true, backup, warnings };
}

export async function restorePdfBlobsFromBackup(pdfBlobs?: Record<string, string>): Promise<number> {
  if (!pdfBlobs) return 0;
  let restored = 0;
  for (const [id, base64] of Object.entries(pdfBlobs)) {
    try {
      const blob = base64ToBlob(base64, 'application/pdf');
      await savePdfBlob(id, blob);
      restored++;
    } catch {
      // Skip malformed blob entry
    }
  }
  return restored;
}

export function mergeBackupData(
  current: { spots: YardSpot[]; history: VehicleRecord[]; generalPdfAttachments: PdfAttachment[] },
  incoming: { spots: YardSpot[]; history: VehicleRecord[]; generalPdfAttachments: PdfAttachment[] }
): {
  spots: YardSpot[];
  history: VehicleRecord[];
  generalPdfAttachments: PdfAttachment[];
  addedSpots: number;
  addedHistory: number;
  addedPdfs: number;
} {
  let addedSpots = 0;
  const incomingBySpot = new Map<number, YardSpot>();
  incoming.spots.forEach(s => {
    if (s.status === 'occupied' && s.currentVehicle) {
      incomingBySpot.set(s.spotNumber, s);
    }
  });

  const mergedSpots = current.spots.map(spot => {
    if (spot.status === 'free' && incomingBySpot.has(spot.spotNumber)) {
      addedSpots++;
      return incomingBySpot.get(spot.spotNumber)!;
    }
    return spot;
  });

  const existingHistoryIds = new Set(current.history.map(h => h.id));
  const newHistoryItems = incoming.history.filter(h => !existingHistoryIds.has(h.id));
  const mergedHistory = [...current.history, ...newHistoryItems].sort(
    (a, b) => new Date(b.exitTime || b.entryTime).getTime() - new Date(a.exitTime || a.entryTime).getTime()
  );

  const existingPdfIds = new Set(current.generalPdfAttachments.map(p => p.id));
  const newPdfItems = incoming.generalPdfAttachments.filter(p => !existingPdfIds.has(p.id));
  const mergedGeneralPdfs = [...newPdfItems, ...current.generalPdfAttachments];

  return {
    spots: mergedSpots,
    history: mergedHistory,
    generalPdfAttachments: mergedGeneralPdfs,
    addedSpots,
    addedHistory: newHistoryItems.length,
    addedPdfs: newPdfItems.length
  };
}

export function getSnapshotReasonLabel(reason: SnapshotReason): string {
  switch (reason) {
    case 'manual':
      return 'Manual';
    case 'before_clear':
      return 'Antes de Limpar';
    case 'before_reset':
      return 'Antes de Restaurar Exemplos';
    case 'before_restore':
      return 'Antes de Restaurar Backup';
    case 'auto':
    default:
      return 'Automático';
  }
}

export async function createLocalSnapshot(
  spots: YardSpot[],
  history: VehicleRecord[],
  generalPdfAttachments: PdfAttachment[],
  reason: SnapshotReason,
  customLabel?: string
): Promise<LocalBackupSnapshotMeta | null> {
  const occupiedCount = spots.filter(s => s.status === 'occupied').length;
  const pdfCount = collectAllPdfAttachments(spots, history, generalPdfAttachments).length;
  const data = { spots, history, generalPdfAttachments };
  const serializedSize = new Blob([JSON.stringify(data)]).size;

  const snapshot: LocalBackupSnapshot = {
    id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
    reason,
    label: customLabel || getSnapshotReasonLabel(reason),
    occupiedCount,
    historyCount: history.length,
    pdfCount,
    sizeBytes: serializedSize,
    data
  };

  memorySnapshots.set(snapshot.id, snapshot);

  try {
    const db = await openBackupDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SNAPSHOTS_STORE, 'readwrite');
      const store = tx.objectStore(SNAPSHOTS_STORE);
      store.put(snapshot);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });

    await pruneOldSnapshots();

    if (reason === 'auto') {
      try {
        localStorage.setItem(LAST_AUTO_SNAPSHOT_KEY, snapshot.createdAt);
      } catch {
        // Ignore
      }
    }
  } catch {
    // Fallback remains in memorySnapshots
  }

  return {
    id: snapshot.id,
    createdAt: snapshot.createdAt,
    reason: snapshot.reason,
    label: snapshot.label,
    occupiedCount: snapshot.occupiedCount,
    historyCount: snapshot.historyCount,
    pdfCount: snapshot.pdfCount,
    sizeBytes: snapshot.sizeBytes
  };
}

export async function maybeCreateAutoSnapshot(
  spots: YardSpot[],
  history: VehicleRecord[],
  generalPdfAttachments: PdfAttachment[]
): Promise<void> {
  const occupiedCount = spots.filter(s => s.status === 'occupied').length;
  if (occupiedCount === 0 && history.length === 0 && generalPdfAttachments.length === 0) {
    return;
  }

  try {
    const lastAuto = localStorage.getItem(LAST_AUTO_SNAPSHOT_KEY);
    if (lastAuto) {
      const elapsed = Date.now() - new Date(lastAuto).getTime();
      if (!Number.isNaN(elapsed) && elapsed < AUTO_SNAPSHOT_INTERVAL_MS) {
        return;
      }
    }
  } catch {
    // Continue
  }

  await createLocalSnapshot(spots, history, generalPdfAttachments, 'auto');
}

export async function listLocalSnapshots(): Promise<LocalBackupSnapshotMeta[]> {
  try {
    const db = await openBackupDatabase();
    const all = await new Promise<LocalBackupSnapshot[]>((resolve, reject) => {
      const tx = db.transaction(SNAPSHOTS_STORE, 'readonly');
      const store = tx.objectStore(SNAPSHOTS_STORE);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as LocalBackupSnapshot[]) || []);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });

    return all
      .map(({ data: _data, ...meta }) => meta)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch {
    return Array.from(memorySnapshots.values())
      .map(({ data: _data, ...meta }) => meta)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }
}

export async function getLocalSnapshotById(id: string): Promise<LocalBackupSnapshot | null> {
  if (memorySnapshots.has(id)) {
    return memorySnapshots.get(id) || null;
  }
  try {
    const db = await openBackupDatabase();
    const snap = await new Promise<LocalBackupSnapshot | null>((resolve, reject) => {
      const tx = db.transaction(SNAPSHOTS_STORE, 'readonly');
      const store = tx.objectStore(SNAPSHOTS_STORE);
      const req = store.get(id);
      req.onsuccess = () => resolve((req.result as LocalBackupSnapshot) || null);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
    return snap;
  } catch {
    return null;
  }
}

export async function deleteLocalSnapshot(id: string): Promise<void> {
  memorySnapshots.delete(id);
  try {
    const db = await openBackupDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SNAPSHOTS_STORE, 'readwrite');
      const store = tx.objectStore(SNAPSHOTS_STORE);
      store.delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // Ignore IDB errors
  }
}

async function pruneOldSnapshots(): Promise<void> {
  try {
    const metas = await listLocalSnapshots();
    if (metas.length <= MAX_SNAPSHOTS) return;
    const toRemove = metas.slice(MAX_SNAPSHOTS);
    for (const item of toRemove) {
      await deleteLocalSnapshot(item.id);
    }
  } catch {
    // Ignore pruning errors
  }
}

import { PdfAttachment, YardSpot } from '../types';
import { toBrazilIso } from './pricing';
import { generateABMPdfReport } from './pdfGenerator';

const DB_NAME = 'ABM_TRANSPORTADORA_PDF_DB';
const DB_VERSION = 1;
const STORE_NAME = 'pdf_blobs';
const GENERAL_PDFS_KEY = 'ABM_TRANSPORTADORA_GENERAL_PDFS_V1';

const memoryFallback = new Map<string, Blob>();

function openPdfDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function savePdfBlob(id: string, blob: Blob): Promise<void> {
  memoryFallback.set(id, blob);
  try {
    const db = await openPdfDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(blob, id);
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
    // Fallback to in-memory map already populated above
  }
}

export async function getPdfBlob(id: string): Promise<Blob | null> {
  if (memoryFallback.has(id)) {
    return memoryFallback.get(id) || null;
  }
  try {
    const db = await openPdfDatabase();
    const blob = await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
    if (blob) {
      memoryFallback.set(id, blob);
    }
    return blob;
  } catch {
    return memoryFallback.get(id) || null;
  }
}

export async function deletePdfBlob(id: string): Promise<void> {
  memoryFallback.delete(id);
  try {
    const db = await openPdfDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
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

export async function clearAllPdfBlobs(): Promise<void> {
  memoryFallback.clear();
  try {
    const db = await openPdfDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.clear();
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

export function loadGeneralPdfAttachments(): PdfAttachment[] {
  try {
    const raw = localStorage.getItem(GENERAL_PDFS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGeneralPdfAttachments(list: PdfAttachment[]): void {
  try {
    localStorage.setItem(GENERAL_PDFS_KEY, JSON.stringify(list));
  } catch (error) {
    console.error('Error saving PDF attachments metadata:', error);
  }
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function isPdfFile(file: File): boolean {
  return (
    file.type === 'application/pdf' ||
    file.name.toLowerCase().endsWith('.pdf')
  );
}

export async function createPdfAttachmentFromFile(
  file: File,
  meta?: Partial<PdfAttachment>
): Promise<PdfAttachment> {
  const id = `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const pdfBlob = file.type === 'application/pdf' ? file : new Blob([file], { type: 'application/pdf' });
  await savePdfBlob(id, pdfBlob);

  return {
    id,
    name: file.name,
    size: file.size,
    uploadedAt: new Date().toISOString(),
    category: meta?.category || 'general',
    vehicleId: meta?.vehicleId,
    spotNumber: meta?.spotNumber,
    plate: meta?.plate
  };
}

export async function createPdfAttachmentFromBlob(
  blob: Blob,
  name: string,
  meta?: Partial<PdfAttachment>
): Promise<PdfAttachment> {
  const id = `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await savePdfBlob(id, blob);

  return {
    id,
    name,
    size: blob.size,
    uploadedAt: new Date().toISOString(),
    category: meta?.category || 'yard_report',
    vehicleId: meta?.vehicleId,
    spotNumber: meta?.spotNumber,
    plate: meta?.plate
  };
}

export async function downloadPdfAttachment(attachment: PdfAttachment): Promise<boolean> {
  const blob = await getPdfBlob(attachment.id);
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = attachment.name.toLowerCase().endsWith('.pdf')
    ? attachment.name
    : `${attachment.name}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

const OLD_SEED_FLAG = 'ABM_SEEDED_PDF_2026_12_22_1004_V1';
const OLD_SEED_ID = 'pdf-hist-2026-12-22-1004';
const BW_SEED_FLAG = 'ABM_SEEDED_PDF_BW_2026_12_22_1004_V2';
const BW_SEED_ID = 'pdf-hist-bw-2026-12-22-1004';
const ABM_LOGO_PATH = '/assets/aistudio/Logotipo_ABM_Transportes_y_Log_stica_ddce9e00.png';

function buildHistoricalSnapshotSpots20261222(): YardSpot[] {
  const entries: Array<{
    spotNumber: number;
    plate: string;
    y: number;
    m: number;
    d: number;
    hh: number;
    mm: number;
    notes: string;
  }> = [
    { spotNumber: 1, plate: 'UAI2A48', y: 2026, m: 12, d: 2, hh: 9, mm: 0, notes: 'ODÔMETRO KM 26.994 km' },
    { spotNumber: 2, plate: 'UAI2G24', y: 2026, m: 12, d: 2, hh: 9, mm: 0, notes: 'ODÔMETRO KM 15.887 km' },
    { spotNumber: 3, plate: 'QXO3I75', y: 2026, m: 12, d: 2, hh: 9, mm: 0, notes: 'KM ODÔMETRO 13.177 km' },
    { spotNumber: 4, plate: 'SJH1A44', y: 2026, m: 12, d: 2, hh: 9, mm: 0, notes: 'ODÔMETRO KM 24.403 km' },
    { spotNumber: 5, plate: 'UAI2G18', y: 2026, m: 12, d: 2, hh: 9, mm: 0, notes: 'ODÔMETRO KM 25.779 km' },
    { spotNumber: 6, plate: 'UAI2A39', y: 2026, m: 12, d: 2, hh: 9, mm: 0, notes: 'KM ODÔMETRO 10.014 km' },
    { spotNumber: 7, plate: 'UAI2A26', y: 2026, m: 12, d: 3, hh: 10, mm: 16, notes: 'KM ODÔMETRO 62.753 km' },
    { spotNumber: 8, plate: 'UAI2G10', y: 2026, m: 12, d: 3, hh: 10, mm: 16, notes: 'ODÔMETRO KM 22.784 km' },
    { spotNumber: 9, plate: 'UAI2G26', y: 2026, m: 12, d: 4, hh: 11, mm: 30, notes: 'ODÔMETRO KM 14.286 km' },
    { spotNumber: 10, plate: 'UAI2G19', y: 2026, m: 12, d: 9, hh: 15, mm: 15, notes: 'ODÔMETRO KM 29,176 km' },
    { spotNumber: 11, plate: 'UAI2G09', y: 2026, m: 12, d: 9, hh: 15, mm: 15, notes: 'ODÔMETRO KM 36592 KM' },
    { spotNumber: 12, plate: 'UAI1I37', y: 2026, m: 12, d: 10, hh: 10, mm: 54, notes: 'Km Odômetro 16872 KM' },
    { spotNumber: 13, plate: 'UAI2A54', y: 2026, m: 12, d: 10, hh: 13, mm: 26, notes: 'Km Odômetro 22283 Km' },
    { spotNumber: 14, plate: 'SJH1A31', y: 2026, m: 12, d: 14, hh: 14, mm: 36, notes: 'KM ODÔMETRO 34842 KM' },
    { spotNumber: 15, plate: 'QXO3I90', y: 2026, m: 12, d: 15, hh: 11, mm: 21, notes: 'KM ODÔMETRO KM 43,745 km' }
  ];

  return entries.map(e => ({
    spotNumber: e.spotNumber,
    status: 'occupied' as const,
    currentVehicle: {
      id: `hist-snap-20261222-${e.spotNumber}`,
      spotNumber: e.spotNumber,
      plate: e.plate,
      model: 'IVECO',
      vehicleType: 'Caminhão Toco/3/4',
      companyName: 'COPASA',
      driverName: '',
      destination: '',
      cargoDescription: '',
      entryTime: toBrazilIso(e.y, e.m, e.d, e.hh, e.mm, 0),
      status: 'active',
      dailyRate: 10,
      notes: e.notes
    }
  }));
}

async function waitForLogoReady(timeoutMs: number = 1500): Promise<void> {
  if (typeof document === 'undefined') return;
  const img = document.querySelector(`img[src="${ABM_LOGO_PATH}"]`) as HTMLImageElement | null;
  if (!img || (img.complete && img.naturalWidth > 0)) return;
  await new Promise<void>(resolve => {
    const timer = window.setTimeout(resolve, timeoutMs);
    const done = () => {
      window.clearTimeout(timer);
      resolve();
    };
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', done, { once: true });
  });
}

export async function ensureSeededHistoricalReports(
  currentList: PdfAttachment[]
): Promise<PdfAttachment[] | null> {
  let nextList = [...currentList];
  let changed = false;

  // Remove old dark-navy/orange seeded PDF if it exists so only the official corporate B&W model remains
  if (nextList.some(item => item.id === OLD_SEED_ID)) {
    nextList = nextList.filter(item => item.id !== OLD_SEED_ID);
    await deletePdfBlob(OLD_SEED_ID);
    localStorage.removeItem(OLD_SEED_FLAG);
    changed = true;
  }

  try {
    const alreadySeeded = localStorage.getItem(BW_SEED_FLAG) === '1';
    const alreadyInList = nextList.some(item => item.id === BW_SEED_ID);
    if (!alreadySeeded && !alreadyInList) {
      await waitForLogoReady();
      const snapshotIso = toBrazilIso(2026, 12, 22, 10, 4, 20);
      const snapshotDate = new Date(snapshotIso);
      const snapshotSpots = buildHistoricalSnapshotSpots20261222();

      const { blob, fileName } = generateABMPdfReport(
        snapshotSpots,
        [],
        {
          reportScope: 'current_yard',
          includeFinancials: true,
          includeSignature: true,
          companyName: 'A.B.M TRANSPORTADORA',
          reportTitle: 'RELATÓRIO DE CONTROLE DE PÁTIO DE VEÍCULOS'
        },
        true,
        snapshotDate
      );

      await savePdfBlob(BW_SEED_ID, blob);
      const attachment: PdfAttachment = {
        id: BW_SEED_ID,
        name: fileName,
        size: blob.size,
        uploadedAt: snapshotIso,
        category: 'yard_report'
      };
      nextList = [attachment, ...nextList];
      localStorage.setItem(BW_SEED_FLAG, '1');
      changed = true;
    }
  } catch {
    // Ignore storage/generation errors during background seeding
  }

  if (changed) {
    saveGeneralPdfAttachments(nextList);
    return nextList;
  }
  return null;
}

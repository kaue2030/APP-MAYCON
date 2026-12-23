import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { DEFAULT_DAILY_RATE, MIN_DAILY_RATE } from './pricing';

if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;
}

export interface ParsedVehicleFromReport {
  id: string;
  selected: boolean;
  spotNumber?: number; // 1 to 1000 if detected in report
  plate: string;
  model: string;
  companyName: string;
  entryTime: string; // ISO string
  dailyRate: number;
  notes: string;
  isExitedInReport?: boolean;
}

export interface ReportParseResult {
  vehicles: ParsedVehicleFromReport[];
  rawText: string;
  pageCount: number;
  sourceName: string;
}

interface PositionedTextItem {
  text: string;
  x: number;
  y: number;
  width: number;
}

interface ColumnHeaderSpan {
  key: 'vaga' | 'placa' | 'modelo' | 'empresa' | 'entrada' | 'saida' | 'permanencia' | 'diaria' | 'total' | 'obs';
  x: number;
  centerX: number;
}

const PLATE_REGEX = /\b([A-Z]{3}-?[0-9][A-Z0-9][0-9]{2})\b/i;
const SPOT_EXPLICIT_REGEX = /\b(?:VAGA\s*#?\s*|#)(\d{1,4})\b/i;
const DATETIME_BR_REGEX = /(\d{2})\/(\d{2})\/(\d{4})(?:[,\s]+(\d{2}):(\d{2}))?/;
const CURRENCY_BR_REGEX = /R\$\s*([\d.]+,\d{2}|\d+(?:[.,]\d{1,2})?)/i;

function makeId(index: number): string {
  return `imp-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`;
}

function normalizePlate(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9-]/g, '').trim();
}

function parseBrDateTimeToIso(raw: string): string | undefined {
  const match = raw.match(DATETIME_BR_REGEX);
  if (!match) return undefined;
  const day = parseInt(match[1], 10);
  const month = parseInt(match[2], 10) - 1;
  const year = parseInt(match[3], 10);
  const hours = match[4] ? parseInt(match[4], 10) : 8;
  const minutes = match[5] ? parseInt(match[5], 10) : 0;
  const d = new Date(year, month, day, hours, minutes);
  if (
    isNaN(d.getTime()) ||
    d.getFullYear() !== year ||
    d.getMonth() !== month ||
    d.getDate() !== day
  ) {
    return undefined;
  }
  return d.toISOString();
}

function parseBrCurrency(raw: string): number | undefined {
  const match = raw.match(CURRENCY_BR_REGEX);
  if (!match) return undefined;
  const cleaned = match[1].replace(/\./g, '').replace(',', '.');
  const num = parseFloat(cleaned);
  if (isNaN(num) || num <= 0) return undefined;
  return Math.max(MIN_DAILY_RATE, num);
}

function groupItemsIntoRows(items: PositionedTextItem[], yTolerance = 3.5): PositionedTextItem[][] {
  if (items.length === 0) return [];
  const sorted = [...items].sort((a, b) => {
    if (Math.abs(b.y - a.y) > yTolerance) {
      return b.y - a.y; // Top to bottom in PDF coordinate space
    }
    return a.x - b.x;
  });

  const rows: PositionedTextItem[][] = [];
  let currentRow: PositionedTextItem[] = [];
  let currentY = sorted[0].y;

  for (const item of sorted) {
    if (Math.abs(item.y - currentY) > yTolerance) {
      rows.push(currentRow.sort((a, b) => a.x - b.x));
      currentRow = [item];
      currentY = item.y;
    } else {
      currentRow.push(item);
    }
  }
  if (currentRow.length > 0) {
    rows.push(currentRow.sort((a, b) => a.x - b.x));
  }
  return rows;
}

function mergeCloseItemsInRow(row: PositionedTextItem[], maxGap = 6): PositionedTextItem[] {
  if (row.length <= 1) return row;
  const merged: PositionedTextItem[] = [{ ...row[0] }];
  for (let i = 1; i < row.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = row[i];
    const gap = curr.x - (prev.x + prev.width);
    if (gap <= maxGap) {
      prev.text = `${prev.text} ${curr.text}`.replace(/\s+/g, ' ').trim();
      prev.width = curr.x + curr.width - prev.x;
    } else {
      merged.push({ ...curr });
    }
  }
  return merged;
}

function detectHeaderColumns(row: PositionedTextItem[]): ColumnHeaderSpan[] | null {
  const mapping: Record<string, ColumnHeaderSpan['key']> = {
    vaga: 'vaga',
    placa: 'placa',
    modelo: 'modelo',
    veiculo: 'modelo',
    veículo: 'modelo',
    empresa: 'empresa',
    transportadora: 'empresa',
    cliente: 'empresa',
    entrada: 'entrada',
    saida: 'saida',
    saída: 'saida',
    permanencia: 'permanencia',
    permanência: 'permanencia',
    diaria: 'diaria',
    diária: 'diaria',
    total: 'total',
    'total (r$)': 'total',
    observacoes: 'obs',
    observações: 'obs',
    obs: 'obs'
  };

  const found: ColumnHeaderSpan[] = [];
  for (const cell of row) {
    const keyRaw = cell.text.toLowerCase().trim();
    const matched =
      mapping[keyRaw] ||
      (keyRaw.startsWith('observa') ? 'obs' : undefined) ||
      (keyRaw.startsWith('diária') || keyRaw.startsWith('diaria') ? 'diaria' : undefined) ||
      (keyRaw.startsWith('total') ? 'total' : undefined) ||
      (keyRaw.startsWith('perman') ? 'permanencia' : undefined);

    if (matched) {
      found.push({
        key: matched,
        x: cell.x,
        centerX: cell.x + cell.width / 2
      });
    }
  }

  const hasVaga = found.some(c => c.key === 'vaga');
  const hasPlaca = found.some(c => c.key === 'placa');
  if (hasPlaca && (hasVaga || found.length >= 3)) {
    return found.sort((a, b) => a.centerX - b.centerX);
  }
  return null;
}

function assignCellToColumn(cell: PositionedTextItem, columns: ColumnHeaderSpan[]): ColumnHeaderSpan['key'] {
  const cellCenter = cell.x + cell.width / 2;
  let best = columns[0];
  let bestDist = Math.abs(cellCenter - best.centerX);
  for (let i = 1; i < columns.length; i++) {
    const dist = Math.abs(cellCenter - columns[i].centerX);
    if (dist < bestDist) {
      best = columns[i];
      bestDist = dist;
    }
  }
  return best.key;
}

function isIgnoredLine(line: string): boolean {
  const lower = line.toLowerCase().trim();
  if (!lower) return true;
  if (
    lower.startsWith('total geral') ||
    lower.startsWith('valor total') ||
    lower.startsWith('página ') ||
    lower.startsWith('gerado em:') ||
    lower.startsWith('documento oficial') ||
    lower.startsWith('sistema integrado') ||
    lower.startsWith('operador de pátio') ||
    lower.startsWith('supervisão') ||
    lower.includes('comprovante individual')
  ) {
    return true;
  }
  return false;
}

function parseGenericLine(line: string, index: number): ParsedVehicleFromReport | null {
  if (isIgnoredLine(line)) return null;
  const plateMatch = line.match(PLATE_REGEX);
  if (!plateMatch) return null;

  const plate = normalizePlate(plateMatch[1]);
  let spotNumber: number | undefined;
  const spotMatch = line.match(SPOT_EXPLICIT_REGEX);
  if (spotMatch) {
    const n = parseInt(spotMatch[1], 10);
    if (n >= 1 && n <= 1000) spotNumber = n;
  }

  // Try extracting entry time
  const entryTime = parseBrDateTimeToIso(line) || new Date().toISOString();

  // Check if line explicitly marks exited vs active
  const upperLine = line.toUpperCase();
  const dateMatches = line.match(new RegExp(DATETIME_BR_REGEX.source, 'g')) || [];
  const isExitedInReport =
    !upperLine.includes('EM PÁTIO') &&
    !upperLine.includes('EM PATIO') &&
    dateMatches.length >= 2;

  // Try extracting daily rate (look for currency values; prefer the smaller one if multiple exist, like Diária vs Total)
  const currencyMatches = [...line.matchAll(new RegExp(CURRENCY_BR_REGEX.source, 'gi'))];
  let dailyRate = DEFAULT_DAILY_RATE;
  if (currencyMatches.length > 0) {
    const parsedValues = currencyMatches
      .map(m => parseBrCurrency(m[0]))
      .filter((v): v is number => typeof v === 'number');
    if (parsedValues.length > 0) {
      dailyRate = parsedValues[0];
    }
  }

  // Derive remaining text for model / company
  let remainder = line;
  if (spotMatch) remainder = remainder.replace(spotMatch[0], ' ');
  remainder = remainder.replace(plateMatch[0], ' ');
  remainder = remainder.replace(new RegExp(DATETIME_BR_REGEX.source, 'g'), ' ');
  remainder = remainder.replace(/R\$\s*[\d.,]+/gi, ' ');
  remainder = remainder.replace(/\bEM\s+P[ÁA]TIO\b/gi, ' ');
  remainder = remainder.replace(/\b\d+d\s*\d*h?\s*\(\d+d\)\b/gi, ' ');
  remainder = remainder.replace(/\b\d+h\s*\d*min\s*\(\d+d\)\b/gi, ' ');
  remainder = remainder.replace(/\b\d+\s*min\s*\(\d+d\)\b/gi, ' ');
  remainder = remainder.replace(/[;|,\t]+/g, ' | ').replace(/\s+/g, ' ').trim();

  // Remove leading/trailing separators
  const parts = remainder
    .split('|')
    .map(p => p.trim())
    .filter(p => p && p !== '-');

  let model = 'Veículo Importado';
  let companyName = 'Frota / Terceiro';
  let notes = '';

  if (parts.length >= 1) {
    // Also support hyphen-separated "MODEL - COMPANY"
    model = parts[0].replace(/^[-–—]+|[-–—]+$/g, '').trim() || model;
  }
  if (parts.length >= 2) {
    companyName = parts[1].replace(/^[-–—]+|[-–—]+$/g, '').trim() || companyName;
  }
  if (parts.length >= 3) {
    notes = parts.slice(2).join(' • ').trim();
  }

  // If still no explicit spot number, check if line starts with a bare number 1..1000
  if (!spotNumber) {
    const leadingNumMatch = line.trim().match(/^(\d{1,4})(?:\s|[;,|\t-])/);
    if (leadingNumMatch) {
      const n = parseInt(leadingNumMatch[1], 10);
      if (n >= 1 && n <= 1000) spotNumber = n;
    }
  }

  return {
    id: makeId(index),
    selected: !isExitedInReport,
    spotNumber,
    plate,
    model,
    companyName,
    entryTime,
    dailyRate,
    notes,
    isExitedInReport
  };
}

function finalizeSelection(vehicles: ParsedVehicleFromReport[]): ParsedVehicleFromReport[] {
  // If ALL parsed rows appear exited (e.g. user is re-importing a history report), select them all by default
  const anyActive = vehicles.some(v => !v.isExitedInReport);
  if (!anyActive && vehicles.length > 0) {
    return vehicles.map(v => ({ ...v, selected: true }));
  }
  return vehicles;
}

function dedupeVehicles(vehicles: ParsedVehicleFromReport[]): ParsedVehicleFromReport[] {
  const seen = new Set<string>();
  const result: ParsedVehicleFromReport[] = [];
  for (const v of vehicles) {
    const key = `${v.spotNumber ?? 'auto'}-${v.plate}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(v);
  }
  return result;
}

/**
 * Parses a text string (from CSV, TXT, or copy-pasted PDF table) into vehicle records.
 */
export function parseTextReport(text: string, sourceName = 'Texto colado'): ReportParseResult {
  const lines = text.split(/\r?\n/);
  const vehicles: ParsedVehicleFromReport[] = [];

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    // Detect delimited rows (CSV / TSV / semicolon)
    const delimiter = trimmed.includes(';')
      ? ';'
      : trimmed.includes('\t')
      ? '\t'
      : trimmed.includes('|')
      ? '|'
      : null;

    if (delimiter) {
      const cols = trimmed.split(delimiter).map(c => c.trim());
      const plateIdx = cols.findIndex(c => PLATE_REGEX.test(c));
      if (plateIdx !== -1 && !isIgnoredLine(trimmed)) {
        const plateMatch = cols[plateIdx].match(PLATE_REGEX)!;
        const plate = normalizePlate(plateMatch[1]);
        let spotNumber: number | undefined;
        for (let i = 0; i < plateIdx; i++) {
          const sp = cols[i].match(SPOT_EXPLICIT_REGEX) || cols[i].match(/^(\d{1,4})$/);
          if (sp) {
            const n = parseInt(sp[1], 10);
            if (n >= 1 && n <= 1000) {
              spotNumber = n;
              break;
            }
          }
        }
        const entryTime = parseBrDateTimeToIso(trimmed) || new Date().toISOString();
        const rateMatch = cols.map(c => parseBrCurrency(c)).find(v => typeof v === 'number');
        const upperLine = trimmed.toUpperCase();
        const dateMatches = trimmed.match(new RegExp(DATETIME_BR_REGEX.source, 'g')) || [];
        const isExitedInReport =
          !upperLine.includes('EM PÁTIO') &&
          !upperLine.includes('EM PATIO') &&
          dateMatches.length >= 2;

        const model = cols[plateIdx + 1] && !DATETIME_BR_REGEX.test(cols[plateIdx + 1])
          ? cols[plateIdx + 1]
          : 'Veículo Importado';
        const companyName = cols[plateIdx + 2] && !DATETIME_BR_REGEX.test(cols[plateIdx + 2]) && !CURRENCY_BR_REGEX.test(cols[plateIdx + 2])
          ? cols[plateIdx + 2]
          : 'Frota / Terceiro';

        vehicles.push({
          id: makeId(idx),
          selected: !isExitedInReport,
          spotNumber,
          plate,
          model,
          companyName,
          entryTime,
          dailyRate: rateMatch ?? DEFAULT_DAILY_RATE,
          notes: '',
          isExitedInReport
        });
        return;
      }
    }

    const parsed = parseGenericLine(trimmed, idx);
    if (parsed) vehicles.push(parsed);
  });

  return {
    vehicles: finalizeSelection(dedupeVehicles(vehicles)),
    rawText: text,
    pageCount: 1,
    sourceName
  };
}

/**
 * Parses an attached PDF Blob (from IndexedDB or File upload) directly in the browser using pdf.js.
 */
export async function parsePdfReportBlob(blob: Blob, sourceName = 'relatorio.pdf'): Promise<ReportParseResult> {
  const arrayBuffer = await blob.arrayBuffer();
  const data = new Uint8Array(arrayBuffer);
  const loadingTask = pdfjsLib.getDocument({
    data,
    verbosity: pdfjsLib.VerbosityLevel?.ERRORS ?? 0
  });
  const pdf = await loadingTask.promise;

  const allVehicles: ParsedVehicleFromReport[] = [];
  const rawLines: string[] = [];
  let activeColumns: ColumnHeaderSpan[] | null = null;
  let globalIndex = 0;

  try {
  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();

    const items: PositionedTextItem[] = [];
    for (const rawItem of textContent.items) {
      if (!('str' in rawItem)) continue;
      const str = rawItem.str.trim();
      if (!str) continue;
      const transform = rawItem.transform as number[];
      items.push({
        text: str,
        x: transform[4] ?? 0,
        y: transform[5] ?? 0,
        width: rawItem.width ?? 0
      });
    }

    const rows = groupItemsIntoRows(items, 3.5);
    let lastVehicleOnPage: ParsedVehicleFromReport | null = null;

    for (const rawRow of rows) {
      const row = mergeCloseItemsInRow(rawRow, 5);
      const joinedLine = row.map(c => c.text).join('  ').trim();
      if (!joinedLine) continue;
      rawLines.push(joinedLine);

      // Check for table header row
      const detectedHeader = detectHeaderColumns(row);
      if (detectedHeader) {
        activeColumns = detectedHeader;
        lastVehicleOnPage = null;
        continue;
      }

      if (isIgnoredLine(joinedLine)) {
        lastVehicleOnPage = null;
        continue;
      }

      // Skip summary total footer line
      if (/^TOTAL\b/i.test(row[0]?.text || '')) {
        lastVehicleOnPage = null;
        continue;
      }

      // Structured extraction using detected column headers (ideal for ABM PDF reports)
      if (activeColumns) {
        const colBuckets: Partial<Record<ColumnHeaderSpan['key'], string[]>> = {};
        for (const cell of row) {
          const key = assignCellToColumn(cell, activeColumns);
          if (!colBuckets[key]) colBuckets[key] = [];
          colBuckets[key]!.push(cell.text);
        }

        const plateText = (colBuckets.placa || []).join(' ');
        const plateMatch = plateText.match(PLATE_REGEX) || joinedLine.match(PLATE_REGEX);

        if (plateMatch) {
          const plate = normalizePlate(plateMatch[1]);
          const vagaText = (colBuckets.vaga || []).join(' ');
          const vagaMatch = vagaText.match(SPOT_EXPLICIT_REGEX) || vagaText.match(/\b(\d{1,4})\b/);
          let spotNumber: number | undefined;
          if (vagaMatch) {
            const n = parseInt(vagaMatch[1], 10);
            if (n >= 1 && n <= 1000) spotNumber = n;
          }

          const model = (colBuckets.modelo || []).join(' ').trim() || 'Veículo Importado';
          const companyName = (colBuckets.empresa || []).join(' ').trim() || 'Frota / Terceiro';
          const entradaText = (colBuckets.entrada || []).join(' ');
          const entryTime = parseBrDateTimeToIso(entradaText) || parseBrDateTimeToIso(joinedLine) || new Date().toISOString();
          const saidaText = (colBuckets.saida || []).join(' ').toUpperCase();
          const isExitedInReport =
            Boolean(saidaText) &&
            !saidaText.includes('EM PÁTIO') &&
            !saidaText.includes('EM PATIO') &&
            DATETIME_BR_REGEX.test(saidaText);

          const diariaText = (colBuckets.diaria || []).join(' ');
          const dailyRate = parseBrCurrency(diariaText) ?? DEFAULT_DAILY_RATE;

          const obsText = (colBuckets.obs || []).join(' ').trim();
          const cleanNotes = obsText === '-' ? '' : obsText;

          const vehicle: ParsedVehicleFromReport = {
            id: makeId(globalIndex++),
            selected: !isExitedInReport,
            spotNumber,
            plate,
            model,
            companyName,
            entryTime,
            dailyRate,
            notes: cleanNotes,
            isExitedInReport
          };

          allVehicles.push(vehicle);
          lastVehicleOnPage = vehicle;
          continue;
        }

        // Handle wrapped lines (e.g., long model, company, or notes wrapping beneath the row)
        if (lastVehicleOnPage && row.length <= 4 && !joinedLine.match(/\b\d{2}\/\d{2}\/\d{4}\b/)) {
          const extraModel = (colBuckets.modelo || []).join(' ').trim();
          const extraCompany = (colBuckets.empresa || []).join(' ').trim();
          const extraObs = (colBuckets.obs || []).join(' ').trim();
          if (extraModel && !/^\d+$/.test(extraModel)) {
            lastVehicleOnPage.model = `${lastVehicleOnPage.model} ${extraModel}`.trim();
          }
          if (extraCompany) {
            lastVehicleOnPage.companyName = `${lastVehicleOnPage.companyName} ${extraCompany}`.trim();
          }
          if (extraObs && extraObs !== '-') {
            lastVehicleOnPage.notes = lastVehicleOnPage.notes
              ? `${lastVehicleOnPage.notes} ${extraObs}`.trim()
              : extraObs;
          }
          continue;
        }
      }

      // Fallback generic line parsing
      const fallback = parseGenericLine(joinedLine, globalIndex++);
      if (fallback) {
        allVehicles.push(fallback);
        lastVehicleOnPage = fallback;
      }
    }
  }

  // Final cleanup: if headerless PDF produced duplicate/empty matches, fallback to full text lines
  const finalList = allVehicles.length > 0
    ? allVehicles
    : parseTextReport(rawLines.join('\n'), sourceName).vehicles;

  return {
    vehicles: finalizeSelection(dedupeVehicles(finalList)),
    rawText: rawLines.join('\n'),
    pageCount: pdf.numPages,
    sourceName
  };
  } finally {
    await loadingTask.destroy().catch(() => {});
  }
}

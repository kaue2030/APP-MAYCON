import ExcelJS from 'exceljs';
import { YardSpot, VehicleRecord, PDFExportOptions } from '../types';
import { calculatePricing, DEFAULT_DAILY_RATE, YARD_TIME_ZONE } from './pricing';
import { formatDateTime, formatDuration, getBlackOnWhiteLogoDataUrl } from './pdfGenerator';

const ABM_LOGO_PATH = '/assets/aistudio/Logotipo_ABM_Transportes_y_Log_stica_ddce9e00.png';

const CURRENCY_FMT = '"R$ "#,##0.00';
const PCT_FMT = '0.0%';

const THIN_BORDER_GRAY: ExcelJS.Border = { style: 'thin', color: { argb: 'FFD4D4D4' } };
const THIN_BORDER_BLACK: ExcelJS.Border = { style: 'thin', color: { argb: 'FF111111' } };
const MEDIUM_BORDER_BLACK: ExcelJS.Border = { style: 'medium', color: { argb: 'FF000000' } };

const CELL_BORDER: Partial<ExcelJS.Borders> = {
  top: THIN_BORDER_GRAY,
  bottom: THIN_BORDER_GRAY,
  left: THIN_BORDER_GRAY,
  right: THIN_BORDER_GRAY
};

const HEADER_BORDER: Partial<ExcelJS.Borders> = {
  top: MEDIUM_BORDER_BLACK,
  bottom: MEDIUM_BORDER_BLACK,
  left: THIN_BORDER_BLACK,
  right: THIN_BORDER_BLACK
};

const TOTAL_BORDER: Partial<ExcelJS.Borders> = {
  top: MEDIUM_BORDER_BLACK,
  bottom: MEDIUM_BORDER_BLACK,
  left: THIN_BORDER_BLACK,
  right: THIN_BORDER_BLACK
};

function colLetter(colIndex1Based: number): string {
  let n = colIndex1Based;
  let letter = '';
  while (n > 0) {
    const mod = (n - 1) % 26;
    letter = String.fromCharCode(65 + mod) + letter;
    n = Math.floor((n - 1) / 26);
  }
  return letter;
}

async function fetchLogoBase64(): Promise<string | null> {
  try {
    const img = await new Promise<HTMLImageElement | null>(resolve => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => resolve(null);
      el.src = ABM_LOGO_PATH;
    });
    if (!img) return null;
    const invertedDataUrl = getBlackOnWhiteLogoDataUrl(img);
    if (!invertedDataUrl) return null;
    return invertedDataUrl.includes(',') ? invertedDataUrl.split(',')[1] : invertedDataUrl;
  } catch {
    return null;
  }
}

function applyPrintSetup(sheet: ExcelJS.Worksheet, landscape: boolean = true) {
  sheet.views = [{ showGridLines: true }];
  sheet.pageSetup = {
    paperSize: 9, // A4
    orientation: landscape ? 'landscape' : 'portrait',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: {
      left: 0.3,
      right: 0.3,
      top: 0.4,
      bottom: 0.4,
      header: 0.2,
      footer: 0.2
    }
  };
  sheet.headerFooter = {
    oddFooter: '&L&8A.B.M TRANSPORTADORA — Controle Oficial de Pátio&R&8Página &P de &N'
  };
}

function drawSheetLetterhead(
  workbook: ExcelJS.Workbook,
  sheet: ExcelJS.Worksheet,
  logoId: number | null,
  companyName: string,
  sheetTitle: string,
  timestampStr: string,
  totalCols: number
): number {
  const lastCol = colLetter(totalCols);
  const titleStartCol = logoId !== null ? 2 : 1;
  const metaStartCol = Math.max(titleStartCol + 1, totalCols - 2);

  sheet.getRow(1).height = 24;
  sheet.getRow(2).height = 18;
  sheet.getRow(3).height = 6;
  sheet.getRow(4).height = 20;
  sheet.getRow(5).height = 8;

  // White letterhead fill rows 1–2
  for (let r = 1; r <= 2; r++) {
    for (let c = 1; c <= totalCols; c++) {
      const cell = sheet.getCell(r, c);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
    }
  }

  // Sharp black-on-white logo block in A1:A2 on white paper
  if (logoId !== null) {
    sheet.mergeCells('A1:A2');
    const logoCell = sheet.getCell('A1');
    logoCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
    sheet.addImage(logoId, {
      tl: { col: 0.08, row: 0.12 },
      ext: { width: 108, height: 42 }
    });
  }

  // Company title & subtitle
  const titleEndCol = Math.max(titleStartCol, metaStartCol - 1);
  if (titleEndCol > titleStartCol) {
    sheet.mergeCells(`${colLetter(titleStartCol)}1:${colLetter(titleEndCol)}1`);
    sheet.mergeCells(`${colLetter(titleStartCol)}2:${colLetter(titleEndCol)}2`);
  }
  const c1 = sheet.getCell(1, titleStartCol);
  c1.value = companyName.toUpperCase();
  c1.font = { name: 'Calibri', size: 15, bold: true, color: { argb: 'FF000000' } };
  c1.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

  const c2 = sheet.getCell(2, titleStartCol);
  c2.value = 'SISTEMA DE CONTROLE DE PÁTIO E GESTÃO DE VAGAS';
  c2.font = { name: 'Calibri', size: 9, color: { argb: 'FF404040' } };
  c2.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

  // Right-aligned official metadata
  if (lastCol !== colLetter(metaStartCol)) {
    sheet.mergeCells(`${colLetter(metaStartCol)}1:${lastCol}1`);
    sheet.mergeCells(`${colLetter(metaStartCol)}2:${lastCol}2`);
  }
  const m1 = sheet.getCell(1, metaStartCol);
  m1.value = 'DOCUMENTO OFICIAL DE CONTROLE';
  m1.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: 'FF000000' } };
  m1.alignment = { vertical: 'middle', horizontal: 'right' };

  const m2 = sheet.getCell(2, metaStartCol);
  m2.value = `Emitido em: ${timestampStr}`;
  m2.font = { name: 'Calibri', size: 8.5, color: { argb: 'FF555555' } };
  m2.alignment = { vertical: 'middle', horizontal: 'right' };

  // Thick black bottom rule across row 2
  for (let c = 1; c <= totalCols; c++) {
    sheet.getCell(2, c).border = { bottom: MEDIUM_BORDER_BLACK };
  }

  // Sheet title banner in Row 4
  sheet.mergeCells(`A4:${lastCol}4`);
  const tCell = sheet.getCell('A4');
  tCell.value = sheetTitle.toUpperCase();
  tCell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF000000' } };
  tCell.alignment = { vertical: 'middle', horizontal: 'left' };
  tCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F5F5' } };
  for (let c = 1; c <= totalCols; c++) {
    sheet.getCell(4, c).border = {
      top: THIN_BORDER_BLACK,
      bottom: THIN_BORDER_BLACK,
      left: c === 1 ? THIN_BORDER_BLACK : undefined,
      right: c === totalCols ? THIN_BORDER_BLACK : undefined
    };
  }

  return 6; // First table header row
}

function addSignatureBlock(
  sheet: ExcelJS.Worksheet,
  startRow: number,
  totalCols: number,
  leftLabel: string,
  rightLabel: string
) {
  const sigLineRow = startRow + 3;
  const sigTextRow = sigLineRow + 1;
  const sigSubRow = sigTextRow + 1;

  const leftEnd = Math.max(2, Math.floor(totalCols * 0.38));
  const rightStart = Math.max(leftEnd + 2, totalCols - Math.max(2, Math.floor(totalCols * 0.38)) + 1);

  for (let c = 1; c <= leftEnd; c++) {
    sheet.getCell(sigLineRow, c).border = { bottom: THIN_BORDER_BLACK };
  }
  for (let c = rightStart; c <= totalCols; c++) {
    sheet.getCell(sigLineRow, c).border = { bottom: THIN_BORDER_BLACK };
  }

  sheet.mergeCells(`${colLetter(1)}${sigTextRow}:${colLetter(leftEnd)}${sigTextRow}`);
  const lTitle = sheet.getCell(sigTextRow, 1);
  lTitle.value = leftLabel;
  lTitle.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF111111' } };
  lTitle.alignment = { horizontal: 'center', vertical: 'middle' };

  sheet.mergeCells(`${colLetter(1)}${sigSubRow}:${colLetter(leftEnd)}${sigSubRow}`);
  const lSub = sheet.getCell(sigSubRow, 1);
  lSub.value = 'Assinatura e Data';
  lSub.font = { name: 'Calibri', size: 8, color: { argb: 'FF666666' } };
  lSub.alignment = { horizontal: 'center', vertical: 'middle' };

  sheet.mergeCells(`${colLetter(rightStart)}${sigTextRow}:${colLetter(totalCols)}${sigTextRow}`);
  const rTitle = sheet.getCell(sigTextRow, rightStart);
  rTitle.value = rightLabel;
  rTitle.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF111111' } };
  rTitle.alignment = { horizontal: 'center', vertical: 'middle' };

  sheet.mergeCells(`${colLetter(rightStart)}${sigSubRow}:${colLetter(totalCols)}${sigSubRow}`);
  const rSub = sheet.getCell(sigSubRow, rightStart);
  rSub.value = 'Assinatura e Carimbo';
  rSub.font = { name: 'Calibri', size: 8, color: { argb: 'FF666666' } };
  rSub.alignment = { horizontal: 'center', vertical: 'middle' };
}

function styleTableHeader(row: ExcelJS.Row, colCount: number) {
  row.height = 24;
  for (let c = 1; c <= colCount; c++) {
    const cell = row.getCell(c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF111111' } };
    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = HEADER_BORDER;
  }
}

export async function generateABMExcelReport(
  spots: YardSpot[],
  history: VehicleRecord[],
  options: Partial<PDFExportOptions> = {}
): Promise<{ blob: Blob; fileName: string }> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = options.companyName || 'A.B.M Transportadora';
  workbook.created = new Date();
  workbook.modified = new Date();

  const companyName = options.companyName || 'A.B.M TRANSPORTADORA';
  const reportTitle = options.reportTitle || 'RELATÓRIO COMPLETO DE CONTROLE DE PÁTIO';
  const includeFinancials = options.includeFinancials !== false;
  const includeSignature = options.includeSignature !== false;
  const now = new Date();
  const timestampStr = now.toLocaleString('pt-BR', { timeZone: YARD_TIME_ZONE });

  // Embed high-resolution monochrome ABM logo if reachable
  const logoBase64 = await fetchLogoBase64();
  const logoId = logoBase64
    ? workbook.addImage({ base64: logoBase64, extension: 'png' })
    : null;

  const occupiedSpots = spots.filter(s => s.status === 'occupied' && s.currentVehicle);
  const totalSpotsCount = spots.length;
  const occupiedCount = occupiedSpots.length;
  const freeCount = Math.max(0, totalSpotsCount - occupiedCount);

  // Pre-build structured datasets
  const activeRows = occupiedSpots.map(spot => {
    const v = spot.currentVehicle!;
    const rate = v.dailyRate ?? DEFAULT_DAILY_RATE;
    const pricing = calculatePricing(v.entryTime, undefined, rate);
    return {
      vaga: `VAGA ${String(spot.spotNumber).padStart(3, '0')}`,
      status: 'EM PÁTIO',
      placa: v.plate,
      modelo: v.model,
      tipo: v.vehicleType || '-',
      motorista: v.driverName || '-',
      empresa: v.companyName || 'Frota / Terceiro',
      destino: v.destination || '-',
      entrada: formatDateTime(v.entryTime),
      saida: 'EM PÁTIO',
      permanencia: formatDuration(v.entryTime),
      diarias: pricing.billedDays,
      valorDiaria: pricing.dailyRate,
      total: pricing.totalAccrued,
      obs: v.notes || v.cargoDescription || '-'
    };
  });

  const historyRows = history.map(h => {
    const rate = h.dailyRate ?? DEFAULT_DAILY_RATE;
    const pricing = calculatePricing(h.entryTime, h.exitTime, rate);
    const totalVal = typeof h.totalAmount === 'number' ? h.totalAmount : pricing.totalAccrued;
    return {
      vaga: `VAGA ${String(h.spotNumber).padStart(3, '0')}`,
      status: 'SAÍDA CONCLUÍDA',
      placa: h.plate,
      modelo: h.model,
      tipo: h.vehicleType || '-',
      motorista: h.driverName || '-',
      empresa: h.companyName || 'Frota / Terceiro',
      destino: h.destination || '-',
      entrada: formatDateTime(h.entryTime),
      saida: formatDateTime(h.exitTime),
      permanencia: formatDuration(h.entryTime, h.exitTime),
      diarias: pricing.billedDays,
      valorDiaria: pricing.dailyRate,
      total: totalVal,
      obs: h.notes || h.cargoDescription || '-'
    };
  });

  const combinedRows = [...activeRows, ...historyRows];

  // =========================================================================
  // SHEET 1: RESUMO EXECUTIVO
  // =========================================================================
  const wsSummary = workbook.addWorksheet('Resumo Executivo', {
    properties: { tabColor: { argb: 'FF111111' } }
  });
  wsSummary.columns = [
    { width: 22 },
    { width: 26 },
    { width: 20 },
    { width: 20 },
    { width: 24 }
  ];
  applyPrintSetup(wsSummary, true);
  let r = drawSheetLetterhead(workbook, wsSummary, logoId, companyName, `${reportTitle} — RESUMO EXECUTIVO`, timestampStr, 5);

  const summaryHeader = wsSummary.getRow(r);
  summaryHeader.values = ['Indicador', 'Descrição', 'Quantidade', 'Percentual', 'Valor (R$)'];
  styleTableHeader(summaryHeader, 5);
  r += 1;

  const activeRevenue = activeRows.reduce((s, item) => s + item.total, 0);
  const activeDays = activeRows.reduce((s, item) => s + item.diarias, 0);
  const historyRevenue = historyRows.reduce((s, item) => s + item.total, 0);
  const historyDays = historyRows.reduce((s, item) => s + item.diarias, 0);
  const occRate = totalSpotsCount > 0 ? occupiedCount / totalSpotsCount : 0;

  const kpiData: Array<{ label: string; desc: string; qty: number | string; pct: number | string; val: number | string; isTotal?: boolean }> = [
    { label: 'Capacidade Total', desc: 'Total de vagas configuradas no pátio', qty: totalSpotsCount, pct: 1, val: '' },
    { label: 'Vagas Ocupadas', desc: 'Veículos atualmente estacionados', qty: occupiedCount, pct: occRate, val: includeFinancials ? activeRevenue : '' },
    { label: 'Vagas Livres', desc: 'Vagas disponíveis para entrada imediata', qty: freeCount, pct: 1 - occRate, val: '' },
    { label: 'Diárias em Pátio', desc: 'Total de diárias acumuladas (ativos)', qty: activeDays, pct: '', val: includeFinancials ? activeRevenue : '' },
    { label: 'Saídas Concluídas', desc: 'Registros arquivados no histórico', qty: historyRows.length, pct: '', val: includeFinancials ? historyRevenue : '' },
    { label: 'Diárias Faturadas (Hist.)', desc: 'Total de diárias faturadas nas saídas', qty: historyDays, pct: '', val: includeFinancials ? historyRevenue : '' },
    {
      label: 'TOTAL GERAL COMBINADO',
      desc: 'Pátio ativo + histórico de saídas',
      qty: combinedRows.length,
      pct: '',
      val: includeFinancials ? activeRevenue + historyRevenue : '',
      isTotal: true
    }
  ];

  kpiData.forEach((item, idx) => {
    const row = wsSummary.getRow(r);
    row.height = item.isTotal ? 24 : 20;
    row.values = [item.label, item.desc, item.qty, item.pct, item.val];
    for (let c = 1; c <= 5; c++) {
      const cell = row.getCell(c);
      cell.border = item.isTotal ? TOTAL_BORDER : CELL_BORDER;
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: item.isTotal ? 'FFE5E5E5' : idx % 2 === 1 ? 'FFF5F5F5' : 'FFFFFFFF' }
      };
      cell.font = {
        name: 'Calibri',
        size: item.isTotal ? 10.5 : 9.5,
        bold: item.isTotal || c === 1 || c === 5,
        color: { argb: 'FF111111' }
      };
      if (c === 3) {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        if (typeof item.qty === 'number') cell.numFmt = '#,##0';
      } else if (c === 4) {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        if (typeof item.pct === 'number') cell.numFmt = PCT_FMT;
      } else if (c === 5) {
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
        if (typeof item.val === 'number') cell.numFmt = CURRENCY_FMT;
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      }
    }
    r += 1;
  });

  // Note block
  r += 1;
  wsSummary.mergeCells(`A${r}:E${r}`);
  const noteCell = wsSummary.getCell(`A${r}`);
  noteCell.value = 'Conteúdo deste arquivo: Abas "Relatório Completo", "Pátio Atual", "Histórico de Saídas" e "Mapa de Vagas". Todos os totais das tabelas utilizam fórmulas automáticas do Excel.';
  noteCell.font = { name: 'Calibri', size: 8.5, italic: true, color: { argb: 'FF555555' } };
  noteCell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  wsSummary.getRow(r).height = 22;

  if (includeSignature) {
    addSignatureBlock(wsSummary, r + 1, 5, 'Operador de Pátio / Conferente', 'Supervisão / Responsável pelo Pátio');
  }

  // Helper to build data sheets (Relatório Completo, Pátio Atual, Histórico de Saídas)
  const buildVehicleSheet = (
    name: string,
    title: string,
    rows: typeof combinedRows,
    tabColor: string
  ) => {
    const ws = workbook.addWorksheet(name, {
      properties: { tabColor: { argb: tabColor } }
    });

    const cols = includeFinancials
      ? [
          { header: 'Vaga', width: 15 },
          { header: 'Status', width: 18 },
          { header: 'Placa', width: 13 },
          { header: 'Modelo', width: 25 },
          { header: 'Tipo', width: 20 },
          { header: 'Motorista', width: 22 },
          { header: 'Empresa / Frota', width: 22 },
          { header: 'Entrada', width: 19 },
          { header: 'Saída', width: 19 },
          { header: 'Permanência', width: 14 },
          { header: 'Diárias', width: 9 },
          { header: 'Diária (R$)', width: 14 },
          { header: 'Total (R$)', width: 16 },
          { header: 'Observações', width: 32 }
        ]
      : [
          { header: 'Vaga', width: 15 },
          { header: 'Status', width: 18 },
          { header: 'Placa', width: 13 },
          { header: 'Modelo', width: 26 },
          { header: 'Tipo', width: 21 },
          { header: 'Motorista', width: 23 },
          { header: 'Empresa / Frota', width: 24 },
          { header: 'Entrada', width: 20 },
          { header: 'Saída', width: 20 },
          { header: 'Permanência', width: 15 },
          { header: 'Observações', width: 36 }
        ];

    ws.columns = cols.map(c => ({ width: c.width }));
    applyPrintSetup(ws, true);

    const headerRowIdx = drawSheetLetterhead(workbook, ws, logoId, companyName, title, timestampStr, cols.length);
    const headerRow = ws.getRow(headerRowIdx);
    headerRow.values = cols.map(c => c.header);
    styleTableHeader(headerRow, cols.length);

    ws.views = [{ state: 'frozen', ySplit: headerRowIdx, showGridLines: true }];
    ws.autoFilter = {
      from: { row: headerRowIdx, column: 1 },
      to: { row: Math.max(headerRowIdx, headerRowIdx + rows.length), column: cols.length }
    };

    const dataStartRow = headerRowIdx + 1;
    let curRow = dataStartRow;

    if (rows.length === 0) {
      ws.mergeCells(`A${curRow}:${colLetter(cols.length)}${curRow}`);
      const emptyCell = ws.getCell(curRow, 1);
      emptyCell.value = 'Nenhum registro encontrado neste período.';
      emptyCell.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF666666' } };
      emptyCell.alignment = { horizontal: 'center', vertical: 'middle' };
      emptyCell.border = CELL_BORDER;
      ws.getRow(curRow).height = 24;
      curRow += 1;
    } else {
      rows.forEach((item, idx) => {
        const row = ws.getRow(curRow);
        row.height = 19;
        row.values = includeFinancials
          ? [
              item.vaga,
              item.status,
              item.placa,
              item.modelo,
              item.tipo,
              item.motorista,
              item.empresa,
              item.entrada,
              item.saida,
              item.permanencia,
              item.diarias,
              item.valorDiaria,
              item.total,
              item.obs
            ]
          : [
              item.vaga,
              item.status,
              item.placa,
              item.modelo,
              item.tipo,
              item.motorista,
              item.empresa,
              item.entrada,
              item.saida,
              item.permanencia,
              item.obs
            ];

        for (let c = 1; c <= cols.length; c++) {
          const cell = row.getCell(c);
          cell.border = CELL_BORDER;
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: idx % 2 === 1 ? 'FFF5F5F5' : 'FFFFFFFF' }
          };
          cell.font = {
            name: 'Calibri',
            size: 9,
            bold: c === 1 || c === 3 || (includeFinancials && c === 13),
            color: { argb: 'FF111111' }
          };

          if (c === 1 || c === 2 || c === 3 || c === 8 || c === 9 || c === 10 || (includeFinancials && c === 11)) {
            cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: false };
          } else if (includeFinancials && (c === 12 || c === 13)) {
            cell.alignment = { vertical: 'middle', horizontal: 'right' };
            cell.numFmt = CURRENCY_FMT;
          } else {
            cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: c === cols.length };
          }
        }
        curRow += 1;
      });
    }

    // Total Row with live Excel formulas
    const dataEndRow = Math.max(dataStartRow, curRow - 1);
    const totalRow = ws.getRow(curRow);
    totalRow.height = 22;

    if (includeFinancials) {
      totalRow.values = [
        'TOTAL',
        rows.length > 0 ? { formula: `COUNTA(C${dataStartRow}:C${dataEndRow})` } : 0,
        'veículos',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        rows.length > 0 ? { formula: `SUM(K${dataStartRow}:K${dataEndRow})` } : 0,
        '-',
        rows.length > 0 ? { formula: `SUM(M${dataStartRow}:M${dataEndRow})` } : 0,
        ''
      ];
    } else {
      totalRow.values = [
        'TOTAL',
        rows.length > 0 ? { formula: `COUNTA(C${dataStartRow}:C${dataEndRow})` } : 0,
        'veículos',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        ''
      ];
    }

    for (let c = 1; c <= cols.length; c++) {
      const cell = totalRow.getCell(c);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE5E5E5' } };
      cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF000000' } };
      cell.border = TOTAL_BORDER;
      if (includeFinancials && c === 13) {
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
        cell.numFmt = CURRENCY_FMT;
      } else if (c === 1 || c === 2 || c === 3 || (includeFinancials && (c === 11 || c === 12))) {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      }
    }

    if (includeSignature) {
      addSignatureBlock(ws, curRow + 1, cols.length, 'Operador de Pátio / Conferente', 'Supervisão / Responsável pelo Pátio');
    }
  };

  // SHEET 2: RELATÓRIO COMPLETO (Active + History)
  buildVehicleSheet(
    'Relatório Completo',
    `${reportTitle} (PÁTIO + HISTÓRICO)`,
    combinedRows,
    'FF333333'
  );

  // SHEET 3: PÁTIO ATUAL
  buildVehicleSheet(
    'Pátio Atual',
    'VEÍCULOS ATUALMENTE NO PÁTIO',
    activeRows,
    'FF555555'
  );

  // SHEET 4: HISTÓRICO DE SAÍDAS
  buildVehicleSheet(
    'Histórico de Saídas',
    'HISTÓRICO DE SAÍDAS CONCLUÍDAS',
    historyRows,
    'FF777777'
  );

  // =========================================================================
  // SHEET 5: MAPA DE VAGAS (All configured spots 1..N)
  // =========================================================================
  const wsMap = workbook.addWorksheet('Mapa de Vagas', {
    properties: { tabColor: { argb: 'FF999999' } }
  });
  const mapCols = [
    { header: 'Vaga', width: 15 },
    { header: 'Status', width: 14 },
    { header: 'Placa', width: 14 },
    { header: 'Modelo', width: 26 },
    { header: 'Empresa / Frota', width: 24 },
    { header: 'Entrada', width: 20 },
    { header: includeFinancials ? 'Acumulado (R$)' : 'Observações', width: includeFinancials ? 16 : 32 }
  ];
  wsMap.columns = mapCols.map(c => ({ width: c.width }));
  applyPrintSetup(wsMap, true);
  const mapHeaderIdx = drawSheetLetterhead(
    workbook,
    wsMap,
    logoId,
    companyName,
    `MAPA COMPLETO DE VAGAS (${totalSpotsCount} VAGAS)`,
    timestampStr,
    mapCols.length
  );
  const mapHeaderRow = wsMap.getRow(mapHeaderIdx);
  mapHeaderRow.values = mapCols.map(c => c.header);
  styleTableHeader(mapHeaderRow, mapCols.length);

  wsMap.views = [{ state: 'frozen', ySplit: mapHeaderIdx, showGridLines: true }];
  wsMap.autoFilter = {
    from: { row: mapHeaderIdx, column: 1 },
    to: { row: mapHeaderIdx + spots.length, column: mapCols.length }
  };

  spots.forEach((spot, idx) => {
    const rIdx = mapHeaderIdx + 1 + idx;
    const isOcc = spot.status === 'occupied' && !!spot.currentVehicle;
    const v = spot.currentVehicle;
    const accrued = isOcc && v ? calculatePricing(v.entryTime, undefined, v.dailyRate ?? DEFAULT_DAILY_RATE).totalAccrued : 0;

    const row = wsMap.getRow(rIdx);
    row.height = 17;
    row.values = [
      `VAGA ${String(spot.spotNumber).padStart(3, '0')}`,
      isOcc ? 'OCUPADA' : 'LIVRE',
      isOcc && v ? v.plate : '-',
      isOcc && v ? v.model : '-',
      isOcc && v ? v.companyName || 'Frota / Terceiro' : '-',
      isOcc && v ? formatDateTime(v.entryTime) : '-',
      includeFinancials ? (isOcc ? accrued : '') : isOcc && v ? v.notes || '-' : '-'
    ];

    for (let c = 1; c <= mapCols.length; c++) {
      const cell = row.getCell(c);
      cell.border = CELL_BORDER;
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: isOcc ? 'FFEBEBEB' : idx % 2 === 1 ? 'FFF8F8F8' : 'FFFFFFFF' }
      };
      cell.font = {
        name: 'Calibri',
        size: 8.5,
        bold: isOcc && (c === 1 || c === 2 || c === 3 || c === 7),
        color: { argb: isOcc ? 'FF000000' : 'FF666666' }
      };
      if (c === 1 || c === 2 || c === 3 || c === 6) {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else if (includeFinancials && c === 7) {
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
        if (isOcc) cell.numFmt = CURRENCY_FMT;
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      }
    }
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });

  const pad = (n: number) => String(n).padStart(2, '0');
  const fileName = `RELATORIO_COMPLETO_PATIO_${now.toISOString().slice(0, 10)}_${pad(now.getHours())}${pad(now.getMinutes())}.xlsx`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { blob, fileName };
}

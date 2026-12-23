import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { YardSpot, VehicleRecord, PDFExportOptions } from '../types';
import {
  calculatePricing,
  formatCurrency,
  DEFAULT_DAILY_RATE,
  YARD_TIME_ZONE,
  toLocalDatetimeInputValue
} from './pricing';

const ABM_LOGO_PATH = '/assets/aistudio/Logotipo_ABM_Transportes_y_Log_stica_ddce9e00.png';

// Pure corporate monochrome palette (Black / Charcoal / Neutral Grays / White)
const COLOR_BLACK: [number, number, number] = [0, 0, 0];
const COLOR_INK: [number, number, number] = [17, 17, 17];
const COLOR_DARK_GRAY: [number, number, number] = [64, 64, 64];
const COLOR_MUTED: [number, number, number] = [100, 100, 100];
const COLOR_RULE: [number, number, number] = [180, 180, 180];
const COLOR_BORDER: [number, number, number] = [212, 212, 212];
const COLOR_ZEBRA: [number, number, number] = [245, 245, 245];
const COLOR_TOTAL_BG: [number, number, number] = [232, 232, 232];
const COLOR_WHITE: [number, number, number] = [255, 255, 255];

export function formatDateTime(isoString?: string): string {
  if (!isoString) return '-';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return isoString;
    return d.toLocaleString('pt-BR', {
      timeZone: YARD_TIME_ZONE,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return isoString;
  }
}

export function formatDuration(entryIso: string, exitIso?: string): string {
  try {
    const start = new Date(entryIso).getTime();
    const end = exitIso ? new Date(exitIso).getTime() : Date.now();
    if (isNaN(start) || isNaN(end)) return '-';
    const diffMs = Math.max(0, end - start);

    const minutes = Math.floor(diffMs / (1000 * 60));
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) {
      const remainingHours = hours % 24;
      return `${days}d ${remainingHours}h`;
    }
    if (hours > 0) {
      const remainingMinutes = minutes % 60;
      return `${hours}h ${remainingMinutes}min`;
    }
    return `${minutes} min`;
  } catch {
    return '-';
  }
}

/**
 * Converts the white-on-black ABM logo into razor-sharp black ink on a pure white background
 * using an offscreen canvas so printed corporate documents look seamless and use minimal ink.
 */
export function getBlackOnWhiteLogoDataUrl(logoImg: HTMLImageElement): string | null {
  try {
    const w = logoImg.naturalWidth;
    const h = logoImg.naturalHeight;
    if (!w || !h) return null;

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(logoImg, 0, 0, w, h);
    const imageData = ctx.getImageData(0, 0, w, h);
    const d = imageData.data;

    for (let i = 0; i < d.length; i += 4) {
      const alpha = d[i + 3];
      if (alpha < 10) {
        d[i] = 255;
        d[i + 1] = 255;
        d[i + 2] = 255;
        d[i + 3] = 255;
        continue;
      }
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      // Invert white-on-black -> black-on-white with crisp contrast clamp
      let inv = 255 - lum;
      if (inv > 232) inv = 255;
      else if (inv < 28) inv = 0;
      else inv = Math.round(((inv - 28) / (232 - 28)) * 255);

      d[i] = inv;
      d[i + 1] = inv;
      d[i + 2] = inv;
      d[i + 3] = 255;
    }

    ctx.putImageData(imageData, 0, 0);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

/**
 * Corporate black-and-white letterhead matching official printed company documents.
 */
function drawCorporateHeader(
  doc: jsPDF,
  companyName: string,
  subtitle: string,
  timestampStr: string,
  pageWidth: number
) {
  const marginX = 14;
  const rightX = pageWidth - marginX;

  // Clean white paper letterhead
  doc.setFillColor(...COLOR_WHITE);
  doc.rect(0, 0, pageWidth, 28, 'F');

  // Sharp black-on-white ABM logo directly on white paper (no black box)
  let textStartX = marginX;
  try {
    const logoImg = document.querySelector(`img[src="${ABM_LOGO_PATH}"]`) as HTMLImageElement | null;
    if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
      const invertedDataUrl = getBlackOnWhiteLogoDataUrl(logoImg);
      const targetH = 16;
      const ratio = logoImg.naturalWidth / logoImg.naturalHeight;
      const targetW = Math.min(44, targetH * ratio);
      if (invertedDataUrl) {
        doc.addImage(invertedDataUrl, 'PNG', marginX, 5, targetW, targetH);
      } else {
        doc.addImage(logoImg, 'PNG', marginX, 5, targetW, targetH);
      }
      textStartX = marginX + targetW + 6;
    }
  } catch {
    textStartX = marginX;
  }

  // Company Title & Subtitle in sharp black / charcoal
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...COLOR_BLACK);
  doc.text(companyName.toUpperCase(), textStartX, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...COLOR_DARK_GRAY);
  doc.text(subtitle.toUpperCase(), textStartX, 18);

  // Right-aligned corporate emission metadata
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLOR_BLACK);
  doc.text('DOCUMENTO OFICIAL DE CONTROLE', rightX, 11, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLOR_DARK_GRAY);
  doc.text(`Emitido em: ${timestampStr}`, rightX, 16.5, { align: 'right' });

  // Double horizontal corporate letterhead rule (thick + thin black line)
  doc.setDrawColor(...COLOR_BLACK);
  doc.setLineWidth(0.8);
  doc.line(marginX, 24.5, rightX, 24.5);
  doc.setLineWidth(0.25);
  doc.line(marginX, 26, rightX, 26);
}

export function generateABMPdfReport(
  spots: YardSpot[],
  history: VehicleRecord[],
  options: PDFExportOptions,
  skipDownload: boolean = false,
  referenceDate?: Date
): { blob: Blob; fileName: string } {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const companyName = options.companyName || 'A.B.M TRANSPORTADORA';
  const reportTitle = options.reportTitle || 'RELATÓRIO DE CONTROLE DE PÁTIO DE VEÍCULOS';
  const includeFinancials = options.includeFinancials !== false;
  const now = referenceDate ?? new Date();
  const referenceIso = referenceDate ? referenceDate.toISOString() : undefined;
  const timestampStr = now.toLocaleString('pt-BR', { timeZone: YARD_TIME_ZONE });

  interface PrintableRow {
    vaga: string;
    placa: string;
    modelo: string;
    empresa: string;
    entrada: string;
    saida: string;
    permanencia: string;
    diaria: string;
    billedDays: number;
    totalNum: number;
    totalStr: string;
    isActive: boolean;
    obs: string;
  }

  const recordsToPrint: PrintableRow[] = [];

  if (options.reportScope === 'current_yard' || options.reportScope === 'all') {
    spots.forEach(spot => {
      if (spot.status === 'occupied' && spot.currentVehicle) {
        const v = spot.currentVehicle;
        const rate = v.dailyRate ?? DEFAULT_DAILY_RATE;
        const pricing = calculatePricing(v.entryTime, referenceIso, rate);

        recordsToPrint.push({
          vaga: `VAGA ${String(spot.spotNumber).padStart(3, '0')}`,
          placa: v.plate,
          modelo: v.model,
          empresa: v.companyName || 'Frota / Terceiro',
          entrada: formatDateTime(v.entryTime),
          saida: 'EM PÁTIO',
          permanencia: `${formatDuration(v.entryTime, referenceIso)} (${pricing.billedDays}d)`,
          diaria: formatCurrency(pricing.dailyRate),
          billedDays: pricing.billedDays,
          totalNum: pricing.totalAccrued,
          totalStr: formatCurrency(pricing.totalAccrued),
          isActive: true,
          obs: v.notes || v.cargoDescription || '-'
        });
      }
    });
  }

  if (options.reportScope === 'history' || options.reportScope === 'all') {
    history.forEach(h => {
      const rate = h.dailyRate ?? DEFAULT_DAILY_RATE;
      const pricing = calculatePricing(h.entryTime, h.exitTime, rate);
      const totalVal = typeof h.totalAmount === 'number' ? h.totalAmount : pricing.totalAccrued;

      recordsToPrint.push({
        vaga: `VAGA ${String(h.spotNumber).padStart(3, '0')}`,
        placa: h.plate,
        modelo: h.model,
        empresa: h.companyName || 'Frota / Terceiro',
        entrada: formatDateTime(h.entryTime),
        saida: formatDateTime(h.exitTime),
        permanencia: `${formatDuration(h.entryTime, h.exitTime)} (${pricing.billedDays}d)`,
        diaria: formatCurrency(pricing.dailyRate),
        billedDays: pricing.billedDays,
        totalNum: totalVal,
        totalStr: formatCurrency(totalVal),
        isActive: false,
        obs: h.notes || h.cargoDescription || '-'
      });
    });
  }

  drawCorporateHeader(
    doc,
    companyName,
    'SISTEMA DE CONTROLE DE PÁTIO E GESTÃO DE VAGAS',
    timestampStr,
    pageWidth
  );

  // Document Title & Scope
  const scopeLabel =
    options.reportScope === 'current_yard'
      ? 'Escopo: Veículos atualmente no pátio'
      : options.reportScope === 'history'
      ? 'Escopo: Histórico de saídas concluídas'
      : 'Escopo: Relatório geral completo (pátio ativo + histórico)';

  doc.setTextColor(...COLOR_BLACK);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(reportTitle.toUpperCase(), marginX, 34);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLOR_MUTED);
  doc.text(scopeLabel, pageWidth - marginX, 34, { align: 'right' });

  // Clean Corporate Monochrome Summary Strip
  const activeCount = recordsToPrint.filter(r => r.isActive).length;
  const exitedCount = recordsToPrint.filter(r => !r.isActive).length;
  const totalDaysSum = recordsToPrint.reduce((acc, r) => acc + r.billedDays, 0);
  const grandTotal = recordsToPrint.reduce((acc, r) => acc + r.totalNum, 0);

  doc.setFillColor(...COLOR_ZEBRA);
  doc.setDrawColor(...COLOR_INK);
  doc.setLineWidth(0.3);
  doc.rect(marginX, 37.5, contentWidth, 10.5, 'FD');

  // Subtle vertical separators
  doc.setDrawColor(...COLOR_RULE);
  doc.setLineWidth(0.2);
  doc.line(70, 39.5, 70, 46);
  doc.line(138, 39.5, 138, 46);
  if (includeFinancials) {
    doc.line(202, 39.5, 202, 46);
  }

  doc.setFontSize(7.8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...COLOR_INK);
  doc.text(`TOTAL DE VEÍCULOS: ${recordsToPrint.length}`, marginX + 4, 44);
  doc.text(`EM PÁTIO: ${activeCount}  |  SAÍDAS: ${exitedCount}`, 74, 44);
  doc.text(`DIÁRIAS FATURADAS: ${totalDaysSum}`, 142, 44);

  if (includeFinancials) {
    doc.setTextColor(...COLOR_BLACK);
    doc.setFontSize(8.8);
    doc.text(`VALOR TOTAL GERAL: ${formatCurrency(grandTotal)}`, pageWidth - marginX - 4, 44.2, { align: 'right' });
  }

  // Table Columns & Body
  const tableHead = includeFinancials
    ? [['Vaga', 'Placa', 'Modelo', 'Empresa', 'Entrada', 'Saída', 'Permanência', 'Diária', 'Total (R$)', 'Observações']]
    : [['Vaga', 'Placa', 'Modelo', 'Empresa', 'Entrada', 'Saída', 'Permanência', 'Observações']];

  const tableData = recordsToPrint.map(r =>
    includeFinancials
      ? [r.vaga, r.placa, r.modelo, r.empresa, r.entrada, r.saida, r.permanencia, r.diaria, r.totalStr, r.obs]
      : [r.vaga, r.placa, r.modelo, r.empresa, r.entrada, r.saida, r.permanencia, r.obs]
  );

  const tableFoot =
    includeFinancials && recordsToPrint.length > 0
      ? [[
          'TOTAL',
          `${recordsToPrint.length} veíc.`,
          '',
          '',
          '',
          '',
          `${totalDaysSum} diária(s)`,
          '-',
          formatCurrency(grandTotal),
          ''
        ]]
      : undefined;

  const columnStyles: Record<number, Record<string, unknown>> = includeFinancials
    ? {
        0: { fontStyle: 'bold', halign: 'center', cellWidth: 18 },
        1: { fontStyle: 'bold', halign: 'center', cellWidth: 21 },
        2: { cellWidth: 32 },
        3: { cellWidth: 28 },
        4: { halign: 'center', cellWidth: 28 },
        5: { halign: 'center', cellWidth: 28 },
        6: { halign: 'center', cellWidth: 23 },
        7: { halign: 'right', cellWidth: 21 },
        8: { fontStyle: 'bold', halign: 'right', cellWidth: 24, textColor: COLOR_BLACK },
        9: { cellWidth: 46 }
      }
    : {
        0: { fontStyle: 'bold', halign: 'center', cellWidth: 21 },
        1: { fontStyle: 'bold', halign: 'center', cellWidth: 23 },
        2: { cellWidth: 40 },
        3: { cellWidth: 36 },
        4: { halign: 'center', cellWidth: 32 },
        5: { halign: 'center', cellWidth: 32 },
        6: { halign: 'center', cellWidth: 27 },
        7: { cellWidth: 58 }
      };

  autoTable(doc, {
    startY: 52,
    head: tableHead,
    body: tableData,
    foot: tableFoot,
    showFoot: 'lastPage',
    theme: 'grid',
    styles: {
      lineColor: COLOR_BORDER,
      lineWidth: 0.2,
      cellPadding: 2.2
    },
    headStyles: {
      fillColor: COLOR_INK,
      textColor: COLOR_WHITE,
      fontSize: 7.8,
      fontStyle: 'bold',
      halign: 'center',
      lineColor: COLOR_BLACK,
      lineWidth: 0.25
    },
    footStyles: {
      fillColor: COLOR_TOTAL_BG,
      textColor: COLOR_BLACK,
      fontSize: 8.2,
      fontStyle: 'bold',
      lineColor: COLOR_BLACK,
      lineWidth: 0.3
    },
    bodyStyles: {
      fontSize: 7.5,
      textColor: COLOR_INK
    },
    columnStyles,
    alternateRowStyles: {
      fillColor: COLOR_ZEBRA
    },
    margin: { left: marginX, right: marginX },
    didDrawPage: function (data) {
      const totalPages = (doc as unknown as { internal: { getNumberOfPages: () => number } }).internal.getNumberOfPages();
      const pageHeight = doc.internal.pageSize.getHeight();

      doc.setDrawColor(...COLOR_BORDER);
      doc.setLineWidth(0.2);
      doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);

      doc.setFontSize(7.5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...COLOR_MUTED);

      doc.text(`${companyName.toUpperCase()} — Controle Oficial de Pátio e Vagas`, marginX, pageHeight - 8);
      doc.text(`Página ${data.pageNumber} de ${totalPages}`, pageWidth - marginX, pageHeight - 8, { align: 'right' });
    }
  });

  // Formal Corporate Signature Lines
  const finalY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 60) + 14;
  const pageHeight = doc.internal.pageSize.getHeight();

  if (options.includeSignature) {
    let sigY = finalY;
    if (sigY + 28 >= pageHeight - 12) {
      doc.addPage();
      sigY = 26;
    }
    doc.setDrawColor(...COLOR_BLACK);
    doc.setLineWidth(0.3);
    doc.line(22, sigY + 14, 114, sigY + 14);
    doc.line(183, sigY + 14, 275, sigY + 14);

    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...COLOR_INK);
    doc.text('Operador de Pátio / Conferente', 68, sigY + 19, { align: 'center' });
    doc.text('Supervisão / Responsável pelo Pátio', 229, sigY + 19, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...COLOR_MUTED);
    doc.text('Assinatura e Data', 68, sigY + 23, { align: 'center' });
    doc.text('Assinatura e Carimbo', 229, sigY + 23, { align: 'center' });
  }

  const brParts = toLocalDatetimeInputValue(now);
  const datePart = brParts ? brParts.slice(0, 10) : now.toISOString().slice(0, 10);
  const timePart = brParts ? brParts.slice(11, 16).replace(':', '') : '0000';
  const fileName = `RELATORIO_PATIO_${datePart}_${timePart}.pdf`;
  const blob = doc.output('blob');
  if (!skipDownload) {
    doc.save(fileName);
  }
  return { blob, fileName };
}

/**
 * Generates an individual Vehicle PDF Receipt in crisp corporate black-and-white style.
 */
export function generateVehicleReceiptPdf(
  record: VehicleRecord,
  companyName: string = 'A.B.M TRANSPORTADORA',
  skipDownload: boolean = false
): { blob: Blob; fileName: string } {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const now = new Date();
  const timestampStr = now.toLocaleString('pt-BR', { timeZone: YARD_TIME_ZONE });
  const rate = record.dailyRate ?? DEFAULT_DAILY_RATE;
  const pricing = calculatePricing(record.entryTime, record.exitTime, rate);
  const finalTotal =
    record.status === 'exited' && typeof record.totalAmount === 'number'
      ? record.totalAmount
      : pricing.totalAccrued;

  drawCorporateHeader(
    doc,
    companyName,
    'COMPROVANTE INDIVIDUAL DE PÁTIO E DIÁRIAS',
    timestampStr,
    pageWidth
  );

  const isExited = record.status === 'exited';

  // Document Subtitle
  doc.setTextColor(...COLOR_BLACK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(
    isExited ? 'COMPROVANTE DE SAÍDA DE VEÍCULO' : 'COMPROVANTE DE VEÍCULO EM PÁTIO',
    marginX,
    36
  );

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...COLOR_DARK_GRAY);
  doc.text(
    `Vaga #${String(record.spotNumber).padStart(3, '0')}  |  Status: ${isExited ? 'Saída Concluída' : 'Em Pátio (Ativo)'}`,
    marginX,
    41.5
  );

  // Vehicle Info Table (Black & White)
  autoTable(doc, {
    startY: 46,
    head: [['Campo', 'Informação']],
    body: [
      ['Vaga', `VAGA #${String(record.spotNumber).padStart(3, '0')}`],
      ['Placa', record.plate],
      ['Modelo / Tipo', `${record.model}${record.vehicleType ? ` (${record.vehicleType})` : ''}`],
      ['Motorista', record.driverName || '-'],
      ['Empresa / Transportadora', record.companyName || 'Frota / Terceiro'],
      ['Data / Hora de Entrada', formatDateTime(record.entryTime)],
      ['Data / Hora de Saída', isExited ? formatDateTime(record.exitTime) : 'Em Pátio (Ativo)'],
      ['Tempo de Permanência', `${formatDuration(record.entryTime, record.exitTime)} (${pricing.billedDays} ${pricing.billedDays === 1 ? 'diária' : 'diárias'})`],
      ['Observações / Carga', record.notes || record.cargoDescription || '-']
    ],
    theme: 'grid',
    styles: {
      lineColor: COLOR_BORDER,
      lineWidth: 0.25,
      cellPadding: 3
    },
    headStyles: {
      fillColor: COLOR_INK,
      textColor: COLOR_WHITE,
      fontSize: 8.5,
      fontStyle: 'bold',
      lineColor: COLOR_BLACK,
      lineWidth: 0.25
    },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 60, fillColor: COLOR_ZEBRA, textColor: COLOR_INK },
      1: { cellWidth: 122, textColor: COLOR_BLACK }
    },
    bodyStyles: {
      fontSize: 9,
      textColor: COLOR_INK
    },
    margin: { left: marginX, right: marginX }
  });

  // Pricing Breakdown Table (Monochrome Corporate Style — no orange/green!)
  const afterInfoY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 126) + 10;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...COLOR_BLACK);
  doc.text('RESUMO FINANCEIRO E TABELA DE DIÁRIAS', marginX, afterInfoY);

  autoTable(doc, {
    startY: afterInfoY + 4,
    head: [['1 Dia (Diária)', '1 Semana (7 dias)', '1 Mês (30 dias)', 'Diárias Faturadas', 'Valor Total (R$)']],
    body: [[
      formatCurrency(pricing.dailyRate),
      formatCurrency(pricing.weeklyRate),
      formatCurrency(pricing.monthlyRate),
      `${pricing.billedDays} ${pricing.billedDays === 1 ? 'diária' : 'diárias'}`,
      formatCurrency(finalTotal)
    ]],
    theme: 'grid',
    styles: {
      lineColor: COLOR_INK,
      lineWidth: 0.25,
      cellPadding: 3.5
    },
    headStyles: {
      fillColor: COLOR_INK,
      textColor: COLOR_WHITE,
      fontSize: 8.2,
      fontStyle: 'bold',
      halign: 'center'
    },
    bodyStyles: {
      fontSize: 9.5,
      fontStyle: 'bold',
      halign: 'center',
      textColor: COLOR_INK
    },
    columnStyles: {
      4: { fillColor: COLOR_TOTAL_BG, textColor: COLOR_BLACK, fontSize: 11 }
    },
    margin: { left: marginX, right: marginX }
  });

  // Corporate Signatures
  const finalY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 180) + 26;
  doc.setDrawColor(...COLOR_BLACK);
  doc.setLineWidth(0.3);
  doc.line(18, finalY, 92, finalY);
  doc.line(118, finalY, 192, finalY);

  doc.setFontSize(8.2);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...COLOR_INK);
  doc.text('Operador de Pátio / Conferente', 55, finalY + 5, { align: 'center' });
  doc.text('Motorista / Responsável', 155, finalY + 5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...COLOR_MUTED);
  doc.text('Assinatura e Data', 55, finalY + 9, { align: 'center' });
  doc.text('Assinatura e Documento', 155, finalY + 9, { align: 'center' });

  // Footer
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setDrawColor(...COLOR_BORDER);
  doc.setLineWidth(0.2);
  doc.line(marginX, pageHeight - 14, pageWidth - marginX, pageHeight - 14);

  doc.setFontSize(7.5);
  doc.setTextColor(...COLOR_MUTED);
  doc.text(`${companyName.toUpperCase()} — Comprovante Individual de Pátio`, marginX, pageHeight - 9);
  doc.text(`Emitido em ${timestampStr}`, pageWidth - marginX, pageHeight - 9, { align: 'right' });

  const cleanPlate = (record.plate || 'SEM_PLACA').replace(/[^A-Z0-9]/gi, '') || 'SEM_PLACA';
  const fileName = `COMPROVANTE_${cleanPlate}_VAGA_${String(record.spotNumber).padStart(3, '0')}.pdf`;
  const blob = doc.output('blob');
  if (!skipDownload) {
    doc.save(fileName);
  }
  return { blob, fileName };
}

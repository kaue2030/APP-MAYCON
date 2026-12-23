import React, { useRef, useState } from 'react';
import { PdfAttachment, YardSpot, VehicleRecord } from '../types';
import {
  createPdfAttachmentFromFile,
  createPdfAttachmentFromBlob,
  downloadPdfAttachment,
  formatFileSize,
  isPdfFile
} from '../utils/pdfStorage';
import { formatDateTime, generateABMPdfReport } from '../utils/pdfGenerator';
import {
  Paperclip,
  Upload,
  FileText,
  Eye,
  Download,
  Trash2,
  Search,
  AlertCircle,
  PlusCircle,
  Truck
} from 'lucide-react';
import { PdfPreviewModal } from './PdfPreviewModal';
import { ConfirmModal } from './ConfirmModal';

interface PdfReportsViewProps {
  generalAttachments: PdfAttachment[];
  spots: YardSpot[];
  history: VehicleRecord[];
  onAddGeneralAttachments: (newItems: PdfAttachment[]) => void;
  onRemoveAttachment: (attachment: PdfAttachment) => void;
  onOpenExportModal: () => void;
  onOccupyFromReport: (attachment?: PdfAttachment) => void;
}

export const PdfReportsView: React.FC<PdfReportsViewProps> = ({
  generalAttachments,
  spots,
  history,
  onAddGeneralAttachments,
  onRemoveAttachment,
  onOpenExportModal,
  onOccupyFromReport
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [previewAttachment, setPreviewAttachment] = useState<PdfAttachment | null>(null);
  const [deletingAttachment, setDeletingAttachment] = useState<PdfAttachment | null>(null);

  // Combine general PDF reports + all PDFs attached to active/history vehicles, deduplicating by attachment id
  const attachmentMap = new Map<string, PdfAttachment & { linkedPlates: string[]; linkedCount: number }>();

  const registerAttachment = (att: PdfAttachment, fallbackSpot?: number, fallbackPlate?: string, fallbackVehicleId?: string) => {
    const existing = attachmentMap.get(att.id);
    const resolvedPlate = att.plate ?? fallbackPlate;
    if (!existing) {
      attachmentMap.set(att.id, {
        ...att,
        spotNumber: att.spotNumber ?? fallbackSpot,
        plate: resolvedPlate,
        vehicleId: att.vehicleId ?? fallbackVehicleId,
        linkedPlates: resolvedPlate ? [resolvedPlate] : [],
        linkedCount: resolvedPlate ? 1 : 0
      });
    } else if (resolvedPlate && !existing.linkedPlates.includes(resolvedPlate)) {
      existing.linkedPlates.push(resolvedPlate);
      existing.linkedCount = existing.linkedPlates.length;
    }
  };

  generalAttachments.forEach(att => registerAttachment(att));
  spots
    .filter(s => s.status === 'occupied' && s.currentVehicle?.attachments?.length)
    .forEach(s => {
      (s.currentVehicle?.attachments || []).forEach(att => {
        registerAttachment(att, s.spotNumber, s.currentVehicle?.plate, s.currentVehicle?.id);
      });
    });
  history
    .filter(h => h.attachments?.length)
    .forEach(h => {
      (h.attachments || []).forEach(att => {
        registerAttachment(att, h.spotNumber, h.plate, h.id);
      });
    });

  const allAttachments = Array.from(attachmentMap.values()).sort(
    (a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime()
  );

  const filtered = allAttachments.filter(att => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      att.name.toLowerCase().includes(term) ||
      (att.plate || '').toLowerCase().includes(term) ||
      att.linkedPlates.some(p => p.toLowerCase().includes(term)) ||
      (att.spotNumber ? `vaga ${att.spotNumber}`.includes(term) : false)
    );
  });

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorMsg('');
    setIsUploading(true);
    try {
      const added: PdfAttachment[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (!isPdfFile(file)) {
          setErrorMsg(`"${file.name}" não é um arquivo PDF válido.`);
          continue;
        }
        const item = await createPdfAttachmentFromFile(file, { category: 'yard_report' });
        added.push(item);
      }
      if (added.length > 0) {
        onAddGeneralAttachments(added);
      }
    } catch {
      setErrorMsg('Erro ao anexar arquivo PDF. Tente novamente.');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleGenerateAndAttach = async (scope: 'current_yard' | 'history' | 'all') => {
    setErrorMsg('');
    setIsUploading(true);
    try {
      const { blob, fileName } = generateABMPdfReport(
        spots,
        history,
        {
          companyName: 'A.B.M TRANSPORTADORA',
          reportTitle:
            scope === 'current_yard'
              ? 'RELATÓRIO DE VEÍCULOS NO PÁTIO'
              : scope === 'history'
              ? 'RELATÓRIO DE HISTÓRICO DE SAÍDAS'
              : 'RELATÓRIO GERAL COMPLETO DE PÁTIO',
          reportScope: scope,
          includeSignature: true,
          includeFinancials: true
        },
        true
      );
      const item = await createPdfAttachmentFromBlob(blob, fileName, { category: 'yard_report' });
      onAddGeneralAttachments([item]);
    } catch {
      setErrorMsg('Não foi possível gerar e anexar o relatório em PDF.');
    } finally {
      setIsUploading(false);
    }
  };

  const getCategoryBadge = (att: PdfAttachment & { linkedPlates?: string[]; linkedCount?: number }) => {
    if (att.linkedCount && att.linkedCount > 1) {
      return (
        <span
          className="text-[11px] font-medium text-slate-600"
          title={att.linkedPlates?.join(', ')}
        >
          Vinculado a {att.linkedCount} veículos
        </span>
      );
    }
    if (att.plate) {
      return (
        <span className="text-[11px] font-mono font-semibold text-slate-800">
          {att.plate}{att.spotNumber ? ` · #${String(att.spotNumber).padStart(3, '0')}` : ''}
        </span>
      );
    }
    return (
      <span className="text-[11px] font-medium text-[#0f7a47]">
        Relatório geral do pátio
      </span>
    );
  };

  return (
    <div className="bg-white rounded-2xl border border-[#e6e8ec] overflow-hidden">
      {(previewAttachment || deletingAttachment) && (
        <div className="p-4 sm:p-5 border-b border-[#e6e8ec] bg-[#fafbfc] space-y-3">
          <ConfirmModal
            isOpen={!!deletingAttachment}
            title="Excluir Relatório PDF Anexado"
            message={`Deseja remover o arquivo "${deletingAttachment?.name}" dos anexos?`}
            confirmLabel="Sim, Excluir PDF"
            cancelLabel="Cancelar"
            variant="danger"
            onConfirm={() => {
              if (deletingAttachment) {
                onRemoveAttachment(deletingAttachment);
                setDeletingAttachment(null);
              }
            }}
            onClose={() => setDeletingAttachment(null)}
          />
          <PdfPreviewModal
            attachment={previewAttachment}
            onClose={() => setPreviewAttachment(null)}
          />
        </div>
      )}

      {/* Header */}
      <div className="p-4 sm:p-5 border-b border-[#e6e8ec] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Relatórios e Documentos PDF Anexados
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Anexe PDFs externos ou gere e arquive relatórios diretamente no dispositivo
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            multiple
            onChange={e => handleFiles(e.target.files)}
            className="hidden"
          />
          <button
            type="button"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
            className="px-3.5 py-2 bg-[#0f7a47] hover:bg-[#0c653a] text-white font-semibold text-xs rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{isUploading ? 'Anexando...' : 'Anexar PDF'}</span>
          </button>

          <button
            type="button"
            disabled={isUploading}
            onClick={() => handleGenerateAndAttach('all')}
            className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-[#e6e8ec] text-slate-800 font-semibold text-xs rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5 text-[#0f7a47]" />
            <span>Arquivar PDF Atual</span>
          </button>

          <button
            type="button"
            onClick={() => onOccupyFromReport()}
            className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-[#e6e8ec] text-slate-800 font-semibold text-xs rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Truck className="w-3.5 h-3.5 text-slate-600" />
            <span>Ocupar por Relatório</span>
          </button>

          <button
            type="button"
            onClick={onOpenExportModal}
            className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-[#e6e8ec] text-slate-700 font-semibold text-xs rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-600" />
            <span>Exportar</span>
          </button>
        </div>
      </div>

      {/* Dropzone + Search */}
      <div className="p-4 sm:p-5 space-y-4 border-b border-[#e6e8ec] bg-[#fafbfc]">
        <div
          onDragOver={e => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={e => {
            e.preventDefault();
            setIsDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`border border-dashed rounded-xl p-5 text-center transition-colors cursor-pointer ${
            isDragging
              ? 'border-[#0f7a47] bg-[#eaf6f0]'
              : 'border-slate-300 bg-white hover:border-[#0f7a47]'
          }`}
        >
          <Upload className="w-6 h-6 mx-auto text-[#0f7a47] mb-1.5" />
          <p className="text-xs font-semibold text-slate-800">
            Arraste arquivos .PDF aqui ou clique para selecionar
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Faturamento, vistorias, manifestos ou conferência de pátio
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar PDF por nome, placa ou vaga..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-white border border-[#e6e8ec] rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-[#0f7a47]/20 focus:border-[#0f7a47]"
            />
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            {filtered.length} {filtered.length === 1 ? 'arquivo' : 'arquivos'}
          </span>
        </div>
      </div>

      {/* Table */}
      {filtered.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-[#f7f8fa] text-slate-500 font-semibold border-b border-[#e6e8ec]">
              <tr>
                <th className="py-2.5 px-4">Arquivo PDF</th>
                <th className="py-2.5 px-3">Vínculo</th>
                <th className="py-2.5 px-3">Anexado em</th>
                <th className="py-2.5 px-3 text-right">Tamanho</th>
                <th className="py-2.5 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f1f4]">
              {filtered.map(att => (
                <tr key={att.id} className="h-12 hover:bg-[#f7f8fa] transition-colors">
                  <td className="px-4">
                    <div className="flex items-center gap-2.5">
                      <FileText className="w-4 h-4 text-rose-500 shrink-0" />
                      <span className="font-semibold text-slate-900 truncate max-w-[260px]">{att.name}</span>
                    </div>
                  </td>
                  <td className="px-3">{getCategoryBadge(att)}</td>
                  <td className="px-3 text-slate-500 tabular-nums whitespace-nowrap">{formatDateTime(att.uploadedAt)}</td>
                  <td className="px-3 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">{formatFileSize(att.size)}</td>
                  <td className="px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onOccupyFromReport(att)}
                        title="Ler este PDF e ocupar as vagas automaticamente"
                        className="px-2.5 py-1 rounded-md border border-[#e6e8ec] bg-white hover:bg-[#eaf6f0] hover:text-[#0f7a47] text-slate-700 font-semibold transition-colors cursor-pointer inline-flex items-center gap-1"
                      >
                        <Truck className="w-3 h-3" />
                        <span>Ocupar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewAttachment(att)}
                        className="px-2.5 py-1 rounded-md border border-[#e6e8ec] bg-white hover:bg-slate-50 text-slate-700 font-semibold transition-colors cursor-pointer inline-flex items-center gap-1"
                      >
                        <Eye className="w-3 h-3" />
                        <span>Ver</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadPdfAttachment(att)}
                        className="p-1.5 rounded-md border border-[#e6e8ec] bg-white hover:bg-[#eaf6f0] text-slate-600 hover:text-[#0f7a47] transition-colors cursor-pointer"
                        title="Baixar PDF"
                      >
                        <Download className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingAttachment(att)}
                        title="Excluir relatório anexado"
                        className="p-1.5 rounded-md border border-[#e6e8ec] bg-white hover:bg-rose-50 hover:border-rose-200 text-slate-500 hover:text-rose-600 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-12 text-center text-slate-500">
          <FileText className="w-8 h-8 mx-auto text-slate-300 mb-2" />
          <p className="text-sm font-semibold text-slate-700">Nenhum relatório em PDF anexado</p>
          <p className="text-xs text-slate-400 mt-1">
            Anexe um arquivo PDF ou arquive o relatório atual para mantê-lo disponível aqui.
          </p>
        </div>
      )}

    </div>
  );
};

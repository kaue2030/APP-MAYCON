import React, { useRef, useState } from 'react';
import { PdfAttachment } from '../types';
import {
  createPdfAttachmentFromFile,
  downloadPdfAttachment,
  formatFileSize,
  isPdfFile
} from '../utils/pdfStorage';
import { Paperclip, FileText, Download, Eye, Trash2, Upload, AlertCircle } from 'lucide-react';
import { PdfPreviewModal } from './PdfPreviewModal';

interface PdfAttachmentFieldProps {
  attachments: PdfAttachment[];
  onChange: (updated: PdfAttachment[]) => void;
  label?: string;
  helperText?: string;
  category?: PdfAttachment['category'];
  spotNumber?: number;
  plate?: string;
  vehicleId?: string;
  compact?: boolean;
}

export const PdfAttachmentField: React.FC<PdfAttachmentFieldProps> = ({
  attachments,
  onChange,
  label = 'Anexar Relatório em PDF (Opcional)',
  helperText = 'Anexe relatórios de vistoria, manifestos, notas ou comprovantes em formato .PDF',
  category = 'general' as NonNullable<PdfAttachment['category']>,
  spotNumber,
  plate,
  vehicleId,
  compact = false
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [previewAttachment, setPreviewAttachment] = useState<PdfAttachment | null>(null);

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorMsg('');
    setIsUploading(true);

    try {
      const newlyAdded: PdfAttachment[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (!isPdfFile(file)) {
          setErrorMsg(`"${file.name}" não é um arquivo PDF válido. Selecione apenas arquivos .pdf.`);
          continue;
        }
        const meta = await createPdfAttachmentFromFile(file, {
          category,
          spotNumber,
          plate,
          vehicleId
        });
        newlyAdded.push(meta);
      }

      if (newlyAdded.length > 0) {
        onChange([...attachments, ...newlyAdded]);
      }
    } catch {
      setErrorMsg('Não foi possível anexar o arquivo PDF. Tente novamente.');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleRemove = (id: string) => {
    onChange(attachments.filter(a => a.id !== id));
  };

  return (
    <div className={`bg-slate-50 border border-slate-200 rounded-xl ${compact ? 'p-3' : 'p-3.5'} space-y-2.5`}>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <label className="text-xs font-black uppercase text-slate-800 flex items-center gap-1.5">
            <Paperclip className="w-3.5 h-3.5 text-amber-600" />
            <span>{label}</span>
          </label>
          {!compact && (
            <p className="text-[11px] text-slate-500 mt-0.5">{helperText}</p>
          )}
        </div>

        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            multiple
            onChange={e => handleFilesSelected(e.target.files)}
            className="hidden"
          />
          <button
            type="button"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-white font-bold text-xs rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{isUploading ? 'Anexando...' : 'Anexar PDF'}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-2 bg-rose-50 border border-rose-200 rounded-lg text-[11px] font-semibold text-rose-700 flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {attachments.length > 0 ? (
        <div className="space-y-1.5">
          {attachments.map(att => (
            <div
              key={att.id}
              className="bg-white border border-slate-200 rounded-lg px-2.5 py-2 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-md bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center shrink-0">
                  <FileText className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">{att.name}</p>
                  <p className="text-[10px] text-slate-500">{formatFileSize(att.size)}</p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setPreviewAttachment(att)}
                  title="Visualizar PDF"
                  className="p-1.5 bg-slate-100 hover:bg-amber-100 text-slate-700 hover:text-amber-900 rounded-md transition-colors cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => downloadPdfAttachment(att)}
                  title="Baixar PDF"
                  className="p-1.5 bg-slate-100 hover:bg-emerald-100 text-slate-700 hover:text-emerald-800 rounded-md transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleRemove(att.id)}
                  title="Remover anexo PDF"
                  className="p-1.5 bg-slate-100 hover:bg-rose-100 text-slate-700 hover:text-rose-700 rounded-md transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-[11px] text-slate-400 italic">
          Nenhum relatório PDF anexado ainda.
        </p>
      )}

      <PdfPreviewModal
        attachment={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
      />
    </div>
  );
};

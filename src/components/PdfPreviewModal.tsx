import React, { useEffect, useState } from 'react';
import { PdfAttachment } from '../types';
import { getPdfBlob, downloadPdfAttachment, formatFileSize } from '../utils/pdfStorage';
import { formatDateTime } from '../utils/pdfGenerator';
import { X, Download, FileText, AlertCircle } from 'lucide-react';

interface PdfPreviewModalProps {
  attachment: PdfAttachment | null;
  onClose: () => void;
}

export const PdfPreviewModal: React.FC<PdfPreviewModalProps> = ({
  attachment,
  onClose
}) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let activeUrl: string | null = null;
    let isMounted = true;

    async function load() {
      if (!attachment) {
        setBlobUrl(null);
        setNotFound(false);
        return;
      }
      setLoading(true);
      setNotFound(false);
      const blob = await getPdfBlob(attachment.id);
      if (!isMounted) return;
      if (blob) {
        activeUrl = URL.createObjectURL(blob);
        setBlobUrl(activeUrl);
      } else {
        setBlobUrl(null);
        setNotFound(true);
      }
      setLoading(false);
    }

    load();

    return () => {
      isMounted = false;
      if (activeUrl) {
        URL.revokeObjectURL(activeUrl);
      }
    };
  }, [attachment]);

  if (!attachment) return null;

  return (
    <div className="bg-white rounded-2xl border border-[#e6e8ec] w-full overflow-hidden flex flex-col">
      {/* Header */}
      <div className="px-4 sm:px-5 py-3.5 bg-white flex items-center justify-between gap-3 border-b border-[#e6e8ec]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#eaf6f0] border border-[#cde8d9] text-[#0f7a47] flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold truncate text-slate-900">{attachment.name}</h3>
            <p className="text-[11px] text-slate-500">
              {formatFileSize(attachment.size)} • Anexado em {formatDateTime(attachment.uploadedAt)}
              {attachment.plate ? ` • Placa ${attachment.plate}` : ''}
              {attachment.spotNumber ? ` • Vaga #${String(attachment.spotNumber).padStart(3, '0')}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => downloadPdfAttachment(attachment)}
            className="px-3.5 py-1.5 bg-[#0f7a47] hover:bg-[#0c653a] text-white font-semibold text-xs rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Baixar PDF</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg border border-[#e6e8ec] bg-white hover:bg-[#f4f5f7] text-slate-600 hover:text-slate-900 text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1"
          >
            <X className="w-3.5 h-3.5" />
            <span>Fechar</span>
          </button>
        </div>
      </div>

      {/* Viewer Body */}
      <div className="bg-slate-100 min-h-[420px] flex items-center justify-center">
        {loading && (
          <p className="text-sm font-semibold text-slate-600">Carregando documento PDF...</p>
        )}
        {!loading && notFound && (
          <div className="p-8 text-center max-w-md space-y-2">
            <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
            <p className="text-sm font-bold text-slate-800">Arquivo PDF não encontrado no dispositivo</p>
            <p className="text-xs text-slate-500">
              O arquivo pode ter sido removido do armazenamento local do navegador.
            </p>
          </div>
        )}
        {!loading && blobUrl && (
          <iframe
            src={blobUrl}
            title={attachment.name}
            className="w-full h-[65vh] border-0 bg-white"
          />
        )}
      </div>
    </div>
  );
};

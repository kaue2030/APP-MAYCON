import React from 'react';
import { Truck, FileText, CheckCircle2, RotateCcw, Plus, Layers, Download, Trash2, Paperclip, ShieldCheck } from 'lucide-react';

interface NavbarHeaderProps {
  onOpenEntryModal: () => void;
  onOpenBatchEntryModal: () => void;
  onOpenPDFModal: () => void;
  onOpenBackupModal: () => void;
  onOpenClearHistoryModal: () => void;
  onResetData: () => void;
  lastSavedTime: string;
  hasRecentBackup?: boolean;
  activeTab: 'yard' | 'history' | 'pdfs';
  setActiveTab: (tab: 'yard' | 'history' | 'pdfs') => void;
  occupiedCount: number;
  totalHistoryCount: number;
  totalPdfAttachmentsCount?: number;
}

export const NavbarHeader: React.FC<NavbarHeaderProps> = ({
  onOpenEntryModal,
  onOpenBatchEntryModal,
  onOpenPDFModal,
  onOpenBackupModal,
  onOpenClearHistoryModal,
  onResetData,
  lastSavedTime,
  hasRecentBackup = true,
  activeTab,
  setActiveTab,
  occupiedCount,
  totalHistoryCount,
  totalPdfAttachmentsCount = 0
}) => {
  return (
    <header className="bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-30 shadow-md">
      {/* Top Company Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          
          {/* Logo & System Title */}
          <div className="flex items-center space-x-3.5">
            <img
              src="/abm-logo.jpg"
              alt="A.B.M Transportadora"
              className="h-12 sm:h-14 w-auto max-w-[180px] sm:max-w-[220px] object-contain rounded-xl shadow-lg border border-slate-700/80 bg-slate-950 p-1"
            />
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="text-xl font-extrabold tracking-tight text-white flex items-center gap-2">
                  Controle de Pátio
                </h1>
              </div>
              <p className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5">
                <span>Gestão de Entrada, Saída e Vagas de Veículos</span>
                <span className="text-slate-600">•</span>
                <span className="text-emerald-400 font-medium inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Auto-salvo às {lastSavedTime}
                </span>
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center flex-wrap gap-2.5">
            <button
              onClick={onOpenEntryModal}
              id="btn-nova-entrada"
              className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold rounded-lg shadow-md transition-all duration-150 active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Dar Entrada</span>
            </button>

            <button
              onClick={onOpenBatchEntryModal}
              id="btn-entrada-em-lote"
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-amber-300 hover:text-amber-200 text-sm font-semibold rounded-lg border border-amber-500/30 shadow-md transition-all duration-150 active:scale-95 cursor-pointer"
            >
              <Layers className="w-4 h-4 stroke-[2.5]" />
              <span>Entrada em Lote</span>
            </button>

            <button
              onClick={onOpenPDFModal}
              id="btn-relatorio-pdf"
              className="inline-flex items-center gap-2 px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white text-sm font-semibold rounded-lg shadow-md transition-all duration-150 active:scale-95 cursor-pointer"
            >
              <Download className="w-4 h-4 stroke-[2.5]" />
              <span>Baixar Relatório PDF</span>
            </button>

            <button
              onClick={onOpenBackupModal}
              id="btn-backup"
              title="Cópia de segurança, restauração e pontos locais"
              className="relative inline-flex items-center gap-2 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-emerald-300 hover:text-emerald-200 text-sm font-semibold rounded-lg border border-emerald-500/35 shadow-md transition-all duration-150 active:scale-95 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 stroke-[2.2]" />
              <span>Backup</span>
              {!hasRecentBackup && (
                <span
                  className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 border-2 border-slate-900"
                  title="Recomendado baixar uma cópia de segurança recente"
                />
              )}
            </button>

            <button
              onClick={onOpenClearHistoryModal}
              id="btn-limpar-historico-entrada"
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-rose-950/60 hover:bg-rose-900 text-rose-200 hover:text-white text-sm font-semibold rounded-lg border border-rose-600/50 shadow-md transition-all duration-150 active:scale-95 cursor-pointer"
              title="Limpar Histórico de Entrada"
            >
              <Trash2 className="w-4 h-4 text-rose-300 stroke-[2.2]" />
              <span>Limpar Histórico de Entrada</span>
            </button>

            <button
              onClick={onResetData}
              title="Restaurar dados de exemplo"
              className="p-2 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

        </div>

        {/* View Tabs */}
        <div className="flex items-center space-x-1 mt-4 pt-3 border-t border-slate-800 text-sm">
          <button
            onClick={() => setActiveTab('yard')}
            className={`px-4 py-2 rounded-lg font-medium transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === 'yard'
                ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Truck className="w-4 h-4" />
            <span>Pátio</span>
            <span className={`text-xs px-2 py-0.5 rounded-full ${
              activeTab === 'yard' ? 'bg-slate-950/20 text-slate-950 font-bold' : 'bg-slate-800 text-slate-300'
            }`}>
              {occupiedCount} Ocupadas
            </span>
          </button>

          <button
            onClick={() => setActiveTab('history')}
            className={`px-4 py-2 rounded-lg font-medium transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === 'history'
                ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Histórico de Movimentações</span>
            <span className={`text-xs px-2 py-0.5 rounded-full ${
              activeTab === 'history' ? 'bg-slate-950/20 text-slate-950 font-bold' : 'bg-slate-800 text-slate-300'
            }`}>
              {totalHistoryCount}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('pdfs')}
            className={`px-4 py-2 rounded-lg font-medium transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === 'pdfs'
                ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Paperclip className="w-4 h-4" />
            <span>Relatórios PDF Anexados</span>
            <span className={`text-xs px-2 py-0.5 rounded-full ${
              activeTab === 'pdfs' ? 'bg-slate-950/20 text-slate-950 font-bold' : 'bg-slate-800 text-slate-300'
            }`}>
              {totalPdfAttachmentsCount}
            </span>
          </button>
        </div>

      </div>
    </header>
  );
};

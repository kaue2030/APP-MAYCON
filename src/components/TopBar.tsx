import React from 'react';
import { ChevronRight, ShieldCheck, Download, Settings } from 'lucide-react';

interface TopBarProps {
  activeTab: 'yard' | 'history' | 'pdfs';
  selectedPlate?: string;
  selectedSpotNumber?: number;
  totalSpots?: number;
  isFullYardView?: boolean;
  lastSavedTime: string;
  hasRecentBackup?: boolean;
  onOpenFullYard: () => void;
  onOpenSettingsModal: () => void;
  onOpenBackupModal: () => void;
  onOpenPDFModal: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  selectedPlate,
  selectedSpotNumber,
  totalSpots = 1000,
  isFullYardView = false,
  lastSavedTime,
  hasRecentBackup = true,
  onOpenFullYard,
  onOpenSettingsModal,
  onOpenBackupModal,
  onOpenPDFModal
}) => {
  const sectionLabel =
    activeTab === 'yard'
      ? isFullYardView
        ? `Todo o Pátio (${totalSpots.toLocaleString('pt-BR')} vagas)`
        : selectedPlate && selectedSpotNumber
        ? `Vaga #${String(selectedSpotNumber).padStart(3, '0')} · ${selectedPlate}`
        : 'Visão do Pátio'
      : activeTab === 'history'
      ? 'Histórico de Movimentações'
      : 'Relatórios PDF Anexados';

  return (
    <header className="h-14 bg-white border-b border-[#e6e8ec] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
      {/* Left: Clean Breadcrumb */}
      <div className="flex items-center gap-2 min-w-0 text-sm">
        <span className="font-semibold text-slate-500 whitespace-nowrap shrink-0 hidden sm:inline">
          A.B.M Transportadora
        </span>
        <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0 hidden sm:inline" />
        <button
          type="button"
          onClick={onOpenFullYard}
          title={`Ver todo o pátio (${totalSpots.toLocaleString('pt-BR')} vagas)`}
          className="text-slate-600 hover:text-[#0f7a47] hover:bg-[#eaf6f0]/70 px-1.5 py-0.5 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer font-medium"
        >
          Controle de Pátio
        </button>
        <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
        <span className="font-semibold text-[#0f7a47] bg-[#eaf6f0] px-2.5 py-0.5 rounded-md truncate text-xs sm:text-sm">
          {sectionLabel}
        </span>
      </div>

      {/* Right: Quiet save label + Settings + Backup + PDF */}
      <div className="flex items-center gap-2 shrink-0">
        <span className="hidden xl:inline text-xs text-slate-400 tabular-nums whitespace-nowrap mr-1">
          Salvo às {lastSavedTime}
        </span>

        <button
          type="button"
          id="btn-configuracoes"
          onClick={onOpenSettingsModal}
          title="Configurar quantidade de vagas do pátio"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#e6e8ec] bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5 text-slate-600" />
          <span className="hidden md:inline">Configurações</span>
        </button>

        <button
          type="button"
          id="btn-backup"
          onClick={onOpenBackupModal}
          className="relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#e6e8ec] bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-[#0f7a47]" />
          <span className="hidden sm:inline">Backup</span>
          {!hasRecentBackup && (
            <span
              className="w-1.5 h-1.5 rounded-full bg-amber-500"
              title="Baixe uma cópia de segurança recente"
            />
          )}
        </button>

        <button
          type="button"
          id="btn-relatorio-pdf"
          onClick={onOpenPDFModal}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#e6e8ec] bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-slate-600" />
          <span className="hidden sm:inline">Relatório PDF</span>
        </button>
      </div>
    </header>
  );
};

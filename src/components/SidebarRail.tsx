import React from 'react';
import {
  Truck,
  FileText,
  Paperclip,
  Layers,
  FileUp,
  Download,
  ShieldCheck,
  Trash2,
  RotateCcw,
  Plus,
  Settings
} from 'lucide-react';

interface SidebarRailProps {
  activeTab: 'yard' | 'history' | 'pdfs';
  setActiveTab: (tab: 'yard' | 'history' | 'pdfs') => void;
  onOpenEntryModal: () => void;
  onOpenBatchEntryModal: () => void;
  onOpenImportReport: () => void;
  onOpenPDFModal: () => void;
  onOpenBackupModal: () => void;
  onOpenSettingsModal: () => void;
  onOpenClearHistoryModal: () => void;
  onResetData: () => void;
  hasRecentBackup?: boolean;
  totalPdfAttachmentsCount?: number;
}

export const SidebarRail: React.FC<SidebarRailProps> = ({
  activeTab,
  setActiveTab,
  onOpenEntryModal,
  onOpenBatchEntryModal,
  onOpenImportReport,
  onOpenPDFModal,
  onOpenBackupModal,
  onOpenSettingsModal,
  onOpenClearHistoryModal,
  onResetData,
  hasRecentBackup = true,
  totalPdfAttachmentsCount = 0
}) => {
  const navBtn = (
    active: boolean,
    label: string,
    onClick: () => void,
    icon: React.ReactNode,
    badge?: number
  ) => (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-150 cursor-pointer shrink-0 ${
        active
          ? 'bg-[#eaf6f0] text-[#0f7a47]'
          : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
      }`}
    >
      {icon}
      {badge !== undefined && badge > 0 && (
        <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#0f7a47] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </button>
  );

  return (
    <aside className="bg-white border-b lg:border-b-0 lg:border-r border-[#e6e8ec] lg:w-[68px] lg:min-h-screen lg:sticky lg:top-0 z-30 flex lg:flex-col items-center justify-between px-3 py-2.5 lg:py-4 gap-3 shrink-0">
      {/* Top: Brand mark + Primary nav icons */}
      <div className="flex lg:flex-col items-center gap-2 lg:gap-4 w-full lg:w-auto overflow-x-auto lg:overflow-visible">
        <button
          type="button"
          onClick={() => setActiveTab('yard')}
          title="A.B.M Transportes e Logística - Controle de Pátio"
          className="w-[54px] h-9 rounded-lg bg-black hover:bg-neutral-900 border border-slate-900/10 flex items-center justify-center p-1 transition-colors cursor-pointer shrink-0 overflow-hidden"
        >
          <img
            src="/assets/aistudio/Logotipo_ABM_Transportes_y_Log_stica_ddce9e00.png"
            alt="ABM Transportes e Logística"
            className="w-full h-full object-contain"
            referrerPolicy="no-referrer"
            onError={e => {
              e.currentTarget.style.display = 'none';
            }}
          />
        </button>

        <div className="hidden lg:block w-6 h-px bg-[#e6e8ec]" />

        <nav className="flex lg:flex-col items-center gap-1.5" aria-label="Navegação principal">
          {navBtn(
            activeTab === 'yard',
            'Pátio e Vagas',
            () => setActiveTab('yard'),
            <Truck className="w-[18px] h-[18px] stroke-[2]" />
          )}
          {navBtn(
            activeTab === 'history',
            'Histórico de Movimentações',
            () => setActiveTab('history'),
            <FileText className="w-[18px] h-[18px] stroke-[2]" />
          )}
          {navBtn(
            activeTab === 'pdfs',
            'Relatórios PDF Anexados',
            () => setActiveTab('pdfs'),
            <Paperclip className="w-[18px] h-[18px] stroke-[2]" />,
            totalPdfAttachmentsCount
          )}

          <div className="hidden lg:block w-6 h-px bg-[#e6e8ec] my-1.5" />

          {navBtn(
            false,
            'Dar Entrada Rápida',
            onOpenEntryModal,
            <Plus className="w-[18px] h-[18px] stroke-[2.2]" />
          )}
          {navBtn(
            false,
            'Entrada em Lote',
            onOpenBatchEntryModal,
            <Layers className="w-[18px] h-[18px] stroke-[2]" />
          )}
          {navBtn(
            false,
            'Ocupar Vagas por Relatório',
            onOpenImportReport,
            <FileUp className="w-[18px] h-[18px] stroke-[2]" />
          )}
          {navBtn(
            false,
            'Gerar Relatório PDF',
            onOpenPDFModal,
            <Download className="w-[18px] h-[18px] stroke-[2]" />
          )}
        </nav>
      </div>

      {/* Bottom: Settings, Backup, Clear, Reset */}
      <div className="flex lg:flex-col items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onOpenSettingsModal}
          id="rail-btn-settings"
          title="Configurações do Pátio"
          aria-label="Configurações do Pátio"
          className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-600 hover:text-[#0f7a47] hover:bg-[#eaf6f0] transition-colors cursor-pointer"
        >
          <Settings className="w-[18px] h-[18px] stroke-[2]" />
        </button>

        <button
          type="button"
          onClick={onOpenBackupModal}
          id="rail-btn-backup"
          title="Cópia de Segurança (Backup)"
          aria-label="Cópia de Segurança"
          className="relative w-10 h-10 rounded-xl flex items-center justify-center text-slate-600 hover:text-[#0f7a47] hover:bg-[#eaf6f0] transition-colors cursor-pointer"
        >
          <ShieldCheck className="w-[18px] h-[18px] stroke-[2]" />
          {!hasRecentBackup && (
            <span
              className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-500 border border-white"
              title="Recomendado baixar backup recente"
            />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenClearHistoryModal}
          title="Limpar Histórico ou Pátio"
          aria-label="Limpar Histórico"
          className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
        >
          <Trash2 className="w-[18px] h-[18px] stroke-[2]" />
        </button>

        <button
          type="button"
          onClick={onResetData}
          title="Restaurar dados de exemplo"
          aria-label="Restaurar exemplos"
          className="hidden sm:flex w-10 h-10 rounded-xl items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-[17px] h-[17px] stroke-[2]" />
        </button>
      </div>
    </aside>
  );
};

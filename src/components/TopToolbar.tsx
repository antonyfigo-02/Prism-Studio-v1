import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Cloud, Download, PanelRight, Sparkles } from 'lucide-react';
import type { WorkspaceId } from '../types/studio';

interface TopToolbarProps {
  workspace: WorkspaceId;
  fileName: string;
  metaText: string;
  contextTools?: ReactNode;
  onOpenAi: () => void;
  onOpenCloud: () => void;
  onExport?: () => void;
  exportLabel?: string;
  exportBusy?: boolean;
  showInspectorToggle?: boolean;
  inspectorOpen?: boolean;
  onToggleInspector?: () => void;
}

const WORKSPACE_NAMES: Record<WorkspaceId, string> = {
  hub: 'OmniStudio OS',
  pdf: 'PDF Studio',
  docs: 'Doc & Slide Forge',
  audio: 'Audio Deck',
  video: 'Video Lab',
  converter: 'Format Converter',
  transmuter: 'Universal Transmuter',
  nodeflow: 'NodeFlow Cinema',
  spatial: 'SpatialDesk OS',
  synth: 'ChronoSynth',
};

export function TopToolbar({
  workspace,
  fileName,
  metaText,
  contextTools,
  onOpenAi,
  onOpenCloud,
  onExport,
  exportLabel = 'Export',
  exportBusy = false,
  showInspectorToggle = false,
  inspectorOpen = true,
  onToggleInspector,
}: TopToolbarProps) {
  return (
    <header className="h-[58px] shrink-0 px-3 sm:px-5 flex items-center justify-between gap-4 border-b border-white/[0.07] bg-[#0B0B11]/95 z-20">
      {/* Left Zone: Workspace + Active File */}
      <div className="flex items-center gap-3 min-w-0">
        <span className="text-[14px] font-semibold tracking-tight text-[#F4F4F6] whitespace-nowrap shrink-0">
          {WORKSPACE_NAMES[workspace]}
        </span>
        {workspace !== 'hub' && (
          <div className="hidden lg:flex items-center gap-2 text-xs text-[#8C8C9A] min-w-0">
            <span aria-hidden="true">/</span>
            <span className="text-[#C8C8D4] truncate max-w-[180px]">{fileName}</span>
            {metaText && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums whitespace-nowrap">{metaText}</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Center Zone: Morphing Context Tools */}
      <div className="hidden sm:flex items-center justify-center flex-1 min-w-0 overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.div
            key={workspace}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="flex items-center gap-1.5"
          >
            {contextTools}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Right Zone: Cloud Projects + AI Command + Export */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenCloud}
          aria-label="Open Cloud Projects"
          title="Save & reopen projects (Firestore / Google Drive)"
          className="h-8 px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] text-[#D4D4E0] hover:text-white text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        >
          <Cloud className="w-3.5 h-3.5 text-cyan-300" />
          <span className="hidden sm:inline">Projects</span>
        </button>

        <button
          type="button"
          onClick={onOpenAi}
          className="h-8 px-3 rounded-full bg-indigo-500/[0.12] hover:bg-indigo-500/[0.2] border border-indigo-400/30 text-indigo-200 hover:text-white text-xs font-medium flex items-center gap-2 transition-colors shadow-[0_0_20px_rgba(99,102,241,0.16)] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
        >
          <Sparkles className="w-3.5 h-3.5 text-indigo-300" />
          <span>AI Command</span>
          <kbd className="hidden md:inline-block font-mono text-[10px] text-indigo-300/80 pl-0.5">
            ⌘K
          </kbd>
        </button>

        {showInspectorToggle && onToggleInspector && (
          <button
            type="button"
            onClick={onToggleInspector}
            aria-label={inspectorOpen ? 'Collapse inspector panel' : 'Expand inspector panel'}
            aria-expanded={inspectorOpen}
            className={`hidden md:flex h-8 w-8 rounded-lg items-center justify-center border transition-colors shrink-0 ${
              inspectorOpen
                ? 'bg-white/[0.08] border-white/[0.12] text-[#F4F4F6]'
                : 'bg-transparent border-white/[0.08] text-[#8C8C9A] hover:text-[#F4F4F6] hover:bg-white/[0.05]'
            }`}
          >
            <PanelRight className="w-4 h-4" />
          </button>
        )}

        {onExport && (
          <button
            type="button"
            onClick={onExport}
            disabled={exportBusy}
            className="h-8 px-3.5 rounded-lg bg-[#6366F1] hover:bg-[#5558E6] disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exportBusy ? 'Exporting…' : exportLabel}</span>
          </button>
        )}
      </div>
    </header>
  );
}

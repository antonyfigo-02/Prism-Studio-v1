import { motion } from 'framer-motion';
import {
  AudioWaveform,
  FileText,
  Film,
  Layers,
  LayoutGrid,
  Orbit,
  PanelRight,
  Radio,
  Repeat,
  Shuffle,
  Sparkles,
  Workflow,
} from 'lucide-react';
import type { WorkspaceId } from '../types/studio';

interface IconDockProps {
  activeWorkspace: WorkspaceId;
  onSelect: (id: WorkspaceId) => void;
  inspectorOpen: boolean;
  onToggleInspector: () => void;
  onOpenAi: () => void;
}

const NAV_ITEMS: Array<{
  id: WorkspaceId;
  label: string;
  shortLabel: string;
  icon: typeof LayoutGrid;
}> = [
  { id: 'hub', label: 'Universal Drop Hub', shortLabel: 'Hub', icon: LayoutGrid },
  { id: 'pdf', label: 'PDF Studio', shortLabel: 'PDF', icon: FileText },
  { id: 'docs', label: 'Doc & Slide Forge', shortLabel: 'Docs', icon: Layers },
  { id: 'audio', label: 'Audio Deck', shortLabel: 'Audio', icon: AudioWaveform },
  { id: 'video', label: 'Video Lab', shortLabel: 'Video', icon: Film },
  { id: 'converter', label: 'Format Converter', shortLabel: 'Image', icon: Repeat },
  { id: 'transmuter', label: 'Universal Transmuter', shortLabel: 'Batch', icon: Shuffle },
  { id: 'nodeflow', label: 'NodeFlow Cinema', shortLabel: 'Nodes', icon: Workflow },
  { id: 'spatial', label: 'SpatialDesk OS', shortLabel: 'Space', icon: Orbit },
  { id: 'synth', label: 'ChronoSynth', shortLabel: 'Synth', icon: Radio },
];

export function IconDock({
  activeWorkspace,
  onSelect,
  inspectorOpen,
  onToggleInspector,
  onOpenAi,
}: IconDockProps) {
  return (
    <>
      {/* Desktop Slim Left Icon Dock */}
      <aside
        aria-label="Workspace switcher"
        className="hidden md:flex flex-col items-center justify-between w-[62px] shrink-0 h-full bg-[#0D0D14] border-r border-white/[0.08] py-3 z-30 select-none overflow-y-auto"
      >
        <div className="flex flex-col items-center gap-3 w-full">
          {/* Brand emblem */}
          <button
            type="button"
            onClick={() => onSelect('hub')}
            aria-label="OmniStudio OS Home"
            title="OmniStudio OS"
            className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-700 text-white flex items-center justify-center shadow-[0_0_24px_rgba(99,102,241,0.32)] hover:brightness-110 transition-[filter,transform] active:scale-95 shrink-0"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect x="3.5" y="3.5" width="7.5" height="7.5" rx="2" fill="currentColor" opacity="0.95" />
              <rect x="13" y="3.5" width="7.5" height="7.5" rx="2" fill="currentColor" opacity="0.55" />
              <rect x="3.5" y="13" width="7.5" height="7.5" rx="2" fill="currentColor" opacity="0.55" />
              <rect x="13" y="13" width="7.5" height="7.5" rx="2" fill="currentColor" opacity="0.95" />
            </svg>
          </button>

          <nav aria-label="Studios" className="flex flex-col items-center gap-1 w-full px-2">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeWorkspace === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelect(item.id)}
                  aria-label={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  title={item.label}
                  className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                    isActive
                      ? 'text-white'
                      : 'text-[#8C8C9A] hover:text-[#F4F4F6] hover:bg-white/[0.05]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="dock-active-indicator"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      className="absolute inset-0 rounded-xl bg-white/[0.09] border border-white/[0.12]"
                    />
                  )}
                  <Icon className="w-[17px] h-[17px] relative z-10" strokeWidth={1.75} />
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col items-center gap-1.5 pt-2 shrink-0">
          <button
            type="button"
            onClick={onOpenAi}
            aria-label="Open AI Command Palette"
            title="AI Command (Cmd+K)"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-indigo-300 bg-indigo-500/12 border border-indigo-400/25 hover:bg-indigo-500/20 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            <Sparkles className="w-[16px] h-[16px]" strokeWidth={1.8} />
          </button>

          {activeWorkspace !== 'hub' && activeWorkspace !== 'spatial' && activeWorkspace !== 'synth' && (
            <button
              type="button"
              onClick={onToggleInspector}
              aria-label={inspectorOpen ? 'Hide Inspector' : 'Show Inspector'}
              aria-expanded={inspectorOpen}
              title={inspectorOpen ? 'Hide Inspector' : 'Show Inspector'}
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                inspectorOpen
                  ? 'text-[#F4F4F6] bg-white/[0.07]'
                  : 'text-[#8C8C9A] hover:text-[#F4F4F6] hover:bg-white/[0.05]'
              }`}
            >
              <PanelRight className="w-[16px] h-[16px]" strokeWidth={1.75} />
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Compact Bottom Navigation */}
      <nav
        aria-label="Mobile workspace switcher"
        className="md:hidden fixed bottom-0 left-0 right-0 h-[58px] bg-[#0D0D14]/95 backdrop-blur-xl border-t border-white/[0.08] flex items-center gap-1 px-2 overflow-x-auto z-40"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeWorkspace === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              aria-label={item.label}
              className={`flex flex-col items-center justify-center gap-0.5 min-w-[52px] h-[44px] rounded-lg transition-colors shrink-0 ${
                isActive ? 'text-indigo-400 bg-white/[0.06]' : 'text-[#8C8C9A]'
              }`}
            >
              <Icon className="w-[16px] h-[16px]" strokeWidth={1.75} />
              <span className="text-[9px] font-medium whitespace-nowrap">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}

import { useRef } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowUpRight,
  AudioWaveform,
  FilePenLine,
  FileText,
  Film,
  Layers,
  Orbit,
  Radio,
  Repeat,
  Shuffle,
  Sparkles,
  Upload,
  Workflow,
} from 'lucide-react';
import type { DocForgeMode, RecentFileEntry, WorkspaceId } from '../types/studio';
import { HUB_HERO_IMAGE } from '../utils/demoGenerators';

interface UniversalDropHubProps {
  onOpenWorkspace: (workspace: WorkspaceId, docMode?: DocForgeMode) => void;
  onFileSelected: (file: File) => void;
  onOpenAi: () => void;
  recentFiles: RecentFileEntry[];
}

const STUDIO_CARDS: Array<{
  id: WorkspaceId;
  docMode?: DocForgeMode;
  title: string;
  formats: string;
  summary: string;
  icon: typeof FileText;
}> = [
  {
    id: 'pdf',
    title: 'PDF Studio',
    formats: 'PDF · Merge · Annotate',
    summary: 'Thumbnails, drag-reorder, rotate pages, watermarks, and real PDF binary export.',
    icon: FileText,
  },
  {
    id: 'docs',
    docMode: 'document',
    title: 'Doc Forge',
    formats: 'DOCX · Markdown · Rich Text',
    summary: 'Live editorial formatting with Mammoth DOCX import and native .docx export.',
    icon: FilePenLine,
  },
  {
    id: 'docs',
    docMode: 'slides',
    title: 'Slide Forge',
    formats: 'PPTX · Layouts · Themes',
    summary: 'Visual slide deck builder with obsidian and editorial themes plus real .pptx export.',
    icon: Layers,
  },
  {
    id: 'audio',
    title: 'Audio Deck',
    formats: 'MP3 · WAV · EQ',
    summary: 'Interactive waveform regions, 3-band EQ, reverb, fade curves, and WAV bounce.',
    icon: AudioWaveform,
  },
  {
    id: 'video',
    title: 'Video Lab',
    formats: 'MP4 · WebM · LUTs',
    summary: 'Magnetic timeline scrubbing, color grading LUTs, live captions, and clip export.',
    icon: Film,
  },
  {
    id: 'converter',
    title: 'Format Converter',
    formats: 'PNG · JPG · WebP · SRT',
    summary: 'Adjust tone, scale, and compression to convert images and media cleanly offline.',
    icon: Repeat,
  },
  {
    id: 'transmuter',
    title: 'Universal Transmuter',
    formats: 'Batch · PDF · WebP · WAV',
    summary: 'Queue documents, slide decks, images, and audio with animated progress rings and Cloud sync.',
    icon: Shuffle,
  },
  {
    id: 'nodeflow',
    title: 'NodeFlow Cinema',
    formats: 'Nodes · Shaders · AI FX',
    summary: 'Infinite VFX node graph with animated cables, live split-wipe monitor, and presets.',
    icon: Workflow,
  },
  {
    id: 'spatial',
    title: 'SpatialDesk OS',
    formats: 'Canvas · Charts · Lasso AI',
    summary: 'Infinite cosmic desk with elastic mind-map threads, live charts, and Focus Mode.',
    icon: Orbit,
  },
  {
    id: 'synth',
    title: 'ChronoSynth',
    formats: 'Three.js · Tone.js · Sequencer',
    summary: '3D audio-reactive hologram visualizer with anodized drum sequencer and AI Patch Architect.',
    icon: Radio,
  },
];

export function UniversalDropHub({
  onOpenWorkspace,
  onFileSelected,
  onOpenAi,
  recentFiles,
}: UniversalDropHubProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="h-full w-full overflow-y-auto studio-canvas-grid">
      <div className="max-w-[1160px] mx-auto px-5 sm:px-8 py-6 sm:py-7 pb-24 md:pb-10 space-y-6">
        {/* Hero Architectural Split Panel */}
        <section className="relative rounded-2xl overflow-hidden border border-white/[0.08] bg-[#101018] min-h-[240px] flex flex-col justify-end">
          <img
            src={HUB_HERO_IMAGE}
            alt="Obsidian optical glass architectural planes"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0F] via-[#0A0A0F]/65 to-[#0A0A0F]/25" />

          <div className="relative z-10 p-6 sm:p-7 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs text-[#9A9AA6] tracking-wide">
                Universal Drop Hub · Local-first creative workstation
              </p>
              <h1
                className="text-3xl sm:text-[42px] font-semibold tracking-tight text-[#F4F4F6] leading-[1.12]"
                style={{ textWrap: 'balance' }}
              >
                Every format, one calm obsidian studio.
              </h1>
              <p className="text-sm sm:text-[15px] text-[#B4B4C2] leading-relaxed max-w-xl">
                Drop a PDF, DOCX, PPTX, audio track, video clip, or image anywhere in this window to launch its editor immediately, or explore a live demo workspace below.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                tabIndex={-1}
                aria-hidden="true"
                className="sr-only"
                accept=".pdf,.docx,.doc,.md,.txt,.pptx,.mp3,.wav,.ogg,.m4a,.mp4,.webm,.mov,.png,.jpg,.jpeg,.webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onFileSelected(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-10 px-4 rounded-lg bg-[#6366F1] hover:bg-[#5558E6] text-white text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Upload className="w-4 h-4" />
                <span>Open Local File</span>
              </button>
              <button
                type="button"
                onClick={onOpenAi}
                className="h-10 px-4 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.12] text-[#F4F4F6] text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4 text-indigo-300" />
                <span>AI Command</span>
              </button>
            </div>
          </div>
        </section>

        {/* Studio Launcher Grid */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#F4F4F6] tracking-tight">
              Launch a studio
            </h2>
            <span className="text-xs text-[#7D7D8C]">
              Drag any supported file anywhere to auto-route
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {STUDIO_CARDS.map((card, idx) => {
              const Icon = card.icon;
              return (
                <motion.button
                  key={`${card.id}-${card.docMode || 'main'}`}
                  type="button"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.035, duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                  onClick={() => onOpenWorkspace(card.id, card.docMode)}
                  className="group text-left p-5 rounded-xl bg-[#101018] hover:bg-[#14141F] border border-white/[0.08] hover:border-indigo-400/35 transition-colors flex flex-col justify-between gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-9 h-9 rounded-lg bg-white/[0.05] group-hover:bg-indigo-500/18 flex items-center justify-center text-[#A8A8B8] group-hover:text-indigo-300 transition-colors">
                      <Icon className="w-[18px] h-[18px]" strokeWidth={1.75} />
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-[#6B6B78] group-hover:text-indigo-300 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-[15px] font-semibold text-[#F4F4F6]">{card.title}</h3>
                    </div>
                    <p className="text-[11px] font-mono text-[#7D7D8C]">{card.formats}</p>
                    <p className="text-xs text-[#9A9AA6] leading-relaxed pt-1">{card.summary}</p>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </section>

        {/* Recent Workspace Sessions */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-[#F4F4F6] tracking-tight">
            Ready-to-open workspace files
          </h2>
          <div className="rounded-xl border border-white/[0.08] bg-[#101018] divide-y divide-white/[0.06] overflow-hidden">
            {recentFiles.map((file) => (
              <button
                key={file.id}
                type="button"
                onClick={() => onOpenWorkspace(file.workspace, file.docMode)}
                className="w-full px-4 py-3 flex items-center justify-between gap-4 hover:bg-white/[0.04] transition-colors text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-[13px] font-medium text-[#ECECF2] truncate">
                    {file.name}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs text-[#7D7D8C] font-mono tabular-nums shrink-0">
                  <span className="hidden sm:inline">{file.sizeLabel}</span>
                  <span aria-hidden="true" className="hidden sm:inline">·</span>
                  <span>{file.updatedAt}</span>
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

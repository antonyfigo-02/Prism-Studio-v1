import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Brain,
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  Film,
  Layers,
  Loader2,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import type { AiActionType, AiCommandResponse, WorkspaceId } from '../types/studio';

interface AiCommandPaletteProps {
  open: boolean;
  onClose: () => void;
  workspace: WorkspaceId;
  activeFileName: string;
  activeContextText: string;
  mediaDurationSec: number;
  onApplyResult: (result: AiCommandResponse) => void;
}

const QUICK_WORKFLOWS: Array<{
  action: AiActionType;
  title: string;
  description: string;
  icon: typeof Layers;
}> = [
  {
    action: 'doc-to-slides',
    title: 'Convert to 8-slide PPTX deck',
    description: 'Synthesize active PDF or document into editable slides with notes',
    icon: Layers,
  },
  {
    action: 'rewrite',
    title: 'Rewrite and polish document',
    description: 'Elevate clarity, executive cadence, and narrative structure',
    icon: Wand2,
  },
  {
    action: 'summarize',
    title: 'Summarize into executive bullets',
    description: 'Extract headline takeaway, core points, and next steps',
    icon: FileText,
  },
  {
    action: 'captions',
    title: 'Generate time-coded captions & show notes',
    description: 'Create synchronized cues scaled to active media duration',
    icon: Film,
  },
];

export function AiCommandPalette({
  open,
  onClose,
  workspace,
  activeFileName,
  activeContextText,
  mediaDurationSec,
  onApplyResult,
}: AiCommandPaletteProps) {
  const [prompt, setPrompt] = useState('');
  const [thinkingHigh, setThinkingHigh] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AiCommandResponse | null>(null);
  const [showThoughts, setShowThoughts] = useState(false);
  const [applied, setApplied] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setError(null);
      setApplied(false);
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const runCommand = async (action: AiActionType, customText?: string) => {
    setLoading(true);
    setError(null);
    setResult(null);
    setApplied(false);

    try {
      const response = await fetch('/api/ai/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          prompt: (customText ?? prompt).trim(),
          context: activeContextText,
          fileName: activeFileName,
          workspace,
          durationSeconds: mediaDurationSec,
          thinkingHigh,
        }),
      });

      const data = (await response.json()) as AiCommandResponse;
      if (!response.ok || data.error) {
        throw new Error(data.error || `Request failed with status ${response.status}`);
      }
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete AI command.');
    } finally {
      setLoading(false);
    }
  };

  const handleApply = () => {
    if (!result) return;
    onApplyResult(result);
    setApplied(true);
    setTimeout(() => onClose(), 380);
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="AI Command Palette"
            initial={{ opacity: 0, scale: 0.96, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="relative w-full max-w-[680px] rounded-2xl bg-[#11111A]/95 backdrop-blur-2xl border border-white/[0.12] shadow-[0_32px_90px_rgba(0,0,0,0.72)] overflow-hidden"
          >
            {/* Input Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!prompt.trim() || loading) return;
                const lower = prompt.toLowerCase();
                let inferred: AiActionType = 'custom';
                if (lower.includes('slide') || lower.includes('pptx') || lower.includes('deck')) {
                  inferred = 'doc-to-slides';
                } else if (lower.includes('rewrite') || lower.includes('polish')) {
                  inferred = 'rewrite';
                } else if (lower.includes('summar') || lower.includes('bullet')) {
                  inferred = 'summarize';
                } else if (lower.includes('caption') || lower.includes('show note')) {
                  inferred = 'captions';
                }
                void runCommand(inferred, prompt);
              }}
              className="flex items-center gap-3 px-4 py-3.5 border-b border-white/[0.08]"
            >
              <Sparkles className="w-4 h-4 text-indigo-400 shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={`Command for ${activeFileName}…`}
                aria-label="AI command prompt"
                className="flex-1 bg-transparent text-[14px] text-[#F4F4F6] placeholder:text-[#6B6B78] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setThinkingHigh((v) => !v)}
                aria-pressed={thinkingHigh}
                title="Toggle High Thinking reasoning depth"
                className={`h-7 px-2.5 rounded-lg text-[11px] font-medium flex items-center gap-1.5 border transition-colors whitespace-nowrap shrink-0 ${
                  thinkingHigh
                    ? 'bg-indigo-500/18 border-indigo-400/35 text-indigo-200'
                    : 'bg-white/[0.04] border-white/[0.08] text-[#8C8C9A] hover:text-[#F4F4F6]'
                }`}
              >
                <Brain className="w-3.5 h-3.5" />
                <span>{thinkingHigh ? 'High Thinking' : 'Fast Mode'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close AI Command Palette"
                className="p-1.5 rounded-lg text-[#8C8C9A] hover:text-white hover:bg-white/[0.06] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </form>

            {/* Body */}
            <div className="max-h-[62vh] overflow-y-auto p-3 space-y-3">
              {/* Context line */}
              <div className="px-2 flex items-center justify-between text-[11px] text-[#7D7D8C]">
                <span className="truncate">
                  Active context: <span className="text-[#C8C8D4]">{activeFileName}</span>
                </span>
                <span className="font-mono tabular-nums whitespace-nowrap">
                  Gemini Helium · {thinkingHigh ? 'High' : 'Low'} reasoning
                </span>
              </div>

              {/* Error banner */}
              {error && (
                <div className="mx-2 p-3 rounded-xl bg-rose-500/10 border border-rose-400/25 text-rose-200 text-xs flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                  <p className="leading-relaxed">{error}</p>
                </div>
              )}

              {/* Loading indicator */}
              {loading && (
                <div className="py-10 flex flex-col items-center justify-center gap-3 text-center">
                  <Loader2 className="w-6 h-6 text-indigo-400 animate-spin" />
                  <div>
                    <p className="text-sm font-medium text-[#F4F4F6]">
                      {thinkingHigh ? 'Thinking deeply across your file…' : 'Generating response…'}
                    </p>
                    <p className="text-xs text-[#7D7D8C] mt-1">
                      Synthesizing structured output from {activeFileName}
                    </p>
                  </div>
                </div>
              )}

              {/* Result preview */}
              {!loading && result && (
                <div className="space-y-3 px-1">
                  {result.thoughtSummary && (
                    <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setShowThoughts((s) => !s)}
                        className="w-full px-3.5 py-2 flex items-center justify-between text-[11px] font-medium text-[#9A9AA6] hover:text-[#F4F4F6]"
                      >
                        <span className="flex items-center gap-1.5">
                          <Brain className="w-3.5 h-3.5 text-indigo-400" />
                          Reasoning summary
                        </span>
                        {showThoughts ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {showThoughts && (
                        <div className="px-3.5 pb-3 text-xs text-[#9A9AA6] leading-relaxed whitespace-pre-wrap">
                          {result.thoughtSummary}
                        </div>
                      )}
                    </div>
                  )}

                  {result.slides && (
                    <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="text-sm font-semibold text-[#F4F4F6]">
                            {result.deckTitle || 'Generated Slide Deck'}
                          </h3>
                          <p className="text-xs text-[#8C8C9A] mt-0.5">
                            {result.slides.length} editable slides ready for Slide Forge
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleApply}
                          className="h-8 px-3.5 rounded-lg bg-[#6366F1] hover:bg-[#5558E6] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          {applied ? <Check className="w-3.5 h-3.5" /> : <Layers className="w-3.5 h-3.5" />}
                          <span>{applied ? 'Loaded' : 'Open in Slide Forge'}</span>
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {result.slides.map((s, idx) => (
                          <div
                            key={idx}
                            className="p-2.5 rounded-lg bg-[#0B0B11] border border-white/[0.07]"
                          >
                            <div className="flex items-center justify-between text-[11px] text-[#7D7D8C] mb-1">
                              <span className="font-mono tabular-nums">
                                {String(idx + 1).padStart(2, '0')}
                              </span>
                              <span>{s.layout}</span>
                            </div>
                            <p className="text-xs font-medium text-[#E8E8EF] truncate">{s.title}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {result.captions && (
                    <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-semibold text-[#F4F4F6]">
                            Time-Coded Captions & Show Notes
                          </h3>
                          <p className="text-xs text-[#8C8C9A] mt-0.5">
                            {result.captions.length} synchronized caption cues generated
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleApply}
                          className="h-8 px-3.5 rounded-lg bg-[#6366F1] hover:bg-[#5558E6] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          {applied ? <Check className="w-3.5 h-3.5" /> : <Film className="w-3.5 h-3.5" />}
                          <span>{applied ? 'Applied' : 'Load to Video Lab'}</span>
                        </button>
                      </div>
                      {result.showNotes && (
                        <p className="text-xs text-[#C8C8D4] leading-relaxed bg-[#0B0B11] p-3 rounded-lg border border-white/[0.06]">
                          {result.showNotes}
                        </p>
                      )}
                      <div className="space-y-1.5 max-h-[160px] overflow-y-auto">
                        {result.captions.map((c, idx) => (
                          <div
                            key={idx}
                            className="flex items-start gap-3 text-xs px-2 py-1.5 rounded-md bg-white/[0.02]"
                          >
                            <span className="font-mono tabular-nums text-indigo-300 shrink-0">
                              {c.start.toFixed(1)}s–{c.end.toFixed(1)}s
                            </span>
                            <span className="text-[#D4D4DC]">{c.text}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {result.text && (
                    <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-[#F4F4F6]">Generated Output</h3>
                        <button
                          type="button"
                          onClick={handleApply}
                          className="h-8 px-3.5 rounded-lg bg-[#6366F1] hover:bg-[#5558E6] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          {applied ? <Check className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5" />}
                          <span>{applied ? 'Applied' : 'Apply to Doc Forge'}</span>
                        </button>
                      </div>
                      <pre className="text-xs text-[#D4D4DC] whitespace-pre-wrap font-sans leading-relaxed max-h-[240px] overflow-y-auto bg-[#0B0B11] p-3.5 rounded-lg border border-white/[0.06]">
                        {result.text}
                      </pre>
                    </div>
                  )}
                </div>
              )}

              {/* Quick Workflows */}
              {!loading && (
                <div className="space-y-1">
                  <p className="px-2 pt-1 text-[11px] font-medium text-[#7D7D8C]">
                    Cross-format workflows
                  </p>
                  {QUICK_WORKFLOWS.map((wf) => {
                    const Icon = wf.icon;
                    return (
                      <button
                        key={wf.action}
                        type="button"
                        onClick={() => void runCommand(wf.action)}
                        className="w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-left hover:bg-white/[0.06] transition-colors group"
                      >
                        <div className="w-8 h-8 rounded-lg bg-white/[0.05] group-hover:bg-indigo-500/20 flex items-center justify-center text-[#9A9AA6] group-hover:text-indigo-300 transition-colors shrink-0">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-medium text-[#ECECF2] truncate">
                            {wf.title}
                          </p>
                          <p className="text-xs text-[#7D7D8C] truncate">{wf.description}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

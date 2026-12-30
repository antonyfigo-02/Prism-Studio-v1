import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import mammoth from 'mammoth';
import {
  CheckCircle2,
  Cloud,
  FileAudio,
  FileImage,
  FileText,
  Layers,
  Play,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AudioEffectsState, ImageEditState, SlideItem, SlideThemeId } from '../types/studio';
import {
  exportEditedImage,
  exportImageToPdf,
  exportProcessedWav,
  exportSlidesToPdf,
  exportTextToPdf,
} from '../utils/exporters';
import { formatBytes, stripHtmlToText } from '../utils/studioLogic';

type JobKind = 'doc-pdf' | 'image-convert' | 'audio-wav' | 'slides-pdf';
type JobStatus = 'queued' | 'running' | 'done' | 'error';

interface TransmuteJob {
  id: string;
  name: string;
  kind: JobKind;
  targetFormat: 'pdf' | 'webp' | 'png' | 'jpeg' | 'wav';
  sizeLabel: string;
  progress: number;
  status: JobStatus;
  file?: File;
  error?: string;
}

interface UniversalTransmuterProps {
  docHtml: string;
  docFileName: string;
  slides: SlideItem[];
  slideTheme: SlideThemeId;
  deckTitle: string;
  imageSrc: string;
  imageName: string;
  imageEdit: ImageEditState;
  audioBuffer: AudioBuffer | null;
  audioFileName: string;
  audioEffects: AudioEffectsState;
  inspectorOpen: boolean;
  onOpenCloudModal: () => void;
  onNotify: (msg: string) => void;
}

const JOB_LABELS: Record<JobKind, string> = {
  'doc-pdf': 'Document → PDF',
  'image-convert': 'Image Transcode',
  'audio-wav': 'Audio Trim → WAV',
  'slides-pdf': 'Slide Deck → PDF',
};

function ProgressRing({ progress, status }: { progress: number; status: JobStatus }) {
  const radius = 19;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.max(0, Math.min(100, progress)) / 100) * circumference;

  const stroke =
    status === 'done'
      ? '#34D399'
      : status === 'error'
        ? '#F87171'
        : status === 'running'
          ? '#818CF8'
          : '#4F46E5';

  return (
    <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
      <svg className="w-12 h-12 -rotate-90" viewBox="0 0 48 48" aria-hidden="true">
        <circle
          cx="24"
          cy="24"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="3.5"
        />
        <motion.circle
          cx="24"
          cy="24"
          r={radius}
          fill="none"
          stroke={stroke}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>
      <span className="absolute text-[10px] font-mono tabular-nums text-[#E4E4EC]">
        {status === 'done' ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : `${Math.round(progress)}%`}
      </span>
    </div>
  );
}

export function UniversalTransmuter({
  docHtml,
  docFileName,
  slides,
  slideTheme,
  deckTitle,
  imageSrc,
  imageName,
  imageEdit,
  audioBuffer,
  audioFileName,
  audioEffects,
  inspectorOpen,
  onOpenCloudModal,
  onNotify,
}: UniversalTransmuterProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [trimSeconds, setTrimSeconds] = useState(8);
  const [defaultImgFormat, setDefaultImgFormat] = useState<'webp' | 'png' | 'jpeg' | 'pdf'>('webp');
  const [runningBatch, setRunningBatch] = useState(false);

  const [jobs, setJobs] = useState<TransmuteJob[]>([
    {
      id: 'job-seed-doc',
      name: docFileName,
      kind: 'doc-pdf',
      targetFormat: 'pdf',
      sizeLabel: 'Active Doc',
      progress: 0,
      status: 'queued',
    },
    {
      id: 'job-seed-slides',
      name: `${deckTitle}.pptx`,
      kind: 'slides-pdf',
      targetFormat: 'pdf',
      sizeLabel: `${slides.length} slides`,
      progress: 0,
      status: 'queued',
    },
    {
      id: 'job-seed-img',
      name: imageName,
      kind: 'image-convert',
      targetFormat: 'webp',
      sizeLabel: 'Active Image',
      progress: 0,
      status: 'queued',
    },
    {
      id: 'job-seed-audio',
      name: audioFileName,
      kind: 'audio-wav',
      targetFormat: 'wav',
      sizeLabel: 'Active Audio',
      progress: 0,
      status: 'queued',
    },
  ]);

  const patchJob = (id: string, patch: Partial<TransmuteJob>) => {
    setJobs((prev) => prev.map((j) => (j.id === id ? { ...j, ...patch } : j)));
  };

  const enqueueFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const added: TransmuteJob[] = Array.from(fileList).map((file, idx) => {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.docx') || lower.endsWith('.md') || lower.endsWith('.txt')) {
        return {
          id: `job-${Date.now()}-${idx}`,
          name: file.name,
          kind: 'doc-pdf',
          targetFormat: 'pdf',
          sizeLabel: formatBytes(file.size),
          progress: 0,
          status: 'queued',
          file,
        };
      }
      if (/\.(mp3|wav|ogg|m4a|flac)$/.test(lower) || file.type.startsWith('audio/')) {
        return {
          id: `job-${Date.now()}-${idx}`,
          name: file.name,
          kind: 'audio-wav',
          targetFormat: 'wav',
          sizeLabel: formatBytes(file.size),
          progress: 0,
          status: 'queued',
          file,
        };
      }
      return {
        id: `job-${Date.now()}-${idx}`,
        name: file.name,
        kind: 'image-convert',
        targetFormat: defaultImgFormat,
        sizeLabel: formatBytes(file.size),
        progress: 0,
        status: 'queued',
        file,
      };
    });
    setJobs((prev) => [...added, ...prev]);
    onNotify(`Queued ${added.length} file${added.length > 1 ? 's' : ''} for transmutation`);
  };

  const runSingleJob = async (job: TransmuteJob) => {
    patchJob(job.id, { status: 'running', progress: 18, error: undefined });
    await new Promise((r) => setTimeout(r, 140));

    try {
      if (job.kind === 'doc-pdf') {
        let text = stripHtmlToText(docHtml);
        if (job.file) {
          const lower = job.file.name.toLowerCase();
          patchJob(job.id, { progress: 44 });
          if (lower.endsWith('.docx')) {
            const buf = await job.file.arrayBuffer();
            const res = await mammoth.extractRawText({ arrayBuffer: buf });
            text = res.value || text;
          } else {
            text = await job.file.text();
          }
        }
        patchJob(job.id, { progress: 76 });
        await exportTextToPdf(job.name.replace(/\.[^.]+$/, ''), text, job.name);
      } else if (job.kind === 'slides-pdf') {
        patchJob(job.id, { progress: 58 });
        await exportSlidesToPdf(slides, slideTheme, deckTitle);
      } else if (job.kind === 'image-convert') {
        let src = imageSrc;
        if (job.file) {
          src = await new Promise<string>((resolve, reject) => {
            const fr = new FileReader();
            fr.onload = () => (typeof fr.result === 'string' ? resolve(fr.result) : reject(new Error('Read error')));
            fr.onerror = () => reject(new Error('Image read failed'));
            fr.readAsDataURL(job.file!);
          });
        }
        patchJob(job.id, { progress: 65 });
        if (job.targetFormat === 'pdf') {
          await exportImageToPdf(src, job.name);
        } else {
          await exportEditedImage(
            src,
            {
              ...imageEdit,
              format: job.targetFormat === 'png' || job.targetFormat === 'jpeg' ? job.targetFormat : 'webp',
            },
            job.name
          );
        }
      } else if (job.kind === 'audio-wav') {
        let bufferToRender = audioBuffer;
        if (job.file) {
          const ctx = new AudioContext();
          const raw = await job.file.arrayBuffer();
          patchJob(job.id, { progress: 48 });
          bufferToRender = await ctx.decodeAudioData(raw.slice(0));
          await ctx.close();
        }
        if (!bufferToRender) {
          throw new Error('Audio buffer is still loading. Open Audio Deck or drop an audio file.');
        }
        patchJob(job.id, { progress: 74 });
        const safeEnd = Math.min(bufferToRender.duration, Math.max(0.5, trimSeconds));
        await exportProcessedWav(
          bufferToRender,
          { ...audioEffects, trimStart: 0, trimEnd: safeEnd },
          job.name
        );
      }

      patchJob(job.id, { status: 'done', progress: 100 });
    } catch (err) {
      patchJob(job.id, {
        status: 'error',
        progress: 0,
        error: err instanceof Error ? err.message : 'Conversion failed',
      });
    }
  };

  const runBatchQueue = async () => {
    if (runningBatch) return;
    const pending = jobs.filter((j) => j.status !== 'done');
    if (pending.length === 0) {
      onNotify('All jobs in queue are already completed.');
      return;
    }
    setRunningBatch(true);
    for (const job of pending) {
      await runSingleJob(job);
    }
    setRunningBatch(false);
    onNotify(`Finished batch transmuting ${pending.length} item${pending.length > 1 ? 's' : ''}`);
  };

  const doneCount = jobs.filter((j) => j.status === 'done').length;

  const jobIcon = (kind: JobKind) => {
    if (kind === 'doc-pdf') return FileText;
    if (kind === 'slides-pdf') return Layers;
    if (kind === 'audio-wav') return FileAudio;
    return FileImage;
  };

  return (
    <div className="h-full w-full flex overflow-hidden">
      {/* Main Batch Canvas */}
      <div className="flex-1 min-w-0 h-full overflow-y-auto studio-canvas-grid p-5 sm:p-7 pb-24 md:pb-8">
        <div className="max-w-4xl mx-auto space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
            <div>
              <p className="text-xs font-mono text-indigo-300/90 uppercase tracking-wider">
                Batch Format Engine
              </p>
              <h1 className="text-2xl font-semibold tracking-tight text-[#F4F4F6] mt-1">
                Universal Transmuter
              </h1>
              <p className="text-xs text-[#9A9AA6] mt-1 max-w-xl">
                Convert Markdown/DOCX to PDF, transcode images to WebP/PNG/JPEG/PDF, trim audio to WAV, and export slide decks as crisp multi-page PDFs locally.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <input
                ref={inputRef}
                type="file"
                multiple
                className="sr-only"
                accept=".docx,.md,.txt,.png,.jpg,.jpeg,.webp,.mp3,.wav,.ogg,.m4a"
                onChange={(e) => {
                  enqueueFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="h-9 px-3.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.1] text-xs font-medium text-[#ECECF2] flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Files</span>
              </button>
              <button
                type="button"
                disabled={runningBatch || jobs.length === 0}
                onClick={() => void runBatchQueue()}
                className="h-9 px-4 rounded-lg bg-[#6366F1] hover:bg-[#5558E6] disabled:opacity-55 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{runningBatch ? 'Transmuting…' : 'Run Batch Queue'}</span>
              </button>
            </div>
          </div>

          {/* Drop zone bar */}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="w-full rounded-xl border border-dashed border-white/[0.14] hover:border-indigo-400/50 bg-[#101018]/70 hover:bg-[#141422] transition-colors px-5 py-4 flex items-center justify-between gap-4 text-left"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-indigo-500/12 border border-indigo-400/20 flex items-center justify-center text-indigo-300">
                <Upload className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-medium text-[#F4F4F6]">Queue multiple documents, images, or audio clips</p>
                <p className="text-xs text-[#8C8C9A]">Supports .docx, .md, .txt, .png, .jpg, .webp, .mp3, .wav</p>
              </div>
            </div>
            <span className="text-xs font-mono tabular-nums text-[#8C8C9A] whitespace-nowrap">
              {doneCount} / {jobs.length} done
            </span>
          </button>

          {/* Job List */}
          <div className="space-y-3">
            {jobs.map((job) => {
              const Icon = jobIcon(job.kind);
              return (
                <div
                  key={job.id}
                  className="rounded-xl bg-[#101018] border border-white/[0.08] p-4 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <ProgressRing progress={job.progress} status={job.status} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Icon className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
                        <span className="text-sm font-medium text-[#F4F4F6] truncate">{job.name}</span>
                      </div>
                      <p className="text-xs text-[#8C8C9A] mt-0.5 font-mono">
                        {JOB_LABELS[job.kind]} · {job.sizeLabel}
                      </p>
                      {job.error && <p className="text-xs text-rose-400 mt-1">{job.error}</p>}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {job.kind === 'image-convert' && (
                      <select
                        aria-label={`Target format for ${job.name}`}
                        value={job.targetFormat}
                        onChange={(e) =>
                          patchJob(job.id, {
                            targetFormat: e.target.value as TransmuteJob['targetFormat'],
                            status: 'queued',
                            progress: 0,
                          })
                        }
                        className="h-8 rounded-lg bg-[#171724] border border-white/[0.1] px-2 text-xs font-mono uppercase text-[#ECECF2] focus:outline-none focus:ring-1 focus:ring-indigo-400"
                      >
                        <option value="webp">WEBP</option>
                        <option value="png">PNG</option>
                        <option value="jpeg">JPEG</option>
                        <option value="pdf">PDF</option>
                      </select>
                    )}

                    <button
                      type="button"
                      disabled={runningBatch}
                      onClick={() => void runSingleJob(job)}
                      className="h-8 px-3 rounded-lg bg-white/[0.06] hover:bg-indigo-500/25 border border-white/[0.1] text-xs font-medium text-[#F4F4F6] transition-colors whitespace-nowrap"
                    >
                      {job.status === 'done' ? 'Re-export' : 'Convert'}
                    </button>

                    <button
                      type="button"
                      aria-label={`Remove ${job.name}`}
                      onClick={() => setJobs((prev) => prev.filter((item) => item.id !== job.id))}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-[#7D7D8C] hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right Collapsible Inspector */}
      {inspectorOpen && (
        <aside className="hidden md:flex flex-col w-[276px] shrink-0 h-full bg-[#0D0D14] border-l border-white/[0.08] p-4 gap-5 overflow-y-auto">
          <div>
            <h2 className="text-xs font-semibold text-[#F4F4F6] tracking-wide uppercase">
              Batch Settings
            </h2>
            <p className="text-[11px] text-[#8C8C9A] mt-1">
              Defaults applied to newly added batch files.
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-xs text-[#C8C8D4] font-medium block">
              Default image output
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {(['webp', 'png', 'jpeg', 'pdf'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setDefaultImgFormat(fmt)}
                  className={`h-8 rounded-lg text-[11px] font-mono uppercase border transition-colors ${
                    defaultImgFormat === fmt
                      ? 'bg-indigo-500/20 border-indigo-400/50 text-white'
                      : 'bg-white/[0.03] border-white/[0.08] text-[#9A9AA6] hover:text-white'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="transmuter-trim" className="text-[#C8C8D4] font-medium">
                Audio trim length
              </label>
              <span className="font-mono tabular-nums text-indigo-300">{trimSeconds}s</span>
            </div>
            <input
              id="transmuter-trim"
              type="range"
              min={1}
              max={60}
              value={trimSeconds}
              onChange={(e) => setTrimSeconds(Number(e.target.value))}
              className="w-full accent-indigo-500"
            />
          </div>

          <div className="border-t border-white/[0.08] pt-4 space-y-2.5">
            <h3 className="text-xs font-semibold text-[#F4F4F6] uppercase tracking-wide">
              Cloud Projects
            </h3>
            <p className="text-[11px] text-[#8C8C9A] leading-relaxed">
              Save and reopen your OmniStudio OS documents, decks, node graphs, spatial boards, and synth patches with Firestore or Google Drive.
            </p>
            <button
              type="button"
              onClick={onOpenCloudModal}
              className="w-full h-9 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.12] text-xs font-medium text-[#F4F4F6] flex items-center justify-center gap-2 transition-colors"
            >
              <Cloud className="w-4 h-4 text-indigo-300" />
              <span>Open Cloud Sync</span>
            </button>
          </div>
        </aside>
      )}
    </div>
  );
}

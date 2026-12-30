import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import mammoth from 'mammoth';
import { PDFDocument } from 'pdf-lib';
import { Minus, Plus } from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AiCommandResponse,
  AudioEffectsState,
  CaptionCue,
  DocForgeMode,
  FlowEdge,
  FlowNode,
  ImageEditState,
  PdfAnnotation,
  PdfPageItem,
  PdfWatermarkConfig,
  RecentFileEntry,
  SlideItem,
  SlideThemeId,
  SpatialCard,
  SpatialEdge,
  SynthPatchState,
  VideoGradingState,
  WorkspaceId,
} from './types/studio';
import {
  CINEMA_FRAME_IMAGE,
  generateDemoAudioWavBlob,
  generateDemoPdfBytes,
  INITIAL_CAPTIONS,
  INITIAL_DOC_HTML,
  INITIAL_SLIDES,
} from './utils/demoGenerators';
import {
  exportEditedImage,
  exportHtmlToDocx,
  exportModifiedPdf,
  exportProcessedWav,
  exportSlidesToPptx,
} from './utils/exporters';
import {
  countWords,
  detectWorkspaceForFile,
  formatBytes,
  markdownToSafeHtml,
  slidesToPlainText,
  stripHtmlToText,
} from './utils/studioLogic';
import { IconDock } from './components/IconDock';
import { TopToolbar } from './components/TopToolbar';
import { UniversalDropHub } from './components/UniversalDropHub';
import { UniversalDropOverlay } from './components/UniversalDropOverlay';
import { AiCommandPalette } from './components/AiCommandPalette';
import { PdfStudio } from './components/PdfStudio';
import { DocSlideForge } from './components/DocSlideForge';
import { AudioDeck } from './components/AudioDeck';
import { VideoLab } from './components/VideoLab';
import { FormatConverter } from './components/FormatConverter';
import { UniversalTransmuter } from './components/UniversalTransmuter';
import { NODEFLOW_PRESETS, NodeFlowCinema } from './components/NodeFlowCinema';
import {
  INITIAL_SPATIAL_CARDS,
  INITIAL_SPATIAL_EDGES,
  SpatialDeskOS,
} from './components/SpatialDeskOS';
import { ChronoSynth, INITIAL_SYNTH_PATCH } from './components/ChronoSynth';
import { CloudProjectsModal } from './components/CloudProjectsModal';
import { initAuth } from './lib/firebase';

const INITIAL_RECENTS: RecentFileEntry[] = [
  {
    id: 'rec-pdf',
    name: 'OmniStudio-Architecture-Spec.pdf',
    workspace: 'pdf',
    sizeLabel: '4 pages',
    updatedAt: 'Demo PDF',
  },
  {
    id: 'rec-doc',
    name: 'Q4-Product-Architecture-Brief.docx',
    workspace: 'docs',
    docMode: 'document',
    sizeLabel: 'Rich text',
    updatedAt: 'Demo DOCX',
  },
  {
    id: 'rec-slides',
    name: 'OmniStudio-Keynote-Deck.pptx',
    workspace: 'docs',
    docMode: 'slides',
    sizeLabel: '5 slides',
    updatedAt: 'Demo PPTX',
  },
  {
    id: 'rec-audio',
    name: 'Studio-Ambient-Master.wav',
    workspace: 'audio',
    sizeLabel: '00:14 stereo',
    updatedAt: 'Demo WAV',
  },
  {
    id: 'rec-video',
    name: 'Brutalist-Gallery-Grade.webm',
    workspace: 'video',
    sizeLabel: '1280×720',
    updatedAt: 'Demo Clip',
  },
];

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspaceId>('hub');
  const [docMode, setDocMode] = useState<DocForgeMode>('document');
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [aiOpen, setAiOpen] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [recentFiles, setRecentFiles] = useState<RecentFileEntry[]>(INITIAL_RECENTS);

  // Global drag-and-drop overlay state
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [draggedFileName, setDraggedFileName] = useState<string | null>(null);
  const dragCounterRef = useRef(0);

  // PDF Studio state
  const [pdfSources, setPdfSources] = useState<Record<string, Uint8Array>>({});
  const [pdfPages, setPdfPages] = useState<PdfPageItem[]>([]);
  const [pdfAnnotations, setPdfAnnotations] = useState<PdfAnnotation[]>([]);
  const [pdfWatermark, setPdfWatermark] = useState<PdfWatermarkConfig>({
    enabled: false,
    text: 'CONFIDENTIAL',
    opacity: 0.2,
    size: 52,
  });
  const [pdfFileName, setPdfFileName] = useState('OmniStudio-Architecture-Spec.pdf');
  const [pdfZoom, setPdfZoom] = useState(100);
  const [pdfExtractedText, setPdfExtractedText] = useState('');

  // Doc & Slide Forge state
  const [docHtml, setDocHtml] = useState(INITIAL_DOC_HTML);
  const [docFileName, setDocFileName] = useState('Q4-Product-Architecture-Brief.docx');
  const [slides, setSlides] = useState<SlideItem[]>(INITIAL_SLIDES);
  const [slideTheme, setSlideTheme] = useState<SlideThemeId>('obsidian');
  const [deckTitle, setDeckTitle] = useState('OmniStudio Keynote');

  // Audio Deck state
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const [audioFileName, setAudioFileName] = useState('Studio-Ambient-Master.wav');
  const [audioDuration, setAudioDuration] = useState(14);
  const [audioEffects, setAudioEffects] = useState<AudioEffectsState>({
    lowGain: 0,
    midGain: 0,
    highGain: 0,
    playbackRate: 1,
    fadeInSec: 0,
    fadeOutSec: 0,
    reverbMix: 0.15,
    volume: 1,
    trimStart: 0,
    trimEnd: 14,
  });

  // Video Lab state
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoFileName, setVideoFileName] = useState('Brutalist-Gallery-Grade.webm');
  const [videoDuration, setVideoDuration] = useState(12);
  const [videoTrim, setVideoTrim] = useState({ start: 0, end: 12 });
  const [videoGrading, setVideoGrading] = useState<VideoGradingState>({
    exposure: 1,
    contrast: 1.04,
    saturation: 1,
    temperature: 6,
    vignette: 0.3,
    lut: 'obsidian',
  });
  const [captions, setCaptions] = useState<CaptionCue[]>(INITIAL_CAPTIONS);
  const videoExportRef = useRef<(() => Promise<void>) | null>(null);

  // Format Converter / Image Editor state
  const [imageSrc, setImageSrc] = useState<string>(CINEMA_FRAME_IMAGE);
  const [imageName, setImageName] = useState('Brutalist-Gallery-Frame.jpg');
  const [imageEdit, setImageEdit] = useState<ImageEditState>({
    brightness: 100,
    contrast: 105,
    saturation: 100,
    blur: 0,
    grayscale: 0,
    format: 'webp',
    quality: 0.9,
    scale: 1,
  });

  // Cloud Sync (Firebase Auth / Firestore / Google Drive)
  const [cloudOpen, setCloudOpen] = useState(false);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [hasDriveToken, setHasDriveToken] = useState(false);

  // NodeFlow Cinema state
  const [flowNodes, setFlowNodes] = useState<FlowNode[]>(NODEFLOW_PRESETS.cyberpunk.nodes);
  const [flowEdges, setFlowEdges] = useState<FlowEdge[]>(NODEFLOW_PRESETS.cyberpunk.edges);

  // SpatialDesk OS state
  const [spatialCards, setSpatialCards] = useState<SpatialCard[]>(INITIAL_SPATIAL_CARDS);
  const [spatialEdges, setSpatialEdges] = useState<SpatialEdge[]>(INITIAL_SPATIAL_EDGES);

  // ChronoSynth state
  const [synthPatch, setSynthPatch] = useState<SynthPatchState>(INITIAL_SYNTH_PATCH);

  useEffect(() => {
    const unsubscribe = initAuth(({ user, accessToken }) => {
      setCloudUser(user);
      setHasDriveToken(Boolean(accessToken));
    });
    return () => unsubscribe();
  }, []);

  const notify = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout((window as unknown as { __omniToast?: number }).__omniToast);
    (window as unknown as { __omniToast?: number }).__omniToast = window.setTimeout(() => {
      setToast(null);
    }, 3000);
  }, []);

  // Boot deterministic real demo PDF + stereo WAV audio
  useEffect(() => {
    let active = true;
    void generateDemoPdfBytes().then(async (bytes) => {
      if (!active) return;
      const doc = await PDFDocument.load(bytes);
      const count = doc.getPageCount();
      setPdfSources({ 'demo-pdf': bytes });
      setPdfPages(
        Array.from({ length: count }, (_, idx) => ({
          id: `demo-page-${idx}`,
          sourcePdfId: 'demo-pdf',
          sourceIndex: idx,
          label: `Page ${idx + 1}`,
          rotation: 0,
        }))
      );
    });

    setAudioBlob(generateDemoAudioWavBlob());
    return () => {
      active = false;
    };
  }, []);

  // Keyboard shortcut Cmd+K / Ctrl+K for AI Command Palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setAiOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const recordRecent = useCallback(
    (name: string, ws: WorkspaceId, sizeLabel: string, dm?: DocForgeMode) => {
      setRecentFiles((prev) => [
        {
          id: `rec-${Date.now()}`,
          name,
          workspace: ws,
          docMode: dm,
          sizeLabel,
          updatedAt: 'Just now',
        },
        ...prev.filter((r) => r.name !== name).slice(0, 6),
      ]);
    },
    []
  );

  // Real PDF upload / merge
  const handleAddPdfFile = useCallback(
    async (file: File, mode: 'replace' | 'merge') => {
      try {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        const doc = await PDFDocument.load(bytes);
        const count = doc.getPageCount();
        const srcId = `pdf-${Date.now()}`;
        const newPages: PdfPageItem[] = Array.from({ length: count }, (_, idx) => ({
          id: `${srcId}-p-${idx}`,
          sourcePdfId: srcId,
          sourceIndex: idx,
          label: `${file.name} · P${idx + 1}`,
          rotation: 0,
        }));

        if (mode === 'replace') {
          setPdfSources({ [srcId]: bytes });
          setPdfPages(newPages);
          setPdfAnnotations([]);
          setPdfFileName(file.name);
          notify(`Loaded ${file.name} (${count} pages)`);
        } else {
          setPdfSources((prev) => ({ ...prev, [srcId]: bytes }));
          setPdfPages((prev) => [...prev, ...newPages]);
          notify(`Merged ${count} pages from ${file.name}`);
        }
        recordRecent(file.name, 'pdf', `${count} pages`);
      } catch {
        notify('Could not read that PDF file. Please try another PDF.');
      }
    },
    [notify, recordRecent]
  );

  // Real DOCX / Markdown / Text import via Mammoth
  const handleUploadDocx = useCallback(
    async (file: File) => {
      const lower = file.name.toLowerCase();
      try {
        if (lower.endsWith('.docx')) {
          const arrayBuffer = await file.arrayBuffer();
          const result = await mammoth.convertToHtml({ arrayBuffer });
          setDocHtml(result.value || '<p></p>');
        } else {
          const text = await file.text();
          setDocHtml(markdownToSafeHtml(text));
        }
        setDocFileName(file.name);
        setDocMode('document');
        recordRecent(file.name, 'docs', formatBytes(file.size), 'document');
        notify(`Opened ${file.name} in Doc Forge`);
      } catch {
        notify('Unable to parse document file.');
      }
    },
    [notify, recordRecent]
  );

  const handleUploadImage = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setImageSrc(reader.result);
          setImageName(file.name);
          recordRecent(file.name, 'converter', formatBytes(file.size));
          notify(`Loaded ${file.name} in Format Converter`);
        }
      };
      reader.readAsDataURL(file);
    },
    [notify, recordRecent]
  );

  // Universal auto-detect router for drag-drop or Open Local File button
  const routeIncomingFile = useCallback(
    async (file: File) => {
      const detected = detectWorkspaceForFile(file.name, file.type);
      setWorkspace(detected.workspace);
      if (detected.docMode) setDocMode(detected.docMode);

      if (detected.workspace === 'pdf') {
        await handleAddPdfFile(file, 'replace');
      } else if (detected.workspace === 'docs') {
        if (detected.docMode === 'slides') {
          setDeckTitle(file.name.replace(/\.[^.]+$/, ''));
          recordRecent(file.name, 'docs', formatBytes(file.size), 'slides');
          notify(`Opened Slide Forge for ${file.name}`);
        } else {
          await handleUploadDocx(file);
        }
      } else if (detected.workspace === 'audio') {
        setAudioBlob(file);
        setAudioFileName(file.name);
        recordRecent(file.name, 'audio', formatBytes(file.size));
        notify(`Loaded ${file.name} in Audio Deck`);
      } else if (detected.workspace === 'video') {
        setVideoFile(file);
        setVideoFileName(file.name);
        recordRecent(file.name, 'video', formatBytes(file.size));
        notify(`Loaded ${file.name} in Video Lab`);
      } else {
        handleUploadImage(file);
      }
    },
    [handleAddPdfFile, handleUploadDocx, handleUploadImage, notify, recordRecent]
  );

  // Window-wide drag and drop listeners
  useEffect(() => {
    const onDragEnter = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      dragCounterRef.current += 1;
      setIsDraggingFile(true);
      const item = e.dataTransfer.items?.[0];
      if (item && item.kind === 'file') {
        const f = item.getAsFile();
        if (f?.name) setDraggedFileName(f.name);
      }
    };
    const onDragOver = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
    };
    const onDragLeave = (e: DragEvent) => {
      e.preventDefault();
      dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
      if (dragCounterRef.current === 0) {
        setIsDraggingFile(false);
        setDraggedFileName(null);
      }
    };
    const onDrop = (e: DragEvent) => {
      if (!e.dataTransfer?.files?.length) return;
      e.preventDefault();
      dragCounterRef.current = 0;
      setIsDraggingFile(false);
      setDraggedFileName(null);
      const file = e.dataTransfer.files[0];
      if (file) void routeIncomingFile(file);
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [routeIncomingFile]);

  // Active file context forwarded to server-side Gemini Cmd+K
  const activeContext = useMemo(() => {
    if (workspace === 'pdf') {
      return {
        fileName: pdfFileName,
        text: pdfExtractedText || stripHtmlToText(docHtml),
        duration: 24,
      };
    }
    if (workspace === 'docs') {
      return docMode === 'slides'
        ? { fileName: `${deckTitle}.pptx`, text: slidesToPlainText(slides), duration: 30 }
        : { fileName: docFileName, text: stripHtmlToText(docHtml), duration: 30 };
    }
    if (workspace === 'audio') {
      return {
        fileName: audioFileName,
        text: `Audio file: ${audioFileName}, duration ${audioDuration.toFixed(1)}s, EQ Low ${audioEffects.lowGain}dB / Mid ${audioEffects.midGain}dB / High ${audioEffects.highGain}dB.`,
        duration: audioDuration,
      };
    }
    if (workspace === 'video') {
      return {
        fileName: videoFileName,
        text: `Video clip: ${videoFileName}, duration ${videoDuration.toFixed(1)}s, LUT ${videoGrading.lut}, existing captions: ${captions.map((c) => c.text).join(' | ')}`,
        duration: videoDuration,
      };
    }
    return {
      fileName: docFileName,
      text: stripHtmlToText(docHtml),
      duration: 20,
    };
  }, [
    workspace,
    docMode,
    pdfFileName,
    pdfExtractedText,
    docHtml,
    deckTitle,
    slides,
    docFileName,
    audioFileName,
    audioDuration,
    audioEffects.lowGain,
    audioEffects.midGain,
    audioEffects.highGain,
    videoFileName,
    videoDuration,
    videoGrading.lut,
    captions,
  ]);

  const handleApplyAiResult = (result: AiCommandResponse) => {
    if (result.slides && result.slides.length > 0) {
      const nextSlides: SlideItem[] = result.slides.map((s, idx) => ({
        id: `ai-slide-${Date.now()}-${idx}`,
        title: s.title,
        subtitle: s.subtitle,
        bullets: Array.isArray(s.bullets) ? s.bullets : [],
        layout: s.layout || 'bullets',
        notes: s.notes,
        metricValue: s.metricValue,
        metricLabel: s.metricLabel,
        imageUrl: idx === 0 ? CINEMA_FRAME_IMAGE : undefined,
      }));
      setSlides(nextSlides);
      if (result.deckTitle) setDeckTitle(result.deckTitle);
      setWorkspace('docs');
      setDocMode('slides');
      notify(`Loaded ${nextSlides.length} generated slides into Slide Forge`);
      return;
    }

    if (result.captions && result.captions.length > 0) {
      setCaptions(
        result.captions.map((c, idx) => ({
          id: `ai-cap-${Date.now()}-${idx}`,
          start: c.start,
          end: c.end,
          text: c.text,
        }))
      );
      if (result.showNotes && workspace === 'audio') {
        setDocHtml(markdownToSafeHtml(`# ${audioFileName} Show Notes\n\n${result.showNotes}`));
      }
      setWorkspace('video');
      notify(`Loaded ${result.captions.length} time-coded captions into Video Lab`);
      return;
    }

    if (result.text) {
      const html = markdownToSafeHtml(result.text);
      if (result.action === 'rewrite') {
        setDocHtml(html);
      } else {
        setDocHtml((prev) => `${prev}<hr/>${html}`);
      }
      setWorkspace('docs');
      setDocMode('document');
      notify(result.action === 'rewrite' ? 'Replaced document with polished draft' : 'Appended AI synthesis to Doc Forge');
    }
  };

  // Unified Export Dispatcher
  const handleExport = async () => {
    if (exportBusy) return;
    setExportBusy(true);
    try {
      if (workspace === 'pdf') {
        await exportModifiedPdf(pdfSources, pdfPages, pdfAnnotations, pdfWatermark, pdfFileName);
        notify(`Exported ${pdfFileName}`);
      } else if (workspace === 'docs') {
        if (docMode === 'slides') {
          await exportSlidesToPptx(slides, slideTheme, deckTitle);
          notify(`Exported ${deckTitle}.pptx`);
        } else {
          await exportHtmlToDocx(docHtml, docFileName);
          notify(`Exported ${docFileName}`);
        }
      } else if (workspace === 'audio') {
        if (audioBuffer) {
          await exportProcessedWav(audioBuffer, audioEffects, audioFileName);
          notify('Exported mastered WAV audio');
        } else {
          notify('Audio buffer is still decoding — try again in a second.');
        }
      } else if (workspace === 'video') {
        if (videoExportRef.current) {
          await videoExportRef.current();
        }
      } else if (workspace === 'converter') {
        await exportEditedImage(imageSrc, imageEdit, imageName);
        notify(`Exported ${imageEdit.format.toUpperCase()} image`);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExportBusy(false);
    }
  };

  const toolbarMeta = (() => {
    if (workspace === 'pdf') return `${pdfPages.length} pages`;
    if (workspace === 'docs') {
      return docMode === 'slides' ? `${slides.length} slides` : `${countWords(docHtml)} words`;
    }
    if (workspace === 'audio') return `${audioDuration.toFixed(1)}s WAV`;
    if (workspace === 'video') return `${videoGrading.lut}`;
    if (workspace === 'converter') return imageEdit.format.toUpperCase();
    if (workspace === 'transmuter') return 'Batch queue';
    if (workspace === 'nodeflow') return `${flowNodes.length} nodes`;
    if (workspace === 'spatial') return `${spatialCards.length} cards`;
    if (workspace === 'synth') return `${synthPatch.bpm} BPM`;
    return '';
  })();

  const exportLabel = (() => {
    if (workspace === 'pdf') return 'Export PDF';
    if (workspace === 'docs') return docMode === 'slides' ? 'Export PPTX' : 'Export DOCX';
    if (workspace === 'audio') return 'Export WAV';
    if (workspace === 'video') return 'Export WebM';
    if (workspace === 'converter') return `Export ${imageEdit.format.toUpperCase()}`;
    return 'Export';
  })();

  const contextTools = (() => {
    if (workspace === 'pdf') {
      return (
        <div className="flex items-center gap-1 bg-white/[0.04] border border-white/[0.08] rounded-lg p-0.5">
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => setPdfZoom((z) => Math.max(60, z - 15))}
            className="w-7 h-7 rounded-md flex items-center justify-center text-[#9A9AA6] hover:text-white hover:bg-white/[0.07]"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <span className="text-xs font-mono tabular-nums text-[#E4E4EC] px-2 min-w-[48px] text-center">
            {pdfZoom}%
          </span>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => setPdfZoom((z) => Math.min(180, z + 15))}
            className="w-7 h-7 rounded-md flex items-center justify-center text-[#9A9AA6] hover:text-white hover:bg-white/[0.07]"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      );
    }
    if (workspace === 'docs') {
      return (
        <div className="flex items-center gap-1 bg-white/[0.04] border border-white/[0.08] rounded-lg p-0.5">
          <button
            type="button"
            onClick={() => setDocMode('document')}
            className={`h-7 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              docMode === 'document'
                ? 'bg-indigo-500/25 text-white'
                : 'text-[#8C8C9A] hover:text-white'
            }`}
          >
            Document
          </button>
          <button
            type="button"
            onClick={() => setDocMode('slides')}
            className={`h-7 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              docMode === 'slides'
                ? 'bg-indigo-500/25 text-white'
                : 'text-[#8C8C9A] hover:text-white'
            }`}
          >
            Slides
          </button>
        </div>
      );
    }
    if (workspace === 'converter') {
      return (
        <div className="flex items-center gap-1 bg-white/[0.04] border border-white/[0.08] rounded-lg p-0.5">
          {(['png', 'jpeg', 'webp'] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => setImageEdit((prev) => ({ ...prev, format: fmt }))}
              className={`h-7 px-2.5 rounded-md text-[11px] font-mono uppercase transition-colors ${
                imageEdit.format === fmt
                  ? 'bg-indigo-500/25 text-white'
                  : 'text-[#8C8C9A] hover:text-white'
              }`}
            >
              {fmt}
            </button>
          ))}
        </div>
      );
    }
    return null;
  })();

  return (
    <div className="h-screen w-screen flex bg-[#0A0A0F] text-[#F4F4F6] overflow-hidden">
      <IconDock
        activeWorkspace={workspace}
        onSelect={(id) => setWorkspace(id)}
        inspectorOpen={inspectorOpen}
        onToggleInspector={() => setInspectorOpen((o) => !o)}
        onOpenAi={() => setAiOpen(true)}
      />

      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <TopToolbar
          workspace={workspace}
          fileName={activeContext.fileName}
          metaText={toolbarMeta}
          contextTools={contextTools}
          onOpenAi={() => setAiOpen(true)}
          onOpenCloud={() => setCloudOpen(true)}
          onExport={
            workspace !== 'hub' &&
            workspace !== 'transmuter' &&
            workspace !== 'nodeflow' &&
            workspace !== 'spatial' &&
            workspace !== 'synth'
              ? () => void handleExport()
              : undefined
          }
          exportLabel={exportLabel}
          exportBusy={exportBusy}
          showInspectorToggle={workspace !== 'hub' && workspace !== 'spatial' && workspace !== 'synth'}
          inspectorOpen={inspectorOpen}
          onToggleInspector={() => setInspectorOpen((o) => !o)}
        />

        <div className="flex-1 min-h-0 relative overflow-hidden">
          <AnimatePresence mode="wait">
            <motion.div
              key={workspace}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="h-full w-full"
            >
              {workspace === 'hub' && (
                <UniversalDropHub
                  onOpenWorkspace={(ws, dm) => {
                    setWorkspace(ws);
                    if (dm) setDocMode(dm);
                  }}
                  onFileSelected={(file) => void routeIncomingFile(file)}
                  onOpenAi={() => setAiOpen(true)}
                  recentFiles={recentFiles}
                />
              )}

              {workspace === 'pdf' && (
                <PdfStudio
                  sources={pdfSources}
                  pages={pdfPages}
                  annotations={pdfAnnotations}
                  watermark={pdfWatermark}
                  zoom={pdfZoom}
                  inspectorOpen={inspectorOpen}
                  onUpdatePages={setPdfPages}
                  onUpdateAnnotations={setPdfAnnotations}
                  onUpdateWatermark={setPdfWatermark}
                  onAddPdfFile={handleAddPdfFile}
                  onExtractedTextChange={setPdfExtractedText}
                  onOpenAi={() => setAiOpen(true)}
                />
              )}

              {workspace === 'docs' && (
                <DocSlideForge
                  mode={docMode}
                  docHtml={docHtml}
                  onChangeDocHtml={setDocHtml}
                  slides={slides}
                  onChangeSlides={setSlides}
                  slideTheme={slideTheme}
                  onChangeSlideTheme={setSlideTheme}
                  deckTitle={deckTitle}
                  onChangeDeckTitle={setDeckTitle}
                  inspectorOpen={inspectorOpen}
                  onUploadDocx={handleUploadDocx}
                  onOpenAi={() => setAiOpen(true)}
                />
              )}

              {workspace === 'audio' && (
                <AudioDeck
                  audioBlob={audioBlob}
                  fileName={audioFileName}
                  effects={audioEffects}
                  inspectorOpen={inspectorOpen}
                  onUpdateEffects={setAudioEffects}
                  onAudioBufferReady={setAudioBuffer}
                  onDurationChange={setAudioDuration}
                  onUploadAudio={(file) => {
                    setAudioBlob(file);
                    setAudioFileName(file.name);
                    recordRecent(file.name, 'audio', formatBytes(file.size));
                  }}
                  onOpenAi={() => setAiOpen(true)}
                />
              )}

              {workspace === 'video' && (
                <VideoLab
                  videoFile={videoFile}
                  fileName={videoFileName}
                  grading={videoGrading}
                  captions={captions}
                  trimStart={videoTrim.start}
                  trimEnd={videoTrim.end}
                  inspectorOpen={inspectorOpen}
                  onUpdateGrading={setVideoGrading}
                  onUpdateCaptions={setCaptions}
                  onUpdateTrim={(start, end) => setVideoTrim({ start, end })}
                  onDurationChange={setVideoDuration}
                  onUploadVideo={(file) => {
                    setVideoFile(file);
                    setVideoFileName(file.name);
                    recordRecent(file.name, 'video', formatBytes(file.size));
                  }}
                  onOpenAi={() => setAiOpen(true)}
                  exportTriggerRef={videoExportRef}
                />
              )}

              {workspace === 'converter' && (
                <FormatConverter
                  imageSrc={imageSrc}
                  imageName={imageName}
                  imageEdit={imageEdit}
                  docHtml={docHtml}
                  slides={slides}
                  inspectorOpen={inspectorOpen}
                  onUpdateImageEdit={setImageEdit}
                  onUploadImage={handleUploadImage}
                  onExportImage={() => void handleExport()}
                  onExportDocx={() => void exportHtmlToDocx(docHtml, docFileName)}
                  onExportPptx={() => void exportSlidesToPptx(slides, slideTheme, deckTitle)}
                />
              )}

              {workspace === 'transmuter' && (
                <UniversalTransmuter
                  docHtml={docHtml}
                  docFileName={docFileName}
                  slides={slides}
                  slideTheme={slideTheme}
                  deckTitle={deckTitle}
                  imageSrc={imageSrc}
                  imageName={imageName}
                  imageEdit={imageEdit}
                  audioBuffer={audioBuffer}
                  audioFileName={audioFileName}
                  audioEffects={audioEffects}
                  inspectorOpen={inspectorOpen}
                  onOpenCloudModal={() => setCloudOpen(true)}
                  onNotify={notify}
                />
              )}

              {workspace === 'nodeflow' && (
                <NodeFlowCinema
                  nodes={flowNodes}
                  edges={flowEdges}
                  onChangeNodes={setFlowNodes}
                  onChangeEdges={setFlowEdges}
                  inspectorOpen={inspectorOpen}
                  onNotify={notify}
                />
              )}

              {workspace === 'spatial' && (
                <SpatialDeskOS
                  cards={spatialCards}
                  edges={spatialEdges}
                  onChangeCards={setSpatialCards}
                  onChangeEdges={setSpatialEdges}
                  onNotify={notify}
                />
              )}

              {workspace === 'synth' && (
                <ChronoSynth
                  patch={synthPatch}
                  onChangePatch={setSynthPatch}
                  onNotify={notify}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <UniversalDropOverlay visible={isDraggingFile} detectedFileName={draggedFileName} />

      <AiCommandPalette
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        workspace={workspace}
        activeFileName={activeContext.fileName}
        activeContextText={activeContext.text}
        mediaDurationSec={activeContext.duration}
        onApplyResult={handleApplyAiResult}
      />

      <CloudProjectsModal
        open={cloudOpen}
        onClose={() => setCloudOpen(false)}
        user={cloudUser}
        hasDriveToken={hasDriveToken}
        currentStudio={workspace === 'hub' ? 'docs' : workspace === 'docs' && docMode === 'slides' ? 'slides' : workspace}
        defaultProjectName={deckTitle || docFileName.replace(/\.[^.]+$/, '')}
        buildSnapshot={() => ({
          summary: `${slides.length} slides · ${flowNodes.length} FX nodes · ${spatialCards.length} spatial cards · ${synthPatch.bpm} BPM`,
          payload: {
            workspace,
            docMode,
            docHtml: docHtml.slice(0, 18000),
            deckTitle,
            slideTheme,
            slides: slides.map((s) => ({ ...s, imageUrl: undefined })).slice(0, 20),
            flowNodes,
            flowEdges,
            spatialCards: spatialCards.map((c) => ({ ...c, mediaUrl: undefined })).slice(0, 30),
            spatialEdges,
            synthPatch,
          },
        })}
        onRestoreSnapshot={(payload, name) => {
          if (typeof payload.docHtml === 'string') setDocHtml(payload.docHtml);
          if (typeof payload.deckTitle === 'string') setDeckTitle(payload.deckTitle);
          if (Array.isArray(payload.slides)) setSlides(payload.slides as SlideItem[]);
          if (Array.isArray(payload.flowNodes)) setFlowNodes(payload.flowNodes as FlowNode[]);
          if (Array.isArray(payload.flowEdges)) setFlowEdges(payload.flowEdges as FlowEdge[]);
          if (Array.isArray(payload.spatialCards)) setSpatialCards(payload.spatialCards as SpatialCard[]);
          if (Array.isArray(payload.spatialEdges)) setSpatialEdges(payload.spatialEdges as SpatialEdge[]);
          if (payload.synthPatch && typeof payload.synthPatch === 'object') {
            setSynthPatch(payload.synthPatch as SynthPatchState);
          }
          if (typeof payload.workspace === 'string') {
            setWorkspace(payload.workspace as WorkspaceId);
          }
          notify(`Restored project "${name}"`);
        }}
        onAuthChange={(user, token) => {
          setCloudUser(user);
          setHasDriveToken(Boolean(token));
        }}
        onNotify={notify}
      />

      {/* Non-blocking subtle status toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.18 }}
            role="status"
            className="fixed bottom-16 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#161622]/95 border border-white/[0.14] text-xs font-medium text-[#F4F4F6] shadow-[0_14px_40px_rgba(0,0,0,0.65)] backdrop-blur-xl whitespace-nowrap"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import {
  Download,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { CaptionCue, CinemaLutId, VideoGradingState } from '../types/studio';
import { CINEMA_FRAME_IMAGE } from '../utils/demoGenerators';
import {
  buildVideoFilterString,
  clampTrimRange,
  formatTimecode,
} from '../utils/studioLogic';
import { exportCaptionsSrt } from '../utils/exporters';

interface VideoLabProps {
  videoFile: File | null;
  fileName: string;
  grading: VideoGradingState;
  captions: CaptionCue[];
  trimStart: number;
  trimEnd: number;
  inspectorOpen: boolean;
  onUpdateGrading: (next: VideoGradingState) => void;
  onUpdateCaptions: (next: CaptionCue[]) => void;
  onUpdateTrim: (start: number, end: number) => void;
  onDurationChange: (sec: number) => void;
  onUploadVideo: (file: File) => void;
  onOpenAi: () => void;
  exportTriggerRef: React.MutableRefObject<(() => Promise<void>) | null>;
}

const LUT_OPTIONS: Array<{ id: CinemaLutId; name: string }> = [
  { id: 'none', name: 'Natural' },
  { id: 'obsidian', name: 'Obsidian' },
  { id: 'teal-amber', name: 'Teal & Amber' },
  { id: 'matte-film', name: 'Matte Film' },
  { id: 'mono-noir', name: 'Mono Noir' },
  { id: 'warm-tungsten', name: 'Tungsten' },
];

export function VideoLab({
  videoFile,
  fileName,
  grading,
  captions,
  trimStart,
  trimEnd,
  inspectorOpen,
  onUpdateGrading,
  onUpdateCaptions,
  onUpdateTrim,
  onDurationChange,
  onUploadVideo,
  onOpenAi,
  exportTriggerRef,
}: VideoLabProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const posterImgRef = useRef<HTMLImageElement | null>(null);
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [playhead, setPlayhead] = useState(0);
  const [duration, setDuration] = useState(12);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [posterReady, setPosterReady] = useState(false);
  const [newCaptionText, setNewCaptionText] = useState('');
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  // Load fallback cinema poster image for instant animated Ken Burns stage preview
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      posterImgRef.current = img;
      setPosterReady(true);
    };
    img.src = CINEMA_FRAME_IMAGE;
  }, []);

  // Load uploaded video object URL
  useEffect(() => {
    if (!videoFile) {
      setVideoUrl(null);
      setDuration(12);
      onDurationChange(12);
      return;
    }
    const url = URL.createObjectURL(videoFile);
    setVideoUrl(url);
    return () => URL.revokeObjectURL(url);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoFile]);

  // Draw compositor frame onto HTML5 Canvas
  const drawFrame = (timeSec: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#050508';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.filter = buildVideoFilterString(grading);

    const videoEl = videoRef.current;
    if (videoEl && videoUrl && videoEl.readyState >= 2) {
      const vw = videoEl.videoWidth || w;
      const vh = videoEl.videoHeight || h;
      const scale = Math.min(w / vw, h / vh);
      const dw = vw * scale;
      const dh = vh * scale;
      ctx.drawImage(videoEl, (w - dw) / 2, (h - dh) / 2, dw, dh);
    } else if (posterImgRef.current) {
      // Smooth Ken Burns slow cinematic dolly over our generated gallery interior
      const progress = duration > 0 ? Math.min(1, timeSec / duration) : 0;
      const zoom = 1.0 + progress * 0.14;
      const panX = (progress - 0.5) * -38;
      const img = posterImgRef.current;
      const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight) * zoom;
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      ctx.drawImage(img, (w - dw) / 2 + panX, (h - dh) / 2, dw, dh);
    }
    ctx.restore();

    // Subtle film vignette overlay
    if (grading.vignette > 0.01) {
      const grad = ctx.createRadialGradient(w / 2, h / 2, w * 0.25, w / 2, h / 2, w * 0.72);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, `rgba(0,0,0,${Math.min(0.85, grading.vignette * 0.8)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    // Active caption overlay burned directly onto canvas compositor
    const activeCue = captions.find((c) => timeSec >= c.start && timeSec <= c.end);
    if (activeCue) {
      ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const maxWidth = w * 0.82;
      const metrics = ctx.measureText(activeCue.text);
      const boxW = Math.min(maxWidth + 36, metrics.width + 40);
      const boxH = 54;
      const bx = (w - boxW) / 2;
      const by = h - 86;

      ctx.fillStyle = 'rgba(10, 10, 15, 0.78)';
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 10);
      ctx.fill();

      ctx.fillStyle = '#F4F4F6';
      ctx.fillText(activeCue.text, w / 2, by + boxH / 2, maxWidth);
    }
  };

  // Continuous render loop while playing, single frame update when scrubbed/graded
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;

      if (isPlaying) {
        if (videoRef.current && videoUrl) {
          const cur = videoRef.current.currentTime;
          if (cur >= trimEnd) {
            videoRef.current.pause();
            videoRef.current.currentTime = trimStart;
            setPlayhead(trimStart);
            setIsPlaying(false);
          } else {
            setPlayhead(cur);
          }
          drawFrame(cur);
        } else {
          setPlayhead((prev) => {
            const next = prev + dt;
            if (next >= trimEnd) {
              setIsPlaying(false);
              drawFrame(trimStart);
              return trimStart;
            }
            drawFrame(next);
            return next;
          });
        }
        rafId = requestAnimationFrame(tick);
      } else {
        drawFrame(playhead);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, playhead, grading, captions, trimStart, trimEnd, videoUrl, duration, posterReady]);

  // Real WebM clip export via Canvas captureStream + MediaRecorder
  useEffect(() => {
    exportTriggerRef.current = async () => {
      const canvas = canvasRef.current;
      if (!canvas || typeof MediaRecorder === 'undefined') {
        setExportStatus('WebM recording is not supported in this browser.');
        return;
      }

      setExportStatus('Recording graded clip…');
      const stream = canvas.captureStream(30);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      const chunks: BlobPart[] = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      await new Promise<void>((resolve) => {
        recorder.onstop = () => {
          const blob = new Blob(chunks, { type: 'video/webm' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = fileName.replace(/\.[^.]+$/, '') + '-graded.webm';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 4000);
          resolve();
        };

        recorder.start();
        const recordSpanSec = Math.min(4, Math.max(1.5, trimEnd - trimStart));
        const startPerf = performance.now();
        const renderExport = () => {
          const elapsed = (performance.now() - startPerf) / 1000;
          const t = Math.min(trimEnd, trimStart + elapsed);
          if (videoRef.current && videoUrl) {
            videoRef.current.currentTime = t;
          }
          drawFrame(t);
          if (elapsed < recordSpanSec) {
            requestAnimationFrame(renderExport);
          } else {
            recorder.stop();
          }
        };
        requestAnimationFrame(renderExport);
      });

      setExportStatus('Exported WebM clip.');
      setTimeout(() => setExportStatus(null), 2600);
    };
  });

  const seekTo = (t: number) => {
    const clamped = Math.max(0, Math.min(duration, t));
    setPlayhead(clamped);
    if (videoRef.current && videoUrl) {
      videoRef.current.currentTime = clamped;
    }
    drawFrame(clamped);
  };

  const togglePlay = () => {
    if (isPlaying) {
      videoRef.current?.pause();
      setIsPlaying(false);
    } else {
      const startFrom = playhead >= trimEnd || playhead < trimStart ? trimStart : playhead;
      seekTo(startFrom);
      if (videoRef.current && videoUrl) {
        void videoRef.current.play();
      }
      setIsPlaying(true);
    }
  };

  const handleTimelineScrub = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = timelineRef.current?.getBoundingClientRect();
    if (!rect || duration <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekTo(ratio * duration);
  };

  const addCaptionAtPlayhead = () => {
    const txt = newCaptionText.trim();
    if (!txt) return;
    const start = Number(playhead.toFixed(1));
    const end = Number(Math.min(duration, start + 3).toFixed(1));
    onUpdateCaptions([
      ...captions,
      { id: `cap-${Date.now()}`, start, end, text: txt },
    ]);
    setNewCaptionText('');
  };

  const startPct = duration > 0 ? (trimStart / duration) * 100 : 0;
  const endPct = duration > 0 ? (trimEnd / duration) * 100 : 100;
  const playheadPct = duration > 0 ? (playhead / duration) * 100 : 0;

  return (
    <div className="flex h-full w-full overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*,.mp4,.webm,.mov"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUploadVideo(f);
          e.target.value = '';
        }}
      />
      {videoUrl && (
        <video
          ref={videoRef}
          src={videoUrl}
          playsInline
          muted={false}
          className="hidden"
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration || 12;
            setDuration(d);
            onDurationChange(d);
            onUpdateTrim(0, Number(d.toFixed(2)));
          }}
        />
      )}

      {/* Center Video Monitor + Magnetic Timeline */}
      <main className="flex-1 h-full flex flex-col overflow-hidden studio-canvas-grid pb-[58px] md:pb-0">
        {/* Monitor Stage */}
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-4 sm:p-6 gap-3">
          <div className="relative w-full max-w-[920px] aspect-video rounded-xl overflow-hidden bg-black border border-white/[0.1] shadow-[0_28px_80px_rgba(0,0,0,0.75)]">
            <canvas
              ref={canvasRef}
              width={1280}
              height={720}
              data-testid="video-compositor-canvas"
              className="w-full h-full block object-contain"
            />
            {exportStatus && (
              <div className="absolute top-3 right-3 px-3 py-1.5 rounded-lg bg-black/80 border border-white/15 text-xs text-white">
                {exportStatus}
              </div>
            )}
          </div>

          {/* Transport Bar */}
          <div className="w-full max-w-[920px] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause video' : 'Play video'}
                className="h-8 px-4 rounded-lg bg-[#6366F1] hover:bg-[#5558E6] text-white text-xs font-semibold flex items-center gap-1.5"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>
              <span className="font-mono tabular-nums text-xs text-[#C8C8D4] px-2">
                {formatTimecode(playhead)} / {formatTimecode(duration)}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => exportCaptionsSrt(captions, fileName)}
                className="h-8 px-3 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-xs text-[#D4D4DC] flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>SRT</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-8 px-3 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-xs text-[#D4D4DC] flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Load Video</span>
              </button>
            </div>
          </div>
        </div>

        {/* Magnetic Timeline Dock */}
        <div className="shrink-0 h-[168px] bg-[#0B0B12] border-t border-white/[0.08] px-4 sm:px-6 py-3 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-[11px] text-[#8C8C9A]">
            <span>Timeline · {fileName}</span>
            <span className="font-mono tabular-nums">
              In {formatTimecode(trimStart)} · Out {formatTimecode(trimEnd)}
            </span>
          </div>

          <div
            ref={timelineRef}
            onClick={handleTimelineScrub}
            className="relative flex-1 rounded-xl bg-[#12121C] border border-white/[0.07] overflow-hidden cursor-pointer flex flex-col justify-center gap-2 px-0 py-2"
          >
            {/* Video Track Bar */}
            <div className="relative h-9 mx-0">
              <div
                className="absolute top-0 bottom-0 rounded-md bg-indigo-500/22 border border-indigo-400/50 flex items-center px-3 text-[11px] font-medium text-indigo-100 truncate"
                style={{ left: `${startPct}%`, right: `${100 - endPct}%` }}
              >
                {fileName}
              </div>
            </div>

            {/* Caption Track Bar */}
            <div className="relative h-7">
              {captions.map((cue) => {
                const l = (cue.start / duration) * 100;
                const w = Math.max(2, ((cue.end - cue.start) / duration) * 100);
                return (
                  <div
                    key={cue.id}
                    style={{ left: `${l}%`, width: `${w}%` }}
                    className="absolute top-0 bottom-0 rounded bg-sky-500/20 border border-sky-400/40 px-1.5 flex items-center text-[10px] text-sky-100 truncate"
                  >
                    {cue.text}
                  </div>
                );
              })}
            </div>

            {/* Playhead Needle */}
            <div
              aria-hidden="true"
              style={{ left: `${playheadPct}%` }}
              className="pointer-events-none absolute top-0 bottom-0 w-[2px] bg-[#F4F4F6] shadow-[0_0_10px_rgba(255,255,255,0.65)] z-20"
            />
          </div>

          {/* Trim sliders */}
          <div className="grid grid-cols-2 gap-4 text-[11px] text-[#8C8C9A]">
            <label className="flex items-center gap-2">
              <span className="shrink-0">In</span>
              <input
                type="range"
                min={0}
                max={duration}
                step={0.1}
                value={trimStart}
                onChange={(e) => {
                  const next = clampTrimRange(Number(e.target.value), trimEnd, duration, 0.5);
                  onUpdateTrim(next.start, next.end);
                }}
                className="studio-slider"
              />
            </label>
            <label className="flex items-center gap-2">
              <span className="shrink-0">Out</span>
              <input
                type="range"
                min={0}
                max={duration}
                step={0.1}
                value={trimEnd}
                onChange={(e) => {
                  const next = clampTrimRange(trimStart, Number(e.target.value), duration, 0.5);
                  onUpdateTrim(next.start, next.end);
                }}
                className="studio-slider"
              />
            </label>
          </div>
        </div>
      </main>

      {/* Right Color Grading & Captions Inspector */}
      {inspectorOpen && (
        <aside
          aria-label="Video Inspector"
          className="hidden md:flex flex-col w-[290px] shrink-0 h-full bg-[#0D0D14] border-l border-white/[0.08] overflow-y-auto p-4 space-y-5"
        >
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-[#F4F4F6]">Cinema LUTs</h2>
              <button
                type="button"
                onClick={() =>
                  onUpdateGrading({
                    exposure: 1,
                    contrast: 1,
                    saturation: 1,
                    temperature: 0,
                    vignette: 0.25,
                    lut: 'none',
                  })
                }
                aria-label="Reset color grading"
                className="text-[11px] text-[#8C8C9A] hover:text-white flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" /> Reset
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {LUT_OPTIONS.map((lut) => (
                <button
                  key={lut.id}
                  type="button"
                  onClick={() => onUpdateGrading({ ...grading, lut: lut.id })}
                  className={`h-8 px-2.5 rounded-lg text-xs border transition-colors ${
                    grading.lut === lut.id
                      ? 'bg-indigo-500/20 border-indigo-400/50 text-white'
                      : 'bg-white/[0.03] border-white/[0.08] text-[#B4B4C2] hover:bg-white/[0.07]'
                  }`}
                >
                  {lut.name}
                </button>
              ))}
            </div>
          </section>

          <div className="h-px bg-white/[0.07]" />

          <section className="space-y-3.5">
            <h2 className="text-xs font-semibold text-[#F4F4F6]">Color grading</h2>
            {[
              { label: 'Exposure', key: 'exposure' as const, min: 0.5, max: 1.6, step: 0.02, val: grading.exposure.toFixed(2) },
              { label: 'Contrast', key: 'contrast' as const, min: 0.5, max: 1.8, step: 0.02, val: grading.contrast.toFixed(2) },
              { label: 'Saturation', key: 'saturation' as const, min: 0, max: 2, step: 0.05, val: grading.saturation.toFixed(2) },
              { label: 'Temperature', key: 'temperature' as const, min: -40, max: 40, step: 2, val: `${grading.temperature}` },
              { label: 'Vignette', key: 'vignette' as const, min: 0, max: 1, step: 0.05, val: `${Math.round(grading.vignette * 100)}%` },
            ].map((ctrl) => (
              <label key={ctrl.key} className="block space-y-1.5">
                <div className="flex justify-between text-[11px] text-[#8C8C9A]">
                  <span>{ctrl.label}</span>
                  <span className="font-mono tabular-nums">{ctrl.val}</span>
                </div>
                <input
                  type="range"
                  min={ctrl.min}
                  max={ctrl.max}
                  step={ctrl.step}
                  value={grading[ctrl.key]}
                  onChange={(e) =>
                    onUpdateGrading({ ...grading, [ctrl.key]: Number(e.target.value) })
                  }
                  className="studio-slider"
                />
              </label>
            ))}
          </section>

          <div className="h-px bg-white/[0.07]" />

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-[#F4F4F6]">Captions</h2>
              <button
                type="button"
                onClick={onOpenAi}
                className="text-[11px] text-indigo-300 hover:text-indigo-200 flex items-center gap-1"
              >
                <Sparkles className="w-3 h-3" /> Auto-draft
              </button>
            </div>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={newCaptionText}
                onChange={(e) => setNewCaptionText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') addCaptionAtPlayhead();
                }}
                placeholder={`Add at ${formatTimecode(playhead, false)}…`}
                className="flex-1 h-8 px-2.5 rounded-lg bg-[#151520] border border-white/[0.08] text-xs text-[#F4F4F6] focus:outline-none focus:border-indigo-400"
              />
              <button
                type="button"
                onClick={addCaptionAtPlayhead}
                aria-label="Add caption cue"
                className="w-8 h-8 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] flex items-center justify-center text-[#F4F4F6]"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-1.5 max-h-[180px] overflow-y-auto">
              {captions.map((cue) => (
                <div
                  key={cue.id}
                  className="p-2 rounded-lg bg-white/[0.03] border border-white/[0.06] flex items-start justify-between gap-2 text-[11px]"
                >
                  <button
                    type="button"
                    onClick={() => seekTo(cue.start)}
                    className="text-left flex-1 min-w-0"
                  >
                    <span className="font-mono tabular-nums text-indigo-300 block">
                      {formatTimecode(cue.start)} – {formatTimecode(cue.end)}
                    </span>
                    <span className="text-[#D4D4DC] line-clamp-2">{cue.text}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateCaptions(captions.filter((c) => c.id !== cue.id))
                    }
                    aria-label={`Remove caption ${cue.text}`}
                    className="text-[#7D7D8C] hover:text-rose-300 pt-0.5"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        </aside>
      )}
    </div>
  );
}

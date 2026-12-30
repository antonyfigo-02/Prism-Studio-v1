import { useEffect, useRef, useState } from 'react';
import WaveSurfer from 'wavesurfer.js';
import {
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  Sparkles,
  Upload,
  Volume2,
} from 'lucide-react';
import type { AudioEffectsState } from '../types/studio';
import { clampTrimRange, formatTimecode } from '../utils/studioLogic';

interface AudioDeckProps {
  audioBlob: Blob | null;
  fileName: string;
  effects: AudioEffectsState;
  inspectorOpen: boolean;
  onUpdateEffects: (next: AudioEffectsState) => void;
  onAudioBufferReady: (buffer: AudioBuffer | null) => void;
  onDurationChange: (sec: number) => void;
  onUploadAudio: (file: File) => void;
  onOpenAi: () => void;
}

function createReverbImpulse(ctx: AudioContext, duration = 1.6, decay = 2.4): AudioBuffer {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * duration);
  const impulse = ctx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
  }
  return impulse;
}

export function AudioDeck({
  audioBlob,
  fileName,
  effects,
  inspectorOpen,
  onUpdateEffects,
  onAudioBufferReady,
  onDurationChange,
  onUploadAudio,
  onOpenAi,
}: AudioDeckProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<WaveSurfer | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const trimTrackRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const webAudioRef = useRef<{
    ctx: AudioContext;
    low: BiquadFilterNode;
    mid: BiquadFilterNode;
    high: BiquadFilterNode;
    dry: GainNode;
    wet: GainNode;
    master: GainNode;
  } | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(14);
  const [waveformZoom, setWaveformZoom] = useState(1);
  const [draggingHandle, setDraggingHandle] = useState<'start' | 'end' | null>(null);

  // Initialize WaveSurfer + Web Audio 3-band EQ & reverb graph
  useEffect(() => {
    if (!audioBlob || !containerRef.current) return;

    const objectUrl = URL.createObjectURL(audioBlob);
    const mediaEl = new Audio(objectUrl);
    mediaEl.crossOrigin = 'anonymous';
    mediaEl.preload = 'auto';
    audioElRef.current = mediaEl;

    // Build Web Audio graph lazily when safe
    const connectGraph = () => {
      if (webAudioRef.current) return;
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        const source = ctx.createMediaElementSource(mediaEl);
        const low = ctx.createBiquadFilter();
        low.type = 'lowshelf';
        low.frequency.value = 180;
        low.gain.value = effects.lowGain;

        const mid = ctx.createBiquadFilter();
        mid.type = 'peaking';
        mid.frequency.value = 1200;
        mid.Q.value = 1;
        mid.gain.value = effects.midGain;

        const high = ctx.createBiquadFilter();
        high.type = 'highshelf';
        high.frequency.value = 6000;
        high.gain.value = effects.highGain;

        const convolver = ctx.createConvolver();
        convolver.buffer = createReverbImpulse(ctx);

        const dry = ctx.createGain();
        const wet = ctx.createGain();
        dry.gain.value = 1 - effects.reverbMix * 0.5;
        wet.gain.value = effects.reverbMix * 0.65;

        const master = ctx.createGain();
        master.gain.value = effects.volume;

        source.connect(low);
        low.connect(mid);
        mid.connect(high);
        high.connect(dry);
        high.connect(convolver);
        convolver.connect(wet);
        dry.connect(master);
        wet.connect(master);
        master.connect(ctx.destination);

        webAudioRef.current = { ctx, low, mid, high, dry, wet, master };
      } catch {
        // Fallback to direct media element playback if browser blocks audio node graph
      }
    };

    const canvas = document.createElement('canvas');
    const cctx = canvas.getContext('2d');
    let waveGrad: string | CanvasGradient = '#3A3A52';
    let progGrad: string | CanvasGradient = '#6366F1';
    if (cctx) {
      waveGrad = cctx.createLinearGradient(0, 0, 0, 180);
      waveGrad.addColorStop(0, '#4F5280');
      waveGrad.addColorStop(0.5, '#343652');
      waveGrad.addColorStop(1, '#232438');

      progGrad = cctx.createLinearGradient(0, 0, 0, 180);
      progGrad.addColorStop(0, '#A5B4FC');
      progGrad.addColorStop(0.5, '#6366F1');
      progGrad.addColorStop(1, '#38BDF8');
    }

    const ws = WaveSurfer.create({
      container: containerRef.current,
      media: mediaEl,
      waveColor: waveGrad,
      progressColor: progGrad,
      cursorColor: '#F4F4F6',
      cursorWidth: 2,
      barWidth: 3,
      barGap: 2,
      barRadius: 3,
      height: 170,
      normalize: true,
    });
    wsRef.current = ws;

    ws.on('ready', () => {
      const dur = ws.getDuration() || 1;
      setDuration(dur);
      onDurationChange(dur);
      onUpdateEffects({
        ...effects,
        trimStart: 0,
        trimEnd: Number(dur.toFixed(2)),
      });
    });
    ws.on('play', () => {
      connectGraph();
      if (webAudioRef.current?.ctx.state === 'suspended') {
        void webAudioRef.current.ctx.resume();
      }
      setIsPlaying(true);
    });
    ws.on('pause', () => setIsPlaying(false));
    ws.on('finish', () => setIsPlaying(false));
    ws.on('timeupdate', (t) => setCurrentTime(t));

    // Also decode AudioBuffer for OfflineAudioContext WAV bounce
    void audioBlob
      .arrayBuffer()
      .then((ab) => {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const decodeCtx = new AudioCtx();
        return decodeCtx.decodeAudioData(ab).finally(() => void decodeCtx.close());
      })
      .then((decoded) => onAudioBufferReady(decoded))
      .catch(() => onAudioBufferReady(null));

    return () => {
      ws.destroy();
      wsRef.current = null;
      if (webAudioRef.current) {
        void webAudioRef.current.ctx.close();
        webAudioRef.current = null;
      }
      URL.revokeObjectURL(objectUrl);
    };
    // Only rebuild graph when source audio file changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioBlob]);

  // Apply real-time EQ, reverb, speed, and volume updates
  useEffect(() => {
    const graph = webAudioRef.current;
    if (graph) {
      graph.low.gain.value = effects.lowGain;
      graph.mid.gain.value = effects.midGain;
      graph.high.gain.value = effects.highGain;
      graph.dry.gain.value = 1 - effects.reverbMix * 0.5;
      graph.wet.gain.value = effects.reverbMix * 0.65;
      graph.master.gain.value = effects.volume;
    }
    if (audioElRef.current) {
      audioElRef.current.playbackRate = effects.playbackRate;
      audioElRef.current.volume = Math.min(1, effects.volume);
    }
  }, [effects]);

  // Respect trimEnd during playback
  useEffect(() => {
    if (isPlaying && effects.trimEnd > 0 && currentTime >= effects.trimEnd) {
      wsRef.current?.pause();
      wsRef.current?.setTime(effects.trimStart);
    }
  }, [currentTime, isPlaying, effects.trimStart, effects.trimEnd]);

  // Waveform horizontal zoom
  useEffect(() => {
    try {
      wsRef.current?.zoom(waveformZoom > 1 ? waveformZoom * 40 : 0);
    } catch {
      // Safe before ready
    }
  }, [waveformZoom]);

  // Pointer drag for trim markers
  useEffect(() => {
    if (!draggingHandle) return;
    const onMove = (e: PointerEvent) => {
      const rect = trimTrackRef.current?.getBoundingClientRect();
      if (!rect || duration <= 0) return;
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const t = ratio * duration;
      const next =
        draggingHandle === 'start'
          ? clampTrimRange(t, effects.trimEnd, duration, 0.3)
          : clampTrimRange(effects.trimStart, t, duration, 0.3);
      onUpdateEffects({ ...effects, trimStart: next.start, trimEnd: next.end });
    };
    const onUp = () => setDraggingHandle(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [draggingHandle, duration, effects, onUpdateEffects]);

  const startPct = duration > 0 ? (effects.trimStart / duration) * 100 : 0;
  const endPct = duration > 0 ? (effects.trimEnd / duration) * 100 : 100;

  const togglePlay = () => {
    const ws = wsRef.current;
    if (!ws) return;
    if (!isPlaying && (currentTime < effects.trimStart || currentTime >= effects.trimEnd)) {
      ws.setTime(effects.trimStart);
    }
    void ws.playPause();
  };

  const resetEffects = () => {
    onUpdateEffects({
      lowGain: 0,
      midGain: 0,
      highGain: 0,
      playbackRate: 1,
      fadeInSec: 0,
      fadeOutSec: 0,
      reverbMix: 0,
      volume: 1,
      trimStart: 0,
      trimEnd: Number(duration.toFixed(2)),
    });
  };

  return (
    <div className="flex h-full w-full overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.ogg,.m4a"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUploadAudio(f);
          e.target.value = '';
        }}
      />

      {/* Center Audio Stage */}
      <main className="flex-1 h-full overflow-y-auto studio-canvas-grid p-6 sm:p-10 pb-24 md:pb-10 flex flex-col justify-center items-center">
        <div className="w-full max-w-[980px] space-y-6">
          {/* Header Readout */}
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs text-[#8C8C9A]">Active audio master</p>
              <h2 className="text-xl sm:text-2xl font-semibold text-[#F4F4F6] tracking-tight truncate max-w-md">
                {fileName}
              </h2>
            </div>
            <div className="flex items-center gap-5 font-mono tabular-nums">
              <div className="text-right">
                <p className="text-[10px] text-[#7D7D8C]">Playhead</p>
                <p className="text-lg font-semibold text-[#F4F4F6]">{formatTimecode(currentTime)}</p>
              </div>
              <div className="text-right">
                <p className="text-[10px] text-[#7D7D8C]">Selection</p>
                <p className="text-lg font-semibold text-indigo-300">
                  {formatTimecode(Math.max(0, effects.trimEnd - effects.trimStart))}
                </p>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-9 px-3.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.1] text-xs font-sans font-medium text-[#F4F4F6] flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Load Audio</span>
              </button>
            </div>
          </div>

          {/* Glowing Waveform Deck */}
          <div className="rounded-2xl bg-[#0E0E17] border border-white/[0.09] p-6 shadow-[0_28px_80px_rgba(0,0,0,0.65)] space-y-4">
            <div className="relative" ref={trimTrackRef}>
              <div
                ref={containerRef}
                data-testid="audio-waveform"
                className="w-full min-h-[170px] rounded-xl overflow-hidden"
              />

              {/* Trimmed-out dim scrims */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 bottom-0 left-0 bg-black/55 rounded-l-xl"
                style={{ width: `${startPct}%` }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 bottom-0 right-0 bg-black/55 rounded-r-xl"
                style={{ left: `${endPct}%` }}
              />

              {/* Active Trim Region Handles */}
              <div
                role="slider"
                tabIndex={0}
                aria-label="Trim start handle"
                aria-valuemin={0}
                aria-valuemax={duration}
                aria-valuenow={effects.trimStart}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setDraggingHandle('start');
                }}
                style={{ left: `${startPct}%` }}
                className="absolute top-0 bottom-0 w-2 -translate-x-1/2 cursor-ew-resize group z-20 flex items-center justify-center"
              >
                <div className="w-[2px] h-full bg-indigo-400 shadow-[0_0_12px_rgba(129,140,248,0.85)]" />
                <span className="absolute -top-1.5 w-3.5 h-3.5 rounded-full bg-indigo-400 border-2 border-[#0E0E17]" />
              </div>
              <div
                role="slider"
                tabIndex={0}
                aria-label="Trim end handle"
                aria-valuemin={0}
                aria-valuemax={duration}
                aria-valuenow={effects.trimEnd}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setDraggingHandle('end');
                }}
                style={{ left: `${endPct}%` }}
                className="absolute top-0 bottom-0 w-2 -translate-x-1/2 cursor-ew-resize group z-20 flex items-center justify-center"
              >
                <div className="w-[2px] h-full bg-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.85)]" />
                <span className="absolute -top-1.5 w-3.5 h-3.5 rounded-full bg-sky-400 border-2 border-[#0E0E17]" />
              </div>
            </div>

            {/* Time Ruler & Transport */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-white/[0.07]">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    wsRef.current?.setTime(effects.trimStart);
                    setCurrentTime(effects.trimStart);
                  }}
                  aria-label="Jump to trim start"
                  className="w-9 h-9 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-[#D4D4DC] flex items-center justify-center"
                >
                  <SkipBack className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
                  className="h-9 px-5 rounded-lg bg-[#6366F1] hover:bg-[#5558E6] text-white text-xs font-semibold flex items-center gap-2 transition-colors"
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  <span>{isPlaying ? 'Pause' : 'Play Selection'}</span>
                </button>
                <button
                  type="button"
                  onClick={resetEffects}
                  aria-label="Reset audio controls"
                  className="h-9 px-3 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-xs text-[#9A9AA6] hover:text-white flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>

              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2 text-xs text-[#8C8C9A] whitespace-nowrap shrink-0">
                  <span>Waveform zoom</span>
                  <input
                    type="range"
                    min={1}
                    max={4}
                    step={0.5}
                    value={waveformZoom}
                    onChange={(e) => setWaveformZoom(Number(e.target.value))}
                    className="studio-slider w-24"
                  />
                </div>
                <div className="text-xs font-mono tabular-nums text-[#8C8C9A]">
                  {formatTimecode(effects.trimStart)} – {formatTimecode(effects.trimEnd)}
                </div>
              </div>
            </div>
          </div>

          {/* Inline 3-Band EQ Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            {[
              { label: 'Low EQ (180 Hz)', key: 'lowGain' as const, value: effects.lowGain },
              { label: 'Mid EQ (1.2 kHz)', key: 'midGain' as const, value: effects.midGain },
              { label: 'High EQ (6.0 kHz)', key: 'highGain' as const, value: effects.highGain },
            ].map((band) => (
              <div
                key={band.key}
                className="rounded-xl bg-[#101018] border border-white/[0.08] p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#C8C8D4] font-medium">{band.label}</span>
                  <span className="font-mono tabular-nums text-indigo-300">
                    {band.value > 0 ? `+${band.value}` : band.value} dB
                  </span>
                </div>
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={1}
                  value={band.value}
                  aria-label={band.label}
                  onChange={(e) =>
                    onUpdateEffects({ ...effects, [band.key]: Number(e.target.value) })
                  }
                  className="studio-slider"
                />
              </div>
            ))}
          </div>
        </div>
      </main>

      {/* Right Inspector */}
      {inspectorOpen && (
        <aside
          aria-label="Audio Inspector"
          className="hidden md:flex flex-col w-[280px] shrink-0 h-full bg-[#0D0D14] border-l border-white/[0.08] overflow-y-auto p-4 space-y-6"
        >
          <section className="space-y-4">
            <h2 className="text-xs font-semibold text-[#F4F4F6]">Dynamics & time</h2>
            <label className="block space-y-1.5">
              <div className="flex justify-between text-[11px] text-[#8C8C9A]">
                <span className="flex items-center gap-1">
                  <Volume2 className="w-3 h-3" /> Master gain
                </span>
                <span className="font-mono tabular-nums">{Math.round(effects.volume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={effects.volume}
                onChange={(e) => onUpdateEffects({ ...effects, volume: Number(e.target.value) })}
                className="studio-slider"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-[11px] text-[#8C8C9A]">
                <span>Pitch / speed</span>
                <span className="font-mono tabular-nums">{effects.playbackRate.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2}
                step={0.05}
                value={effects.playbackRate}
                onChange={(e) =>
                  onUpdateEffects({ ...effects, playbackRate: Number(e.target.value) })
                }
                className="studio-slider"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-[11px] text-[#8C8C9A]">
                <span>Reverb mix</span>
                <span className="font-mono tabular-nums">
                  {Math.round(effects.reverbMix * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={effects.reverbMix}
                onChange={(e) =>
                  onUpdateEffects({ ...effects, reverbMix: Number(e.target.value) })
                }
                className="studio-slider"
              />
            </label>
          </section>

          <div className="h-px bg-white/[0.07]" />

          <section className="space-y-4">
            <h2 className="text-xs font-semibold text-[#F4F4F6]">Envelope fades</h2>
            <label className="block space-y-1.5">
              <div className="flex justify-between text-[11px] text-[#8C8C9A]">
                <span>Fade in</span>
                <span className="font-mono tabular-nums">{effects.fadeInSec.toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min={0}
                max={4}
                step={0.1}
                value={effects.fadeInSec}
                onChange={(e) =>
                  onUpdateEffects({ ...effects, fadeInSec: Number(e.target.value) })
                }
                className="studio-slider"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-[11px] text-[#8C8C9A]">
                <span>Fade out</span>
                <span className="font-mono tabular-nums">{effects.fadeOutSec.toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min={0}
                max={4}
                step={0.1}
                value={effects.fadeOutSec}
                onChange={(e) =>
                  onUpdateEffects({ ...effects, fadeOutSec: Number(e.target.value) })
                }
                className="studio-slider"
              />
            </label>
          </section>

          <div className="h-px bg-white/[0.07]" />

          <section className="space-y-2.5">
            <h2 className="text-xs font-semibold text-[#F4F4F6]">Show notes & captions</h2>
            <button
              type="button"
              onClick={onOpenAi}
              className="w-full h-9 px-3 rounded-lg bg-indigo-500/14 hover:bg-indigo-500/22 border border-indigo-400/30 text-indigo-200 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Generate Show Notes</span>
            </button>
          </section>
        </aside>
      )}
    </div>
  );
}

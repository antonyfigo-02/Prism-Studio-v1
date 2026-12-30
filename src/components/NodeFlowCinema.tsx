import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Download,
  Maximize2,
  Mic,
  Minimize2,
  Pause,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import type { FlowEdge, FlowNode, NodeKind } from '../types/studio';
import { CINEMA_FRAME_IMAGE } from '../utils/demoGenerators';
import { triggerDownload } from '../utils/exporters';
import { computeBezierPath } from '../utils/studioLogic';

interface NodeFlowCinemaProps {
  nodes: FlowNode[];
  edges: FlowEdge[];
  onChangeNodes: (nodes: FlowNode[]) => void;
  onChangeEdges: (edges: FlowEdge[]) => void;
  inspectorOpen: boolean;
  onNotify: (msg: string) => void;
}

const NODE_WIDTH = 224;
const PORT_Y = 74;

const NODE_META: Record<NodeKind, { category: 'input' | 'fx' | 'ai' | 'output'; accent: string; label: string }> = {
  'input-image': { category: 'input', accent: '#38BDF8', label: 'Image Input' },
  'input-webcam': { category: 'input', accent: '#0EA5E9', label: 'Live Webcam' },
  'input-video': { category: 'input', accent: '#2DD4BF', label: 'Video Clip' },
  'input-procedural': { category: 'input', accent: '#22D3EE', label: 'Noise / Gradient' },
  'input-mic': { category: 'input', accent: '#10B981', label: 'Mic Audio Analyzer' },
  'fx-color': { category: 'fx', accent: '#818CF8', label: 'Color Grading' },
  'fx-crt': { category: 'fx', accent: '#F472B6', label: 'CRT / Glitch' },
  'fx-typo': { category: 'fx', accent: '#FBBF24', label: 'Kinetic Typography' },
  'fx-halftone': { category: 'fx', accent: '#A78BFA', label: 'Halftone / Pixelate' },
  'fx-bloom': { category: 'fx', accent: '#FB7185', label: 'Bloom Glow' },
  'fx-blend': { category: 'fx', accent: '#94A3B8', label: 'Blend Mixer' },
  'ai-restyle': { category: 'ai', accent: '#C084FC', label: 'AI Style Restyler' },
  'ai-automask': { category: 'ai', accent: '#E879F9', label: 'AI Auto-Mask FX' },
  'ai-describe': { category: 'ai', accent: '#60A5FA', label: 'AI Scene Describer' },
  'output-monitor': { category: 'output', accent: '#34D399', label: 'Live Monitor' },
};

export const NODEFLOW_PRESETS: Record<string, { label: string; nodes: FlowNode[]; edges: FlowEdge[] }> = {
  cyberpunk: {
    label: 'Cyberpunk Glitch Cam',
    nodes: [
      { id: 'n-src', kind: 'input-image', title: 'Gallery Frame', x: 60, y: 120, params: { source: 'demo' } },
      { id: 'n-color', kind: 'fx-color', title: 'Neon Noir LUT', x: 340, y: 60, params: { hue: -18, contrast: 128, saturation: 145, exposure: 108 } },
      { id: 'n-crt', kind: 'fx-crt', title: 'CRT Glitch Pass', x: 340, y: 290, params: { scanlines: 42, glitch: 28, chroma: 5 } },
      { id: 'n-typo', kind: 'fx-typo', title: 'Kinetic Title', x: 620, y: 110, params: { text: 'OMNISTUDIO // 2084', size: 32, speed: 60 } },
      { id: 'n-bloom', kind: 'fx-bloom', title: 'Bloom Glow', x: 620, y: 315, params: { intensity: 48 } },
      { id: 'n-out', kind: 'output-monitor', title: 'Live Monitor', x: 910, y: 155, params: {} },
    ],
    edges: [
      { id: 'e-1', from: 'n-src', to: 'n-color', color: '#38BDF8' },
      { id: 'e-2', from: 'n-color', to: 'n-crt', color: '#818CF8' },
      { id: 'e-3', from: 'n-crt', to: 'n-typo', color: '#F472B6' },
      { id: 'e-4', from: 'n-typo', to: 'n-bloom', color: '#FBBF24' },
      { id: 'e-5', from: 'n-bloom', to: 'n-out', color: '#34D399' },
    ],
  },
  audioViz: {
    label: 'Audio-Reactive Visualizer',
    nodes: [
      { id: 'n-proc', kind: 'input-procedural', title: 'Plasma Field', x: 70, y: 90, params: { speed: 65, hue: 215 } },
      { id: 'n-mic', kind: 'input-mic', title: 'Audio Spectrum', x: 70, y: 320, params: { gain: 70 } },
      { id: 'n-half', kind: 'fx-halftone', title: 'Pixel Matrix', x: 360, y: 120, params: { pixelate: 5 } },
      { id: 'n-bloom', kind: 'fx-bloom', title: 'Hologram Bloom', x: 640, y: 140, params: { intensity: 68 } },
      { id: 'n-out', kind: 'output-monitor', title: 'Live Monitor', x: 910, y: 145, params: {} },
    ],
    edges: [
      { id: 'e-a1', from: 'n-proc', to: 'n-half', color: '#22D3EE' },
      { id: 'e-a2', from: 'n-mic', to: 'n-bloom', color: '#10B981' },
      { id: 'e-a3', from: 'n-half', to: 'n-bloom', color: '#A78BFA' },
      { id: 'e-a4', from: 'n-bloom', to: 'n-out', color: '#34D399' },
    ],
  },
  aiArt: {
    label: 'AI Art Pipeline',
    nodes: [
      { id: 'n-src', kind: 'input-image', title: 'Source Plate', x: 60, y: 150, params: { source: 'demo' } },
      { id: 'n-desc', kind: 'ai-describe', title: 'AI Scene Describer', x: 335, y: 50, params: { palette: '#0A0A0F,#6366F1,#22D3EE,#F472B6', tags: 'obsidian,cinema,glass' } },
      { id: 'n-rest', kind: 'ai-restyle', title: 'AI Style Restyler', x: 335, y: 270, params: { prompt: 'Cyberpunk rain noir', tintHex: '#22D3EE', lookName: 'Pending' } },
      { id: 'n-mask', kind: 'ai-automask', title: 'AI Auto-Mask FX', x: 625, y: 155, params: { radius: 68, feather: 42 } },
      { id: 'n-out', kind: 'output-monitor', title: 'Live Monitor', x: 910, y: 155, params: {} },
    ],
    edges: [
      { id: 'e-p1', from: 'n-src', to: 'n-desc', color: '#38BDF8' },
      { id: 'e-p2', from: 'n-src', to: 'n-rest', color: '#38BDF8' },
      { id: 'e-p3', from: 'n-desc', to: 'n-mask', color: '#60A5FA' },
      { id: 'e-p4', from: 'n-rest', to: 'n-mask', color: '#C084FC' },
      { id: 'e-p5', from: 'n-mask', to: 'n-out', color: '#34D399' },
    ],
  },
};

function RotaryDial({
  label,
  value,
  min,
  max,
  color,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  color: string;
  onChange: (next: number) => void;
}) {
  const ratio = Math.max(0, Math.min(1, (value - min) / Math.max(1, max - min)));
  const angle = -135 + ratio * 270;

  const startDrag = (e: React.PointerEvent) => {
    e.stopPropagation();
    const startY = e.clientY;
    const startVal = value;
    const onMove = (me: PointerEvent) => {
      const delta = (startY - me.clientY) * ((max - min) / 140);
      onChange(Math.round(Math.max(min, Math.min(max, startVal + delta))));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div className="flex flex-col items-center gap-0.5 select-none">
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        onPointerDown={startDrag}
        className="relative w-9 h-9 rounded-full bg-[#171722] border border-white/[0.14] cursor-ns-resize flex items-center justify-center shadow-inner"
      >
        <div
          className="absolute inset-0 flex items-start justify-center pt-1 pointer-events-none"
          style={{ transform: `rotate(${angle}deg)` }}
        >
          <span className="w-1 h-2.5 rounded-full" style={{ backgroundColor: color }} />
        </div>
      </div>
      <span className="text-[9px] text-[#9A9AA6] uppercase tracking-wider">{label}</span>
    </div>
  );
}

export function NodeFlowCinema({
  nodes,
  edges,
  onChangeNodes,
  onChangeEdges,
  inspectorOpen,
  onNotify,
}: NodeFlowCinemaProps) {
  const [selectedId, setSelectedId] = useState<string>(nodes[0]?.id || 'n-out');
  const [pan, setPan] = useState({ x: 30, y: 30 });
  const [zoom, setZoom] = useState(0.88);
  const [playing, setPlaying] = useState(true);
  const [wipePct, setWipePct] = useState(50);
  const [fullscreen, setFullscreen] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [activePreset, setActivePreset] = useState<string>('cyberpunk');
  const [connectingFrom, setConnectingFrom] = useState<string | null>(null);
  const [cursorCanvas, setCursorCanvas] = useState({ x: 0, y: 0 });
  const [uploadedImg, setUploadedImg] = useState<string>(CINEMA_FRAME_IMAGE);
  const [webcamActive, setWebcamActive] = useState(false);
  const [micActive, setMicActive] = useState(false);

  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const monitorCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const srcImgRef = useRef<HTMLImageElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;
  const edgesRef = useRef(edges);
  edgesRef.current = edges;

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedId) || nodes[0] || null,
    [nodes, selectedId]
  );

  // Load source image
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      srcImgRef.current = img;
    };
    img.src = uploadedImg;
  }, [uploadedImg]);

  // Clean up media streams on unmount
  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const toggleWebcam = async () => {
    if (webcamActive) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setWebcamActive(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setWebcamActive(true);
      onNotify('Live webcam connected to NodeFlow input');
    } catch {
      onNotify('Webcam permission unavailable — using gallery frame source.');
    }
  };

  const toggleMic = async () => {
    if (micActive) {
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
      analyserRef.current = null;
      setMicActive(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      src.connect(analyser);
      analyserRef.current = analyser;
      setMicActive(true);
      onNotify('Live microphone audio analyzer active');
    } catch {
      onNotify('Microphone unavailable — using synthesized pulse envelope.');
    }
  };

  // Real-time 60fps pipeline renderer
  useEffect(() => {
    let raf = 0;
    const freqBuf = new Uint8Array(64);
    const start = performance.now();

    const drawFrame = (now: number) => {
      const t = (now - start) / 1000;
      const outCanvas = monitorCanvasRef.current;
      const baseCanvas = baseCanvasRef.current;
      if (!outCanvas || !baseCanvas) {
        if (playing) raf = requestAnimationFrame(drawFrame);
        return;
      }
      const w = outCanvas.width;
      const h = outCanvas.height;
      const outCtx = outCanvas.getContext('2d');
      const baseCtx = baseCanvas.getContext('2d');
      if (!outCtx || !baseCtx) return;

      const curNodes = nodesRef.current;
      const colorNode = curNodes.find((n) => n.kind === 'fx-color');
      const crtNode = curNodes.find((n) => n.kind === 'fx-crt');
      const typoNode = curNodes.find((n) => n.kind === 'fx-typo');
      const halfNode = curNodes.find((n) => n.kind === 'fx-halftone');
      const bloomNode = curNodes.find((n) => n.kind === 'fx-bloom');
      const procNode = curNodes.find((n) => n.kind === 'input-procedural');
      const restyleNode = curNodes.find((n) => n.kind === 'ai-restyle');
      const maskNode = curNodes.find((n) => n.kind === 'ai-automask');

      // Audio energy
      let audioLevel = 0.25 + 0.2 * Math.sin(t * 3.8);
      if (analyserRef.current) {
        analyserRef.current.getByteFrequencyData(freqBuf);
        let sum = 0;
        for (let i = 0; i < 16; i++) sum += freqBuf[i];
        audioLevel = Math.min(1, sum / (16 * 180));
      }

      // Draw original / base plate
      baseCtx.save();
      baseCtx.clearRect(0, 0, w, h);
      if (webcamActive && videoRef.current && videoRef.current.readyState >= 2) {
        baseCtx.drawImage(videoRef.current, 0, 0, w, h);
      } else if (procNode && !curNodes.some((n) => n.kind === 'input-image')) {
        const hueBase = Number(procNode.params.hue ?? 220);
        const speed = Number(procNode.params.speed ?? 60) / 50;
        const grad = baseCtx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, `hsl(${(hueBase + t * 25 * speed) % 360}, 78%, 22%)`);
        grad.addColorStop(0.5, `hsl(${(hueBase + 75 + t * 18 * speed) % 360}, 85%, 42%)`);
        grad.addColorStop(1, `hsl(${(hueBase + 155) % 360}, 75%, 16%)`);
        baseCtx.fillStyle = grad;
        baseCtx.fillRect(0, 0, w, h);
        for (let i = 0; i < 6; i++) {
          const cx = w * (0.2 + 0.6 * (0.5 + 0.45 * Math.sin(t * 0.9 * speed + i * 1.4)));
          const cy = h * (0.2 + 0.6 * (0.5 + 0.45 * Math.cos(t * 1.1 * speed + i * 1.1)));
          const rad = 55 + audioLevel * 110 + (i % 3) * 28;
          const rg = baseCtx.createRadialGradient(cx, cy, 4, cx, cy, rad);
          rg.addColorStop(0, `hsla(${(hueBase + i * 42) % 360}, 95%, 68%, 0.75)`);
          rg.addColorStop(1, 'rgba(0,0,0,0)');
          baseCtx.fillStyle = rg;
          baseCtx.fillRect(0, 0, w, h);
        }
      } else if (srcImgRef.current) {
        const img = srcImgRef.current;
        const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
        const dw = img.naturalWidth * scale;
        const dh = img.naturalHeight * scale;
        baseCtx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
      } else {
        baseCtx.fillStyle = '#0D0D16';
        baseCtx.fillRect(0, 0, w, h);
      }
      baseCtx.restore();

      // Render processed output
      outCtx.save();
      outCtx.clearRect(0, 0, w, h);

      const hue = Number(colorNode?.params.hue ?? 0) + Number(restyleNode?.params.hueShift ?? 0);
      const contrast = Number(colorNode?.params.contrast ?? 100);
      const saturation = Number(colorNode?.params.saturation ?? 100);
      const exposure = Number(colorNode?.params.exposure ?? 100);
      outCtx.filter = `hue-rotate(${hue}deg) contrast(${contrast}%) saturate(${saturation}%) brightness(${exposure}%)`;

      const pix = Number(halfNode?.params.pixelate ?? 1);
      if (pix > 1) {
        const sw = Math.max(16, Math.round(w / pix));
        const sh = Math.max(12, Math.round(h / pix));
        outCtx.imageSmoothingEnabled = false;
        outCtx.drawImage(baseCanvas, 0, 0, sw, sh);
        outCtx.drawImage(outCanvas, 0, 0, sw, sh, 0, 0, w, h);
        outCtx.imageSmoothingEnabled = true;
      } else {
        outCtx.drawImage(baseCanvas, 0, 0, w, h);
      }
      outCtx.filter = 'none';

      // Bloom glow overlay
      const bloomAmt = Number(bloomNode?.params.intensity ?? 0) / 100;
      if (bloomAmt > 0.02) {
        outCtx.save();
        outCtx.globalCompositeOperation = 'screen';
        outCtx.globalAlpha = Math.min(0.85, bloomAmt * (0.65 + audioLevel * 0.55));
        outCtx.filter = `blur(${Math.round(8 + bloomAmt * 18)}px)`;
        outCtx.drawImage(baseCanvas, 0, 0, w, h);
        outCtx.restore();
      }

      // AI Style Restyler tint wash
      if (restyleNode?.params.tintHex) {
        outCtx.save();
        outCtx.globalCompositeOperation = 'color';
        outCtx.globalAlpha = 0.28;
        outCtx.fillStyle = String(restyleNode.params.tintHex);
        outCtx.fillRect(0, 0, w, h);
        outCtx.restore();
      }

      // CRT / Glitch slices & scanlines
      if (crtNode) {
        const scan = Number(crtNode.params.scanlines ?? 0) / 100;
        const glitch = Number(crtNode.params.glitch ?? 0) / 100;
        if (glitch > 0.05 && Math.sin(t * 9) > 0.35 - glitch * 0.3) {
          const sliceY = Math.floor(((Math.sin(t * 37) + 1) / 2) * (h - 24));
          const sliceH = 8 + Math.floor(glitch * 22);
          const shift = Math.round(Math.sin(t * 51) * glitch * 28);
          outCtx.drawImage(outCanvas, 0, sliceY, w, sliceH, shift, sliceY, w, sliceH);
        }
        if (scan > 0.04) {
          outCtx.fillStyle = `rgba(0,0,0,${(scan * 0.42).toFixed(2)})`;
          for (let y = 0; y < h; y += 4) {
            outCtx.fillRect(0, y, w, 1.5);
          }
        }
      }

      // AI Auto-Mask vignette focus
      if (maskNode) {
        const radPct = Number(maskNode.params.radius ?? 68) / 100;
        const rg = outCtx.createRadialGradient(w / 2, h / 2, w * radPct * 0.28, w / 2, h / 2, w * radPct * 0.72);
        rg.addColorStop(0, 'rgba(0,0,0,0)');
        rg.addColorStop(1, 'rgba(6,6,14,0.82)');
        outCtx.fillStyle = rg;
        outCtx.fillRect(0, 0, w, h);
      }

      // Kinetic typography overlay
      if (typoNode) {
        const text = String(typoNode.params.text || 'NODEFLOW');
        const size = Number(typoNode.params.size ?? 34);
        const speed = Number(typoNode.params.speed ?? 40) / 40;
        const driftX = Math.sin(t * speed) * 14;
        outCtx.save();
        outCtx.font = `700 ${size}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        outCtx.textAlign = 'center';
        outCtx.textBaseline = 'middle';
        outCtx.shadowColor = 'rgba(99,102,241,0.75)';
        outCtx.shadowBlur = 18;
        outCtx.fillStyle = 'rgba(244,244,246,0.92)';
        outCtx.fillText(text, w / 2 + driftX, h * 0.8);
        outCtx.restore();
      }

      // Split-screen Before/After wipe
      const splitX = Math.round((wipePct / 100) * w);
      outCtx.save();
      outCtx.beginPath();
      outCtx.rect(0, 0, splitX, h);
      outCtx.clip();
      outCtx.drawImage(baseCanvas, 0, 0, w, h);
      outCtx.restore();

      outCtx.strokeStyle = 'rgba(255,255,255,0.85)';
      outCtx.lineWidth = 2;
      outCtx.beginPath();
      outCtx.moveTo(splitX, 0);
      outCtx.lineTo(splitX, h);
      outCtx.stroke();

      outCtx.fillStyle = 'rgba(10,10,15,0.72)';
      outCtx.fillRect(10, 10, 56, 20);
      outCtx.fillRect(w - 58, 10, 48, 20);
      outCtx.fillStyle = '#E4E4EC';
      outCtx.font = '600 10px ui-monospace, monospace';
      outCtx.fillText('BEFORE', 18, 23);
      outCtx.fillText('AFTER', w - 50, 23);

      outCtx.restore();

      if (playing) {
        raf = requestAnimationFrame(drawFrame);
      }
    };

    raf = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(raf);
  }, [playing, wipePct, webcamActive]);

  const updateNodeParam = (id: string, key: string, value: number | string | boolean) => {
    onChangeNodes(
      nodes.map((n) => (n.id === id ? { ...n, params: { ...n.params, [key]: value } } : n))
    );
  };

  const addNode = (kind: NodeKind) => {
    const meta = NODE_META[kind];
    const id = `node-${Date.now()}`;
    const next: FlowNode = {
      id,
      kind,
      title: meta.label,
      x: 280 + Math.round(Math.random() * 140),
      y: 120 + Math.round(Math.random() * 140),
      params:
        kind === 'fx-color'
          ? { hue: 12, contrast: 118, saturation: 130, exposure: 105 }
          : kind === 'fx-crt'
            ? { scanlines: 35, glitch: 22, chroma: 4 }
            : kind === 'fx-typo'
              ? { text: 'SIGNAL LIVE', size: 36, speed: 50 }
              : kind === 'fx-halftone'
                ? { pixelate: 4 }
                : kind === 'fx-bloom'
                  ? { intensity: 45 }
                  : kind === 'ai-restyle'
                    ? { prompt: 'Cyberpunk rain noir', tintHex: '#22D3EE', lookName: 'Ready' }
                    : kind === 'ai-automask'
                      ? { radius: 68, feather: 42 }
                      : kind === 'ai-describe'
                        ? { palette: '#0A0A0F,#6366F1,#22D3EE,#F472B6', tags: 'obsidian,moody' }
                        : {},
    };
    onChangeNodes([...nodes, next]);
    setSelectedId(id);
    onNotify(`Added ${meta.label} node`);
  };

  const deleteNode = (id: string) => {
    onChangeNodes(nodes.filter((n) => n.id !== id));
    onChangeEdges(edges.filter((e) => e.from !== id && e.to !== id));
  };

  const runAiNode = async (node: FlowNode) => {
    setAiBusy(true);
    try {
      const mode = node.kind === 'ai-restyle' ? 'restyle' : node.kind === 'ai-automask' ? 'automask' : 'describe';
      const resp = await fetch('/api/ai/nodeflow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          prompt: String(node.params.prompt || ''),
          sceneContext: nodes.map((n) => `${n.title} (${n.kind})`).join(', '),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'AI node call failed');

      if (mode === 'describe') {
        const pal = Array.isArray(data.palette) ? data.palette.join(',') : '#0A0A0F,#6366F1,#22D3EE';
        const tags = Array.isArray(data.tags) ? data.tags.join(',') : 'cinema,moody';
        onChangeNodes(
          nodes.map((n) =>
            n.id === node.id
              ? { ...n, params: { ...n.params, palette: pal, tags, desc: data.description || '' } }
              : n
          )
        );
        onNotify('AI Scene Describer extracted palette & mood tags');
      } else {
        onChangeNodes(
          nodes.map((n) => {
            if (n.id === node.id) {
              return {
                ...n,
                params: {
                  ...n.params,
                  lookName: data.lookName || 'Custom AI Look',
                  rationale: data.rationale || '',
                  tintHex: data.tintHex || '#22D3EE',
                  hueShift: Number(data.hueShift ?? 0),
                  radius: Number(data.maskRadius ?? 68),
                },
              };
            }
            if (n.kind === 'fx-color' && typeof data.contrast === 'number') {
              return {
                ...n,
                params: {
                  ...n.params,
                  contrast: Math.max(60, Math.min(180, Math.round(data.contrast))),
                  saturation: Math.max(0, Math.min(200, Math.round(data.saturation ?? 120))),
                  hue: Math.max(-180, Math.min(180, Math.round(data.hueShift ?? 0))),
                },
              };
            }
            return n;
          })
        );
        onNotify(`Applied AI shader recipe: ${data.lookName || 'Styled'}`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'AI node request failed');
    } finally {
      setAiBusy(false);
    }
  };

  const applyPreset = (key: string) => {
    const preset = NODEFLOW_PRESETS[key];
    if (!preset) return;
    setActivePreset(key);
    onChangeNodes(preset.nodes.map((n) => ({ ...n, params: { ...n.params } })));
    onChangeEdges(preset.edges.map((e) => ({ ...e })));
    setSelectedId(preset.nodes[preset.nodes.length - 1]?.id || '');
    onNotify(`Loaded preset: ${preset.label}`);
  };

  const exportSnapshotPng = () => {
    const canvas = monitorCanvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      triggerDownload(blob, `nodeflow-${activePreset}.png`);
      onNotify('Exported Live Monitor PNG snapshot');
    }, 'image/png');
  };

  const startPan = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('[data-node-card]')) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const startPan = { ...pan };
    const onMove = (me: PointerEvent) => {
      setPan({ x: startPan.x + (me.clientX - startX), y: startPan.y + (me.clientY - startY) });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startNodeDrag = (e: React.PointerEvent, node: FlowNode) => {
    e.stopPropagation();
    setSelectedId(node.id);
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = node.x;
    const origY = node.y;
    const onMove = (me: PointerEvent) => {
      const dx = (me.clientX - startX) / zoom;
      const dy = (me.clientY - startY) / zoom;
      onChangeNodes(
        nodesRef.current.map((n) =>
          n.id === node.id ? { ...n, x: Math.round(origX + dx), y: Math.round(origY + dy) } : n
        )
      );
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const completeEdge = (targetId: string) => {
    if (!connectingFrom || connectingFrom === targetId) {
      setConnectingFrom(null);
      return;
    }
    const exists = edgesRef.current.some((e) => e.from === connectingFrom && e.to === targetId);
    if (!exists) {
      const srcNode = nodesRef.current.find((n) => n.id === connectingFrom);
      const color = srcNode ? NODE_META[srcNode.kind].accent : '#818CF8';
      onChangeEdges([
        ...edgesRef.current,
        { id: `edge-${Date.now()}`, from: connectingFrom, to: targetId, color },
      ]);
      onNotify('Connected node cable');
    }
    setConnectingFrom(null);
  };

  const onWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.07 : 0.93;
    setZoom((z) => Math.max(0.45, Math.min(1.6, Number((z * factor).toFixed(2)))));
  }, []);

  return (
    <div className="h-full w-full flex overflow-hidden bg-[#0E0E13]">
      <video ref={videoRef} muted playsInline className="hidden" />
      <canvas ref={baseCanvasRef} width={560} height={315} className="hidden" />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const r = new FileReader();
          r.onload = () => {
            if (typeof r.result === 'string') {
              setUploadedImg(r.result);
              onNotify(`Loaded ${f.name} into NodeFlow`);
            }
          };
          r.readAsDataURL(f);
          e.target.value = '';
        }}
      />

      {/* Main Node Canvas + Floating Top Presets + Live Monitor */}
      <div
        ref={canvasWrapRef}
        onPointerDown={startPan}
        onPointerMove={(e) => {
          if (!connectingFrom || !canvasWrapRef.current) return;
          const rect = canvasWrapRef.current.getBoundingClientRect();
          setCursorCanvas({
            x: (e.clientX - rect.left - pan.x) / zoom,
            y: (e.clientY - rect.top - pan.y) / zoom,
          });
        }}
        onPointerUp={() => setConnectingFrom(null)}
        onWheel={onWheel}
        className="relative flex-1 min-w-0 h-full overflow-hidden select-none cursor-grab active:cursor-grabbing"
        style={{
          backgroundImage: 'radial-gradient(rgba(255,255,255,0.12) 1px, transparent 1px)',
          backgroundSize: `${26 * zoom}px ${26 * zoom}px`,
          backgroundPosition: `${pan.x}px ${pan.y}px`,
        }}
      >
        {/* Top Floating Preset & Playback Bar */}
        <div className="absolute top-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <div className="flex items-center gap-1.5 bg-[#12121A]/90 border border-white/[0.1] rounded-xl p-1 pointer-events-auto shadow-lg">
            {Object.entries(NODEFLOW_PRESETS).map(([key, p]) => (
              <button
                key={key}
                type="button"
                onClick={() => applyPreset(key)}
                className={`h-7 px-2.5 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors ${
                  activePreset === key
                    ? 'bg-indigo-500/25 text-white border border-indigo-400/35'
                    : 'text-[#9A9AA6] hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 bg-[#12121A]/90 border border-white/[0.1] rounded-xl p-1 pointer-events-auto shadow-lg">
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="h-7 px-2.5 rounded-lg text-[11px] font-medium text-[#F4F4F6] hover:bg-white/[0.08] flex items-center gap-1"
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{playing ? 'Live' : 'Paused'}</span>
            </button>
            <button
              type="button"
              onClick={() => void toggleWebcam()}
              className={`h-7 px-2.5 rounded-lg text-[11px] flex items-center gap-1 ${
                webcamActive ? 'bg-emerald-500/25 text-emerald-300' : 'text-[#9A9AA6] hover:text-white'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Cam</span>
            </button>
            <button
              type="button"
              onClick={() => void toggleMic()}
              className={`h-7 px-2.5 rounded-lg text-[11px] flex items-center gap-1 ${
                micActive ? 'bg-emerald-500/25 text-emerald-300' : 'text-[#9A9AA6] hover:text-white'
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Mic</span>
            </button>
            <button
              type="button"
              onClick={exportSnapshotPng}
              className="h-7 px-2.5 rounded-lg bg-[#6366F1] hover:bg-[#5558E6] text-white text-[11px] font-semibold flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              <span>PNG</span>
            </button>
          </div>
        </div>

        {/* Transformed Node Graph Layer */}
        <div
          className="absolute inset-0 origin-top-left"
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
        >
          {/* SVG Animated Bezier Cables */}
          <svg className="absolute inset-0 w-[2600px] h-[1600px] pointer-events-none overflow-visible">
            <defs>
              <linearGradient id="nf-cable-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#38BDF8" />
                <stop offset="50%" stopColor="#818CF8" />
                <stop offset="100%" stopColor="#34D399" />
              </linearGradient>
            </defs>
            {edges.map((edge) => {
              const fromNode = nodes.find((n) => n.id === edge.from);
              const toNode = nodes.find((n) => n.id === edge.to);
              if (!fromNode || !toNode) return null;
              const d = computeBezierPath(fromNode.x + NODE_WIDTH, fromNode.y + PORT_Y, toNode.x, toNode.y + PORT_Y);
              return (
                <g key={edge.id} className="pointer-events-auto cursor-pointer" onClick={() => onChangeEdges(edges.filter((e) => e.id !== edge.id))}>
                  <path d={d} stroke={edge.color || 'url(#nf-cable-grad)'} strokeOpacity="0.22" strokeWidth="7" fill="none" />
                  <path d={d} stroke={edge.color || 'url(#nf-cable-grad)'} strokeWidth="2.2" fill="none" />
                  <path
                    d={d}
                    stroke="#FFFFFF"
                    strokeOpacity="0.85"
                    strokeWidth="2"
                    strokeDasharray="6 18"
                    fill="none"
                  >
                    <animate attributeName="stroke-dashoffset" from="48" to="0" dur="1.3s" repeatCount="indefinite" />
                  </path>
                </g>
              );
            })}
            {connectingFrom && (() => {
              const src = nodes.find((n) => n.id === connectingFrom);
              if (!src) return null;
              return (
                <path
                  d={computeBezierPath(src.x + NODE_WIDTH, src.y + PORT_Y, cursorCanvas.x, cursorCanvas.y)}
                  stroke="#818CF8"
                  strokeDasharray="5 5"
                  strokeWidth="2"
                  fill="none"
                />
              );
            })()}
          </svg>

          {/* Node Cards */}
          {nodes.map((node) => {
            const meta = NODE_META[node.kind];
            const isSel = selectedId === node.id;
            const paletteList =
              typeof node.params.palette === 'string'
                ? node.params.palette.split(',').filter(Boolean)
                : [];

            return (
              <div
                key={node.id}
                data-node-card="true"
                onPointerDown={(e) => startNodeDrag(e, node)}
                style={{ left: node.x, top: node.y, width: NODE_WIDTH }}
                className={`absolute rounded-xl bg-[#14141F]/92 border transition-colors shadow-[0_14px_38px_rgba(0,0,0,0.48)] ${
                  isSel ? 'border-indigo-400/70' : 'border-white/[0.11]'
                }`}
              >
                {/* Input Port */}
                {meta.category !== 'input' && (
                  <button
                    type="button"
                    aria-label={`Connect into ${node.title}`}
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      completeEdge(node.id);
                    }}
                    style={{ top: PORT_Y - 7, backgroundColor: meta.accent }}
                    className="absolute -left-[7px] w-3.5 h-3.5 rounded-full border-2 border-[#0E0E13] hover:scale-125 transition-transform"
                  />
                )}

                {/* Output Port */}
                {meta.category !== 'output' && (
                  <button
                    type="button"
                    aria-label={`Drag wire from ${node.title}`}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setConnectingFrom(node.id);
                    }}
                    style={{ top: PORT_Y - 7, backgroundColor: meta.accent }}
                    className="absolute -right-[7px] w-3.5 h-3.5 rounded-full border-2 border-[#0E0E13] hover:scale-125 transition-transform"
                  />
                )}

                {/* Header */}
                <div className="px-3 py-2 border-b border-white/[0.08] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: meta.accent }} />
                    <span className="text-[11px] font-semibold text-[#F4F4F6] truncate">{node.title}</span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete ${node.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteNode(node.id);
                    }}
                    className="text-[#7D7D8C] hover:text-rose-400"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>

                {/* Live Mini Preview / Controls */}
                <div className="p-2.5 space-y-2.5">
                  {node.kind === 'input-image' && (
                    <div className="relative h-20 rounded-lg overflow-hidden border border-white/[0.08]">
                      <img src={uploadedImg} alt="Input plate" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="absolute bottom-1.5 right-1.5 h-6 px-2 rounded bg-black/70 text-[10px] text-white flex items-center gap-1"
                      >
                        <Upload className="w-2.5 h-2.5" />
                        Replace
                      </button>
                    </div>
                  )}

                  {node.kind === 'fx-color' && (
                    <div className="flex items-center justify-around py-1">
                      <RotaryDial label="Hue" value={Number(node.params.hue ?? 0)} min={-180} max={180} color={meta.accent} onChange={(v) => updateNodeParam(node.id, 'hue', v)} />
                      <RotaryDial label="Cont" value={Number(node.params.contrast ?? 100)} min={50} max={180} color={meta.accent} onChange={(v) => updateNodeParam(node.id, 'contrast', v)} />
                      <RotaryDial label="Sat" value={Number(node.params.saturation ?? 100)} min={0} max={200} color={meta.accent} onChange={(v) => updateNodeParam(node.id, 'saturation', v)} />
                    </div>
                  )}

                  {node.kind === 'fx-crt' && (
                    <div className="flex items-center justify-around py-1">
                      <RotaryDial label="Scan" value={Number(node.params.scanlines ?? 35)} min={0} max={100} color={meta.accent} onChange={(v) => updateNodeParam(node.id, 'scanlines', v)} />
                      <RotaryDial label="Glitch" value={Number(node.params.glitch ?? 25)} min={0} max={100} color={meta.accent} onChange={(v) => updateNodeParam(node.id, 'glitch', v)} />
                    </div>
                  )}

                  {node.kind === 'fx-bloom' && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px] text-[#9A9AA6]">
                        <span>Glow Intensity</span>
                        <span className="font-mono text-[#F4F4F6]">{String(node.params.intensity ?? 45)}%</span>
                      </div>
                      <input type="range" min={0} max={100} value={Number(node.params.intensity ?? 45)} onChange={(e) => updateNodeParam(node.id, 'intensity', Number(e.target.value))} className="w-full accent-rose-400" />
                    </div>
                  )}

                  {node.kind === 'fx-halftone' && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px] text-[#9A9AA6]">
                        <span>Pixel Grid</span>
                        <span className="font-mono text-[#F4F4F6]">{String(node.params.pixelate ?? 4)}px</span>
                      </div>
                      <input type="range" min={1} max={18} value={Number(node.params.pixelate ?? 4)} onChange={(e) => updateNodeParam(node.id, 'pixelate', Number(e.target.value))} className="w-full accent-violet-400" />
                    </div>
                  )}

                  {node.kind === 'fx-typo' && (
                    <input
                      type="text"
                      value={String(node.params.text || '')}
                      onChange={(e) => updateNodeParam(node.id, 'text', e.target.value)}
                      className="w-full h-7 rounded bg-[#0E0E16] border border-white/[0.1] px-2 text-[11px] font-mono text-[#F4F4F6]"
                      placeholder="Overlay caption"
                    />
                  )}

                  {node.kind === 'input-procedural' && (
                    <div className="flex items-center justify-around py-1">
                      <RotaryDial label="Hue" value={Number(node.params.hue ?? 220)} min={0} max={360} color={meta.accent} onChange={(v) => updateNodeParam(node.id, 'hue', v)} />
                      <RotaryDial label="Speed" value={Number(node.params.speed ?? 60)} min={10} max={150} color={meta.accent} onChange={(v) => updateNodeParam(node.id, 'speed', v)} />
                    </div>
                  )}

                  {node.kind === 'input-mic' && (
                    <p className="text-[10px] text-[#9A9AA6] leading-relaxed">
                      {micActive ? 'Streaming live FFT amplitude into glow & displacement.' : 'Click Mic above or uses rhythmic pulse fallback.'}
                    </p>
                  )}

                  {(node.kind === 'ai-restyle' || node.kind === 'ai-automask' || node.kind === 'ai-describe') && (
                    <div className="space-y-2">
                      {paletteList.length > 0 && (
                        <div className="flex items-center gap-1">
                          {paletteList.slice(0, 5).map((hex, i) => (
                            <span key={`${hex}-${i}`} className="h-4 flex-1 rounded" style={{ backgroundColor: hex }} title={hex} />
                          ))}
                        </div>
                      )}
                      <input
                        type="text"
                        value={String(node.params.prompt || '')}
                        onChange={(e) => updateNodeParam(node.id, 'prompt', e.target.value)}
                        placeholder={node.kind === 'ai-describe' ? 'Scene focus…' : 'Anime / noir / cyberpunk…'}
                        className="w-full h-7 rounded bg-[#0E0E16] border border-white/[0.1] px-2 text-[11px] text-[#F4F4F6]"
                      />
                      <button
                        type="button"
                        disabled={aiBusy}
                        onClick={() => void runAiNode(node)}
                        className="w-full h-7 rounded-lg bg-indigo-500/25 hover:bg-indigo-500/40 border border-indigo-400/40 text-[11px] font-medium text-indigo-100 flex items-center justify-center gap-1.5"
                      >
                        <Wand2 className="w-3 h-3" />
                        <span>{aiBusy ? 'Running Gemini…' : 'Run AI Node'}</span>
                      </button>
                      {node.kind === 'ai-restyle' && (
                        <p className="text-[9px] text-[#7D7D8C] leading-tight">
                          Generates live shader/LUT recipes via Gemini Helium (pixel-gen requires paid key).
                        </p>
                      )}
                    </div>
                  )}

                  {node.kind === 'output-monitor' && (
                    <p className="text-[10px] text-emerald-300/90 font-mono">
                      Connected · 60fps Canvas Output
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Floating Live Output Monitor */}
        <div
          className={`z-30 rounded-2xl overflow-hidden bg-[#0D0D14]/95 border border-white/[0.14] shadow-[0_24px_60px_rgba(0,0,0,0.7)] transition-all ${
            fullscreen
              ? 'fixed inset-6 flex flex-col'
              : 'absolute bottom-16 md:bottom-4 left-4 w-[310px] sm:w-[360px]'
          }`}
        >
          <div className="px-3 py-2 border-b border-white/[0.08] flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#F4F4F6] flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              Live Monitor · Split Wipe
            </span>
            <button
              type="button"
              aria-label="Toggle fullscreen monitor"
              onClick={() => setFullscreen((f) => !f)}
              className="text-[#9A9AA6] hover:text-white"
            >
              {fullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          </div>
          <div className={`relative bg-black ${fullscreen ? 'flex-1 min-h-0 flex items-center justify-center' : ''}`}>
            <canvas
              ref={monitorCanvasRef}
              width={560}
              height={315}
              className={fullscreen ? 'max-h-full max-w-full object-contain' : 'w-full h-auto block'}
            />
          </div>
          <div className="px-3 py-2 flex items-center gap-3 bg-[#11111A]">
            <span className="text-[10px] font-mono text-[#8C8C9A] whitespace-nowrap">Wipe</span>
            <input
              type="range"
              min={0}
              max={100}
              value={wipePct}
              onChange={(e) => setWipePct(Number(e.target.value))}
              className="flex-1 accent-indigo-400"
            />
            <span className="text-[10px] font-mono tabular-nums text-[#E4E4EC] w-8 text-right">{wipePct}%</span>
          </div>
        </div>

        {/* Bottom-Right Interactive Minimap */}
        <div className="hidden sm:block absolute bottom-4 right-4 z-20 w-[144px] h-[88px] rounded-xl bg-[#0D0D14]/90 border border-white/[0.1] p-1.5">
          <svg viewBox="0 0 1200 620" className="w-full h-full">
            {edges.map((edge) => {
              const a = nodes.find((n) => n.id === edge.from);
              const b = nodes.find((n) => n.id === edge.to);
              if (!a || !b) return null;
              return (
                <line key={edge.id} x1={a.x + 110} y1={a.y + 40} x2={b.x} y2={b.y + 40} stroke={edge.color} strokeWidth="6" strokeOpacity="0.6" />
              );
            })}
            {nodes.map((n) => (
              <rect
                key={n.id}
                x={Math.max(0, Math.min(1080, n.x))}
                y={Math.max(0, Math.min(540, n.y))}
                width={100}
                height={56}
                rx={10}
                fill={NODE_META[n.kind].accent}
                fillOpacity={n.id === selectedId ? 0.95 : 0.45}
              />
            ))}
          </svg>
        </div>
      </div>

      {/* Right Collapsible Node Library / Inspector */}
      {inspectorOpen && (
        <aside className="hidden md:flex flex-col w-[264px] shrink-0 h-full bg-[#0D0D14] border-l border-white/[0.08] p-4 gap-4 overflow-y-auto">
          <div>
            <h2 className="text-xs font-semibold text-[#F4F4F6] uppercase tracking-wide">Add Node</h2>
            <p className="text-[11px] text-[#8C8C9A] mt-0.5">Drag ports to wire live FX signals.</p>
          </div>

          <div className="space-y-3">
            {(['input', 'fx', 'ai'] as const).map((cat) => (
              <div key={cat} className="space-y-1.5">
                <p className="text-[10px] font-mono uppercase tracking-wider text-[#7D7D8C] flex items-center gap-1">
                  {cat === 'ai' && <Sparkles className="w-3 h-3 text-indigo-300" />}
                  {cat === 'input' ? 'Inputs' : cat === 'fx' ? 'Visual FX' : 'AI Magic'}
                </p>
                <div className="grid grid-cols-1 gap-1">
                  {(Object.entries(NODE_META) as Array<[NodeKind, (typeof NODE_META)[NodeKind]]>)
                    .filter(([, m]) => m.category === cat)
                    .map(([kind, meta]) => (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => addNode(kind)}
                        className="h-8 px-2.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.07] text-[11px] text-[#ECECF2] flex items-center justify-between transition-colors"
                      >
                        <span className="flex items-center gap-2 truncate">
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: meta.accent }} />
                          <span className="truncate">{meta.label}</span>
                        </span>
                        <Plus className="w-3 h-3 text-[#7D7D8C]" />
                      </button>
                    ))}
                </div>
              </div>
            ))}
          </div>

          {selectedNode && (
            <div className="border-t border-white/[0.08] pt-3 space-y-1.5">
              <p className="text-[10px] font-mono uppercase text-[#7D7D8C]">Selected Node</p>
              <p className="text-xs font-semibold text-[#F4F4F6]">{selectedNode.title}</p>
              <p className="text-[11px] text-[#8C8C9A] font-mono">
                x: {selectedNode.x} · y: {selectedNode.y} · Zoom {Math.round(zoom * 100)}%
              </p>
            </div>
          )}
        </aside>
      )}
    </div>
  );
}

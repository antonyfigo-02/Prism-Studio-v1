import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from 'recharts';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  FileText,
  Image as ImageIcon,
  Lasso,
  Mic,
  Palette,
  PenTool,
  Play,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { SpatialCard, SpatialCardType, SpatialEdge } from '../types/studio';
import { CINEMA_FRAME_IMAGE, SLIDE_COVER_IMAGE } from '../utils/demoGenerators';
import { computeBezierPath, rectsIntersect } from '../utils/studioLogic';

interface SpatialDeskOSProps {
  cards: SpatialCard[];
  edges: SpatialEdge[];
  onChangeCards: (cards: SpatialCard[]) => void;
  onChangeEdges: (edges: SpatialEdge[]) => void;
  onNotify: (msg: string) => void;
}

export const INITIAL_SPATIAL_CARDS: SpatialCard[] = [
  {
    id: 'sp-note-1',
    type: 'note',
    title: 'Launch Narrative',
    x: 80,
    y: 90,
    w: 270,
    h: 220,
    z: 2,
    accent: '#818CF8',
    content: 'Unified obsidian creative OS bringing PDF, Docs, Audio, Video, NodeFlow VFX, and ChronoSynth into one calm spatial canvas.',
    checklist: [
      { id: 'c1', text: 'Finalize Q4 Keynote deck', done: true },
      { id: 'c2', text: 'Record ambient trailer bed', done: false },
      { id: 'c3', text: 'Run Lasso AI synthesis pass', done: false },
    ],
  },
  {
    id: 'sp-chart-1',
    type: 'chart',
    title: 'Render Velocity (fps)',
    x: 410,
    y: 70,
    w: 300,
    h: 230,
    z: 3,
    accent: '#38BDF8',
    chartMode: 'area',
    chartData: [
      { label: 'M1', value: 42 },
      { label: 'M2', value: 51 },
      { label: 'M3', value: 56 },
      { label: 'M4', value: 60 },
      { label: 'M5', value: 60 },
    ],
  },
  {
    id: 'sp-palette-1',
    type: 'palette',
    title: 'Obsidian Moodboard',
    x: 430,
    y: 340,
    w: 316,
    h: 170,
    z: 4,
    accent: '#F472B6',
    palette: ['#0A0A0F', '#6366F1', '#22D3EE', '#F472B6', '#F4F4F6'],
  },
  {
    id: 'sp-media-1',
    type: 'media',
    title: 'Key Frame Pin',
    x: 90,
    y: 350,
    w: 260,
    h: 190,
    z: 1,
    accent: '#34D399',
    mediaUrl: CINEMA_FRAME_IMAGE,
    mediaLabel: 'Gallery Lighting Plate',
  },
  {
    id: 'sp-sketch-1',
    type: 'sketch',
    title: 'Wireframe Sketchpad',
    x: 760,
    y: 120,
    w: 260,
    h: 210,
    z: 5,
    accent: '#FBBF24',
  },
];

export const INITIAL_SPATIAL_EDGES: SpatialEdge[] = [
  { id: 'se-1', from: 'sp-note-1', to: 'sp-chart-1', color: '#818CF8' },
  { id: 'se-2', from: 'sp-note-1', to: 'sp-media-1', color: '#34D399' },
  { id: 'se-3', from: 'sp-chart-1', to: 'sp-sketch-1', color: '#38BDF8' },
  { id: 'se-4', from: 'sp-media-1', to: 'sp-palette-1', color: '#F472B6' },
];

function SketchCanvas({ accent }: { accent: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  return (
    <div className="relative flex-1 min-h-0 rounded-lg overflow-hidden bg-[#0B0B12] border border-white/[0.08]">
      <canvas
        ref={ref}
        width={240}
        height={130}
        onPointerDown={(e) => {
          e.stopPropagation();
          drawingRef.current = true;
          const ctx = ref.current?.getContext('2d');
          const pos = getPos(e);
          if (ctx) {
            ctx.beginPath();
            ctx.moveTo(pos.x, pos.y);
            ctx.strokeStyle = accent;
            ctx.lineWidth = 2.4;
            ctx.lineCap = 'round';
          }
        }}
        onPointerMove={(e) => {
          if (!drawingRef.current) return;
          e.stopPropagation();
          const ctx = ref.current?.getContext('2d');
          const pos = getPos(e);
          if (ctx) {
            ctx.lineTo(pos.x, pos.y);
            ctx.stroke();
          }
        }}
        onPointerUp={() => {
          drawingRef.current = false;
        }}
        onPointerLeave={() => {
          drawingRef.current = false;
        }}
        className="w-full h-full cursor-crosshair block"
      />
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          const ctx = ref.current?.getContext('2d');
          if (ctx && ref.current) ctx.clearRect(0, 0, ref.current.width, ref.current.height);
        }}
        className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/70 text-[9px] text-[#B4B4C2] hover:text-white"
      >
        Clear
      </button>
    </div>
  );
}

export function SpatialDeskOS({
  cards,
  edges,
  onChangeCards,
  onChangeEdges,
  onNotify,
}: SpatialDeskOSProps) {
  const [cam, setCam] = useState({ x: 80, y: 40, zoom: 0.92 });
  const [spaceDown, setSpaceDown] = useState(false);
  const [lassoMode, setLassoMode] = useState(false);
  const [lassoBox, setLassoBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [linkingFrom, setLinkingFrom] = useState<string | null>(null);
  const [cursorWorld, setCursorWorld] = useState({ x: 0, y: 0 });
  const [aiBusy, setAiBusy] = useState(false);
  const [presentIdx, setPresentIdx] = useState<number | null>(null);
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const cardsRef = useRef(cards);
  cardsRef.current = cards;

  // Spacebar pan shortcut
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' && (e.target as HTMLElement).tagName !== 'INPUT' && (e.target as HTMLElement).tagName !== 'TEXTAREA') {
        setSpaceDown(true);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceDown(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  // Prezi-style Focus Presentation Mode camera flight
  const focusCard = useCallback((idx: number) => {
    const list = cardsRef.current;
    if (list.length === 0 || !wrapRef.current) return;
    const target = list[((idx % list.length) + list.length) % list.length];
    const vw = wrapRef.current.clientWidth;
    const vh = wrapRef.current.clientHeight;
    const z = Math.min(1.45, Math.max(0.75, Math.min(vw / (target.w + 180), vh / (target.h + 180))));
    setCam({
      zoom: z,
      x: vw / 2 - (target.x + target.w / 2) * z,
      y: vh / 2 - (target.y + target.h / 2) * z,
    });
    setPresentIdx(((idx % list.length) + list.length) % list.length);
  }, []);

  const toWorld = (clientX: number, clientY: number) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - cam.x) / cam.zoom,
      y: (clientY - rect.top - cam.y) / cam.zoom,
    };
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.09 : 0.91;
    setCam((c) => ({ ...c, zoom: Math.max(0.1, Math.min(3, Number((c.zoom * factor).toFixed(2)))) }));
  };

  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('[data-spatial-card]')) return;

    if (lassoMode) {
      const startW = toWorld(e.clientX, e.clientY);
      setLassoBox({ x: startW.x, y: startW.y, w: 0, h: 0 });
      const onMove = (me: PointerEvent) => {
        const curW = toWorld(me.clientX, me.clientY);
        setLassoBox({
          x: Math.min(startW.x, curW.x),
          y: Math.min(startW.y, curW.y),
          w: Math.abs(curW.x - startW.x),
          h: Math.abs(curW.y - startW.y),
        });
      };
      const onUp = (me: PointerEvent) => {
        const curW = toWorld(me.clientX, me.clientY);
        const box = {
          x: Math.min(startW.x, curW.x),
          y: Math.min(startW.y, curW.y),
          w: Math.abs(curW.x - startW.x),
          h: Math.abs(curW.y - startW.y),
        };
        const hits = cardsRef.current.filter((c) => rectsIntersect(box, c)).map((c) => c.id);
        setSelectedIds(hits);
        setLassoBox(null);
        if (hits.length > 0) onNotify(`Lasso selected ${hits.length} card${hits.length > 1 ? 's' : ''}`);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      return;
    }

    // Pan canvas
    setSelectedIds([]);
    const startX = e.clientX;
    const startY = e.clientY;
    const startCam = { ...cam };
    const onMove = (me: PointerEvent) => {
      setCam((c) => ({ ...c, x: startCam.x + (me.clientX - startX), y: startCam.y + (me.clientY - startY) }));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const spawnCard = (type: SpatialCardType) => {
    const id = `sp-${type}-${Date.now()}`;
    const maxZ = cards.reduce((m, c) => Math.max(m, c.z), 1);
    const center = wrapRef.current
      ? toWorld(
          wrapRef.current.getBoundingClientRect().left + wrapRef.current.clientWidth / 2 - 120,
          wrapRef.current.getBoundingClientRect().top + wrapRef.current.clientHeight / 2 - 90
        )
      : { x: 240, y: 180 };

    const card: SpatialCard = {
      id,
      type,
      title:
        type === 'note'
          ? 'New Spatial Note'
          : type === 'chart'
            ? 'Live Metric Series'
            : type === 'media'
              ? 'Pinned Visual'
              : type === 'sketch'
                ? 'Sketchpad Canvas'
                : type === 'voice'
                  ? 'Voice Note'
                  : 'Color Palette',
      x: Math.round(center.x / 20) * 20,
      y: Math.round(center.y / 20) * 20,
      w: type === 'chart' ? 290 : 255,
      h: type === 'palette' ? 165 : type === 'voice' ? 145 : 210,
      z: maxZ + 1,
      accent:
        type === 'note'
          ? '#818CF8'
          : type === 'chart'
            ? '#38BDF8'
            : type === 'media'
              ? '#34D399'
              : type === 'sketch'
                ? '#FBBF24'
                : type === 'voice'
                  ? '#FB7185'
                  : '#F472B6',
      content: type === 'note' ? 'Double-click or type insights here.' : undefined,
      checklist: type === 'note' ? [{ id: `chk-${Date.now()}`, text: 'Next action', done: false }] : undefined,
      chartMode: type === 'chart' ? 'bar' : undefined,
      chartData:
        type === 'chart'
          ? [
              { label: 'Q1', value: 24 },
              { label: 'Q2', value: 48 },
              { label: 'Q3', value: 64 },
              { label: 'Q4', value: 82 },
            ]
          : undefined,
      mediaUrl: type === 'media' ? SLIDE_COVER_IMAGE : undefined,
      palette: type === 'palette' ? ['#0F172A', '#4F46E5', '#06B6D4', '#EC4899', '#F8FAFC'] : undefined,
      audioDuration: type === 'voice' ? 0 : undefined,
    };

    onChangeCards([...cards, card]);
    onNotify(`Spawned ${card.title}`);
  };

  const dragCard = (e: React.PointerEvent, card: SpatialCard) => {
    if ((e.target as HTMLElement).closest('button, input, textarea, canvas')) return;
    e.stopPropagation();
    const maxZ = cardsRef.current.reduce((m, c) => Math.max(m, c.z), 1);
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = card.x;
    const origY = card.y;

    onChangeCards(cardsRef.current.map((c) => (c.id === card.id ? { ...c, z: maxZ + 1 } : c)));

    const onMove = (me: PointerEvent) => {
      const nx = Math.round((origX + (me.clientX - startX) / cam.zoom) / 20) * 20;
      const ny = Math.round((origY + (me.clientY - startY) / cam.zoom) / 20) * 20;
      onChangeCards(cardsRef.current.map((c) => (c.id === card.id ? { ...c, x: nx, y: ny, z: maxZ + 1 } : c)));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const runLassoAi = async (action: 'synthesize' | 'critique' | 'organize' | 'branches') => {
    const selected = cards.filter((c) => selectedIds.includes(c.id));
    const targetCards = selected.length > 0 ? selected : cards;
    if (targetCards.length === 0) return;

    setAiBusy(true);
    try {
      const resp = await fetch('/api/ai/spatial', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          cards: targetCards.map((c) => ({
            id: c.id,
            type: c.type,
            title: c.title,
            content:
              c.content ||
              c.checklist?.map((k) => k.text).join('; ') ||
              c.chartData?.map((d) => `${d.label}:${d.value}`).join(', ') ||
              c.palette?.join(', ') ||
              c.mediaLabel ||
              '',
          })),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Lasso AI failed');

      if (action === 'organize') {
        const order: string[] = Array.isArray(data.orderedIds) ? data.orderedIds : targetCards.map((c) => c.id);
        const startX = Math.min(...targetCards.map((c) => c.x));
        const startY = Math.min(...targetCards.map((c) => c.y));
        const posMap = new Map<string, { x: number; y: number }>();
        order.forEach((id, i) => {
          posMap.set(id, { x: startX + (i % 3) * 310, y: startY + Math.floor(i / 3) * 250 });
        });
        onChangeCards(
          cards.map((c) => {
            const np = posMap.get(c.id);
            return np ? { ...c, x: np.x, y: np.y } : c;
          })
        );
        onNotify('Auto-organized spatial cluster');
      } else if (Array.isArray(data.newCards) && data.newCards.length > 0) {
        const anchor = targetCards[0];
        const baseX = Math.max(...targetCards.map((c) => c.x + c.w)) + 80;
        const baseY = Math.min(...targetCards.map((c) => c.y));
        const created: SpatialCard[] = data.newCards.map(
          (nc: { title: string; content: string; accent?: string }, i: number) => ({
            id: `sp-ai-${Date.now()}-${i}`,
            type: 'note',
            title: nc.title || 'AI Insight',
            content: nc.content || '',
            x: baseX,
            y: baseY + i * 220,
            w: 270,
            h: 195,
            z: 20 + i,
            accent: nc.accent || '#A78BFA',
          })
        );
        const newEdges: SpatialEdge[] = created.map((c) => ({
          id: `se-ai-${c.id}`,
          from: anchor.id,
          to: c.id,
          color: '#A78BFA',
        }));
        onChangeCards([...cards, ...created]);
        onChangeEdges([...edges, ...newEdges]);
        onNotify(`Lasso AI spawned ${created.length} connected card${created.length > 1 ? 's' : ''}`);
      }
      setLassoMode(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Spatial AI request failed');
    } finally {
      setAiBusy(false);
    }
  };

  const toggleVoiceRecord = async (card: SpatialCard) => {
    if (recordingId === card.id) {
      mediaRecRef.current?.stop();
      setRecordingId(null);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const started = Date.now();
      rec.onstop = () => {
        const secs = Math.max(1, Math.round((Date.now() - started) / 1000));
        onChangeCards(cardsRef.current.map((c) => (c.id === card.id ? { ...c, audioDuration: secs } : c)));
        stream.getTracks().forEach((t) => t.stop());
        onNotify(`Saved ${secs}s voice memo marker`);
      };
      rec.start();
      mediaRecRef.current = rec;
      setRecordingId(card.id);
    } catch {
      onNotify('Microphone access denied — voice memo recorded offline stub disabled.');
    }
  };

  return (
    <div
      ref={wrapRef}
      onWheel={handleWheel}
      onPointerDown={handleCanvasPointerDown}
      onPointerMove={(e) => {
        if (linkingFrom) setCursorWorld(toWorld(e.clientX, e.clientY));
      }}
      onPointerUp={() => setLinkingFrom(null)}
      className={`relative h-full w-full overflow-hidden bg-[#090910] select-none ${
        lassoMode ? 'cursor-crosshair' : spaceDown ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
      }`}
      style={{
        backgroundImage:
          'radial-gradient(rgba(129,140,248,0.18) 1px, transparent 1px), radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)',
        backgroundSize: `${32 * cam.zoom}px ${32 * cam.zoom}px, ${120 * cam.zoom}px ${120 * cam.zoom}px`,
        backgroundPosition: `${cam.x}px ${cam.y}px, ${cam.x * 0.45}px ${cam.y * 0.45}px`,
      }}
    >
      {/* Top Spatial Controls */}
      <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
        <div className="flex items-center gap-1.5 bg-[#12121D]/90 border border-white/[0.1] rounded-xl p-1 pointer-events-auto shadow-lg">
          <button
            type="button"
            onClick={() => setLassoMode((m) => !m)}
            className={`h-7 px-2.5 rounded-lg text-[11px] font-medium flex items-center gap-1.5 transition-colors ${
              lassoMode ? 'bg-indigo-500 text-white' : 'text-[#C8C8D4] hover:text-white'
            }`}
          >
            <Lasso className="w-3.5 h-3.5" />
            <span>Lasso AI</span>
          </button>
          <button
            type="button"
            onClick={() => focusCard(presentIdx === null ? 0 : presentIdx + 1)}
            className="h-7 px-2.5 rounded-lg text-[11px] font-medium text-[#C8C8D4] hover:text-white hover:bg-white/[0.08] flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Focus Mode</span>
          </button>
          <span className="text-[11px] font-mono tabular-nums text-[#8C8C9A] px-2">
            {Math.round(cam.zoom * 100)}%
          </span>
        </div>

        {(selectedIds.length > 0 || lassoMode) && (
          <div className="flex items-center gap-1 bg-[#141425]/95 border border-indigo-400/40 rounded-xl p-1 pointer-events-auto shadow-xl">
            <Sparkles className="w-3.5 h-3.5 text-indigo-300 ml-1.5" />
            {(['synthesize', 'critique', 'organize', 'branches'] as const).map((act) => (
              <button
                key={act}
                type="button"
                disabled={aiBusy}
                onClick={() => void runLassoAi(act)}
                className="h-7 px-2.5 rounded-lg text-[11px] font-medium text-[#ECECF2] hover:bg-indigo-500/30 capitalize disabled:opacity-50"
              >
                {act === 'branches' ? 'Mind-Map' : act === 'organize' ? 'Auto-Layout' : act}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Presentation Navigation Overlay */}
      {presentIdx !== null && cards.length > 0 && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 bg-[#12121D]/95 border border-white/[0.14] rounded-full px-3 py-1.5 shadow-2xl">
          <button type="button" onClick={() => focusCard(presentIdx - 1)} aria-label="Previous card" className="text-[#B4B4C2] hover:text-white">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-[11px] font-mono text-[#F4F4F6] px-2">
            {presentIdx + 1} / {cards.length} · {cards[presentIdx]?.title}
          </span>
          <button type="button" onClick={() => focusCard(presentIdx + 1)} aria-label="Next card" className="text-[#B4B4C2] hover:text-white">
            <ChevronRight className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => setPresentIdx(null)} aria-label="Exit focus mode" className="text-[#8C8C9A] hover:text-white pl-1">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* World Plane */}
      <div
        className="absolute inset-0 origin-top-left transition-transform duration-300 ease-out"
        style={{ transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.zoom})` }}
      >
        {/* Elastic SVG Thread Layer */}
        <svg className="absolute inset-0 w-[3000px] h-[2000px] pointer-events-none overflow-visible">
          {edges.map((edge) => {
            const a = cards.find((c) => c.id === edge.from);
            const b = cards.find((c) => c.id === edge.to);
            if (!a || !b) return null;
            const d = computeBezierPath(a.x + a.w, a.y + a.h / 2, b.x, b.y + b.h / 2);
            return (
              <g key={edge.id} className="pointer-events-auto cursor-pointer" onClick={() => onChangeEdges(edges.filter((e) => e.id !== edge.id))}>
                <path d={d} stroke={edge.color} strokeOpacity="0.22" strokeWidth="6" fill="none" />
                <path d={d} stroke={edge.color} strokeWidth="2" fill="none" />
              </g>
            );
          })}
          {linkingFrom && (() => {
            const src = cards.find((c) => c.id === linkingFrom);
            if (!src) return null;
            return (
              <path
                d={computeBezierPath(src.x + src.w, src.y + src.h / 2, cursorWorld.x, cursorWorld.y)}
                stroke="#818CF8"
                strokeDasharray="5 5"
                strokeWidth="2"
                fill="none"
              />
            );
          })()}
        </svg>

        {/* Lasso marquee box */}
        {lassoBox && (
          <div
            style={{ left: lassoBox.x, top: lassoBox.y, width: lassoBox.w, height: lassoBox.h }}
            className="absolute border-2 border-indigo-400 bg-indigo-500/15 rounded-lg pointer-events-none z-50"
          />
        )}

        {/* Spatial Cards */}
        {cards.map((card) => {
          const isSelected = selectedIds.includes(card.id);
          return (
            <div
              key={card.id}
              data-spatial-card="true"
              onPointerDown={(e) => dragCard(e, card)}
              style={{ left: card.x, top: card.y, width: card.w, height: card.h, zIndex: card.z }}
              className={`absolute rounded-2xl bg-[#13131F]/92 border flex flex-col overflow-hidden shadow-[0_18px_46px_rgba(0,0,0,0.52)] ${
                isSelected ? 'border-indigo-400 ring-2 ring-indigo-500/35' : 'border-white/[0.11]'
              }`}
            >
              {/* Left Connect Handle */}
              <button
                type="button"
                aria-label={`Connect into ${card.title}`}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  if (linkingFrom && linkingFrom !== card.id) {
                    onChangeEdges([
                      ...edges,
                      { id: `se-${Date.now()}`, from: linkingFrom, to: card.id, color: card.accent },
                    ]);
                    onNotify('Linked spatial cards');
                  }
                  setLinkingFrom(null);
                }}
                style={{ backgroundColor: card.accent }}
                className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full border border-[#090910] opacity-75 hover:opacity-100 hover:scale-125 transition-all"
              />
              {/* Right Connect Handle */}
              <button
                type="button"
                aria-label={`Link from ${card.title}`}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setLinkingFrom(card.id);
                }}
                style={{ backgroundColor: card.accent }}
                className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full border border-[#090910] opacity-75 hover:opacity-100 hover:scale-125 transition-all"
              />

              {/* Card Header */}
              <div className="px-3 py-2 border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0 cursor-move">
                <span className="flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: card.accent }} />
                  <input
                    value={card.title}
                    onChange={(e) =>
                      onChangeCards(cards.map((c) => (c.id === card.id ? { ...c, title: e.target.value } : c)))
                    }
                    className="bg-transparent text-xs font-semibold text-[#F4F4F6] truncate focus:outline-none w-full"
                  />
                </span>
                <button
                  type="button"
                  aria-label={`Delete ${card.title}`}
                  onClick={() => {
                    onChangeCards(cards.filter((c) => c.id !== card.id));
                    onChangeEdges(edges.filter((e) => e.from !== card.id && e.to !== card.id));
                  }}
                  className="text-[#7D7D8C] hover:text-rose-400 shrink-0"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>

              {/* Card Body */}
              <div className="flex-1 min-h-0 p-3 flex flex-col gap-2 overflow-auto">
                {card.type === 'note' && (
                  <>
                    <textarea
                      value={card.content || ''}
                      onChange={(e) =>
                        onChangeCards(cards.map((c) => (c.id === card.id ? { ...c, content: e.target.value } : c)))
                      }
                      className="flex-1 min-h-[64px] w-full bg-transparent text-[11px] leading-relaxed text-[#D4D4E0] resize-none focus:outline-none"
                    />
                    {card.checklist && card.checklist.length > 0 && (
                      <div className="space-y-1 border-t border-white/[0.07] pt-2">
                        {card.checklist.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() =>
                              onChangeCards(
                                cards.map((c) =>
                                  c.id === card.id
                                    ? {
                                        ...c,
                                        checklist: c.checklist?.map((k) =>
                                          k.id === item.id ? { ...k, done: !k.done } : k
                                        ),
                                      }
                                    : c
                                )
                              )
                            }
                            className="flex items-center gap-2 text-[11px] text-left w-full"
                          >
                            <span
                              className={`w-3.5 h-3.5 rounded border flex items-center justify-center text-[9px] ${
                                item.done ? 'bg-indigo-500 border-indigo-400 text-white' : 'border-white/25'
                              }`}
                            >
                              {item.done ? '✓' : ''}
                            </span>
                            <span className={item.done ? 'line-through text-[#7D7D8C]' : 'text-[#E4E4EC]'}>
                              {item.text}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {card.type === 'chart' && card.chartData && (
                  <div className="flex-1 min-h-[120px] flex flex-col gap-1.5">
                    <div className="flex-1 min-h-[96px]">
                      <ResponsiveContainer width="100%" height="100%">
                        {card.chartMode === 'bar' ? (
                          <BarChart data={card.chartData} margin={{ top: 4, right: 8, left: 8, bottom: 0 }}>
                            <XAxis dataKey="label" padding={{ left: 10, right: 10 }} tick={{ fill: '#8C8C9A', fontSize: 10 }} axisLine={false} tickLine={false} />
                            <Tooltip contentStyle={{ background: '#13131F', border: '1px solid rgba(255,255,255,0.12)', fontSize: 11 }} />
                            <Bar dataKey="value" fill={card.accent} radius={[4, 4, 0, 0]} />
                          </BarChart>
                        ) : (
                          <AreaChart data={card.chartData} margin={{ top: 4, right: 8, left: 8, bottom: 0 }}>
                            <XAxis dataKey="label" padding={{ left: 12, right: 12 }} tick={{ fill: '#8C8C9A', fontSize: 10 }} axisLine={false} tickLine={false} />
                            <Tooltip contentStyle={{ background: '#13131F', border: '1px solid rgba(255,255,255,0.12)', fontSize: 11 }} />
                            <Area type="monotone" dataKey="value" stroke={card.accent} fill={card.accent} fillOpacity={0.2} />
                          </AreaChart>
                        )}
                      </ResponsiveContainer>
                    </div>
                    <div className="flex items-center justify-between text-[10px]">
                      <button
                        type="button"
                        onClick={() =>
                          onChangeCards(
                            cards.map((c) =>
                              c.id === card.id ? { ...c, chartMode: c.chartMode === 'bar' ? 'area' : 'bar' } : c
                            )
                          )
                        }
                        className="text-indigo-300 hover:text-white"
                      >
                        Switch to {card.chartMode === 'bar' ? 'Area' : 'Bar'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeCards(
                            cards.map((c) =>
                              c.id === card.id && c.chartData
                                ? {
                                    ...c,
                                    chartData: [
                                      ...c.chartData,
                                      { label: `P${c.chartData.length + 1}`, value: Math.round(35 + Math.random() * 55) },
                                    ],
                                  }
                                : c
                            )
                          )
                        }
                        className="text-[#9A9AA6] hover:text-white flex items-center gap-0.5"
                      >
                        <Plus className="w-3 h-3" /> Point
                      </button>
                    </div>
                  </div>
                )}

                {card.type === 'media' && (
                  <div className="flex-1 min-h-0 rounded-lg overflow-hidden border border-white/[0.08] relative">
                    <img src={card.mediaUrl || CINEMA_FRAME_IMAGE} alt={card.title} className="w-full h-full object-cover" />
                  </div>
                )}

                {card.type === 'sketch' && <SketchCanvas accent={card.accent} />}

                {card.type === 'palette' && (
                  <div className="flex-1 flex flex-col justify-center gap-2">
                    <div className="flex gap-1.5 h-16">
                      {(card.palette || ['#0A0A0F', '#6366F1', '#22D3EE']).map((hex, i) => (
                        <div key={`${hex}-${i}`} className="flex-1 min-w-0 rounded-lg border border-white/[0.12] flex items-end justify-center pb-1 overflow-hidden" style={{ backgroundColor: hex }}>
                          <span className="text-[7px] font-mono bg-black/60 px-1 rounded text-white truncate max-w-full">{hex}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {card.type === 'voice' && (
                  <div className="flex-1 flex flex-col items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => void toggleVoiceRecord(card)}
                      className={`h-9 px-4 rounded-full text-xs font-medium flex items-center gap-2 ${
                        recordingId === card.id
                          ? 'bg-rose-500 text-white'
                          : 'bg-white/[0.08] hover:bg-white/[0.14] text-[#F4F4F6]'
                      }`}
                    >
                      <Mic className="w-3.5 h-3.5" />
                      <span>{recordingId === card.id ? 'Stop Recording' : 'Record Note'}</span>
                    </button>
                    <span className="text-[11px] font-mono text-[#8C8C9A]">
                      {card.audioDuration ? `Captured ${card.audioDuration}s` : 'Ready for microphone'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Floating Bottom Spawn Dock */}
      <div className="absolute bottom-16 md:bottom-5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-2.5 py-2 rounded-2xl bg-[#131320]/90 border border-white/[0.14] shadow-[0_20px_50px_rgba(0,0,0,0.65)]">
        {[
          { type: 'note' as const, label: 'Note', icon: FileText },
          { type: 'chart' as const, label: 'Chart', icon: BarChart3 },
          { type: 'media' as const, label: 'Media', icon: ImageIcon },
          { type: 'sketch' as const, label: 'Sketch', icon: PenTool },
          { type: 'voice' as const, label: 'Voice', icon: Mic },
          { type: 'palette' as const, label: 'Palette', icon: Palette },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.type}
              type="button"
              onClick={() => spawnCard(item.type)}
              className="h-9 px-2.5 rounded-xl hover:bg-white/[0.1] text-[#D4D4E0] hover:text-white flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap"
            >
              <Icon className="w-4 h-4" />
              <span className="hidden sm:inline">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Bottom-Right Spatial Minimap */}
      <div className="hidden sm:block absolute bottom-4 right-4 z-20 w-[138px] h-[84px] rounded-xl bg-[#0D0D14]/90 border border-white/[0.1] p-1.5">
        <svg viewBox="0 0 1200 700" className="w-full h-full">
          {cards.map((c) => (
            <rect
              key={c.id}
              x={Math.max(0, Math.min(1080, c.x))}
              y={Math.max(0, Math.min(600, c.y))}
              width={Math.max(60, c.w * 0.45)}
              height={Math.max(40, c.h * 0.45)}
              rx={8}
              fill={c.accent}
              fillOpacity={selectedIds.includes(c.id) ? 0.95 : 0.48}
            />
          ))}
        </svg>
      </div>
    </div>
  );
}

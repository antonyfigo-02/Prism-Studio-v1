import { useCallback, useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ArrowDown,
  ArrowUp,
  FilePlus2,
  Highlighter,
  Loader2,
  RotateCw,
  Sparkles,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import type {
  PdfAnnotation,
  PdfPageItem,
  PdfWatermarkConfig,
} from '../types/studio';
import { reorderItems, rotatePageItem } from '../utils/studioLogic';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfStudioProps {
  sources: Record<string, Uint8Array>;
  pages: PdfPageItem[];
  annotations: PdfAnnotation[];
  watermark: PdfWatermarkConfig;
  zoom: number;
  inspectorOpen: boolean;
  onUpdatePages: (next: PdfPageItem[]) => void;
  onUpdateAnnotations: (next: PdfAnnotation[]) => void;
  onUpdateWatermark: (next: PdfWatermarkConfig) => void;
  onAddPdfFile: (file: File, mode: 'replace' | 'merge') => Promise<void>;
  onExtractedTextChange: (text: string) => void;
  onOpenAi: () => void;
}

export function PdfStudio({
  sources,
  pages,
  annotations,
  watermark,
  zoom,
  inspectorOpen,
  onUpdatePages,
  onUpdateAnnotations,
  onUpdateWatermark,
  onAddPdfFile,
  onExtractedTextChange,
  onOpenAi,
}: PdfStudioProps) {
  const [activePageId, setActivePageId] = useState<string>(pages[0]?.id || '');
  const [renderingIds, setRenderingIds] = useState<Record<string, boolean>>({});
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [toolMode, setToolMode] = useState<'select' | 'text' | 'highlight'>('select');
  const [newAnnotText, setNewAnnotText] = useState('Approved for release');
  const [newAnnotColor, setNewAnnotColor] = useState('#6366F1');
  const [stagePreviewUrl, setStagePreviewUrl] = useState<string | null>(null);
  const [stageLoading, setStageLoading] = useState(false);

  const openInputRef = useRef<HTMLInputElement | null>(null);
  const mergeInputRef = useRef<HTMLInputElement | null>(null);
  const stageCanvasRef = useRef<HTMLDivElement | null>(null);
  const renderedThumbRef = useRef<Set<string>>(new Set());
  const extractedPdfIdsRef = useRef<Set<string>>(new Set());

  const activePage = pages.find((p) => p.id === activePageId) || pages[0] || null;
  const activePageAnnots = activePage
    ? annotations.filter((a) => a.pageId === activePage.id)
    : [];

  useEffect(() => {
    if (!pages.some((p) => p.id === activePageId) && pages[0]) {
      setActivePageId(pages[0].id);
    }
  }, [pages, activePageId]);

  // Cache parsed pdfjs documents per sourcePdfId and avoid duplicate worker spawns
  const pdfDocCacheRef = useRef<Map<string, pdfjsLib.PDFDocumentProxy>>(new Map());
  const pagesRef = useRef<PdfPageItem[]>(pages);
  pagesRef.current = pages;

  // Render crisp thumbnails + extract plain text for Gemini cross-format prompts
  useEffect(() => {
    let cancelled = false;
    const renderMissing = async () => {
      const missing = pagesRef.current.filter(
        (p) => !p.thumbnailUrl && !renderedThumbRef.current.has(p.id) && sources[p.sourcePdfId]
      );
      if (missing.length === 0) return;

      const grouped = new Map<string, PdfPageItem[]>();
      for (const p of missing) {
        const list = grouped.get(p.sourcePdfId) || [];
        list.push(p);
        grouped.set(p.sourcePdfId, list);
      }

      const allTextChunks: string[] = [];

      for (const [sourcePdfId, sourcePages] of grouped.entries()) {
        const rawBytes = sources[sourcePdfId];
        if (!rawBytes) continue;
        try {
          let doc = pdfDocCacheRef.current.get(sourcePdfId);
          if (!doc) {
            const loadingTask = pdfjsLib.getDocument({ data: rawBytes.slice() });
            doc = await loadingTask.promise;
            pdfDocCacheRef.current.set(sourcePdfId, doc);
          }

          const shouldExtract = !extractedPdfIdsRef.current.has(sourcePdfId);
          for (const pageItem of sourcePages) {
            if (cancelled) break;
            renderedThumbRef.current.add(pageItem.id);
            setRenderingIds((prev) => ({ ...prev, [pageItem.id]: true }));
            const pdfPage = await doc.getPage(pageItem.sourceIndex + 1);
            const vp = pdfPage.getViewport({ scale: 0.45 });
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(vp.width));
            canvas.height = Math.max(1, Math.round(vp.height));
            const ctx = canvas.getContext('2d');
            if (ctx) {
              await pdfPage.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
              const dataUrl = canvas.toDataURL('image/png');
              if (!cancelled) {
                onUpdatePages(
                  pagesRef.current.map((p) =>
                    p.id === pageItem.id
                      ? { ...p, thumbnailUrl: dataUrl, width: vp.width / 0.45, height: vp.height / 0.45 }
                      : p
                  )
                );
              }
            }
            if (shouldExtract) {
              const tc = await pdfPage.getTextContent();
              const pageText = tc.items
                .map((it) => ('str' in it ? it.str : ''))
                .join(' ')
                .trim();
              if (pageText) allTextChunks.push(`Page ${pageItem.sourceIndex + 1}: ${pageText}`);
            }
            setRenderingIds((prev) => {
              const next = { ...prev };
              delete next[pageItem.id];
              return next;
            });
          }
          if (shouldExtract) {
            extractedPdfIdsRef.current.add(sourcePdfId);
          }
        } catch (err) {
          console.error('Failed to render PDF thumbnails:', err);
        }
      }

      if (!cancelled && allTextChunks.length > 0) {
        onExtractedTextChange(allTextChunks.join('\n\n'));
      }
    };

    void renderMissing();
    return () => {
      cancelled = true;
    };
  }, [pages.length, sources, onUpdatePages, onExtractedTextChange]);

  // Render high-res preview for active page reusing cached pdfjs document
  useEffect(() => {
    if (!activePage || !sources[activePage.sourcePdfId]) {
      setStagePreviewUrl(null);
      return;
    }
    let cancelled = false;
    const renderStage = async () => {
      setStageLoading(true);
      try {
        let doc = pdfDocCacheRef.current.get(activePage.sourcePdfId);
        if (!doc) {
          const loadingTask = pdfjsLib.getDocument({
            data: sources[activePage.sourcePdfId].slice(),
          });
          doc = await loadingTask.promise;
          pdfDocCacheRef.current.set(activePage.sourcePdfId, doc);
        }
        const pdfPage = await doc.getPage(activePage.sourceIndex + 1);
        const vp = pdfPage.getViewport({ scale: 1.45 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(vp.width));
        canvas.height = Math.max(1, Math.round(vp.height));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          await pdfPage.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
          if (!cancelled) setStagePreviewUrl(canvas.toDataURL('image/png'));
        }
      } catch (err) {
        console.error('Stage render failed:', err);
      } finally {
        if (!cancelled) setStageLoading(false);
      }
    };
    void renderStage();
    return () => {
      cancelled = true;
    };
  }, [activePage?.id, activePage?.sourcePdfId, activePage?.sourceIndex, sources]);

  const handleStageClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (toolMode === 'select' || !activePage || !stageCanvasRef.current) return;
      const rect = stageCanvasRef.current.getBoundingClientRect();
      const xPercent = Math.max(4, Math.min(84, ((e.clientX - rect.left) / rect.width) * 100));
      const yPercent = Math.max(5, Math.min(92, ((e.clientY - rect.top) / rect.height) * 100));
      const annot: PdfAnnotation = {
        id: `annot-${Date.now()}`,
        pageId: activePage.id,
        type: toolMode,
        text: newAnnotText.trim() || (toolMode === 'highlight' ? 'Highlighted note' : 'Note'),
        xPercent,
        yPercent,
        color: toolMode === 'highlight' ? '#FACC15' : newAnnotColor,
        fontSize: toolMode === 'highlight' ? 13 : 15,
      };
      onUpdateAnnotations([...annotations, annot]);
      setToolMode('select');
    },
    [toolMode, activePage, newAnnotText, newAnnotColor, annotations, onUpdateAnnotations]
  );

  const rotateActive = () => {
    if (!activePage) return;
    onUpdatePages(rotatePageItem(pages, activePage.id, 90));
  };

  const deletePage = (pageId: string) => {
    if (pages.length <= 1) return;
    const next = pages.filter((p) => p.id !== pageId);
    onUpdatePages(next);
    onUpdateAnnotations(annotations.filter((a) => a.pageId !== pageId));
  };

  const movePage = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= pages.length) return;
    onUpdatePages(reorderItems(pages, index, target));
  };

  return (
    <div className="flex h-full w-full overflow-hidden">
      {/* Hidden file inputs */}
      <input
        ref={openInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void onAddPdfFile(file, 'replace');
          e.target.value = '';
        }}
      />
      <input
        ref={mergeInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void onAddPdfFile(file, 'merge');
          e.target.value = '';
        }}
      />

      {/* Left Page Thumbnail Rail */}
      <aside
        aria-label="PDF pages"
        className="hidden sm:flex flex-col w-[184px] shrink-0 h-full bg-[#0C0C13] border-r border-white/[0.08]"
      >
        <div className="px-3 py-2.5 border-b border-white/[0.07] flex items-center justify-between">
          <span className="text-[11px] font-medium text-[#9A9AA6]">
            Pages · <span className="font-mono tabular-nums">{pages.length}</span>
          </span>
          <button
            type="button"
            onClick={() => mergeInputRef.current?.click()}
            title="Merge another PDF"
            aria-label="Merge another PDF"
            className="p-1 rounded-md text-[#9A9AA6] hover:text-white hover:bg-white/[0.07] transition-colors"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {pages.map((page, index) => {
            const isSelected = activePage?.id === page.id;
            const isOver = dragOverIndex === index && dragIndex !== index;
            return (
              <div
                key={page.id}
                draggable
                onDragStart={() => setDragIndex(index)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverIndex(index);
                }}
                onDragLeave={() => setDragOverIndex(null)}
                onDrop={() => {
                  if (dragIndex !== null && dragIndex !== index) {
                    onUpdatePages(reorderItems(pages, dragIndex, index));
                  }
                  setDragIndex(null);
                  setDragOverIndex(null);
                }}
                onDragEnd={() => {
                  setDragIndex(null);
                  setDragOverIndex(null);
                }}
                className={`group rounded-lg p-1.5 transition-colors border ${
                  isOver
                    ? 'border-indigo-400 bg-indigo-500/12'
                    : isSelected
                      ? 'border-indigo-400/70 bg-white/[0.05]'
                      : 'border-white/[0.07] bg-white/[0.02] hover:border-white/[0.15]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActivePageId(page.id)}
                  className="w-full text-left focus-visible:outline-none"
                >
                  <div className="relative aspect-[3/4] w-full rounded bg-[#151520] overflow-hidden flex items-center justify-center">
                    {page.thumbnailUrl ? (
                      <img
                        src={page.thumbnailUrl}
                        alt={`Thumbnail for page ${index + 1}`}
                        style={{ transform: `rotate(${page.rotation}deg)` }}
                        className="w-full h-full object-contain transition-transform duration-200"
                      />
                    ) : renderingIds[page.id] ? (
                      <Loader2 className="w-4 h-4 text-indigo-400 animate-spin" />
                    ) : (
                      <span className="text-[10px] font-mono text-[#6B6B78]">P{index + 1}</span>
                    )}
                  </div>
                </button>
                <div className="mt-1.5 flex items-center justify-between px-0.5">
                  <span className="text-[10px] font-mono tabular-nums text-[#8C8C9A]">
                    {String(index + 1).padStart(2, '0')}
                    {page.rotation > 0 ? ` · ${page.rotation}°` : ''}
                  </span>
                  <div className="flex items-center gap-0.5 opacity-80 group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() => movePage(index, -1)}
                      disabled={index === 0}
                      aria-label={`Move page ${index + 1} up`}
                      className="p-0.5 text-[#7D7D8C] hover:text-white disabled:opacity-30"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => movePage(index, 1)}
                      disabled={index === pages.length - 1}
                      aria-label={`Move page ${index + 1} down`}
                      className="p-0.5 text-[#7D7D8C] hover:text-white disabled:opacity-30"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="p-2.5 border-t border-white/[0.07] space-y-1.5">
          <button
            type="button"
            onClick={() => openInputRef.current?.click()}
            className="w-full h-8 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] text-[#E4E4EC] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Open PDF</span>
          </button>
        </div>
      </aside>

      {/* Center Stage */}
      <main className="flex-1 h-full overflow-auto studio-canvas-grid flex flex-col items-center p-6 sm:p-10 pb-24 md:pb-10">
        {toolMode !== 'select' && (
          <div className="mb-4 px-3.5 py-2 rounded-full bg-indigo-500/18 border border-indigo-400/35 text-xs text-indigo-100 flex items-center gap-2">
            <span>
              Click anywhere on the page to place{' '}
              <strong>{toolMode === 'highlight' ? 'highlight note' : 'text annotation'}</strong>
            </span>
            <button
              type="button"
              onClick={() => setToolMode('select')}
              className="text-indigo-300 hover:text-white underline ml-1"
            >
              Cancel
            </button>
          </div>
        )}

        {activePage ? (
          <div
            ref={stageCanvasRef}
            onClick={handleStageClick}
            style={{
              width: `${Math.round(540 * (zoom / 100))}px`,
              maxWidth: '100%',
            }}
            className={`relative rounded-lg overflow-hidden shadow-[0_28px_80px_rgba(0,0,0,0.68)] bg-[#14141D] border border-white/[0.09] transition-[width] duration-150 ${
              toolMode !== 'select' ? 'cursor-crosshair' : 'cursor-default'
            }`}
          >
            {stagePreviewUrl || activePage.thumbnailUrl ? (
              <img
                src={stagePreviewUrl || activePage.thumbnailUrl}
                alt={`Preview of ${activePage.label}`}
                style={{ transform: `rotate(${activePage.rotation}deg)` }}
                className="w-full h-auto block transition-transform duration-200 select-none"
                draggable={false}
              />
            ) : (
              <div className="aspect-[3/4] w-full flex items-center justify-center">
                {stageLoading && <Loader2 className="w-6 h-6 text-indigo-400 animate-spin" />}
              </div>
            )}

            {/* Watermark Preview Overlay */}
            {watermark.enabled && watermark.text.trim() && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
              >
                <span
                  style={{
                    opacity: watermark.opacity,
                    fontSize: `${Math.round(watermark.size * (zoom / 100) * 0.9)}px`,
                    transform: 'rotate(-34deg)',
                  }}
                  className="font-bold tracking-widest text-indigo-200/90 select-none whitespace-nowrap"
                >
                  {watermark.text}
                </span>
              </div>
            )}

            {/* Annotations Layer */}
            {activePageAnnots.map((annot) => (
              <div
                key={annot.id}
                style={{
                  left: `${annot.xPercent}%`,
                  top: `${annot.yPercent}%`,
                  fontSize: `${Math.max(10, Math.round(annot.fontSize * (zoom / 100)))}px`,
                  color: annot.type === 'highlight' ? '#18181B' : annot.color,
                  backgroundColor:
                    annot.type === 'highlight' ? 'rgba(250, 204, 21, 0.42)' : 'transparent',
                }}
                className="absolute px-1.5 py-0.5 rounded font-semibold leading-tight pointer-events-none max-w-[70%]"
              >
                {annot.text}
              </div>
            ))}
          </div>
        ) : (
          <div className="m-auto text-center space-y-3">
            <p className="text-sm text-[#9A9AA6]">No PDF loaded yet.</p>
            <button
              type="button"
              onClick={() => openInputRef.current?.click()}
              className="h-9 px-4 rounded-lg bg-[#6366F1] text-white text-xs font-semibold"
            >
              Upload PDF
            </button>
          </div>
        )}
      </main>

      {/* Right Collapsible Inspector */}
      {inspectorOpen && (
        <aside
          aria-label="PDF Inspector"
          className="hidden md:flex flex-col w-[280px] shrink-0 h-full bg-[#0D0D14] border-l border-white/[0.08] overflow-y-auto"
        >
          <div className="p-4 space-y-6">
            {/* Page Actions */}
            <section className="space-y-3">
              <h2 className="text-xs font-semibold text-[#F4F4F6]">Active page</h2>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={rotateActive}
                  disabled={!activePage}
                  className="h-8 px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] text-xs text-[#E4E4EC] flex items-center justify-center gap-1.5 transition-colors"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Rotate 90°</span>
                </button>
                <button
                  type="button"
                  onClick={() => activePage && deletePage(activePage.id)}
                  disabled={!activePage || pages.length <= 1}
                  className="h-8 px-2.5 rounded-lg bg-white/[0.05] hover:bg-rose-500/20 hover:text-rose-200 disabled:opacity-40 text-xs text-[#E4E4EC] flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => mergeInputRef.current?.click()}
                className="w-full h-8 px-3 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs text-[#D4D4DC] flex items-center justify-center gap-1.5 transition-colors"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>Merge PDF File</span>
              </button>
            </section>

            <div className="h-px bg-white/[0.07]" />

            {/* Annotate */}
            <section className="space-y-3">
              <h2 className="text-xs font-semibold text-[#F4F4F6]">Annotations</h2>
              <label className="block space-y-1">
                <span className="text-[11px] text-[#8C8C9A]">Note text</span>
                <input
                  type="text"
                  value={newAnnotText}
                  onChange={(e) => setNewAnnotText(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-lg bg-[#151520] border border-white/[0.08] text-xs text-[#F4F4F6] focus:outline-none focus:border-indigo-400"
                />
              </label>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#8C8C9A]">Ink color</span>
                <div className="flex items-center gap-1.5">
                  {['#6366F1', '#18181B', '#E11D48', '#10B981'].map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setNewAnnotColor(hex)}
                      aria-label={`Set annotation color ${hex}`}
                      className={`w-5 h-5 rounded-full border ${
                        newAnnotColor === hex ? 'border-white scale-110' : 'border-white/20'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setToolMode(toolMode === 'text' ? 'select' : 'text')}
                  className={`h-8 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors ${
                    toolMode === 'text'
                      ? 'bg-indigo-500/20 border-indigo-400/50 text-white'
                      : 'bg-white/[0.04] border-white/[0.08] text-[#D4D4DC] hover:bg-white/[0.08]'
                  }`}
                >
                  <Type className="w-3.5 h-3.5" />
                  <span>Add Text</span>
                </button>
                <button
                  type="button"
                  onClick={() => setToolMode(toolMode === 'highlight' ? 'select' : 'highlight')}
                  className={`h-8 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors ${
                    toolMode === 'highlight'
                      ? 'bg-amber-400/20 border-amber-300/50 text-amber-100'
                      : 'bg-white/[0.04] border-white/[0.08] text-[#D4D4DC] hover:bg-white/[0.08]'
                  }`}
                >
                  <Highlighter className="w-3.5 h-3.5" />
                  <span>Highlight</span>
                </button>
              </div>

              {activePageAnnots.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {activePageAnnots.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white/[0.03] text-xs"
                    >
                      <span className="truncate text-[#D4D4DC]">{a.text}</span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateAnnotations(annotations.filter((item) => item.id !== a.id))
                        }
                        aria-label={`Remove annotation ${a.text}`}
                        className="text-[#7D7D8C] hover:text-rose-300"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <div className="h-px bg-white/[0.07]" />

            {/* Watermark */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-[#F4F4F6]">Watermark</h2>
                <button
                  type="button"
                  role="switch"
                  aria-checked={watermark.enabled}
                  onClick={() =>
                    onUpdateWatermark({ ...watermark, enabled: !watermark.enabled })
                  }
                  className={`w-9 h-5 rounded-full transition-colors relative ${
                    watermark.enabled ? 'bg-[#6366F1]' : 'bg-white/[0.14]'
                  }`}
                >
                  <span
                    className={`block w-3.5 h-3.5 rounded-full bg-white absolute top-0.5 transition-transform ${
                      watermark.enabled ? 'translate-x-[18px]' : 'translate-x-[3px]'
                    }`}
                  />
                </button>
              </div>
              <input
                type="text"
                value={watermark.text}
                onChange={(e) => onUpdateWatermark({ ...watermark, text: e.target.value })}
                aria-label="Watermark text"
                placeholder="CONFIDENTIAL"
                className="w-full h-8 px-2.5 rounded-lg bg-[#151520] border border-white/[0.08] text-xs text-[#F4F4F6] focus:outline-none focus:border-indigo-400"
              />
              <label className="block space-y-1.5">
                <div className="flex justify-between text-[11px] text-[#8C8C9A]">
                  <span>Opacity</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(watermark.opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={0.55}
                  step={0.05}
                  value={watermark.opacity}
                  onChange={(e) =>
                    onUpdateWatermark({ ...watermark, opacity: Number(e.target.value) })
                  }
                  className="studio-slider"
                />
              </label>
              <label className="block space-y-1.5">
                <div className="flex justify-between text-[11px] text-[#8C8C9A]">
                  <span>Size</span>
                  <span className="font-mono tabular-nums">{watermark.size}px</span>
                </div>
                <input
                  type="range"
                  min={28}
                  max={84}
                  step={2}
                  value={watermark.size}
                  onChange={(e) =>
                    onUpdateWatermark({ ...watermark, size: Number(e.target.value) })
                  }
                  className="studio-slider"
                />
              </label>
            </section>

            <div className="h-px bg-white/[0.07]" />

            {/* Cross-Format AI Trigger */}
            <section className="space-y-2">
              <h2 className="text-xs font-semibold text-[#F4F4F6]">Quick workflows</h2>
              <button
                type="button"
                onClick={onOpenAi}
                className="w-full h-9 px-3 rounded-lg bg-indigo-500/14 hover:bg-indigo-500/22 border border-indigo-400/30 text-indigo-200 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Convert PDF to 8-Slide Deck</span>
              </button>
            </section>
          </div>
        </aside>
      )}
    </div>
  );
}

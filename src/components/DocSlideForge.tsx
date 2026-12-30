import { useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import TextAlign from '@tiptap/extension-text-align';
import Highlight from '@tiptap/extension-highlight';
import { TextStyle } from '@tiptap/extension-text-style';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Copy,
  Heading1,
  Heading2,
  Highlighter,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  Plus,
  Quote,
  Redo2,
  Sparkles,
  Trash2,
  Underline as UnderlineIcon,
  Undo2,
  Upload,
} from 'lucide-react';
import type {
  DocForgeMode,
  SlideItem,
  SlideLayout,
  SlideThemeId,
} from '../types/studio';
import { countWords, reorderItems } from '../utils/studioLogic';

interface DocSlideForgeProps {
  mode: DocForgeMode;
  docHtml: string;
  onChangeDocHtml: (html: string) => void;
  slides: SlideItem[];
  onChangeSlides: (next: SlideItem[]) => void;
  slideTheme: SlideThemeId;
  onChangeSlideTheme: (theme: SlideThemeId) => void;
  deckTitle: string;
  onChangeDeckTitle: (title: string) => void;
  inspectorOpen: boolean;
  onUploadDocx: (file: File) => Promise<void>;
  onOpenAi: () => void;
}

const SLIDE_THEME_STYLES: Record<
  SlideThemeId,
  { name: string; bg: string; fg: string; muted: string; accent: string; surface: string; swatch: string }
> = {
  obsidian: {
    name: 'Obsidian',
    bg: '#0A0A0F',
    fg: '#F4F4F6',
    muted: '#9A9AA6',
    accent: '#6366F1',
    surface: '#141420',
    swatch: 'linear-gradient(135deg, #0A0A0F 55%, #6366F1)',
  },
  graphite: {
    name: 'Graphite',
    bg: '#13151A',
    fg: '#F8FAFC',
    muted: '#94A3B8',
    accent: '#38BDF8',
    surface: '#1D2129',
    swatch: 'linear-gradient(135deg, #13151A 55%, #38BDF8)',
  },
  editorial: {
    name: 'Editorial',
    bg: '#F6F5F1',
    fg: '#141418',
    muted: '#5A5A66',
    accent: '#312E81',
    surface: '#E8E6DF',
    swatch: 'linear-gradient(135deg, #F6F5F1 55%, #312E81)',
  },
  indigo: {
    name: 'Deep Indigo',
    bg: '#0E1024',
    fg: '#F5F7FF',
    muted: '#A5B4FC',
    accent: '#818CF8',
    surface: '#191C3B',
    swatch: 'linear-gradient(135deg, #0E1024 55%, #818CF8)',
  },
};

export function DocSlideForge({
  mode,
  docHtml,
  onChangeDocHtml,
  slides,
  onChangeSlides,
  slideTheme,
  onChangeSlideTheme,
  deckTitle,
  onChangeDeckTitle,
  inspectorOpen,
  onUploadDocx,
  onOpenAi,
}: DocSlideForgeProps) {
  const [paperDark, setPaperDark] = useState(false);
  const [activeSlideId, setActiveSlideId] = useState(slides[0]?.id || '');
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const docxInputRef = useRef<HTMLInputElement | null>(null);
  const slideImageInputRef = useRef<HTMLInputElement | null>(null);

  const editor = useEditor({
    extensions: [
      StarterKit,
      TextStyle,
      Highlight.configure({ multicolor: false }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
    ],
    content: docHtml,
    editorProps: {
      attributes: {
        class: `tiptap-doc ${paperDark ? 'dark-page' : ''} min-h-[760px] focus:outline-none`,
      },
    },
    onUpdate: ({ editor: ed }) => {
      onChangeDocHtml(ed.getHTML());
    },
  });

  // Sync external updates (e.g., AI rewrite or DOCX import) into Tiptap editor
  useEffect(() => {
    if (!editor) return;
    const current = editor.getHTML();
    if (docHtml !== current) {
      editor.commands.setContent(docHtml, { emitUpdate: false });
    }
  }, [docHtml, editor]);

  // Toggle dark/light paper class safely
  useEffect(() => {
    if (!editor) return;
    editor.setOptions({
      editorProps: {
        attributes: {
          class: `tiptap-doc ${paperDark ? 'dark-page' : ''} min-h-[760px] focus:outline-none`,
        },
      },
    });
  }, [paperDark, editor]);

  useEffect(() => {
    if (!slides.some((s) => s.id === activeSlideId) && slides[0]) {
      setActiveSlideId(slides[0].id);
    }
  }, [slides, activeSlideId]);

  const activeSlide = slides.find((s) => s.id === activeSlideId) || slides[0];
  const theme = SLIDE_THEME_STYLES[slideTheme];
  const words = countWords(docHtml);
  const readMinutes = Math.max(1, Math.ceil(words / 220));

  const updateSlide = (patch: Partial<SlideItem>) => {
    if (!activeSlide) return;
    onChangeSlides(
      slides.map((s) => (s.id === activeSlide.id ? { ...s, ...patch } : s))
    );
  };

  const addSlide = () => {
    const newSlide: SlideItem = {
      id: `slide-${Date.now()}`,
      layout: 'bullets',
      title: 'New Slide Title',
      subtitle: 'Supporting context or section header',
      bullets: ['Key point one', 'Key point two', 'Key point three'],
      notes: '',
    };
    onChangeSlides([...slides, newSlide]);
    setActiveSlideId(newSlide.id);
  };

  const duplicateSlide = () => {
    if (!activeSlide) return;
    const copy: SlideItem = {
      ...activeSlide,
      id: `slide-${Date.now()}`,
      title: `${activeSlide.title} (Copy)`,
      bullets: [...activeSlide.bullets],
    };
    const idx = slides.findIndex((s) => s.id === activeSlide.id);
    const next = [...slides];
    next.splice(idx + 1, 0, copy);
    onChangeSlides(next);
    setActiveSlideId(copy.id);
  };

  const deleteSlide = (id: string) => {
    if (slides.length <= 1) return;
    onChangeSlides(slides.filter((s) => s.id !== id));
  };

  return (
    <div className="flex h-full w-full overflow-hidden">
      <input
        ref={docxInputRef}
        type="file"
        accept=".docx,.md,.txt,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void onUploadDocx(f);
          e.target.value = '';
        }}
      />
      <input
        ref={slideImageInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && activeSlide) {
            const reader = new FileReader();
            reader.onload = () => {
              if (typeof reader.result === 'string') {
                updateSlide({ imageUrl: reader.result });
              }
            };
            reader.readAsDataURL(file);
          }
          e.target.value = '';
        }}
      />

      {mode === 'document' ? (
        <>
          {/* Center Tiptap Document Stage */}
          <div className="flex-1 flex flex-col h-full overflow-hidden">
            {/* Formatting ribbon */}
            {editor && (
              <div className="shrink-0 h-11 px-4 border-b border-white/[0.07] bg-[#0D0D14] flex items-center gap-1 overflow-x-auto">
                {[
                  {
                    label: 'Undo',
                    icon: Undo2,
                    active: false,
                    onClick: () => editor.chain().focus().undo().run(),
                  },
                  {
                    label: 'Redo',
                    icon: Redo2,
                    active: false,
                    onClick: () => editor.chain().focus().redo().run(),
                  },
                  {
                    label: 'Heading 1',
                    icon: Heading1,
                    active: editor.isActive('heading', { level: 1 }),
                    onClick: () => editor.chain().focus().toggleHeading({ level: 1 }).run(),
                  },
                  {
                    label: 'Heading 2',
                    icon: Heading2,
                    active: editor.isActive('heading', { level: 2 }),
                    onClick: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
                  },
                  {
                    label: 'Bold',
                    icon: Bold,
                    active: editor.isActive('bold'),
                    onClick: () => editor.chain().focus().toggleBold().run(),
                  },
                  {
                    label: 'Italic',
                    icon: Italic,
                    active: editor.isActive('italic'),
                    onClick: () => editor.chain().focus().toggleItalic().run(),
                  },
                  {
                    label: 'Underline',
                    icon: UnderlineIcon,
                    active: editor.isActive('underline'),
                    onClick: () => editor.chain().focus().toggleUnderline().run(),
                  },
                  {
                    label: 'Highlight',
                    icon: Highlighter,
                    active: editor.isActive('highlight'),
                    onClick: () => editor.chain().focus().toggleHighlight().run(),
                  },
                  {
                    label: 'Bullet List',
                    icon: List,
                    active: editor.isActive('bulletList'),
                    onClick: () => editor.chain().focus().toggleBulletList().run(),
                  },
                  {
                    label: 'Ordered List',
                    icon: ListOrdered,
                    active: editor.isActive('orderedList'),
                    onClick: () => editor.chain().focus().toggleOrderedList().run(),
                  },
                  {
                    label: 'Quote',
                    icon: Quote,
                    active: editor.isActive('blockquote'),
                    onClick: () => editor.chain().focus().toggleBlockquote().run(),
                  },
                  {
                    label: 'Align Left',
                    icon: AlignLeft,
                    active: editor.isActive({ textAlign: 'left' }),
                    onClick: () => editor.chain().focus().setTextAlign('left').run(),
                  },
                  {
                    label: 'Align Center',
                    icon: AlignCenter,
                    active: editor.isActive({ textAlign: 'center' }),
                    onClick: () => editor.chain().focus().setTextAlign('center').run(),
                  },
                  {
                    label: 'Align Right',
                    icon: AlignRight,
                    active: editor.isActive({ textAlign: 'right' }),
                    onClick: () => editor.chain().focus().setTextAlign('right').run(),
                  },
                ].map((btn) => {
                  const Icon = btn.icon;
                  return (
                    <button
                      key={btn.label}
                      type="button"
                      onClick={btn.onClick}
                      aria-label={btn.label}
                      title={btn.label}
                      className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                        btn.active
                          ? 'bg-indigo-500/25 text-indigo-200'
                          : 'text-[#9A9AA6] hover:text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </button>
                  );
                })}
                <div className="flex-1" />
                <button
                  type="button"
                  onClick={() => docxInputRef.current?.click()}
                  className="h-7 px-2.5 rounded-md bg-white/[0.05] hover:bg-white/[0.09] text-[11px] font-medium text-[#D4D4DC] flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3 h-3" />
                  <span>Import DOCX</span>
                </button>
              </div>
            )}

            <main className="flex-1 overflow-y-auto studio-canvas-grid p-6 sm:p-10 pb-24 md:pb-12">
              <div
                className={`mx-auto max-w-[780px] rounded-xl px-8 sm:px-14 py-12 shadow-[0_24px_80px_rgba(0,0,0,0.55)] border transition-colors ${
                  paperDark
                    ? 'bg-[#12121B] border-white/[0.09]'
                    : 'bg-[#FAF9F6] border-black/10'
                }`}
              >
                <EditorContent editor={editor} />
              </div>
            </main>
          </div>

          {/* Document Inspector */}
          {inspectorOpen && (
            <aside
              aria-label="Document Inspector"
              className="hidden md:flex flex-col w-[280px] shrink-0 h-full bg-[#0D0D14] border-l border-white/[0.08] overflow-y-auto p-4 space-y-6"
            >
              <section className="space-y-3">
                <h2 className="text-xs font-semibold text-[#F4F4F6]">Document metrics</h2>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-white/[0.03] border border-white/[0.06]">
                    <p className="text-[#7D7D8C] text-[11px]">Words</p>
                    <p className="font-mono tabular-nums text-base font-semibold text-[#F4F4F6] mt-0.5">
                      {words}
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-white/[0.03] border border-white/[0.06]">
                    <p className="text-[#7D7D8C] text-[11px]">Read time</p>
                    <p className="font-mono tabular-nums text-base font-semibold text-[#F4F4F6] mt-0.5">
                      {readMinutes}m
                    </p>
                  </div>
                </div>
              </section>

              <div className="h-px bg-white/[0.07]" />

              <section className="space-y-3">
                <h2 className="text-xs font-semibold text-[#F4F4F6]">Page canvas</h2>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaperDark(false)}
                    className={`h-8 rounded-lg text-xs font-medium border transition-colors ${
                      !paperDark
                        ? 'bg-indigo-500/20 border-indigo-400/40 text-white'
                        : 'bg-white/[0.04] border-white/[0.08] text-[#9A9AA6]'
                    }`}
                  >
                    Paper Light
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaperDark(true)}
                    className={`h-8 rounded-lg text-xs font-medium border transition-colors ${
                      paperDark
                        ? 'bg-indigo-500/20 border-indigo-400/40 text-white'
                        : 'bg-white/[0.04] border-white/[0.08] text-[#9A9AA6]'
                    }`}
                  >
                    Obsidian
                  </button>
                </div>
              </section>

              <div className="h-px bg-white/[0.07]" />

              <section className="space-y-2.5">
                <h2 className="text-xs font-semibold text-[#F4F4F6]">AI synthesis</h2>
                <button
                  type="button"
                  onClick={onOpenAi}
                  className="w-full h-9 px-3 rounded-lg bg-indigo-500/14 hover:bg-indigo-500/22 border border-indigo-400/30 text-indigo-200 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Convert to 8-Slide Deck</span>
                </button>
                <p className="text-[11px] text-[#7D7D8C] leading-relaxed">
                  Use ⌘K to rewrite prose, condense into executive bullets, or generate editable presentation slides straight from this document.
                </p>
              </section>
            </aside>
          )}
        </>
      ) : (
        <>
          {/* Slide Filmstrip */}
          <aside
            aria-label="Slide deck filmstrip"
            className="hidden sm:flex flex-col w-[196px] shrink-0 h-full bg-[#0C0C13] border-r border-white/[0.08]"
          >
            <div className="px-3 py-2.5 border-b border-white/[0.07] flex items-center justify-between">
              <span className="text-[11px] font-medium text-[#9A9AA6]">
                Slides · <span className="font-mono tabular-nums">{slides.length}</span>
              </span>
              <button
                type="button"
                onClick={addSlide}
                aria-label="Add new slide"
                className="p-1 rounded-md text-[#9A9AA6] hover:text-white hover:bg-white/[0.07]"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {slides.map((s, idx) => {
                const selected = s.id === activeSlide?.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    draggable
                    onDragStart={() => setDragIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIdx !== null && dragIdx !== idx) {
                        onChangeSlides(reorderItems(slides, dragIdx, idx));
                      }
                      setDragIdx(null);
                    }}
                    onClick={() => setActiveSlideId(s.id)}
                    className={`w-full text-left rounded-lg p-1.5 border transition-colors ${
                      selected
                        ? 'border-indigo-400/75 bg-white/[0.05]'
                        : 'border-white/[0.07] bg-white/[0.02] hover:border-white/[0.16]'
                    }`}
                  >
                    <div
                      className="aspect-video rounded overflow-hidden p-2.5 flex flex-col justify-between relative"
                      style={{ backgroundColor: theme.bg, color: theme.fg }}
                    >
                      <span
                        className="w-4 h-0.5 rounded-full"
                        style={{ backgroundColor: theme.accent }}
                      />
                      <p className="text-[9px] font-semibold leading-tight line-clamp-2">
                        {s.title}
                      </p>
                    </div>
                    <div className="mt-1 px-0.5 flex items-center justify-between text-[10px] text-[#8C8C9A]">
                      <span className="font-mono tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span>{s.layout}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="p-2.5 border-t border-white/[0.07]">
              <button
                type="button"
                onClick={addSlide}
                className="w-full h-8 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] text-xs font-medium text-[#E4E4EC] flex items-center justify-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Slide</span>
              </button>
            </div>
          </aside>

          {/* Center 16:9 Slide Canvas */}
          <main className="flex-1 h-full overflow-auto studio-canvas-grid flex flex-col items-center justify-center p-6 sm:p-10 pb-24 md:pb-10 gap-5">
            {activeSlide && (
              <div
                className="w-full max-w-[900px] aspect-video rounded-xl overflow-hidden border border-white/[0.12] shadow-[0_32px_90px_rgba(0,0,0,0.72)] relative flex flex-col justify-between p-8 sm:p-12 transition-colors"
                style={{ backgroundColor: theme.bg, color: theme.fg }}
              >
                {/* Optional Cover Backdrop Image */}
                {activeSlide.layout === 'title' && activeSlide.imageUrl && (
                  <>
                    <img
                      src={activeSlide.imageUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none"
                    />
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background: `linear-gradient(120deg, ${theme.bg}F0 35%, ${theme.bg}88 100%)`,
                      }}
                    />
                  </>
                )}

                <div className="relative z-10 flex items-center justify-between">
                  <span
                    className="w-10 h-1 rounded-full"
                    style={{ backgroundColor: theme.accent }}
                  />
                  <span className="text-[11px] font-mono opacity-60 tabular-nums">
                    {deckTitle} · {slides.findIndex((s) => s.id === activeSlide.id) + 1}/{slides.length}
                  </span>
                </div>

                {activeSlide.layout === 'title' && (
                  <div className="relative z-10 my-auto max-w-2xl space-y-4">
                    <h2 className="text-3xl sm:text-5xl font-semibold tracking-tight leading-[1.08]">
                      {activeSlide.title}
                    </h2>
                    {activeSlide.subtitle && (
                      <p className="text-base sm:text-xl leading-relaxed" style={{ color: theme.muted }}>
                        {activeSlide.subtitle}
                      </p>
                    )}
                    {activeSlide.bullets.length > 0 && (
                      <p className="text-xs sm:text-sm pt-4" style={{ color: theme.accent }}>
                        {activeSlide.bullets.join('   ·   ')}
                      </p>
                    )}
                  </div>
                )}

                {activeSlide.layout === 'bullets' && (
                  <div className="relative z-10 my-auto space-y-5">
                    <div className="space-y-1">
                      <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight">
                        {activeSlide.title}
                      </h2>
                      {activeSlide.subtitle && (
                        <p className="text-sm sm:text-base" style={{ color: theme.muted }}>
                          {activeSlide.subtitle}
                        </p>
                      )}
                    </div>
                    <ul className="space-y-3 max-w-3xl">
                      {activeSlide.bullets.map((b, i) => (
                        <li key={i} className="flex items-start gap-3 text-sm sm:text-lg leading-snug">
                          <span
                            className="w-1.5 h-1.5 rounded-full mt-2.5 shrink-0"
                            style={{ backgroundColor: theme.accent }}
                          />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {activeSlide.layout === 'split' && (
                  <div className="relative z-10 my-auto grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                    <div className="md:col-span-7 space-y-4">
                      <div>
                        <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                          {activeSlide.title}
                        </h2>
                        {activeSlide.subtitle && (
                          <p className="text-xs sm:text-sm mt-1" style={{ color: theme.muted }}>
                            {activeSlide.subtitle}
                          </p>
                        )}
                      </div>
                      <ul className="space-y-2.5 text-xs sm:text-[15px] leading-relaxed">
                        {activeSlide.bullets.map((b, i) => (
                          <li key={i} className="flex items-start gap-2.5">
                            <span
                              className="w-1.5 h-1.5 rounded-full mt-2 shrink-0"
                              style={{ backgroundColor: theme.accent }}
                            />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div
                      className="md:col-span-5 aspect-[4/3] rounded-lg overflow-hidden border border-white/10 flex items-center justify-center"
                      style={{ backgroundColor: theme.surface }}
                    >
                      {activeSlide.imageUrl ? (
                        <img
                          src={activeSlide.imageUrl}
                          alt={activeSlide.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-xs" style={{ color: theme.muted }}>
                          Upload visual in Inspector
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {activeSlide.layout === 'metric' && (
                  <div className="relative z-10 my-auto grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                    <div
                      className="md:col-span-5 p-6 sm:p-8 rounded-xl border border-white/10 space-y-2"
                      style={{ backgroundColor: theme.surface }}
                    >
                      <p
                        className="text-4xl sm:text-6xl font-bold font-mono tabular-nums tracking-tight"
                        style={{ color: theme.accent }}
                      >
                        {activeSlide.metricValue || '4.2x'}
                      </p>
                      <p className="text-xs sm:text-sm leading-relaxed" style={{ color: theme.muted }}>
                        {activeSlide.metricLabel || activeSlide.subtitle}
                      </p>
                    </div>
                    <div className="md:col-span-7 space-y-4">
                      <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                        {activeSlide.title}
                      </h2>
                      <ul className="space-y-2.5 text-xs sm:text-[15px] leading-relaxed">
                        {activeSlide.bullets.map((b, i) => (
                          <li key={i} className="flex items-start gap-2.5">
                            <span
                              className="w-1.5 h-1.5 rounded-full mt-2 shrink-0"
                              style={{ backgroundColor: theme.accent }}
                            />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {activeSlide.layout === 'quote' && (
                  <div className="relative z-10 my-auto max-w-3xl space-y-5">
                    <p className="text-xs font-semibold tracking-wide" style={{ color: theme.accent }}>
                      {activeSlide.title}
                    </p>
                    <blockquote className="text-xl sm:text-3xl font-medium italic leading-snug">
                      {activeSlide.bullets[0] || activeSlide.subtitle}
                    </blockquote>
                    {activeSlide.subtitle && (
                      <p className="text-sm" style={{ color: theme.muted }}>
                        — {activeSlide.subtitle}
                      </p>
                    )}
                  </div>
                )}

                <div className="relative z-10 h-1" />
              </div>
            )}
          </main>

          {/* Slide Inspector */}
          {inspectorOpen && activeSlide && (
            <aside
              aria-label="Slide Inspector"
              className="hidden md:flex flex-col w-[290px] shrink-0 h-full bg-[#0D0D14] border-l border-white/[0.08] overflow-y-auto p-4 space-y-5"
            >
              <section className="space-y-2.5">
                <h2 className="text-xs font-semibold text-[#F4F4F6]">Deck title</h2>
                <input
                  type="text"
                  value={deckTitle}
                  onChange={(e) => onChangeDeckTitle(e.target.value)}
                  aria-label="Presentation deck title"
                  className="w-full h-8 px-2.5 rounded-lg bg-[#151520] border border-white/[0.08] text-xs text-[#F4F4F6] focus:outline-none focus:border-indigo-400"
                />
              </section>

              <section className="space-y-2.5">
                <h2 className="text-xs font-semibold text-[#F4F4F6]">Theme</h2>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(SLIDE_THEME_STYLES) as SlideThemeId[]).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onChangeSlideTheme(id)}
                      className={`h-9 px-2.5 rounded-lg border text-xs flex items-center gap-2 transition-colors ${
                        slideTheme === id
                          ? 'border-indigo-400/60 bg-indigo-500/15 text-white'
                          : 'border-white/[0.08] bg-white/[0.03] text-[#B4B4C2] hover:bg-white/[0.06]'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-full shrink-0 border border-white/15"
                        style={{ background: SLIDE_THEME_STYLES[id].swatch }}
                      />
                      <span className="truncate">{SLIDE_THEME_STYLES[id].name}</span>
                    </button>
                  ))}
                </div>
              </section>

              <div className="h-px bg-white/[0.07]" />

              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold text-[#F4F4F6]">Slide content</h2>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={duplicateSlide}
                      aria-label="Duplicate slide"
                      className="p-1 rounded text-[#8C8C9A] hover:text-white hover:bg-white/[0.07]"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSlide(activeSlide.id)}
                      disabled={slides.length <= 1}
                      aria-label="Delete slide"
                      className="p-1 rounded text-[#8C8C9A] hover:text-rose-300 disabled:opacity-30 hover:bg-white/[0.07]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <label className="block space-y-1">
                  <span className="text-[11px] text-[#8C8C9A]">Layout</span>
                  <select
                    value={activeSlide.layout}
                    onChange={(e) => updateSlide({ layout: e.target.value as SlideLayout })}
                    className="w-full h-8 px-2.5 rounded-lg bg-[#151520] border border-white/[0.08] text-xs text-[#F4F4F6] focus:outline-none focus:border-indigo-400"
                  >
                    <option value="title">Title Cover</option>
                    <option value="bullets">Bullet Points</option>
                    <option value="split">Split Media</option>
                    <option value="metric">Key Metric</option>
                    <option value="quote">Editorial Quote</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-[#8C8C9A]">Heading</span>
                  <input
                    type="text"
                    value={activeSlide.title}
                    onChange={(e) => updateSlide({ title: e.target.value })}
                    className="w-full h-8 px-2.5 rounded-lg bg-[#151520] border border-white/[0.08] text-xs text-[#F4F4F6] focus:outline-none focus:border-indigo-400"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-[#8C8C9A]">Subtitle / Attribution</span>
                  <input
                    type="text"
                    value={activeSlide.subtitle || ''}
                    onChange={(e) => updateSlide({ subtitle: e.target.value })}
                    className="w-full h-8 px-2.5 rounded-lg bg-[#151520] border border-white/[0.08] text-xs text-[#F4F4F6] focus:outline-none focus:border-indigo-400"
                  />
                </label>

                {activeSlide.layout === 'metric' && (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[#8C8C9A]">Metric</span>
                      <input
                        type="text"
                        value={activeSlide.metricValue || ''}
                        onChange={(e) => updateSlide({ metricValue: e.target.value })}
                        className="w-full h-8 px-2.5 rounded-lg bg-[#151520] border border-white/[0.08] text-xs font-mono text-[#F4F4F6] focus:outline-none focus:border-indigo-400"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[#8C8C9A]">Label</span>
                      <input
                        type="text"
                        value={activeSlide.metricLabel || ''}
                        onChange={(e) => updateSlide({ metricLabel: e.target.value })}
                        className="w-full h-8 px-2.5 rounded-lg bg-[#151520] border border-white/[0.08] text-xs text-[#F4F4F6] focus:outline-none focus:border-indigo-400"
                      />
                    </label>
                  </div>
                )}

                <label className="block space-y-1">
                  <span className="text-[11px] text-[#8C8C9A]">Bullets (one per line)</span>
                  <textarea
                    rows={4}
                    value={activeSlide.bullets.join('\n')}
                    onChange={(e) =>
                      updateSlide({
                        bullets: e.target.value.split('\n').filter((line) => line.length > 0),
                      })
                    }
                    className="w-full p-2.5 rounded-lg bg-[#151520] border border-white/[0.08] text-xs text-[#F4F4F6] leading-relaxed focus:outline-none focus:border-indigo-400 resize-y"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => slideImageInputRef.current?.click()}
                  className="w-full h-8 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-xs text-[#D4D4DC] flex items-center justify-center gap-1.5"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>{activeSlide.imageUrl ? 'Replace Slide Image' : 'Add Slide Image'}</span>
                </button>

                <label className="block space-y-1">
                  <span className="text-[11px] text-[#8C8C9A]">Speaker notes</span>
                  <textarea
                    rows={2}
                    value={activeSlide.notes || ''}
                    onChange={(e) => updateSlide({ notes: e.target.value })}
                    className="w-full p-2 rounded-lg bg-[#151520] border border-white/[0.08] text-xs text-[#C8C8D4] focus:outline-none focus:border-indigo-400 resize-none"
                  />
                </label>
              </section>
            </aside>
          )}
        </>
      )}
    </div>
  );
}

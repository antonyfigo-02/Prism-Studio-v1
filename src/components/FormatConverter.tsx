import { useRef } from 'react';
import { RotateCcw, Upload } from 'lucide-react';
import type { ImageEditState, SlideItem } from '../types/studio';
import { buildImageFilterString, slidesToPlainText } from '../utils/studioLogic';
import { triggerDownload } from '../utils/exporters';

interface FormatConverterProps {
  imageSrc: string;
  imageName: string;
  imageEdit: ImageEditState;
  docHtml: string;
  slides: SlideItem[];
  inspectorOpen: boolean;
  onUpdateImageEdit: (next: ImageEditState) => void;
  onUploadImage: (file: File) => void;
  onExportImage: () => void;
  onExportDocx: () => void;
  onExportPptx: () => void;
}

export function FormatConverter({
  imageSrc,
  imageName,
  imageEdit,
  docHtml,
  slides,
  inspectorOpen,
  onUpdateImageEdit,
  onUploadImage,
  onExportImage,
  onExportDocx,
  onExportPptx,
}: FormatConverterProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const exportDocAsMarkdown = () => {
    const parser = new DOMParser();
    const dom = parser.parseFromString(docHtml, 'text/html');
    const lines: string[] = [];
    Array.from(dom.body.children).forEach((el) => {
      const tag = el.tagName.toLowerCase();
      const txt = (el.textContent || '').trim();
      if (!txt) return;
      if (tag === 'h1') lines.push(`# ${txt}\n`);
      else if (tag === 'h2') lines.push(`## ${txt}\n`);
      else if (tag === 'h3') lines.push(`### ${txt}\n`);
      else if (tag === 'ul' || tag === 'ol') {
        Array.from(el.children).forEach((li) => lines.push(`- ${(li.textContent || '').trim()}`));
        lines.push('');
      } else {
        lines.push(`${txt}\n`);
      }
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    triggerDownload(blob, 'OmniStudio-Brief.md');
  };

  const exportSlidesJson = () => {
    const blob = new Blob([JSON.stringify({ slides }, null, 2)], {
      type: 'application/json',
    });
    triggerDownload(blob, 'OmniStudio-Slides.json');
  };

  const exportSlidesTxt = () => {
    const blob = new Blob([slidesToPlainText(slides)], { type: 'text/plain;charset=utf-8' });
    triggerDownload(blob, 'OmniStudio-Slides.txt');
  };

  return (
    <div className="flex h-full w-full overflow-hidden">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUploadImage(f);
          e.target.value = '';
        }}
      />

      <main className="flex-1 h-full overflow-y-auto studio-canvas-grid p-6 sm:p-10 pb-24 md:pb-10">
        <div className="max-w-[980px] mx-auto space-y-8">
          {/* Image Live Preview & Converter */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-[#F4F4F6] tracking-tight">
                  Image Studio & Converter
                </h2>
                <p className="text-xs text-[#8C8C9A] mt-0.5">
                  {imageName} · Convert directly to PNG, JPEG, or WebP with tone adjustments
                </p>
              </div>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="h-8 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.1] text-xs text-[#F4F4F6] flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Replace Image</span>
              </button>
            </div>

            <div className="rounded-2xl bg-[#0E0E17] border border-white/[0.09] p-6 flex items-center justify-center min-h-[340px]">
              <img
                src={imageSrc}
                alt={imageName}
                referrerPolicy="no-referrer"
                style={{ filter: buildImageFilterString(imageEdit) }}
                className="max-h-[400px] w-auto max-w-full rounded-lg object-contain shadow-[0_24px_60px_rgba(0,0,0,0.6)] transition-[filter] duration-150"
              />
            </div>
          </section>

          {/* Cross-Format Quick Exports */}
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-[#F4F4F6]">Cross-format studio conversions</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                {
                  title: 'Image → ' + imageEdit.format.toUpperCase(),
                  desc: `${Math.round(imageEdit.scale * 100)}% scale · ${Math.round(imageEdit.quality * 100)}% quality`,
                  action: 'Convert Image',
                  onClick: onExportImage,
                },
                {
                  title: 'Active Doc → DOCX',
                  desc: 'Download native Word binary document',
                  action: 'Export .docx',
                  onClick: onExportDocx,
                },
                {
                  title: 'Active Doc → Markdown',
                  desc: 'Clean portable .md with headings & lists',
                  action: 'Export .md',
                  onClick: exportDocAsMarkdown,
                },
                {
                  title: 'Active Slides → PPTX',
                  desc: 'Editable PowerPoint presentation binary',
                  action: 'Export .pptx',
                  onClick: onExportPptx,
                },
                {
                  title: 'Active Slides → JSON',
                  desc: 'Structured deck schema for pipelines',
                  action: 'Export .json',
                  onClick: exportSlidesJson,
                },
                {
                  title: 'Active Slides → Plain Text',
                  desc: 'Speaker script and outline handout',
                  action: 'Export .txt',
                  onClick: exportSlidesTxt,
                },
              ].map((card) => (
                <div
                  key={card.title}
                  className="p-4 rounded-xl bg-[#101018] border border-white/[0.08] flex flex-col justify-between gap-4"
                >
                  <div>
                    <h3 className="text-[13px] font-semibold text-[#F4F4F6]">{card.title}</h3>
                    <p className="text-xs text-[#8C8C9A] mt-1">{card.desc}</p>
                  </div>
                  <button
                    type="button"
                    onClick={card.onClick}
                    className="h-8 px-3 rounded-lg bg-white/[0.06] hover:bg-indigo-500/25 hover:text-white border border-white/[0.08] text-xs font-medium text-[#E4E4EC] transition-colors self-start"
                  >
                    {card.action}
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>

      {/* Right Image Inspector */}
      {inspectorOpen && (
        <aside
          aria-label="Converter Inspector"
          className="hidden md:flex flex-col w-[280px] shrink-0 h-full bg-[#0D0D14] border-l border-white/[0.08] overflow-y-auto p-4 space-y-5"
        >
          <section className="space-y-3">
            <h2 className="text-xs font-semibold text-[#F4F4F6]">Output format</h2>
            <div className="grid grid-cols-3 gap-1.5">
              {(['png', 'jpeg', 'webp'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => onUpdateImageEdit({ ...imageEdit, format: fmt })}
                  className={`h-8 rounded-lg text-xs font-mono uppercase border transition-colors ${
                    imageEdit.format === fmt
                      ? 'bg-indigo-500/20 border-indigo-400/50 text-white'
                      : 'bg-white/[0.03] border-white/[0.08] text-[#9A9AA6]'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>

            <label className="block space-y-1.5 pt-1">
              <div className="flex justify-between text-[11px] text-[#8C8C9A]">
                <span>Quality</span>
                <span className="font-mono tabular-nums">
                  {Math.round(imageEdit.quality * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.4}
                max={1}
                step={0.05}
                value={imageEdit.quality}
                onChange={(e) =>
                  onUpdateImageEdit({ ...imageEdit, quality: Number(e.target.value) })
                }
                className="studio-slider"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-[11px] text-[#8C8C9A]">
                <span>Resize scale</span>
                <span className="font-mono tabular-nums">
                  {Math.round(imageEdit.scale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.25}
                max={2}
                step={0.25}
                value={imageEdit.scale}
                onChange={(e) =>
                  onUpdateImageEdit({ ...imageEdit, scale: Number(e.target.value) })
                }
                className="studio-slider"
              />
            </label>
          </section>

          <div className="h-px bg-white/[0.07]" />

          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-[#F4F4F6]">Image adjustments</h2>
              <button
                type="button"
                onClick={() =>
                  onUpdateImageEdit({
                    ...imageEdit,
                    brightness: 100,
                    contrast: 100,
                    saturation: 100,
                    blur: 0,
                    grayscale: 0,
                  })
                }
                className="text-[11px] text-[#8C8C9A] hover:text-white flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" /> Reset
              </button>
            </div>
            {[
              { label: 'Brightness', key: 'brightness' as const, min: 50, max: 150, suffix: '%' },
              { label: 'Contrast', key: 'contrast' as const, min: 50, max: 150, suffix: '%' },
              { label: 'Saturation', key: 'saturation' as const, min: 0, max: 200, suffix: '%' },
              { label: 'Grayscale', key: 'grayscale' as const, min: 0, max: 100, suffix: '%' },
              { label: 'Soft blur', key: 'blur' as const, min: 0, max: 10, suffix: 'px' },
            ].map((ctrl) => (
              <label key={ctrl.key} className="block space-y-1.5">
                <div className="flex justify-between text-[11px] text-[#8C8C9A]">
                  <span>{ctrl.label}</span>
                  <span className="font-mono tabular-nums">
                    {imageEdit[ctrl.key]}
                    {ctrl.suffix}
                  </span>
                </div>
                <input
                  type="range"
                  min={ctrl.min}
                  max={ctrl.max}
                  step={1}
                  value={imageEdit[ctrl.key]}
                  onChange={(e) =>
                    onUpdateImageEdit({ ...imageEdit, [ctrl.key]: Number(e.target.value) })
                  }
                  className="studio-slider"
                />
              </label>
            ))}
          </section>
        </aside>
      )}
    </div>
  );
}

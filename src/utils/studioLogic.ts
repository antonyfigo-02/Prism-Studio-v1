import type {
  CinemaLutId,
  DocForgeMode,
  ImageEditState,
  PdfPageItem,
  SlideItem,
  VideoGradingState,
  WorkspaceId,
} from '../types/studio';

export interface DetectedFileTarget {
  workspace: WorkspaceId;
  docMode?: DocForgeMode;
  kindLabel: string;
}

/**
 * Detects which OmniStudio workspace should open for a dropped or selected file.
 */
export function detectWorkspaceForFile(fileName: string, mimeType = ''): DetectedFileTarget {
  const lowerName = fileName.toLowerCase();
  const ext = lowerName.includes('.') ? lowerName.slice(lowerName.lastIndexOf('.') + 1) : '';
  const mime = mimeType.toLowerCase();

  if (ext === 'pdf' || mime === 'application/pdf') {
    return { workspace: 'pdf', kindLabel: 'PDF Document' };
  }
  if (ext === 'docx' || ext === 'doc' || mime.includes('wordprocessingml')) {
    return { workspace: 'docs', docMode: 'document', kindLabel: 'Word Document' };
  }
  if (ext === 'md' || ext === 'txt' || ext === 'markdown' || mime.startsWith('text/')) {
    return { workspace: 'docs', docMode: 'document', kindLabel: 'Text / Markdown' };
  }
  if (ext === 'pptx' || ext === 'ppt' || mime.includes('presentationml')) {
    return { workspace: 'docs', docMode: 'slides', kindLabel: 'Slide Deck' };
  }
  if (
    ['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac'].includes(ext) ||
    mime.startsWith('audio/')
  ) {
    return { workspace: 'audio', kindLabel: 'Audio Track' };
  }
  if (
    ['mp4', 'webm', 'mov', 'mkv', 'm4v'].includes(ext) ||
    mime.startsWith('video/')
  ) {
    return { workspace: 'video', kindLabel: 'Video Clip' };
  }
  if (
    ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'svg'].includes(ext) ||
    mime.startsWith('image/')
  ) {
    return { workspace: 'converter', kindLabel: 'Image Asset' };
  }

  return { workspace: 'converter', kindLabel: 'Media Asset' };
}

/**
 * Formats seconds into tabular mm:ss.d or mm:ss timecode.
 */
export function formatTimecode(seconds: number, includeTenths = true): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  const base = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return includeTenths ? `${base}.${tenths}` : base;
}

/**
 * Formats byte count into a compact human string.
 */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Formats seconds into SRT timestamp (HH:MM:SS,mmm).
 */
export function formatSrtTime(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
}

/**
 * Generic immutable array reorder helper for PDF pages and slide decks.
 */
export function reorderItems<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items.slice();
  }
  const next = items.slice();
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/**
 * Rotates a PDF page by +90 or -90 degrees normalized to 0/90/180/270.
 */
export function rotatePageItem(pages: PdfPageItem[], pageId: string, deltaDegrees = 90): PdfPageItem[] {
  return pages.map((page) => {
    if (page.id !== pageId) return page;
    const normalized = (((page.rotation + deltaDegrees) % 360) + 360) % 360;
    return { ...page, rotation: normalized };
  });
}

/**
 * Clamps trim start/end within total duration with a minimum clip gap.
 */
export function clampTrimRange(
  start: number,
  end: number,
  duration: number,
  minGap = 0.25
): { start: number; end: number } {
  const safeDuration = Math.max(minGap, Number.isFinite(duration) ? duration : minGap);
  const clampedStart = Math.max(0, Math.min(start, safeDuration - minGap));
  const clampedEnd = Math.max(clampedStart + minGap, Math.min(end, safeDuration));
  return { start: Number(clampedStart.toFixed(2)), end: Number(clampedEnd.toFixed(2)) };
}

/**
 * Builds a CSS/Canvas filter string for live video color grading and LUTs.
 */
export function buildVideoFilterString(grading: VideoGradingState): string {
  const lutPresets: Record<CinemaLutId, { contrast: number; saturate: number; sepia: number; hue: number }> = {
    none: { contrast: 1, saturate: 1, sepia: 0, hue: 0 },
    obsidian: { contrast: 1.14, saturate: 0.78, sepia: 0.08, hue: -8 },
    'teal-amber': { contrast: 1.18, saturate: 1.15, sepia: 0.16, hue: -12 },
    'matte-film': { contrast: 0.92, saturate: 0.84, sepia: 0.18, hue: 4 },
    'mono-noir': { contrast: 1.32, saturate: 0, sepia: 0, hue: 0 },
    'warm-tungsten': { contrast: 1.08, saturate: 1.12, sepia: 0.24, hue: -4 },
  };
  const preset = lutPresets[grading.lut] || lutPresets.none;
  const brightness = Math.max(0.4, Math.min(1.8, grading.exposure));
  const contrast = Math.max(0.4, Math.min(2.2, grading.contrast * preset.contrast));
  const saturate = Math.max(0, Math.min(2.5, grading.saturation * preset.saturate));
  const tempSepia = Math.max(0, Math.min(0.6, preset.sepia + Math.max(0, grading.temperature) / 100));
  const tempHue = Math.round(preset.hue + (grading.temperature < 0 ? grading.temperature * 0.4 : 0));

  return [
    `brightness(${brightness.toFixed(2)})`,
    `contrast(${contrast.toFixed(2)})`,
    `saturate(${saturate.toFixed(2)})`,
    tempSepia > 0.005 ? `sepia(${tempSepia.toFixed(2)})` : '',
    tempHue !== 0 ? `hue-rotate(${tempHue}deg)` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * Builds a CSS/Canvas filter string for image editing and conversion.
 */
export function buildImageFilterString(state: ImageEditState): string {
  return [
    `brightness(${state.brightness}%)`,
    `contrast(${state.contrast}%)`,
    `saturate(${state.saturation}%)`,
    state.grayscale > 0 ? `grayscale(${state.grayscale}%)` : '',
    state.blur > 0 ? `blur(${state.blur}px)` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * Escapes HTML special characters to avoid injection when converting markdown/AI text.
 */
export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Safely strips HTML tags to produce plain text for Gemini prompts and word counts.
 */
export function stripHtmlToText(html: string): string {
  return html
    .replace(/<\/(p|h1|h2|h3|h4|li|blockquote|div)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Converts clean Markdown (headings, bullets, bold/italic, paragraphs) into escaped safe HTML for Tiptap.
 */
export function markdownToSafeHtml(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const html: string[] = [];
  let inList = false;

  const formatInline = (text: string): string => {
    return escapeHtml(text)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>');
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (inList) {
        html.push('</ul>');
        inList = false;
      }
      continue;
    }

    if (line.startsWith('### ')) {
      if (inList) {
        html.push('</ul>');
        inList = false;
      }
      html.push(`<h3>${formatInline(line.slice(4))}</h3>`);
    } else if (line.startsWith('## ')) {
      if (inList) {
        html.push('</ul>');
        inList = false;
      }
      html.push(`<h2>${formatInline(line.slice(3))}</h2>`);
    } else if (line.startsWith('# ')) {
      if (inList) {
        html.push('</ul>');
        inList = false;
      }
      html.push(`<h1>${formatInline(line.slice(2))}</h1>`);
    } else if (/^[-*•]\s+/.test(line)) {
      if (!inList) {
        html.push('<ul>');
        inList = true;
      }
      html.push(`<li>${formatInline(line.replace(/^[-*•]\s+/, ''))}</li>`);
    } else {
      if (inList) {
        html.push('</ul>');
        inList = false;
      }
      html.push(`<p>${formatInline(line)}</p>`);
    }
  }

  if (inList) html.push('</ul>');
  return html.join('');
}

/**
 * Counts words in an HTML or plain text document.
 */
export function countWords(textOrHtml: string): number {
  const plain = stripHtmlToText(textOrHtml);
  if (!plain) return 0;
  return plain
    .split(/\s+/)
    .filter((token) => /[a-zA-Z0-9]/.test(token)).length;
}

/**
 * Generates an SRT caption file string from structured cues.
 */
export function buildSrtContent(
  cues: Array<{ start: number; end: number; text: string }>
): string {
  return cues
    .map(
      (cue, idx) =>
        `${idx + 1}\n${formatSrtTime(cue.start)} --> ${formatSrtTime(cue.end)}\n${cue.text.trim()}`
    )
    .join('\n\n');
}

/**
 * Encodes stereo/mono floating point PCM channel arrays into a valid RIFF WAVE ArrayBuffer.
 */
export function encodeWavPcm(channels: Float32Array[], sampleRate: number): ArrayBuffer {
  const numChannels = Math.max(1, channels.length);
  const numFrames = channels[0]?.length || 0;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i] || 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return buffer;
}

/**
 * Generates a compact text representation of slides for Gemini commands or exports.
 */
export function slidesToPlainText(slides: SlideItem[]): string {
  return slides
    .map(
      (s, i) =>
        `Slide ${i + 1}: ${s.title}${s.subtitle ? ` — ${s.subtitle}` : ''}\n${s.bullets.map((b) => `- ${b}`).join('\n')}`
    )
    .join('\n\n');
}

/**
 * Clamps a numeric synth/FX knob value within [min, max].
 */
export function clampKnobValue(value: number, min = 0, max = 100): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

/**
 * Normalizes a drum sequencer track array to exactly 16 clamped velocity entries (0..100).
 */
export function normalizeDrumTrack(steps: number[] | undefined): number[] {
  return Array.from({ length: 16 }, (_, idx) => {
    const val = steps && typeof steps[idx] === 'number' ? steps[idx] : 0;
    return clampKnobValue(val, 0, 100);
  });
}

/**
 * Returns true if two axis-aligned rectangles overlap (used for SpatialDesk Lasso AI selection).
 */
export function rectsIntersect(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number }
): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/**
 * Generates a smooth horizontal cubic bezier SVG path string between two node/card ports.
 */
export function computeBezierPath(x1: number, y1: number, x2: number, y2: number): string {
  const dx = Math.max(60, Math.abs(x2 - x1) * 0.55);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}


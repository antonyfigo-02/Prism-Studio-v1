import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import PptxGenJS from 'pptxgenjs';
import type {
  AudioEffectsState,
  CaptionCue,
  ImageEditState,
  PdfAnnotation,
  PdfPageItem,
  PdfWatermarkConfig,
  SlideItem,
  SlideThemeId,
} from '../types/studio';
import { buildImageFilterString, buildSrtContent, encodeWavPcm, stripHtmlToText } from './studioLogic';

export function triggerDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const cleaned = hex.replace('#', '');
  if (cleaned.length !== 6) return [0.39, 0.4, 0.95];
  const r = parseInt(cleaned.slice(0, 2), 16) / 255;
  const g = parseInt(cleaned.slice(2, 4), 16) / 255;
  const b = parseInt(cleaned.slice(4, 6), 16) / 255;
  return [r, g, b];
}

function toWinAnsiSafe(text: string): string {
  return text.replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

export async function exportModifiedPdf(
  sources: Record<string, Uint8Array>,
  pages: PdfPageItem[],
  annotations: PdfAnnotation[],
  watermark: PdfWatermarkConfig,
  outputFileName: string
): Promise<Blob> {
  const outDoc = await PDFDocument.create();
  const fontBold = await outDoc.embedFont(StandardFonts.HelveticaBold);
  const loadedCache = new Map<string, PDFDocument>();

  for (const [id, bytes] of Object.entries(sources)) {
    const srcDoc = await PDFDocument.load(bytes);
    loadedCache.set(id, srcDoc);
  }

  for (const pageSpec of pages) {
    const srcDoc = loadedCache.get(pageSpec.sourcePdfId);
    if (!srcDoc) continue;
    const [copied] = await outDoc.copyPages(srcDoc, [pageSpec.sourceIndex]);
    if (pageSpec.rotation !== 0) {
      copied.setRotation(degrees(pageSpec.rotation));
    }

    const { width, height } = copied.getSize();

    // Draw annotations mapped from percent coordinates
    const pageAnnots = annotations.filter((a) => a.pageId === pageSpec.id);
    for (const annot of pageAnnots) {
      const [r, g, b] = hexToRgbTuple(annot.color);
      const x = (annot.xPercent / 100) * width;
      const y = height - (annot.yPercent / 100) * height;
      const safeText = toWinAnsiSafe(annot.text.trim());
      if (annot.type === 'highlight') {
        copied.drawRectangle({
          x: Math.max(12, x - 6),
          y: Math.max(12, y - annot.fontSize * 0.45),
          width: Math.min(width - x - 12, Math.max(80, safeText.length * (annot.fontSize * 0.56))),
          height: annot.fontSize + 10,
          color: rgb(r, g, b),
          opacity: 0.28,
        });
      }
      if (safeText) {
        copied.drawText(safeText, {
          x: Math.max(16, Math.min(width - 40, x)),
          y: Math.max(16, Math.min(height - 20, y)),
          size: annot.fontSize,
          font: fontBold,
          color: annot.type === 'highlight' ? rgb(0.12, 0.12, 0.15) : rgb(r, g, b),
        });
      }
    }

    // Draw diagonal watermark if enabled
    const safeWatermark = toWinAnsiSafe(watermark.text.trim());
    if (watermark.enabled && safeWatermark) {
      copied.drawText(safeWatermark, {
        x: width * 0.18,
        y: height * 0.42,
        size: watermark.size,
        font: fontBold,
        color: rgb(0.45, 0.46, 0.58),
        opacity: Math.max(0.05, Math.min(0.6, watermark.opacity)),
        rotate: degrees(34),
      });
    }

    outDoc.addPage(copied);
  }

  const outBytes = await outDoc.save();
  const safeName = outputFileName.toLowerCase().endsWith('.pdf')
    ? outputFileName
    : `${outputFileName}.pdf`;
  const ab = outBytes.buffer.slice(outBytes.byteOffset, outBytes.byteOffset + outBytes.byteLength) as ArrayBuffer;
  const blob = new Blob([ab], { type: 'application/pdf' });
  triggerDownload(blob, safeName);
  return blob;
}

export async function exportHtmlToDocx(htmlContent: string, title: string): Promise<Blob> {
  const parser = new DOMParser();
  const dom = parser.parseFromString(htmlContent, 'text/html');
  const paragraphs: Paragraph[] = [];

  const pushNode = (node: Element) => {
    const tag = node.tagName.toLowerCase();
    const text = (node.textContent || '').trim();
    if (!text) return;

    if (tag === 'h1') {
      paragraphs.push(
        new Paragraph({
          text,
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 240, after: 120 },
        })
      );
    } else if (tag === 'h2') {
      paragraphs.push(
        new Paragraph({
          text,
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 200, after: 100 },
        })
      );
    } else if (tag === 'h3') {
      paragraphs.push(
        new Paragraph({
          text,
          heading: HeadingLevel.HEADING_3,
          spacing: { before: 160, after: 80 },
        })
      );
    } else if (tag === 'li') {
      paragraphs.push(
        new Paragraph({
          text,
          bullet: { level: 0 },
          spacing: { after: 60 },
        })
      );
    } else if (tag === 'blockquote') {
      paragraphs.push(
        new Paragraph({
          children: [new TextRun({ text, italics: true, color: '4F46E5' })],
          indent: { left: 480 },
          spacing: { before: 100, after: 100 },
        })
      );
    } else if (tag === 'ul' || tag === 'ol') {
      Array.from(node.children).forEach(pushNode);
    } else {
      paragraphs.push(
        new Paragraph({
          children: [new TextRun({ text, size: 22 })],
          spacing: { after: 120 },
        })
      );
    }
  };

  Array.from(dom.body.children).forEach(pushNode);

  if (paragraphs.length === 0) {
    const plain = stripHtmlToText(htmlContent);
    paragraphs.push(new Paragraph({ text: plain || title }));
  }

  const docxDoc = new Document({
    title,
    sections: [{ properties: {}, children: paragraphs }],
  });

  const blob = await Packer.toBlob(docxDoc);
  const safeName = title.toLowerCase().endsWith('.docx') ? title : `${title}.docx`;
  triggerDownload(blob, safeName);
  return blob;
}

const SLIDE_THEME_PALETTES: Record<
  SlideThemeId,
  { bg: string; fg: string; muted: string; accent: string; surface: string }
> = {
  obsidian: { bg: '0A0A0F', fg: 'F4F4F6', muted: '9A9AA6', accent: '6366F1', surface: '141420' },
  graphite: { bg: '13151A', fg: 'F8FAFC', muted: '94A3B8', accent: '38BDF8', surface: '1D2129' },
  editorial: { bg: 'F7F6F2', fg: '141418', muted: '5A5A66', accent: '312E81', surface: 'EBE9E2' },
  indigo: { bg: '0E1024', fg: 'F5F7FF', muted: 'A5B4FC', accent: '818CF8', surface: '191C3B' },
};

export async function exportSlidesToPptx(
  slides: SlideItem[],
  themeId: SlideThemeId,
  deckTitle: string
): Promise<void> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5 in
  pptx.title = deckTitle;
  const theme = SLIDE_THEME_PALETTES[themeId] || SLIDE_THEME_PALETTES.obsidian;

  for (const slide of slides) {
    const s = pptx.addSlide();
    s.background = { color: theme.bg };

    // Top subtle hairline accent
    s.addShape('rect', {
      x: 0.7,
      y: 0.55,
      w: 0.8,
      h: 0.06,
      fill: { color: theme.accent },
    });

    if (slide.layout === 'title') {
      s.addText(slide.title, {
        x: 0.7,
        y: 2.1,
        w: 11.4,
        h: 1.5,
        fontSize: 44,
        bold: true,
        color: theme.fg,
        fontFace: 'Calibri',
      });
      if (slide.subtitle) {
        s.addText(slide.subtitle, {
          x: 0.7,
          y: 3.65,
          w: 9.8,
          h: 0.9,
          fontSize: 20,
          color: theme.muted,
          fontFace: 'Calibri',
        });
      }
      if (slide.bullets.length > 0) {
        s.addText(slide.bullets.join('   ·   '), {
          x: 0.7,
          y: 5.9,
          w: 10.5,
          h: 0.5,
          fontSize: 13,
          color: theme.accent,
          fontFace: 'Calibri',
        });
      }
    } else if (slide.layout === 'metric') {
      s.addText(slide.title, {
        x: 0.7,
        y: 0.85,
        w: 11.5,
        h: 0.8,
        fontSize: 32,
        bold: true,
        color: theme.fg,
      });
      s.addShape('rect', {
        x: 0.7,
        y: 1.95,
        w: 4.5,
        h: 3.8,
        fill: { color: theme.surface },
      });
      s.addText(slide.metricValue || '4.2x', {
        x: 1.0,
        y: 2.6,
        w: 3.9,
        h: 1.4,
        fontSize: 58,
        bold: true,
        color: theme.accent,
      });
      s.addText(slide.metricLabel || slide.subtitle || 'Key performance indicator', {
        x: 1.0,
        y: 4.05,
        w: 3.9,
        h: 1.2,
        fontSize: 15,
        color: theme.muted,
      });
      s.addText(
        slide.bullets.map((b) => `•  ${b}`).join('\n\n'),
        {
          x: 5.7,
          y: 2.1,
          w: 6.8,
          h: 3.8,
          fontSize: 18,
          color: theme.fg,
          valign: 'top',
        }
      );
    } else if (slide.layout === 'quote') {
      s.addText(slide.title, {
        x: 0.7,
        y: 0.9,
        w: 10,
        h: 0.6,
        fontSize: 18,
        bold: true,
        color: theme.accent,
      });
      s.addText(slide.bullets[0] || slide.subtitle || '', {
        x: 0.7,
        y: 2.1,
        w: 11.5,
        h: 3.2,
        fontSize: 32,
        italic: true,
        color: theme.fg,
      });
      if (slide.subtitle) {
        s.addText(`— ${slide.subtitle}`, {
          x: 0.7,
          y: 5.5,
          w: 8,
          h: 0.5,
          fontSize: 16,
          color: theme.muted,
        });
      }
    } else {
      // bullets or split
      s.addText(slide.title, {
        x: 0.7,
        y: 0.85,
        w: 11.5,
        h: 0.75,
        fontSize: 32,
        bold: true,
        color: theme.fg,
      });
      if (slide.subtitle) {
        s.addText(slide.subtitle, {
          x: 0.7,
          y: 1.55,
          w: 10.8,
          h: 0.5,
          fontSize: 16,
          color: theme.muted,
        });
      }
      s.addText(
        slide.bullets.map((b) => `•  ${b}`).join('\n\n'),
        {
          x: 0.7,
          y: 2.35,
          w: slide.layout === 'split' ? 6.4 : 11.6,
          h: 4.1,
          fontSize: 18,
          color: theme.fg,
          valign: 'top',
        }
      );
      if (slide.layout === 'split') {
        s.addShape('rect', {
          x: 7.5,
          y: 2.25,
          w: 5.1,
          h: 3.9,
          fill: { color: theme.surface },
        });
        s.addText('Visual Focus Area', {
          x: 7.9,
          y: 3.9,
          w: 4.3,
          h: 0.6,
          fontSize: 14,
          color: theme.muted,
          align: 'center',
        });
      }
    }

    if (slide.notes) {
      s.addNotes(slide.notes);
    }
  }

  const safeName = deckTitle.toLowerCase().endsWith('.pptx')
    ? deckTitle
    : `${deckTitle.replace(/[^a-zA-Z0-9-_ ]+/g, '').trim() || 'OmniStudio-Deck'}.pptx`;
  await pptx.writeFile({ fileName: safeName });
}

/**
 * Renders trimmed, EQ-processed, faded audio buffer via OfflineAudioContext and exports real .wav.
 */
export async function exportProcessedWav(
  sourceBuffer: AudioBuffer,
  effects: AudioEffectsState,
  outputName: string
): Promise<Blob> {
  const rate = Math.max(0.5, Math.min(2, effects.playbackRate));
  const clipStart = Math.max(0, Math.min(effects.trimStart, sourceBuffer.duration - 0.1));
  const clipEnd = Math.max(clipStart + 0.1, Math.min(effects.trimEnd, sourceBuffer.duration));
  const rawLen = clipEnd - clipStart;
  const outDuration = Math.max(0.15, rawLen / rate);
  const sampleRate = sourceBuffer.sampleRate;
  const frameCount = Math.ceil(outDuration * sampleRate);

  const offline = new OfflineAudioContext(sourceBuffer.numberOfChannels, frameCount, sampleRate);
  const src = offline.createBufferSource();
  src.buffer = sourceBuffer;
  src.playbackRate.value = rate;

  const low = offline.createBiquadFilter();
  low.type = 'lowshelf';
  low.frequency.value = 180;
  low.gain.value = effects.lowGain;

  const mid = offline.createBiquadFilter();
  mid.type = 'peaking';
  mid.frequency.value = 1200;
  mid.Q.value = 1;
  mid.gain.value = effects.midGain;

  const high = offline.createBiquadFilter();
  high.type = 'highshelf';
  high.frequency.value = 6000;
  high.gain.value = effects.highGain;

  const gainNode = offline.createGain();
  const targetVol = Math.max(0.001, effects.volume);
  const fadeIn = Math.min(effects.fadeInSec, outDuration * 0.45);
  const fadeOut = Math.min(effects.fadeOutSec, outDuration * 0.45);

  gainNode.gain.setValueAtTime(fadeIn > 0.02 ? 0.0001 : targetVol, 0);
  if (fadeIn > 0.02) {
    gainNode.gain.linearRampToValueAtTime(targetVol, fadeIn);
  }
  if (fadeOut > 0.02) {
    gainNode.gain.setValueAtTime(targetVol, Math.max(fadeIn, outDuration - fadeOut));
    gainNode.gain.linearRampToValueAtTime(0.0001, outDuration);
  }

  src.connect(low);
  low.connect(mid);
  mid.connect(high);
  high.connect(gainNode);
  gainNode.connect(offline.destination);

  src.start(0, clipStart, rawLen);
  const rendered = await offline.startRendering();

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < rendered.numberOfChannels; ch++) {
    channels.push(rendered.getChannelData(ch));
  }
  const wavBuffer = encodeWavPcm(channels, rendered.sampleRate);
  const blob = new Blob([wavBuffer], { type: 'audio/wav' });
  const safeName = outputName.replace(/\.[^.]+$/, '') + '-mastered.wav';
  triggerDownload(blob, safeName);
  return blob;
}

export function exportCaptionsSrt(cues: CaptionCue[], fileName: string): void {
  const srt = buildSrtContent(cues);
  const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
  const safeName = fileName.replace(/\.[^.]+$/, '') + '.srt';
  triggerDownload(blob, safeName);
}

export async function exportEditedImage(
  imageSrc: string,
  edit: ImageEditState,
  outputName: string
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * edit.scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * edit.scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas 2D context unavailable'));
        return;
      }
      ctx.filter = buildImageFilterString(edit);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const mime =
        edit.format === 'jpeg'
          ? 'image/jpeg'
          : edit.format === 'webp'
            ? 'image/webp'
            : 'image/png';
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Failed to encode image'));
            return;
          }
          const safeName = outputName.replace(/\.[^.]+$/, '') + `.${edit.format}`;
          triggerDownload(blob, safeName);
          resolve(blob);
        },
        mime,
        edit.quality
      );
    };
    img.onerror = () => reject(new Error('Could not load source image for conversion'));
    img.src = imageSrc;
  });
}

function wrapTextLines(text: string, maxChars: number): string[] {
  const safe = toWinAnsiSafe(text);
  const words = safe.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (candidate.length > maxChars && current) {
      lines.push(current);
      current = w;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

export async function exportTextToPdf(
  title: string,
  plainText: string,
  outputFileName: string
): Promise<Blob> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 612;
  const pageHeight = 792;
  const marginX = 52;
  const marginTop = 58;
  const marginBottom = 52;

  let page = doc.addPage([pageWidth, pageHeight]);
  let cursorY = pageHeight - marginTop;

  const safeTitle = toWinAnsiSafe(title || 'OmniStudio Document');
  page.drawRectangle({ x: marginX, y: cursorY + 12, width: 42, height: 3, color: rgb(0.39, 0.4, 0.95) });
  cursorY -= 8;
  page.drawText(safeTitle.slice(0, 68), {
    x: marginX,
    y: cursorY,
    size: 20,
    font: bold,
    color: rgb(0.08, 0.08, 0.12),
  });
  cursorY -= 32;

  const rawParagraphs = plainText.replace(/\r\n/g, '\n').split(/\n+/);
  for (const para of rawParagraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      cursorY -= 10;
      continue;
    }
    const isHeading = /^#{1,3}\s+/.test(trimmed);
    const cleaned = trimmed.replace(/^#{1,3}\s+/, '');
    const lines = wrapTextLines(cleaned, isHeading ? 64 : 84);
    for (const line of lines) {
      if (cursorY < marginBottom + 16) {
        page = doc.addPage([pageWidth, pageHeight]);
        cursorY = pageHeight - marginTop;
      }
      page.drawText(line, {
        x: marginX,
        y: cursorY,
        size: isHeading ? 13 : 10.5,
        font: isHeading ? bold : font,
        color: isHeading ? rgb(0.18, 0.2, 0.42) : rgb(0.18, 0.19, 0.23),
      });
      cursorY -= isHeading ? 19 : 15;
    }
    cursorY -= 6;
  }

  const bytes = await doc.save();
  const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const blob = new Blob([ab], { type: 'application/pdf' });
  const safeName = outputFileName.toLowerCase().endsWith('.pdf')
    ? outputFileName
    : `${outputFileName.replace(/\.[^.]+$/, '')}.pdf`;
  triggerDownload(blob, safeName);
  return blob;
}

export async function exportSlidesToPdf(
  slides: SlideItem[],
  themeId: SlideThemeId,
  deckTitle: string
): Promise<Blob> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const theme = SLIDE_THEME_PALETTES[themeId] || SLIDE_THEME_PALETTES.obsidian;
  const [br, bg, bb] = hexToRgbTuple(theme.bg);
  const [fr, fg, fb] = hexToRgbTuple(theme.fg);
  const [mr, mg, mb] = hexToRgbTuple(theme.muted);
  const [ar, ag, abCol] = hexToRgbTuple(theme.accent);
  const [sr, sg, sb] = hexToRgbTuple(theme.surface);

  const w = 960;
  const h = 540;

  for (let i = 0; i < slides.length; i++) {
    const slide = slides[i];
    const page = doc.addPage([w, h]);
    page.drawRectangle({ x: 0, y: 0, width: w, height: h, color: rgb(br, bg, bb) });
    page.drawRectangle({ x: 52, y: h - 42, width: 58, height: 4, color: rgb(ar, ag, abCol) });

    if (slide.layout === 'metric') {
      page.drawRectangle({ x: 52, y: 120, width: 300, height: 270, color: rgb(sr, sg, sb) });
      page.drawText(toWinAnsiSafe(slide.metricValue || '4.2x').slice(0, 12), {
        x: 78,
        y: 270,
        size: 54,
        font: bold,
        color: rgb(ar, ag, abCol),
      });
      const metricLines = wrapTextLines(slide.metricLabel || slide.subtitle || 'Metric highlight', 34);
      metricLines.slice(0, 3).forEach((ln, idx) => {
        page.drawText(ln, {
          x: 78,
          y: 224 - idx * 20,
          size: 13,
          font,
          color: rgb(mr, mg, mb),
        });
      });
    }

    const titleX = 52;
    const titleY = slide.layout === 'title' ? 310 : h - 88;
    const titleLines = wrapTextLines(slide.title || `Slide ${i + 1}`, slide.layout === 'title' ? 34 : 46);
    titleLines.slice(0, 2).forEach((ln, idx) => {
      page.drawText(ln, {
        x: titleX,
        y: titleY - idx * 40,
        size: slide.layout === 'title' ? 36 : 26,
        font: bold,
        color: rgb(fr, fg, fb),
      });
    });

    if (slide.subtitle) {
      page.drawText(toWinAnsiSafe(slide.subtitle).slice(0, 88), {
        x: 52,
        y: slide.layout === 'title' ? 236 : h - 134,
        size: slide.layout === 'title' ? 16 : 13,
        font,
        color: rgb(mr, mg, mb),
      });
    }

    const bulletX = slide.layout === 'metric' ? 392 : 52;
    let bulletY = slide.layout === 'title' ? 140 : h - 196;
    for (const bullet of slide.bullets.slice(0, 6)) {
      const bLines = wrapTextLines(`- ${bullet}`, slide.layout === 'metric' ? 50 : 78);
      for (const ln of bLines.slice(0, 2)) {
        page.drawText(ln, {
          x: bulletX,
          y: bulletY,
          size: slide.layout === 'quote' ? 20 : 14,
          font: slide.layout === 'quote' ? bold : font,
          color: rgb(fr, fg, fb),
        });
        bulletY -= slide.layout === 'quote' ? 30 : 21;
      }
      bulletY -= 12;
    }

    page.drawText(`${toWinAnsiSafe(deckTitle).slice(0, 48)}  |  ${i + 1} / ${slides.length}`, {
      x: 52,
      y: 26,
      size: 10,
      font,
      color: rgb(mr, mg, mb),
    });
  }

  const bytes = await doc.save();
  const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const blob = new Blob([ab], { type: 'application/pdf' });
  const safeName = `${deckTitle.replace(/[^a-zA-Z0-9-_ ]+/g, '').trim() || 'OmniStudio-Deck'}.pdf`;
  triggerDownload(blob, safeName);
  return blob;
}

export async function exportImageToPdf(imageSrc: string, outputName: string): Promise<Blob> {
  const pngBytes = await new Promise<Uint8Array>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || 1280;
      canvas.height = img.naturalHeight || 720;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0);
      canvas.toBlob(async (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode PNG for PDF'));
          return;
        }
        resolve(new Uint8Array(await blob.arrayBuffer()));
      }, 'image/png');
    };
    img.onerror = () => reject(new Error('Could not load image for PDF conversion'));
    img.src = imageSrc;
  });

  const doc = await PDFDocument.create();
  const img = await doc.embedPng(pngBytes);
  const maxW = 792;
  const maxH = 612;
  const scale = Math.min(maxW / img.width, maxH / img.height, 1);
  const w = Math.max(200, img.width * scale);
  const h = Math.max(150, img.height * scale);
  const page = doc.addPage([w + 48, h + 48]);
  page.drawImage(img, { x: 24, y: 24, width: w, height: h });

  const bytes = await doc.save();
  const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const blob = new Blob([ab], { type: 'application/pdf' });
  const safeName = `${outputName.replace(/\.[^.]+$/, '')}.pdf`;
  triggerDownload(blob, safeName);
  return blob;
}


import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { CaptionCue, SlideItem } from '../types/studio';
import { encodeWavPcm } from './studioLogic';

export const HUB_HERO_IMAGE = '/src/assets/images/hub_obsidian_light_1798647190498.jpg';
export const SLIDE_COVER_IMAGE = '/src/assets/images/slide_cover_render_1798647191349.jpg';
export const CINEMA_FRAME_IMAGE = '/src/assets/images/cinema_frame_sample_1798647190427.jpg';

export const INITIAL_DOC_HTML = `<h1>OmniStudio Product Architecture Brief</h1>
<p>Modern creative teams juggle too many disconnected tools to review a specification PDF, polish an executive memo, assemble a board presentation, master voiceover audio, and cut a launch teaser. OmniStudio OS unifies every format inside a single calm, hardware-accelerated dark workspace.</p>
<h2>01. Core Design Principles</h2>
<ul>
  <li><strong>Zero context switching:</strong> Drop any supported file anywhere in the window to route directly to the right editing surface.</li>
  <li><strong>Local-first speed:</strong> PDF manipulation, DOCX generation, PPTX export, waveform processing, and video color grading execute directly in the browser.</li>
  <li><strong>Structured cross-format synthesis:</strong> Convert briefs directly into editable slide decks, polish copy with editorial precision, or draft time-coded media captions in one command.</li>
</ul>
<h2>02. Quarterly Rollout Metrics</h2>
<p>During internal studio trials across 42 creative producers, teams reduced end-to-end review cycles from 4.5 hours to 52 minutes per deliverable while cutting format conversion rework by 74%.</p>
<blockquote>Great tools disappear behind the craft. Every pixel of interface chrome should earn its place on screen.</blockquote>
<h2>03. Immediate Next Steps</h2>
<ul>
  <li>Finalize high-resolution PDF watermark presets and multi-document merge workflows.</li>
  <li>Standardize obsidian and editorial slide deck templates for executive briefings.</li>
  <li>Publish time-coded caption export support for SRT and WebVTT deliverables.</li>
</ul>`;

export const INITIAL_SLIDES: SlideItem[] = [
  {
    id: 'slide-1',
    layout: 'title',
    title: 'OmniStudio OS',
    subtitle: 'Unified Creative Production Across Documents, Audio & Video',
    bullets: ['Q4 Architecture & Launch Review', 'Desktop-Grade Web Workstation'],
    notes: 'Open with the vision: one cohesive dark-mode surface replacing six disconnected single-format editors.',
    imageUrl: SLIDE_COVER_IMAGE,
  },
  {
    id: 'slide-2',
    layout: 'bullets',
    title: 'Why Teams Fragment',
    subtitle: 'Context switching drains creative momentum',
    bullets: [
      'Reviewers jump between PDF annotators, word processors, and slide builders.',
      'Media tweaks require launching separate heavy desktop apps for simple trims and LUTs.',
      'Exporting consistent typography and summaries across formats creates avoidable rework.',
    ],
    notes: 'Highlight the friction of moving content from PDF to PPTX or audio notes to docs.',
  },
  {
    id: 'slide-3',
    layout: 'metric',
    title: 'Production Velocity Gains',
    subtitle: 'Measured across 42 internal creative producers',
    metricValue: '5.2x',
    metricLabel: 'Faster cross-format delivery from source brief to exported deck',
    bullets: [
      '4.5 hrs -> 52 min average review-to-export turnaround',
      '74% reduction in manual copy reformatting across decks',
      'Zero external cloud uploads required for core file edits',
    ],
    notes: 'Point to local-first processing speed as the primary multiplier.',
  },
  {
    id: 'slide-4',
    layout: 'split',
    title: 'Modular Format Engines',
    subtitle: 'Purpose-built tooling behind one fluid shell',
    bullets: [
      'PDF Studio: drag reorder, rotate, annotate, watermark, and merge real binaries.',
      'Doc & Slide Forge: live rich text editing with native DOCX and PPTX export.',
      'Audio Deck: real-time waveform regions, 3-band EQ, reverb, and WAV bounce.',
      'Video Lab: magnetic timeline scrubbing, cinema LUT grading, and caption overlays.',
    ],
    notes: 'Every studio shares the exact same spatial grammar and inspector.',
    imageUrl: CINEMA_FRAME_IMAGE,
  },
  {
    id: 'slide-5',
    layout: 'quote',
    title: 'Design Philosophy',
    subtitle: 'Precision over ornament',
    bullets: [
      '“Great creative software feels like an optical instrument: dark, quiet, tactile, and instantaneously responsive.”',
    ],
    notes: 'Pause for emphasis on restraint, contrast, and typographic clarity.',
  },
];

export const INITIAL_CAPTIONS: CaptionCue[] = [
  { id: 'cap-1', start: 0.4, end: 3.4, text: 'Welcome to the OmniStudio architectural walkthrough.' },
  { id: 'cap-2', start: 3.6, end: 7.2, text: 'Precision tungsten lighting meets calibrated obsidian surfaces.' },
  { id: 'cap-3', start: 7.5, end: 11.4, text: 'Grade exposure, contrast, and cinema LUTs directly on the timeline.' },
];

/**
 * Generates a real valid 4-page PDF binary via pdf-lib for instant exploration in PDF Studio.
 */
export async function generateDemoPdfBytes(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const pages = [
    {
      kicker: 'OMNISTUDIO OS · ARCHITECTURAL BRIEF',
      title: 'Unified Media Engine\nSpecification',
      body: [
        'This working PDF demonstrates live thumbnail rendering, page reordering,',
        'rotation, text annotations, document merging, and real binary PDF export.',
        '',
        'Drag pages in the left strip to reorder the sequence, rotate any sheet,',
        'add text or highlight notes on the canvas, or enable watermarks in the',
        'right-hand Inspector before exporting your finished PDF.',
      ],
      metric: '04',
      metricLabel: 'Interactive pages ready for editing',
    },
    {
      kicker: 'SECTION 01 · WORKSPACE TOPOLOGY',
      title: 'Calm Precision Interface',
      body: [
        'The workspace draws from modern creative instruments: an obsidian base',
        'canvas (#0A0A0F), hairline architectural dividers, context-morphing',
        'toolbars, and a collapsible right Inspector.',
        '',
        '1. Slim left icon dock switches across all six format studios.',
        '2. Top floating toolbar adapts controls to the active file type.',
        '3. Center infinite-style stage supports crisp zoom and grid framing.',
      ],
      metric: '1px',
      metricLabel: 'Architectural hairline divider discipline',
    },
    {
      kicker: 'SECTION 02 · FORMAT PIPELINE',
      title: 'Real Client-Side Engines',
      body: [
        'Every document, slide deck, waveform, and video frame runs through real',
        'processing engines directly in your session:',
        '',
        '• PDF Studio: pdf-lib binary assembly + pdfjs-dist crisp raster preview',
        '• Doc Forge: Tiptap rich editor, Mammoth DOCX import, native DOCX export',
        '• Slide Forge: Live visual slide designer with PPTX binary export',
        '• Audio Deck: WaveSurfer interactive waveform + 3-band Web Audio EQ',
      ],
      metric: '6',
      metricLabel: 'Native creative workspaces unified in one OS',
    },
    {
      kicker: 'SECTION 03 · CROSS-MEDIA WORKFLOWS',
      title: 'Command Palette Synthesis',
      body: [
        'Press Cmd+K (or Ctrl+K) anywhere in OmniStudio OS to invoke cross-format',
        'transformations on your active document or media clip.',
        '',
        'Convert a technical PDF or DOCX brief directly into an 8-slide editable',
        'presentation, rewrite executive prose, or generate time-coded captions',
        'and show notes tailored to your active timeline duration.',
      ],
      metric: 'Cmd+K',
      metricLabel: 'Instant cross-format command trigger',
    },
  ];

  for (let i = 0; i < pages.length; i++) {
    const p = doc.addPage([612, 792]);
    const spec = pages[i];

    // Deep dark header accent bar for cover, clean editorial slate elsewhere
    if (i === 0) {
      p.drawRectangle({
        x: 0,
        y: 0,
        width: 612,
        height: 792,
        color: rgb(0.055, 0.055, 0.085),
      });
      p.drawRectangle({
        x: 56,
        y: 660,
        width: 56,
        height: 3,
        color: rgb(0.39, 0.4, 0.95),
      });
      p.drawText(spec.kicker, {
        x: 56,
        y: 682,
        size: 10,
        font: fontBold,
        color: rgb(0.62, 0.63, 0.72),
      });
      const titleLines = spec.title.split('\n');
      titleLines.forEach((line, idx) => {
        p.drawText(line, {
          x: 56,
          y: 590 - idx * 46,
          size: 38,
          font: fontBold,
          color: rgb(0.96, 0.96, 0.98),
        });
      });
      spec.body.forEach((line, idx) => {
        p.drawText(line, {
          x: 56,
          y: 448 - idx * 21,
          size: 12.5,
          font: fontRegular,
          color: rgb(0.75, 0.76, 0.82),
        });
      });
      p.drawText(spec.metric, {
        x: 56,
        y: 124,
        size: 48,
        font: fontBold,
        color: rgb(0.51, 0.55, 0.97),
      });
      p.drawText(spec.metricLabel, {
        x: 56,
        y: 98,
        size: 11,
        font: fontRegular,
        color: rgb(0.62, 0.63, 0.72),
      });
    } else {
      p.drawRectangle({
        x: 0,
        y: 0,
        width: 612,
        height: 792,
        color: rgb(0.985, 0.985, 0.992),
      });
      p.drawRectangle({
        x: 0,
        y: 786,
        width: 612,
        height: 6,
        color: rgb(0.39, 0.4, 0.95),
      });
      p.drawText(spec.kicker, {
        x: 56,
        y: 726,
        size: 9.5,
        font: fontBold,
        color: rgb(0.39, 0.4, 0.95),
      });
      p.drawText(spec.title, {
        x: 56,
        y: 678,
        size: 28,
        font: fontBold,
        color: rgb(0.08, 0.08, 0.12),
      });
      p.drawLine({
        start: { x: 56, y: 656 },
        end: { x: 556, y: 656 },
        thickness: 1,
        color: rgb(0.86, 0.87, 0.91),
      });
      spec.body.forEach((line, idx) => {
        p.drawText(line, {
          x: 56,
          y: 610 - idx * 24,
          size: 12.5,
          font: fontRegular,
          color: rgb(0.24, 0.25, 0.31),
        });
      });

      // Metric callout band
      p.drawRectangle({
        x: 56,
        y: 126,
        width: 500,
        height: 92,
        color: rgb(0.94, 0.945, 0.975),
      });
      p.drawText(spec.metric, {
        x: 80,
        y: 164,
        size: 36,
        font: fontBold,
        color: rgb(0.31, 0.27, 0.9),
      });
      p.drawText(spec.metricLabel, {
        x: 164,
        y: 172,
        size: 12,
        font: fontBold,
        color: rgb(0.24, 0.25, 0.31),
      });
    }

    p.drawText(`Page ${i + 1} of ${pages.length}`, {
      x: 494,
      y: 44,
      size: 9.5,
      font: fontRegular,
      color: i === 0 ? rgb(0.55, 0.56, 0.65) : rgb(0.45, 0.46, 0.53),
    });
  }

  return await doc.save();
}

/**
 * Generates a warm, studio-clean 14-second stereo ambient chord WAV Blob so WaveSurfer plays immediately.
 */
export function generateDemoAudioWavBlob(): Blob {
  const sampleRate = 22050;
  const durationSec = 14;
  const numFrames = sampleRate * durationSec;
  const left = new Float32Array(numFrames);
  const right = new Float32Array(numFrames);

  // Elegant evolving harmonic chord progression (Fmaj7 -> Dm9 -> Bbmaj7 -> Csus4)
  const chords = [
    [174.61, 220.0, 261.63, 329.63],
    [146.83, 220.0, 261.63, 329.63],
    [116.54, 174.61, 220.0, 293.66],
    [130.81, 196.0, 233.08, 293.66],
  ];

  for (let i = 0; i < numFrames; i++) {
    const t = i / sampleRate;
    const chordIdx = Math.min(chords.length - 1, Math.floor((t / durationSec) * chords.length));
    const freqs = chords[chordIdx];

    // Rhythmic pulse envelope for interesting waveform peaks
    const beatPos = (t * 2) % 1;
    const pulse = 0.45 + 0.55 * Math.pow(Math.sin(Math.PI * beatPos), 1.4);
    const localT = t % (durationSec / chords.length);
    const segLen = durationSec / chords.length;
    const segEnv = Math.min(1, localT / 0.18) * Math.min(1, (segLen - localT) / 0.25);

    // Master fade in/out
    const masterEnv = Math.min(1, t / 0.4) * Math.min(1, (durationSec - t) / 0.6);

    let l = 0;
    let r = 0;
    for (let k = 0; k < freqs.length; k++) {
      const f = freqs[k];
      const wave =
        Math.sin(2 * Math.PI * f * t) * 0.5 +
        Math.sin(2 * Math.PI * (f * 2) * t + k) * 0.18 +
        Math.sin(2 * Math.PI * (f * 1.003) * t) * 0.2;
      const pan = k / (freqs.length - 1);
      l += wave * (1 - pan * 0.65);
      r += wave * (0.35 + pan * 0.65);
    }

    const scale = 0.22 * pulse * segEnv * masterEnv;
    // Soft harmonic percussion tick on quarter notes
    const tick =
      beatPos < 0.08 ? Math.sin(2 * Math.PI * 110 * beatPos) * Math.exp(-beatPos * 35) * 0.35 : 0;

    left[i] = Math.max(-0.95, Math.min(0.95, l * scale + tick));
    right[i] = Math.max(-0.95, Math.min(0.95, r * scale + tick * 0.9));
  }

  const buffer = encodeWavPcm([left, right], sampleRate);
  return new Blob([buffer], { type: 'audio/wav' });
}

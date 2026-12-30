export type WorkspaceId =
  | 'hub'
  | 'pdf'
  | 'docs'
  | 'audio'
  | 'video'
  | 'converter'
  | 'transmuter'
  | 'nodeflow'
  | 'spatial'
  | 'synth';

export type DocForgeMode = 'document' | 'slides';

export type SlideLayout = 'title' | 'bullets' | 'split' | 'metric' | 'quote';

export type SlideThemeId = 'obsidian' | 'graphite' | 'editorial' | 'indigo';

export interface SlideItem {
  id: string;
  title: string;
  subtitle?: string;
  bullets: string[];
  layout: SlideLayout;
  notes?: string;
  metricValue?: string;
  metricLabel?: string;
  imageUrl?: string;
}

export interface PdfPageItem {
  id: string;
  sourceIndex: number; // original 0-based page index in sourcePdfId
  sourcePdfId: string; // references uploaded/demo pdf Uint8Array map
  label: string;
  rotation: number; // 0, 90, 180, 270
  thumbnailUrl?: string;
  width?: number;
  height?: number;
}

export interface PdfAnnotation {
  id: string;
  pageId: string;
  type: 'text' | 'highlight';
  text: string;
  xPercent: number; // 0..100
  yPercent: number; // 0..100
  color: string;
  fontSize: number;
}

export interface PdfWatermarkConfig {
  enabled: boolean;
  text: string;
  opacity: number; // 0.05..0.6
  size: number;
}

export interface AudioEffectsState {
  lowGain: number; // -12..12 dB
  midGain: number; // -12..12 dB
  highGain: number; // -12..12 dB
  playbackRate: number; // 0.5..2.0
  fadeInSec: number; // 0..5
  fadeOutSec: number; // 0..5
  reverbMix: number; // 0..1
  volume: number; // 0..1.5
  trimStart: number; // seconds
  trimEnd: number; // seconds
}

export type CinemaLutId = 'none' | 'obsidian' | 'teal-amber' | 'matte-film' | 'mono-noir' | 'warm-tungsten';

export interface VideoGradingState {
  exposure: number; // 0.5..1.6
  contrast: number; // 0.5..1.8
  saturation: number; // 0..2.0
  temperature: number; // -40..40 (mapped to sepia/hue)
  vignette: number; // 0..1
  lut: CinemaLutId;
}

export interface CaptionCue {
  id: string;
  start: number;
  end: number;
  text: string;
}

export interface ImageEditState {
  brightness: number; // 50..150
  contrast: number; // 50..150
  saturation: number; // 0..200
  blur: number; // 0..10
  grayscale: number; // 0..100
  format: 'png' | 'jpeg' | 'webp';
  quality: number; // 0.4..1
  scale: number; // 0.25..2
}

export interface RecentFileEntry {
  id: string;
  name: string;
  workspace: WorkspaceId;
  docMode?: DocForgeMode;
  sizeLabel: string;
  updatedAt: string;
}

export type AiActionType =
  | 'doc-to-slides'
  | 'rewrite'
  | 'summarize'
  | 'captions'
  | 'custom';

export interface AiCommandResponse {
  action: AiActionType;
  model: string;
  thinkingLevel: string;
  thoughtSummary?: string;
  text?: string;
  deckTitle?: string;
  slides?: Array<{
    title: string;
    subtitle?: string;
    bullets: string[];
    layout: SlideLayout;
    notes?: string;
    metricValue?: string;
    metricLabel?: string;
  }>;
  showNotes?: string;
  captions?: Array<{
    start: number;
    end: number;
    text: string;
  }>;
  error?: string;
}

// NodeFlow Cinema types
export type NodeKind =
  | 'input-image'
  | 'input-webcam'
  | 'input-video'
  | 'input-procedural'
  | 'input-mic'
  | 'fx-color'
  | 'fx-crt'
  | 'fx-typo'
  | 'fx-halftone'
  | 'fx-bloom'
  | 'fx-blend'
  | 'ai-restyle'
  | 'ai-automask'
  | 'ai-describe'
  | 'output-monitor';

export interface FlowNode {
  id: string;
  kind: NodeKind;
  title: string;
  x: number;
  y: number;
  params: Record<string, number | string | boolean>;
}

export interface FlowEdge {
  id: string;
  from: string;
  to: string;
  color: string;
}

// SpatialDesk OS types
export type SpatialCardType = 'note' | 'chart' | 'media' | 'sketch' | 'voice' | 'palette';

export interface SpatialChartDatum {
  label: string;
  value: number;
}

export interface SpatialChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface SpatialCard {
  id: string;
  type: SpatialCardType;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  accent: string;
  content?: string;
  checklist?: SpatialChecklistItem[];
  chartData?: SpatialChartDatum[];
  chartMode?: 'area' | 'bar';
  mediaUrl?: string;
  mediaLabel?: string;
  palette?: string[];
  audioDuration?: number;
}

export interface SpatialEdge {
  id: string;
  from: string;
  to: string;
  color: string;
}

// ChronoSynth types
export type VisualizerMode = 'orb' | 'terrain' | 'ring';
export type SynthWaveform = 'sawtooth' | 'square' | 'triangle' | 'sine';

export interface SynthKnobs {
  cutoff: number; // 0..100
  resonance: number; // 0..100
  attack: number; // 0..100
  release: number; // 0..100
  reverb: number; // 0..100
  delay: number; // 0..100
  distortion: number; // 0..100
}

export interface DrumPattern {
  kick: number[]; // length 16, velocity 0..100
  snare: number[];
  hihat: number[];
  clap: number[];
}

export interface SynthPatchState {
  patchName: string;
  bpm: number;
  waveform: SynthWaveform;
  arpEnabled: boolean;
  chordNotes: string[];
  knobs: SynthKnobs;
  drumPattern: DrumPattern;
}


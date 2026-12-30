import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import * as Tone from 'tone';
import { Download, Play, Sparkles, Square } from 'lucide-react';
import type { SynthKnobs, SynthPatchState, SynthWaveform, VisualizerMode } from '../types/studio';
import { triggerDownload } from '../utils/exporters';
import { clampKnobValue, encodeWavPcm, normalizeDrumTrack } from '../utils/studioLogic';

interface ChronoSynthProps {
  patch: SynthPatchState;
  onChangePatch: (patch: SynthPatchState) => void;
  onNotify: (msg: string) => void;
}

export const INITIAL_SYNTH_PATCH: SynthPatchState = {
  patchName: 'OBSIDIAN PULSE',
  bpm: 108,
  waveform: 'sawtooth',
  arpEnabled: true,
  chordNotes: ['C3', 'Eb3', 'G3', 'Bb3'],
  knobs: {
    cutoff: 62,
    resonance: 34,
    attack: 16,
    release: 52,
    reverb: 44,
    delay: 30,
    distortion: 14,
  },
  drumPattern: {
    kick: [95, 0, 0, 0, 88, 0, 0, 0, 95, 0, 0, 0, 85, 0, 55, 0],
    snare: [0, 0, 0, 0, 85, 0, 0, 0, 0, 0, 0, 0, 88, 0, 0, 0],
    hihat: [65, 35, 70, 35, 65, 35, 75, 40, 65, 35, 70, 35, 65, 40, 80, 50],
    clap: [0, 0, 0, 0, 72, 0, 0, 0, 0, 0, 0, 0, 72, 0, 0, 45],
  },
};

const PIANO_KEYS = [
  { note: 'C3', key: 'a', sharp: false },
  { note: 'C#3', key: 'w', sharp: true },
  { note: 'D3', key: 's', sharp: false },
  { note: 'Eb3', key: 'e', sharp: true },
  { note: 'E3', key: 'd', sharp: false },
  { note: 'F3', key: 'f', sharp: false },
  { note: 'F#3', key: 't', sharp: true },
  { note: 'G3', key: 'g', sharp: false },
  { note: 'Ab3', key: 'y', sharp: true },
  { note: 'A3', key: 'h', sharp: false },
  { note: 'Bb3', key: 'u', sharp: true },
  { note: 'B3', key: 'j', sharp: false },
  { note: 'C4', key: 'k', sharp: false },
];

const TRACK_META: Array<{ key: keyof SynthPatchState['drumPattern']; label: string; color: string }> = [
  { key: 'kick', label: 'KICK', color: '#F97316' },
  { key: 'snare', label: 'SNARE', color: '#38BDF8' },
  { key: 'hihat', label: 'HIHAT', color: '#A78BFA' },
  { key: 'clap', label: 'CLAP', color: '#34D399' },
];

function HardwareKnob({
  label,
  value,
  accent,
  onChange,
}: {
  label: string;
  value: number;
  accent: string;
  onChange: (v: number) => void;
}) {
  const angle = -135 + (value / 100) * 270;

  const startDrag = (e: React.PointerEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startVal = value;
    const onMove = (me: PointerEvent) => {
      onChange(clampKnobValue(startVal + (startY - me.clientY) * 0.75, 0, 100));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div className="flex flex-col items-center gap-1 select-none">
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        onPointerDown={startDrag}
        className="relative w-12 h-12 rounded-full bg-gradient-to-b from-[#2A2A34] to-[#15151B] border border-white/[0.14] shadow-[0_6px_14px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12)] cursor-ns-resize flex items-center justify-center"
      >
        <div
          className="absolute inset-0 flex items-start justify-center pt-1 transition-transform duration-150 pointer-events-none"
          style={{ transform: `rotate(${angle}deg)` }}
        >
          <span className="w-1.5 h-1.5 rounded-full shadow-[0_0_6px_currentColor]" style={{ backgroundColor: accent, color: accent }} />
        </div>
        <span className="text-[10px] font-mono tabular-nums text-[#E4E4EC] relative z-10">{value}</span>
      </div>
      <span className="text-[9px] font-mono uppercase tracking-wider text-[#8C8C9A]">{label}</span>
    </div>
  );
}

export function ChronoSynth({ patch, onChangePatch, onNotify }: ChronoSynthProps) {
  const [vizMode, setVizMode] = useState<VisualizerMode>('orb');
  const [playing, setPlaying] = useState(false);
  const [currentStep, setCurrentStep] = useState(-1);
  const [activeNote, setActiveNote] = useState<string | null>(null);
  const [aiPrompt, setAiPrompt] = useState('dark 1984 Blade Runner rain synthwave at 92 BPM');
  const [aiBusy, setAiBusy] = useState(false);
  const [bouncingWav, setBouncingWav] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const vizModeRef = useRef<VisualizerMode>(vizMode);
  vizModeRef.current = vizMode;
  const patchRef = useRef(patch);
  patchRef.current = patch;
  const energyRef = useRef({ bass: 0.25, mid: 0.2, treble: 0.15 });

  // Tone.js audio engine refs
  const synthRef = useRef<Tone.PolySynth | null>(null);
  const filterRef = useRef<Tone.Filter | null>(null);
  const reverbRef = useRef<Tone.Reverb | null>(null);
  const delayRef = useRef<Tone.FeedbackDelay | null>(null);
  const distRef = useRef<Tone.Distortion | null>(null);
  const kickRef = useRef<Tone.MembraneSynth | null>(null);
  const snareRef = useRef<Tone.NoiseSynth | null>(null);
  const hihatRef = useRef<Tone.MetalSynth | null>(null);
  const clapRef = useRef<Tone.NoiseSynth | null>(null);
  const fftRef = useRef<Tone.FFT | null>(null);
  const seqTimerRef = useRef<number | null>(null);
  const stepCounterRef = useRef(0);

  const ensureAudioEngine = useCallback(async () => {
    await Tone.start();
    if (synthRef.current) return;

    const fft = new Tone.FFT(64);
    const filter = new Tone.Filter(1800, 'lowpass');
    const dist = new Tone.Distortion(0.14);
    const delay = new Tone.FeedbackDelay('8n', 0.25);
    const reverb = new Tone.Reverb({ decay: 2.2, wet: 0.35 });

    const synth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: patchRef.current.waveform },
      envelope: { attack: 0.04, decay: 0.2, sustain: 0.5, release: 0.6 },
    });
    synth.chain(filter, dist, delay, reverb, fft, Tone.getDestination());

    const kick = new Tone.MembraneSynth({ pitchDecay: 0.05, octaves: 6 }).connect(fft);
    kick.connect(Tone.getDestination());
    const snare = new Tone.NoiseSynth({ envelope: { attack: 0.005, decay: 0.16, sustain: 0 } }).connect(fft);
    snare.connect(Tone.getDestination());
    const hihat = new Tone.MetalSynth({ envelope: { attack: 0.001, decay: 0.06, release: 0.02 }, resonance: 3000 }).connect(fft);
    hihat.connect(Tone.getDestination());
    hihat.volume.value = -12;
    const clap = new Tone.NoiseSynth({ noise: { type: 'pink' }, envelope: { attack: 0.004, decay: 0.12, sustain: 0 } }).connect(fft);
    clap.connect(Tone.getDestination());
    clap.volume.value = -6;

    synthRef.current = synth;
    filterRef.current = filter;
    distRef.current = dist;
    delayRef.current = delay;
    reverbRef.current = reverb;
    kickRef.current = kick;
    snareRef.current = snare;
    hihatRef.current = hihat;
    clapRef.current = clap;
    fftRef.current = fft;
  }, []);

  // Push live knob parameters to Tone.js DSP chain
  useEffect(() => {
    if (!filterRef.current || !synthRef.current) return;
    const k = patch.knobs;
    filterRef.current.frequency.rampTo(160 + (k.cutoff / 100) * 6200, 0.08);
    filterRef.current.Q.rampTo(0.8 + (k.resonance / 100) * 14, 0.08);
    if (distRef.current) distRef.current.distortion = (k.distortion / 100) * 0.65;
    if (delayRef.current) delayRef.current.wet.value = (k.delay / 100) * 0.55;
    if (reverbRef.current) reverbRef.current.wet.value = (k.reverb / 100) * 0.72;
    synthRef.current.set({
      oscillator: { type: patch.waveform },
      envelope: {
        attack: 0.01 + (k.attack / 100) * 0.55,
        release: 0.08 + (k.release / 100) * 1.8,
      },
    });
  }, [patch.knobs, patch.waveform]);

  // Step sequencer transport loop
  useEffect(() => {
    if (!playing) {
      if (seqTimerRef.current !== null) {
        window.clearInterval(seqTimerRef.current);
        seqTimerRef.current = null;
      }
      setCurrentStep(-1);
      return;
    }

    const stepMs = Math.max(70, Math.round((60 / Math.max(50, patch.bpm) / 4) * 1000));
    seqTimerRef.current = window.setInterval(() => {
      const idx = stepCounterRef.current % 16;
      stepCounterRef.current += 1;
      setCurrentStep(idx);

      const cur = patchRef.current;
      const now = Tone.now();
      if (cur.drumPattern.kick[idx] > 0) {
        kickRef.current?.triggerAttackRelease('C1', '8n', now, cur.drumPattern.kick[idx] / 100);
        energyRef.current.bass = Math.max(energyRef.current.bass, 0.95);
      }
      if (cur.drumPattern.snare[idx] > 0) {
        snareRef.current?.triggerAttackRelease('16n', now, cur.drumPattern.snare[idx] / 100);
        energyRef.current.mid = Math.max(energyRef.current.mid, 0.85);
      }
      if (cur.drumPattern.hihat[idx] > 0) {
        hihatRef.current?.triggerAttackRelease('32n', now, cur.drumPattern.hihat[idx] / 120);
        energyRef.current.treble = Math.max(energyRef.current.treble, 0.72);
      }
      if (cur.drumPattern.clap[idx] > 0) {
        clapRef.current?.triggerAttackRelease('16n', now, cur.drumPattern.clap[idx] / 100);
      }
      if (cur.arpEnabled && cur.chordNotes.length > 0 && idx % 2 === 0) {
        const note = cur.chordNotes[(idx / 2) % cur.chordNotes.length];
        synthRef.current?.triggerAttackRelease(note, '8n', now, 0.45);
        setActiveNote(note);
      }
    }, stepMs);

    return () => {
      if (seqTimerRef.current !== null) {
        window.clearInterval(seqTimerRef.current);
        seqTimerRef.current = null;
      }
    };
  }, [playing, patch.bpm]);

  // Play single note from piano roll or keyboard
  const triggerNote = useCallback(async (note: string) => {
    await ensureAudioEngine();
    synthRef.current?.triggerAttackRelease(note, '4n');
    setActiveNote(note);
    energyRef.current.mid = 0.88;
    window.setTimeout(() => setActiveNote((n) => (n === note ? null : n)), 220);
  }, [ensureAudioEngine]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || (e.target as HTMLElement).tagName === 'INPUT') return;
      const match = PIANO_KEYS.find((k) => k.key === e.key.toLowerCase());
      if (match) void triggerNote(match.note);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [triggerNote]);

  // Dispose Tone.js synths on unmount
  useEffect(() => {
    return () => {
      if (seqTimerRef.current !== null) window.clearInterval(seqTimerRef.current);
      synthRef.current?.dispose();
      filterRef.current?.dispose();
      reverbRef.current?.dispose();
      delayRef.current?.dispose();
      distRef.current?.dispose();
      kickRef.current?.dispose();
      snareRef.current?.dispose();
      hihatRef.current?.dispose();
      clapRef.current?.dispose();
      fftRef.current?.dispose();
    };
  }, []);

  // Three.js Real-time Holographic Visualizer (Three.js skill compliant)
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      setWebglError('WebGL unavailable in this browser context.');
      return;
    }

    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const gpuStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|Software/i.test(gpuStr);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(mount.clientWidth || 800, mount.clientHeight || 300);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#07070D');
    scene.fog = new THREE.Fog('#07070D', 9, 26);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(46, (mount.clientWidth || 800) / Math.max(1, mount.clientHeight || 300), 0.1, 60);
    camera.position.set(0, 1.8, 6.2);
    camera.lookAt(0, 0, 0);

    // Balanced cool/warm lighting
    const hemi = new THREE.HemisphereLight('#B8D4FF', '#191426', 1.1);
    const key = new THREE.DirectionalLight('#6366F1', 2.4);
    key.position.set(4, 6, 5);
    const rim = new THREE.DirectionalLight('#F97316', 1.6);
    rim.position.set(-5, 2, -4);
    scene.add(hemi, key, rim);

    // Mode 1: Pulsing Waveform Orb
    const orbGeo = new THREE.IcosahedronGeometry(1.55, 3);
    const orbBasePos = Float32Array.from(orbGeo.attributes.position.array);
    const orbMat = new THREE.MeshStandardMaterial({
      color: '#4F46E5',
      emissive: '#22D3EE',
      emissiveIntensity: 0.45,
      metalness: 0.82,
      roughness: 0.18,
      wireframe: true,
    });
    const orbMesh = new THREE.Mesh(orbGeo, orbMat);
    scene.add(orbMesh);

    const coreGeo = new THREE.SphereGeometry(0.82, 28, 28);
    const coreMat = new THREE.MeshStandardMaterial({
      color: '#1E1B4B',
      emissive: '#6366F1',
      emissiveIntensity: 0.75,
      metalness: 0.9,
      roughness: 0.12,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    scene.add(coreMesh);

    // Mode 2: Cyberpunk Frequency Terrain
    const terGeo = new THREE.PlaneGeometry(14, 9, 32, 24);
    terGeo.rotateX(-Math.PI / 2);
    const terMat = new THREE.MeshStandardMaterial({
      color: '#0EA5E9',
      emissive: '#6366F1',
      emissiveIntensity: 0.55,
      wireframe: true,
    });
    const terMesh = new THREE.Mesh(terGeo, terMat);
    terMesh.position.y = -0.9;
    scene.add(terMesh);

    // Mode 3: Liquid Plasma Ring
    const ringGeo = new THREE.TorusKnotGeometry(1.25, 0.28, 110, 18);
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#EC4899',
      emissive: '#6366F1',
      emissiveIntensity: 0.65,
      metalness: 0.88,
      roughness: 0.16,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    scene.add(ringMesh);

    let rafId = 0;
    let timerId = 0;
    const startTime = performance.now();

    const renderFrame = (now: number) => {
      const t = (now - startTime) / 1000;
      const mode = vizModeRef.current;

      // Read live FFT when available, else smooth synthetic idle breathing
      if (fftRef.current) {
        const vals = fftRef.current.getValue();
        const b = Math.max(0, Math.min(1, ((vals[1] ?? -100) + 100) / 70));
        const m = Math.max(0, Math.min(1, ((vals[8] ?? -100) + 100) / 70));
        const tr = Math.max(0, Math.min(1, ((vals[20] ?? -100) + 100) / 70));
        energyRef.current.bass = Math.max(b, energyRef.current.bass * 0.9);
        energyRef.current.mid = Math.max(m, energyRef.current.mid * 0.9);
        energyRef.current.treble = Math.max(tr, energyRef.current.treble * 0.9);
      } else {
        energyRef.current.bass = 0.24 + 0.14 * Math.sin(t * 2.1);
        energyRef.current.mid = 0.18 + 0.12 * Math.sin(t * 3.4);
        energyRef.current.treble = 0.15 + 0.1 * Math.cos(t * 4.2);
      }

      const { bass, mid } = energyRef.current;

      orbMesh.visible = mode === 'orb';
      coreMesh.visible = mode === 'orb';
      terMesh.visible = mode === 'terrain';
      ringMesh.visible = mode === 'ring';

      if (mode === 'orb') {
        const pos = orbGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          const bx = orbBasePos[i * 3];
          const by = orbBasePos[i * 3 + 1];
          const bz = orbBasePos[i * 3 + 2];
          const wave = 1 + (0.08 + bass * 0.26) * Math.sin(bx * 2.4 + t * 2.8) * Math.cos(by * 2.4 - t * 2.1);
          pos.setXYZ(i, bx * wave, by * wave, bz * wave);
        }
        pos.needsUpdate = true;
        orbMesh.rotation.y = t * 0.35;
        orbMesh.rotation.x = t * 0.18;
        coreMesh.scale.setScalar(0.85 + bass * 0.42);
      } else if (mode === 'terrain') {
        const pos = terGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const z = pos.getZ(i);
          const y = Math.sin(x * 0.75 + t * 1.6) * Math.cos(z * 0.9 + t * 2.6) * (0.45 + bass * 1.15);
          pos.setY(i, y);
        }
        pos.needsUpdate = true;
      } else {
        ringMesh.rotation.x = t * 0.45;
        ringMesh.rotation.y = t * 0.65;
        ringMesh.scale.setScalar(0.88 + mid * 0.42);
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        timerId = window.setTimeout(() => {
          rafId = requestAnimationFrame(renderFrame);
        }, 120);
      } else {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);

    const ro = new ResizeObserver(() => {
      if (!mount) return;
      const w = mount.clientWidth || 800;
      const h = Math.max(1, mount.clientHeight || 300);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(mount);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      ro.disconnect();
      orbGeo.dispose();
      orbMat.dispose();
      coreGeo.dispose();
      coreMat.dispose();
      terGeo.dispose();
      terMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  const togglePlay = async () => {
    await ensureAudioEngine();
    setPlaying((p) => !p);
  };

  const toggleStep = (track: keyof SynthPatchState['drumPattern'], stepIdx: number) => {
    const next = patch.drumPattern[track].slice();
    next[stepIdx] = next[stepIdx] > 0 ? 0 : 88;
    onChangePatch({
      ...patch,
      drumPattern: { ...patch.drumPattern, [track]: next },
    });
  };

  const handleAiArchitect = async () => {
    if (!aiPrompt.trim() || aiBusy) return;
    setAiBusy(true);
    try {
      const resp = await fetch('/api/ai/synth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: aiPrompt }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'AI Patch Architect failed');

      const wf: SynthWaveform =
        data.waveform === 'square' || data.waveform === 'triangle' || data.waveform === 'sine'
          ? data.waveform
          : 'sawtooth';

      const nextPatch: SynthPatchState = {
        patchName: String(data.patchName || 'AI PATCH').toUpperCase().slice(0, 24),
        bpm: Math.max(60, Math.min(170, Math.round(Number(data.bpm) || 100))),
        waveform: wf,
        arpEnabled: Boolean(data.arpEnabled),
        chordNotes: Array.isArray(data.chordNotes) && data.chordNotes.length > 0 ? data.chordNotes.slice(0, 4) : ['C3', 'Eb3', 'G3', 'Bb3'],
        knobs: {
          cutoff: clampKnobValue(Number(data.knobs?.cutoff ?? 60)),
          resonance: clampKnobValue(Number(data.knobs?.resonance ?? 35)),
          attack: clampKnobValue(Number(data.knobs?.attack ?? 20)),
          release: clampKnobValue(Number(data.knobs?.release ?? 55)),
          reverb: clampKnobValue(Number(data.knobs?.reverb ?? 48)),
          delay: clampKnobValue(Number(data.knobs?.delay ?? 32)),
          distortion: clampKnobValue(Number(data.knobs?.distortion ?? 18)),
        },
        drumPattern: {
          kick: normalizeDrumTrack(data.drumPattern?.kick),
          snare: normalizeDrumTrack(data.drumPattern?.snare),
          hihat: normalizeDrumTrack(data.drumPattern?.hihat),
          clap: normalizeDrumTrack(data.drumPattern?.clap),
        },
      };
      onChangePatch(nextPatch);
      onNotify(`Loaded AI patch: ${nextPatch.patchName} (${nextPatch.bpm} BPM)`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to generate patch');
    } finally {
      setAiBusy(false);
    }
  };

  // Offline synthesize a crisp 2-bar WAV loop reflecting current BPM & drum pattern
  const bounceLoopWav = async () => {
    setBouncingWav(true);
    try {
      const sampleRate = 44100;
      const stepSec = 60 / Math.max(60, patch.bpm) / 4;
      const totalSec = stepSec * 16 * 2;
      const len = Math.floor(totalSec * sampleRate);
      const left = new Float32Array(len);
      const right = new Float32Array(len);

      for (let bar = 0; bar < 2; bar++) {
        for (let s = 0; s < 16; s++) {
          const offset = Math.floor((bar * 16 + s) * stepSec * sampleRate);
          if (patch.drumPattern.kick[s] > 0) {
            const amp = (patch.drumPattern.kick[s] / 100) * 0.55;
            for (let i = 0; i < Math.min(8000, len - offset); i++) {
              const t = i / sampleRate;
              const freq = 52 + 120 * Math.exp(-t * 28);
              const val = Math.sin(2 * Math.PI * freq * t) * Math.exp(-t * 14) * amp;
              left[offset + i] += val;
              right[offset + i] += val;
            }
          }
          if (patch.drumPattern.snare[s] > 0) {
            const amp = (patch.drumPattern.snare[s] / 100) * 0.35;
            for (let i = 0; i < Math.min(5000, len - offset); i++) {
              const t = i / sampleRate;
              const val = (Math.random() * 2 - 1) * Math.exp(-t * 22) * amp;
              left[offset + i] += val;
              right[offset + i] += val * 0.9;
            }
          }
        }
      }
      const wav = encodeWavPcm([left, right], sampleRate);
      triggerDownload(new Blob([wav], { type: 'audio/wav' }), `${patch.patchName.toLowerCase().replace(/\s+/g, '-')}-loop.wav`);
      onNotify('Exported ChronoSynth 2-bar WAV loop');
    } finally {
      setBouncingWav(false);
    }
  };

  return (
    <div className="h-full w-full flex flex-col bg-[#08080E] overflow-y-auto md:overflow-hidden pb-16 md:pb-0">
      {/* TOP HALF: Real-time 3D Three.js Holographic Visualizer (no backdrop-filter over canvas) */}
      <div className="relative h-[40%] min-h-[220px] shrink-0 bg-[#07070D] border-b border-white/[0.08]">
        <div ref={mountRef} className="w-full h-full" />
        {webglError && (
          <div className="absolute inset-0 flex items-center justify-center text-xs text-[#9A9AA6]">
            {webglError}
          </div>
        )}

        {/* Visualizer mode switcher in top-left solid pill */}
        <div className="absolute top-3 left-3 flex items-center gap-1 bg-[#10101A] border border-white/[0.12] rounded-xl p-1">
          {([
            ['orb', 'Waveform Orb'],
            ['terrain', 'Freq Terrain'],
            ['ring', 'Plasma Ring'],
          ] as const).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setVizMode(mode)}
              className={`h-7 px-2.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                vizMode === mode ? 'bg-indigo-500 text-white' : 'text-[#9A9AA6] hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* BOTTOM HALF: Teenage Engineering-inspired Anodized Aluminum Hardware Deck */}
      <div className="flex-1 min-h-0 bg-gradient-to-b from-[#16161C] to-[#101015] p-3.5 sm:p-4 flex flex-col justify-between gap-3 overflow-y-auto">
        {/* Row 1: OLED Display + Transport + AI Patch Architect */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
          {/* OLED Screen */}
          <div className="flex items-center gap-4 px-4 py-2.5 rounded-xl bg-[#07090D] border border-white/[0.12] shadow-inner shrink-0">
            <div>
              <p className="text-[9px] font-mono text-cyan-400/80 uppercase tracking-widest">PATCH</p>
              <p className="text-sm font-mono font-semibold text-cyan-200 tracking-wide whitespace-nowrap">
                {patch.patchName}
              </p>
            </div>
            <div className="h-7 w-px bg-white/[0.1]" />
            <div>
              <p className="text-[9px] font-mono text-[#7D7D8C] uppercase">BPM</p>
              <p className="text-sm font-mono tabular-nums text-[#F4F4F6]">{patch.bpm}</p>
            </div>
            <div>
              <p className="text-[9px] font-mono text-[#7D7D8C] uppercase">WAVE</p>
              <p className="text-xs font-mono uppercase text-orange-300">{patch.waveform.slice(0, 3)}</p>
            </div>
          </div>

          {/* Transport Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void togglePlay()}
              className={`h-10 px-4 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors ${
                playing
                  ? 'bg-orange-500 text-white'
                  : 'bg-[#F4F4F6] text-[#0A0A0F] hover:bg-white'
              }`}
            >
              {playing ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
              <span>{playing ? 'Stop' : 'Play'}</span>
            </button>
            <button
              type="button"
              onClick={() => onChangePatch({ ...patch, arpEnabled: !patch.arpEnabled })}
              className={`h-10 px-3 rounded-xl text-xs font-mono border transition-colors ${
                patch.arpEnabled
                  ? 'bg-indigo-500/25 border-indigo-400/50 text-indigo-200'
                  : 'bg-white/[0.04] border-white/[0.1] text-[#8C8C9A]'
              }`}
            >
              ARP {patch.arpEnabled ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              disabled={bouncingWav}
              onClick={() => void bounceLoopWav()}
              className="h-10 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-medium text-[#ECECF2] flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{bouncingWav ? '…' : 'WAV'}</span>
            </button>
          </div>

          {/* AI Patch & Beat Architect */}
          <div className="flex-1 flex items-center gap-2 min-w-0">
            <input
              type="text"
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleAiArchitect();
              }}
              placeholder="Describe a synth vibe (e.g. dark Blade Runner synthwave at 92 BPM)…"
              className="flex-1 min-w-0 h-10 rounded-xl bg-[#0B0B11] border border-white/[0.12] px-3 text-xs text-[#F4F4F6] placeholder-[#6B6B78] focus:outline-none focus:ring-1 focus:ring-indigo-400"
            />
            <button
              type="button"
              disabled={aiBusy}
              onClick={() => void handleAiArchitect()}
              className="h-10 px-3.5 rounded-xl bg-[#6366F1] hover:bg-[#5558E6] disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{aiBusy ? 'Designing…' : 'AI Patch'}</span>
            </button>
          </div>
        </div>

        {/* Row 2: Rotary Knobs + 4x16 Drum Step Sequencer */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-center">
          {/* Knobs Bank */}
          <div className="xl:col-span-5 rounded-xl bg-[#101016] border border-white/[0.08] px-3 py-3 flex items-center justify-around flex-wrap gap-2">
            {(
              [
                ['cutoff', 'Cutoff', '#22D3EE'],
                ['resonance', 'Reso', '#38BDF8'],
                ['attack', 'Attack', '#818CF8'],
                ['release', 'Release', '#A78BFA'],
                ['reverb', 'Reverb', '#34D399'],
                ['delay', 'Delay', '#FBBF24'],
                ['distortion', 'Drive', '#F97316'],
              ] as Array<[keyof SynthKnobs, string, string]>
            ).map(([k, label, accent]) => (
              <HardwareKnob
                key={k}
                label={label}
                value={patch.knobs[k]}
                accent={accent}
                onChange={(v) => onChangePatch({ ...patch, knobs: { ...patch.knobs, [k]: v } })}
              />
            ))}
          </div>

          {/* 4x16 Step Sequencer */}
          <div className="xl:col-span-7 rounded-xl bg-[#101016] border border-white/[0.08] p-2.5 space-y-1.5 overflow-x-auto">
            {TRACK_META.map((track) => (
              <div key={track.key} className="flex items-center gap-1.5 min-w-[460px]">
                <span className="w-11 text-[9px] font-mono font-semibold tracking-wider shrink-0" style={{ color: track.color }}>
                  {track.label}
                </span>
                <div className="flex-1 grid grid-cols-16 gap-1">
                  {patch.drumPattern[track.key].map((vel, idx) => {
                    const active = vel > 0;
                    const playhead = idx === currentStep;
                    return (
                      <button
                        key={idx}
                        type="button"
                        aria-label={`${track.label} step ${idx + 1}`}
                        onClick={() => toggleStep(track.key, idx)}
                        className={`h-6 rounded transition-all ${
                          playhead ? 'ring-1 ring-white' : ''
                        } ${idx % 4 === 0 ? 'ml-0.5' : ''}`}
                        style={{
                          backgroundColor: active ? track.color : 'rgba(255,255,255,0.06)',
                          opacity: active ? 0.95 : playhead ? 0.55 : 0.75,
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Row 3: Playable Piano Keyboard */}
        <div className="relative h-14 rounded-xl bg-[#0C0C12] border border-white/[0.08] p-1 flex gap-1 overflow-x-auto">
          {PIANO_KEYS.map((k) => {
            const isPressed = activeNote === k.note;
            return (
              <button
                key={k.note}
                type="button"
                onPointerDown={() => void triggerNote(k.note)}
                className={`flex-1 min-w-[34px] h-full rounded-lg flex flex-col items-center justify-end pb-1 text-[9px] font-mono transition-colors ${
                  k.sharp
                    ? isPressed
                      ? 'bg-indigo-500 text-white'
                      : 'bg-[#1D1D28] text-[#8C8C9A] hover:bg-[#272736] border border-white/[0.08]'
                    : isPressed
                      ? 'bg-cyan-300 text-[#0A0A0F]'
                      : 'bg-[#ECECF2] text-[#24242E] hover:bg-white'
                }`}
              >
                <span className="uppercase">{k.key}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Shared Gemini client configured per Interactions API guidelines
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const ALLOWED_ACTIONS = new Set([
  'doc-to-slides',
  'rewrite',
  'summarize',
  'captions',
  'custom',
]);

type SlideLayout = 'title' | 'bullets' | 'split' | 'metric' | 'quote';

interface GeneratedSlide {
  title: string;
  subtitle?: string;
  bullets: string[];
  layout: SlideLayout;
  notes?: string;
  metricValue?: string;
  metricLabel?: string;
}

interface GeneratedCaption {
  start: number;
  end: number;
  text: string;
}

function getApiErrorDetails(error: unknown): { status: number; message: string } {
  const err = error as { status?: number; code?: number; message?: string };
  const statusCode = err?.status || err?.code || 500;
  const rawMessage = err?.message || 'Unexpected error calling Gemini API.';

  if (statusCode === 403 || rawMessage.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'Gemini API access was denied. Please check your GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (statusCode === 400 && rawMessage.includes('API_KEY_INVALID')) {
    return {
      status: 400,
      message: 'Your GEMINI_API_KEY appears invalid. Please verify it in Settings > Secrets.',
    };
  }
  if (statusCode === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'API rate limit or quota reached. Please wait a moment and try again, or upgrade your API key in Settings > Secrets.',
    };
  }
  return {
    status: typeof statusCode === 'number' && statusCode >= 400 && statusCode < 600 ? statusCode : 500,
    message: rawMessage.slice(0, 280),
  };
}

function extractThoughtSummary(steps: unknown): string {
  if (!Array.isArray(steps)) return '';
  const chunks: string[] = [];
  for (const step of steps) {
    if (
      step &&
      typeof step === 'object' &&
      (step as { type?: string }).type === 'thought' &&
      Array.isArray((step as { summary?: unknown[] }).summary)
    ) {
      const text = (step as { summary: Array<{ type?: string; text?: string }> }).summary
        .filter((c) => c && c.type === 'text' && typeof c.text === 'string')
        .map((c) => c.text as string)
        .join('');
      if (text) chunks.push(text);
    }
  }
  return chunks.join('\n').trim();
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, model: 'gemini-helium' });
  });

  app.post('/api/ai/command', async (req: Request, res: Response) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: 'GEMINI_API_KEY is not configured on the server. Please add it in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as {
      action?: string;
      prompt?: string;
      context?: string;
      fileName?: string;
      workspace?: string;
      durationSeconds?: number;
      thinkingHigh?: boolean;
    };

    const action = typeof body.action === 'string' && ALLOWED_ACTIONS.has(body.action)
      ? body.action
      : 'custom';
    const userPrompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 4000) : '';
    const contextText = typeof body.context === 'string' ? body.context.trim().slice(0, 32000) : '';
    const fileName = typeof body.fileName === 'string' ? body.fileName.trim().slice(0, 180) : 'Active File';
    const workspace = typeof body.workspace === 'string' ? body.workspace.trim().slice(0, 60) : 'studio';
    const durationSeconds =
      typeof body.durationSeconds === 'number' && Number.isFinite(body.durationSeconds)
        ? Math.min(Math.max(body.durationSeconds, 4), 7200)
        : 24;
    const thinkingHigh = body.thinkingHigh !== false;

    const thinkingLevel = thinkingHigh ? 'high' : 'low';

    try {
      if (action === 'doc-to-slides') {
        const promptText = [
          `Convert the following source material from "${fileName}" into an executive-ready, crisp 8-slide presentation.`,
          userPrompt ? `Additional guidance: ${userPrompt}` : '',
          `Source content:\n${contextText || 'OmniStudio OS product overview: unified creative suite for PDF, DOCX, PPTX, Audio, Video, and Image workflows.'}`,
        ]
          .filter(Boolean)
          .join('\n\n');

        const interaction = await ai.interactions.create({
          model: 'gemini-helium',
          system_instruction:
            'You are a world-class presentation designer. Produce exactly 8 distinct, high-impact slides with concise copy, clear hierarchy, varied layouts (first slide "title", include at least one "metric" and one "split" or "quote"), sharp speaker notes, and zero fluff.',
          input: promptText,
          generation_config: { thinking_level: thinkingLevel },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                deckTitle: { type: 'string' },
                slides: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      title: { type: 'string' },
                      subtitle: { type: 'string' },
                      bullets: {
                        type: 'array',
                        items: { type: 'string' },
                      },
                      layout: {
                        type: 'string',
                        enum: ['title', 'bullets', 'split', 'metric', 'quote'],
                      },
                      notes: { type: 'string' },
                      metricValue: { type: 'string' },
                      metricLabel: { type: 'string' },
                    },
                    required: ['title', 'bullets', 'layout'],
                  },
                },
              },
              required: ['deckTitle', 'slides'],
            },
          },
          store: false,
        });

        const rawJson = interaction.output_text?.trim() || '{}';
        const parsed = JSON.parse(rawJson) as {
          deckTitle?: string;
          slides?: GeneratedSlide[];
        };

        if (!Array.isArray(parsed.slides) || parsed.slides.length === 0) {
          throw new Error('Model returned an empty slide structure.');
        }

        res.json({
          action,
          model: 'gemini-helium',
          thinkingLevel,
          thoughtSummary: extractThoughtSummary(interaction.steps),
          deckTitle: parsed.deckTitle || `${fileName} Deck`,
          slides: parsed.slides.slice(0, 12),
        });
        return;
      }

      if (action === 'captions') {
        const promptText = [
          `Generate well-paced, time-coded captions / show notes for "${fileName}" (${workspace}) with total duration of ${durationSeconds.toFixed(1)} seconds.`,
          userPrompt ? `Focus or prompt: ${userPrompt}` : '',
          contextText ? `Context / existing transcript / metadata:\n${contextText}` : '',
          `Ensure every segment's start < end and fits strictly between 0 and ${durationSeconds.toFixed(1)} seconds.`,
        ]
          .filter(Boolean)
          .join('\n\n');

        const interaction = await ai.interactions.create({
          model: 'gemini-helium',
          system_instruction:
            'You are a media editor and podcast producer. Return structured time-coded captions and concise executive show notes.',
          input: promptText,
          generation_config: { thinking_level: thinkingLevel },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                showNotes: { type: 'string' },
                captions: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      start: { type: 'number' },
                      end: { type: 'number' },
                      text: { type: 'string' },
                    },
                    required: ['start', 'end', 'text'],
                  },
                },
              },
              required: ['showNotes', 'captions'],
            },
          },
          store: false,
        });

        const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as {
          showNotes?: string;
          captions?: GeneratedCaption[];
        };

        res.json({
          action,
          model: 'gemini-helium',
          thinkingLevel,
          thoughtSummary: extractThoughtSummary(interaction.steps),
          showNotes: parsed.showNotes || '',
          captions: Array.isArray(parsed.captions) ? parsed.captions : [],
        });
        return;
      }

      // Rewrite, Summarize, or Custom command returning crisp Markdown/HTML-safe plain text
      let systemInstruction =
        'You are the creative AI engine inside OmniStudio OS, a professional desktop suite for PDF, DOCX, PPTX, Audio, Video, and Images. Return crisp, directly usable output with zero filler or meta-commentary.';

      if (action === 'rewrite') {
        systemInstruction =
          'You are an executive editor. Rewrite and polish the provided document for clarity, authority, rhythm, and precision. Return clean structured paragraphs using plain Markdown (## headings, concise paragraphs, bullet lists). Preserve all factual details.';
      } else if (action === 'summarize') {
        systemInstruction =
          'You are a sharp strategist. Condense the provided content into executive bullets: start with a one-sentence headline takeaway, followed by 5–7 crisp, high-signal bullets and a short Recommended Next Steps section.';
      }

      const fullInput = [
        `Active file: ${fileName} (Workspace: ${workspace})`,
        userPrompt ? `Instruction: ${userPrompt}` : '',
        contextText ? `Content:\n${contextText}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: systemInstruction,
        input: fullInput || 'Provide a concise creative workflow suggestion for OmniStudio OS.',
        generation_config: { thinking_level: thinkingLevel },
        store: false,
      });

      res.json({
        action,
        model: 'gemini-helium',
        thinkingLevel,
        thoughtSummary: extractThoughtSummary(interaction.steps),
        text: interaction.output_text || '',
      });
    } catch (error) {
      const { status, message } = getApiErrorDetails(error);
      res.status(status).json({ error: message });
    }
  });

  // NodeFlow Cinema AI Magic Nodes (Scene Describer, Style Restyler shader recipe, Auto-Mask prompt FX)
  app.post('/api/ai/nodeflow', async (req: Request, res: Response) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }

    const body = req.body as {
      mode?: string;
      prompt?: string;
      sceneContext?: string;
    };

    const mode = body.mode === 'restyle' || body.mode === 'automask' ? body.mode : 'describe';
    const userPrompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 1200) : '';
    const sceneContext = typeof body.sceneContext === 'string' ? body.sceneContext.trim().slice(0, 2000) : '';

    try {
      if (mode === 'describe') {
        const interaction = await ai.interactions.create({
          model: 'gemini-helium',
          system_instruction:
            'You are a cinematography colorist and scene analyzer. Return a concise visual description, 5 harmonious hex color codes (valid #RRGGBB), and 6 mood/lighting tags.',
          input: `Analyze this visual pipeline context: ${sceneContext || 'Cinematic dark architectural frame with moody lighting.'}\nUser focus: ${userPrompt || 'Extract dominant palette and visual mood tags.'}`,
          generation_config: { thinking_level: 'low' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                description: { type: 'string' },
                palette: { type: 'array', items: { type: 'string' } },
                tags: { type: 'array', items: { type: 'string' } },
              },
              required: ['description', 'palette', 'tags'],
            },
          },
          store: false,
        });

        const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as {
          description?: string;
          palette?: string[];
          tags?: string[];
        };
        res.json({
          mode,
          model: 'gemini-helium',
          description: parsed.description || 'Moody architectural light study.',
          palette: Array.isArray(parsed.palette) && parsed.palette.length > 0
            ? parsed.palette.slice(0, 6)
            : ['#0A0A0F', '#6366F1', '#22D3EE', '#F472B6', '#F4F4F6'],
          tags: Array.isArray(parsed.tags) ? parsed.tags.slice(0, 8) : ['cinema', 'obsidian', 'moody'],
        });
        return;
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'You are a real-time shader and color-grading director. Translate a creative look prompt (e.g., anime, oil painting, cyberpunk, noir, dreamy) into exact GPU-like canvas shader FX parameters.',
        input: `Mode: ${mode}\nStyle / FX prompt: ${userPrompt || 'Cyberpunk neon noir with crisp cyan shadows and subtle CRT scanlines'}\nPipeline context: ${sceneContext || 'Live video/image FX graph'}`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              lookName: { type: 'string' },
              rationale: { type: 'string' },
              hueShift: { type: 'number' },
              contrast: { type: 'number' },
              saturation: { type: 'number' },
              exposure: { type: 'number' },
              glitch: { type: 'number' },
              scanlines: { type: 'number' },
              pixelate: { type: 'number' },
              bloom: { type: 'number' },
              tintHex: { type: 'string' },
              maskFeather: { type: 'number' },
              maskRadius: { type: 'number' },
              captionText: { type: 'string' },
            },
            required: ['lookName', 'rationale', 'hueShift', 'contrast', 'saturation', 'glitch', 'bloom', 'tintHex'],
          },
        },
        store: false,
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json({ mode, model: 'gemini-helium', ...parsed });
    } catch (error) {
      const { status, message } = getApiErrorDetails(error);
      res.status(status).json({ error: message });
    }
  });

  // SpatialDesk OS Lasso AI endpoint
  app.post('/api/ai/spatial', async (req: Request, res: Response) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }

    const body = req.body as {
      action?: string;
      cards?: Array<{ id?: string; type?: string; title?: string; content?: string }>;
    };

    const action =
      body.action === 'critique' || body.action === 'organize' || body.action === 'branches'
        ? body.action
        : 'synthesize';

    const rawCards = Array.isArray(body.cards) ? body.cards.slice(0, 18) : [];
    if (rawCards.length === 0) {
      res.status(400).json({ error: 'Select at least one spatial card inside the lasso.' });
      return;
    }

    const digest = rawCards
      .map(
        (c, i) =>
          `${i + 1}. [id=${String(c.id || i).slice(0, 40)}] (${String(c.type || 'note')}) ${String(c.title || 'Untitled').slice(0, 100)}: ${String(c.content || '').slice(0, 600)}`
      )
      .join('\n');

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          action === 'organize'
            ? 'You are a spatial information architect. Group the cards into clean semantic rows/clusters and return concise cluster labels plus ordered card IDs.'
            : action === 'critique'
              ? 'You are a sharp design and strategy critic. Return 1 synthesis card highlighting blind spots, risks, and concrete improvements.'
              : action === 'branches'
                ? 'You are a mind-map strategist. Generate 3 distinct connected follow-up branch cards expanding the selected cluster.'
                : 'You are an executive synthesizer. Distill all selected spatial cards into 1 crisp synthesis note card with actionable bullet takeaways.',
        input: `Action: ${action}\nSelected spatial cards:\n${digest}`,
        generation_config: { thinking_level: 'high' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string' },
              newCards: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    content: { type: 'string' },
                    accent: { type: 'string' },
                    palette: { type: 'array', items: { type: 'string' } },
                  },
                  required: ['title', 'content'],
                },
              },
              orderedIds: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: ['summary', 'newCards'],
          },
        },
        store: false,
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as {
        summary?: string;
        newCards?: Array<{ title: string; content: string; accent?: string; palette?: string[] }>;
        orderedIds?: string[];
      };

      res.json({
        action,
        model: 'gemini-helium',
        summary: parsed.summary || '',
        newCards: Array.isArray(parsed.newCards) ? parsed.newCards.slice(0, 5) : [],
        orderedIds: Array.isArray(parsed.orderedIds) ? parsed.orderedIds : rawCards.map((c) => String(c.id || '')),
      });
    } catch (error) {
      const { status, message } = getApiErrorDetails(error);
      res.status(status).json({ error: message });
    }
  });

  // ChronoSynth AI Patch & Beat Architect
  app.post('/api/ai/synth', async (req: Request, res: Response) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }

    const body = req.body as { prompt?: string };
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 1000) : '';
    if (!prompt) {
      res.status(400).json({ error: 'Enter a sound or vibe description.' });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'You are an analog synthesizer programmer and electronic music producer. Return a playable synth patch, BPM (60–170), normalized knob positions (0..100 for cutoff, resonance, attack, release, reverb, delay, distortion), waveform (sawtooth|square|triangle|sine), arpEnabled boolean, 4 chord note names (like ["C3","Eb3","G3","Bb3"]), and a 4-track x 16-step drumPattern matrix (kick, snare, hihat, clap) of velocity integers 0..100.',
        input: `Design a complete synth patch and 16-step groove for this vibe: "${prompt}"`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              patchName: { type: 'string' },
              description: { type: 'string' },
              bpm: { type: 'number' },
              waveform: { type: 'string', enum: ['sawtooth', 'square', 'triangle', 'sine'] },
              arpEnabled: { type: 'boolean' },
              chordNotes: { type: 'array', items: { type: 'string' } },
              knobs: {
                type: 'object',
                properties: {
                  cutoff: { type: 'number' },
                  resonance: { type: 'number' },
                  attack: { type: 'number' },
                  release: { type: 'number' },
                  reverb: { type: 'number' },
                  delay: { type: 'number' },
                  distortion: { type: 'number' },
                },
                required: ['cutoff', 'resonance', 'attack', 'release', 'reverb', 'delay', 'distortion'],
              },
              drumPattern: {
                type: 'object',
                properties: {
                  kick: { type: 'array', items: { type: 'number' } },
                  snare: { type: 'array', items: { type: 'number' } },
                  hihat: { type: 'array', items: { type: 'number' } },
                  clap: { type: 'array', items: { type: 'number' } },
                },
                required: ['kick', 'snare', 'hihat', 'clap'],
              },
            },
            required: ['patchName', 'bpm', 'waveform', 'arpEnabled', 'chordNotes', 'knobs', 'drumPattern'],
          },
        },
        store: false,
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json({ model: 'gemini-helium', ...parsed });
    } catch (error) {
      const { status, message } = getApiErrorDetails(error);
      res.status(status).json({ error: message });
    }
  });

  if (isProd) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get(/^(?!\/api(?:\/|$)).*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OmniStudio OS listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start OmniStudio OS server:', err);
  process.exit(1);
});

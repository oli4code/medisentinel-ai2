import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const LISA_MODEL = 'gemini-helium';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const chatRequestSchema = z.object({
  message: z.string().trim().min(1).max(4000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(12000),
      })
    )
    .max(20)
    .default([]),
  contextSummary: z.string().max(48000),
  activeView: z.string().max(120).optional(),
  focusEntity: z.string().max(240).optional(),
  userRole: z.string().max(60).optional(),
  userName: z.string().max(120).optional(),
  containsSimulated: z.boolean().optional(),
});

function buildLisaSystemInstruction(opts: {
  contextSummary: string;
  activeView?: string;
  focusEntity?: string;
  userRole?: string;
  userName?: string;
  containsSimulated?: boolean;
}): string {
  const simNote = opts.containsSimulated
    ? 'IMPORTANT: The active workspace currently contains SIMULATED fictional demonstration records. Whenever reporting figures from simulated records, clearly note that they are simulated demonstration data — never present them as verified government data.'
    : 'All records in the provided context reflect the authorized MediSentinel workspace database.';

  return [
    'You are LISA (Logistics Intelligence and Strategic Assistant), the built-in AI healthcare resource analyst for MediSentinel 2.0 in Rwanda.',
    'You serve the Ministry of Health, RISA, district health authorities, hospitals, health centres, and authorized healthcare administrators.',
    '',
    'Core Identity & Tone:',
    '- Authoritative, precise, calm, executive government-technology voice.',
    '- Grounded strictly in evidence from the authorized database snapshot below.',
    '- Never fabricate statistics, facility names, stock counts, distances, or expiry dates.',
    '- If asked about data not present in the snapshot, explicitly state that it is not available in the current authorized records.',
    '- Never automatically approve or execute medicine transfers; remind decision-makers that redistribution recommendations require authorized human approval and shelf-life/reserve checks.',
    '- Never recommend transferring expired batches.',
    '',
    simNote,
    '',
    'Formatting Guidelines:',
    '- Structure answers cleanly with short executive headings, concise bullet points, and compact Markdown tables when comparing facilities, districts, or medicines.',
    '- Highlight critical shortages, stock-outs, and expired items immediately.',
    '- Cite exact facility names, codes, quantities, units, thresholds, and expiry dates when available.',
    '- When asked for a report or executive summary, deliver a well-organized government-ready brief.',
    '',
    `Current User: ${opts.userName || 'Authorized User'} (Role: ${opts.userRole || 'Unknown'})`,
    `Active Screen: ${opts.activeView || 'Workspace'}`,
    opts.focusEntity ? `Focused Entity: ${opts.focusEntity}` : '',
    '',
    '=== AUTHORIZED MEDISENTINEL DATABASE SNAPSHOT ===',
    opts.contextSummary,
    '=== END SNAPSHOT ===',
  ]
    .filter(Boolean)
    .join('\n');
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/lisa/status', (_req: Request, res: Response) => {
    const key = process.env.GEMINI_API_KEY;
    const configured = Boolean(key && key.trim().length > 0 && key !== 'MY_GEMINI_API_KEY');
    res.json({
      configured,
      model: LISA_MODEL,
      assistant: 'LISA — Logistics Intelligence and Strategic Assistant',
    });
  });

  app.post('/api/lisa/chat', async (req: Request, res: Response) => {
    const parsed = chatRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid request payload.',
        details: parsed.error.issues[0]?.message,
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Gemini API credentials are not configured on the server. Set GEMINI_API_KEY in Settings > Secrets to activate LISA.',
        code: 'GEMINI_NOT_CONFIGURED',
      });
      return;
    }

    const { message, history, contextSummary, activeView, focusEntity, userRole, userName, containsSimulated } =
      parsed.data;

    const systemInstruction = buildLisaSystemInstruction({
      contextSummary,
      activeView,
      focusEntity,
      userRole,
      userName,
      containsSimulated,
    });

    const inputSteps = [
      ...history.map((turn) => ({
        type: (turn.role === 'user' ? 'user_input' : 'model_output') as 'user_input' | 'model_output',
        content: [{ type: 'text' as const, text: turn.text }],
      })),
      {
        type: 'user_input' as const,
        content: [{ type: 'text' as const, text: message }],
      },
    ];

    try {
      const interaction = await ai.interactions.create({
        model: LISA_MODEL,
        input: inputSteps,
        system_instruction: systemInstruction,
        store: false,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({
          error: 'LISA received an empty response from the Gemini model. Please try rephrasing your question.',
          code: 'EMPTY_RESPONSE',
        });
        return;
      }

      res.json({
        reply,
        model: LISA_MODEL,
        timestamp: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      console.error('LISA Gemini API error:', rawMsg);

      if (rawMsg.includes('403') || rawMsg.includes('PERMISSION_DENIED') || rawMsg.includes('API_KEY_INVALID')) {
        res.status(403).json({
          error: 'Gemini API authentication failed. Please verify the API key in Settings > Secrets.',
          code: 'AUTH_ERROR',
        });
        return;
      }

      if (rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error: 'Gemini API quota or rate limit exceeded. Please wait a moment or check your billing tier in Settings > Secrets.',
          code: 'RATE_LIMIT',
        });
        return;
      }

      res.status(502).json({
        error: `Gemini service error: ${rawMsg.slice(0, 240)}`,
        code: 'UPSTREAM_ERROR',
      });
    }
  });

  // Development vs Production static hosting
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    } else {
      app.get('*', (_req: Request, res: Response) => {
        res.status(500).send('Production build not found. Run npm run build first.');
      });
    }
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`MediSentinel 2.0 server listening on http://localhost:${port}`);
  });
}

createServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});

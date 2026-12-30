import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { assembleAuditResult, runFullAuditPipeline } from './server/audit/pipeline.ts';
import { runGeminiAnalysis } from './server/audit/gemini.ts';
import { runPageSpeed } from './server/audit/pagespeed.ts';
import {
  formatReportFilename,
  generateAuditPdf,
  generateIssuesCsv,
  generateKeywordsCsv,
} from './server/audit/reports.ts';
import { SafeFetchError } from './server/audit/safeFetch.ts';
import { getSampleAuditResult } from './server/audit/sampleData.ts';
import type { AuditResult } from './src/shared/types.ts';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Request validation schemas
const TailorSchema = z.object({
  location: z.string().max(120).default(''),
  audience: z.string().max(200).default(''),
  language: z.string().max(80).default(''),
  mainOffering: z.string().max(200).default(''),
  targetKeywords: z.array(z.string().max(80)).max(5).default([]),
  businessGoal: z.enum(['', 'leads', 'sales', 'bookings', 'awareness']).default(''),
});

const AuditRequestSchema = z.object({
  url: z.string().min(1, 'Please enter a website URL.').max(2048),
  mode: z.enum(['quick', 'sample']).default('quick'),
  tailor: TailorSchema.default({
    location: '',
    audience: '',
    language: '',
    mainOffering: '',
    targetKeywords: [],
    businessGoal: '',
  }),
  clientAuditId: z.string().max(100).optional(),
});

const ReportPdfSchema = z.object({
  variant: z.enum(['summary', 'full']).default('full'),
  audit: z.object({
    id: z.string(),
    createdAt: z.string(),
    domain: z.string().min(1).max(255),
    isSample: z.boolean().optional(),
  }).passthrough(),
});

const ReportCsvSchema = z.object({
  type: z.enum(['keywords', 'issues']),
  audit: z.object({
    id: z.string(),
    createdAt: z.string(),
    domain: z.string().min(1).max(255),
    isSample: z.boolean().optional(),
  }).passthrough(),
});

// Simple in-memory per-IP sliding-window rate limiter & active audit tracker
const RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_AUDITS_PER_WINDOW = 12;
const MAX_CONCURRENT_PER_IP = 2;

const ipHistory = new Map<string, number[]>();
const ipConcurrent = new Map<string, number>();
const activeAudits = new Map<string, AbortController>();

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function checkRateLimit(ip: string): { allowed: boolean; message?: string } {
  const now = Date.now();
  const prev = (ipHistory.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  ipHistory.set(ip, prev);

  if (prev.length >= MAX_AUDITS_PER_WINDOW) {
    return {
      allowed: false,
      message: 'Rate limit reached. Please wait a few minutes before running more live audits.',
    };
  }
  const active = ipConcurrent.get(ip) || 0;
  if (active >= MAX_CONCURRENT_PER_IP) {
    return {
      allowed: false,
      message: 'You already have active audits running. Please wait for one to finish or cancel it.',
    };
  }
  return { allowed: true };
}

function recordAuditStart(ip: string) {
  const now = Date.now();
  const prev = (ipHistory.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  prev.push(now);
  ipHistory.set(ip, prev);
  ipConcurrent.set(ip, (ipConcurrent.get(ip) || 0) + 1);
}

function recordAuditEnd(ip: string) {
  const next = Math.max(0, (ipConcurrent.get(ip) || 1) - 1);
  if (next === 0) ipConcurrent.delete(ip);
  else ipConcurrent.set(ip, next);
}

// Helper for SSE event framing
function writeSse(res: Response, payload: unknown) {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  // Health & integration availability (booleans only — never expose secrets)
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      pageSpeedKeyConfigured: Boolean(process.env.PAGESPEED_API_KEY?.trim()),
    });
  });

  // Explicit demo snapshot (ONLY loaded on user click of "View sample report")
  app.get('/api/sample', (_req, res) => {
    res.json(getSampleAuditResult());
  });

  // Cancel an active audit
  app.post('/api/audit/cancel', (req, res) => {
    const id = typeof req.body?.clientAuditId === 'string' ? req.body.clientAuditId : '';
    const ctrl = activeAudits.get(id);
    if (ctrl) {
      ctrl.abort();
      activeAudits.delete(id);
      res.json({ cancelled: true });
      return;
    }
    res.json({ cancelled: false });
  });

  // Primary live audit streaming endpoint (Server-Sent Events over POST fetch stream)
  app.post('/api/audit/stream', async (req, res) => {
    const parsed = AuditRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid audit request parameters.',
      });
      return;
    }

    const ip = getClientIp(req);
    const limit = checkRateLimit(ip);
    if (!limit.allowed) {
      res.status(429).json({ error: limit.message });
      return;
    }

    const request = parsed.data;
    const auditKey = request.clientAuditId || `audit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    if (activeAudits.has(auditKey)) {
      res.status(409).json({ error: 'An audit with this ID is already running.' });
      return;
    }

    const controller = new AbortController();
    activeAudits.set(auditKey, controller);
    recordAuditStart(ip);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const onClose = () => {
      if (!res.writableEnded) {
        controller.abort();
      }
    };
    res.on('close', onClose);

    try {
      const result = await runFullAuditPipeline(request, {
        signal: controller.signal,
        onProgress: (event) => {
          if (!res.writableEnded) {
            writeSse(res, event);
          }
        },
      });

      if (!res.writableEnded) {
        writeSse(res, { type: 'complete', result });
        res.end();
      }
    } catch (err) {
      if (!res.writableEnded) {
        if (controller.signal.aborted || (err instanceof SafeFetchError && err.code === 'aborted')) {
          writeSse(res, { type: 'cancelled', message: 'Audit cancelled.' });
        } else if (err instanceof SafeFetchError) {
          writeSse(res, {
            type: 'error',
            code: err.code,
            message: err.message,
          });
        } else {
          writeSse(res, {
            type: 'error',
            code: 'internal_error',
            message: 'The audit could not be completed. Please check the URL and try again.',
          });
        }
        res.end();
      }
    } finally {
      res.off('close', onClose);
      activeAudits.delete(auditKey);
      recordAuditEnd(ip);
    }
  });

  // Retry PageSpeed Insights on an existing saved audit snapshot without re-crawling
  app.post('/api/audit/retry-pagespeed', async (req, res) => {
    const audit = req.body?.audit as AuditResult | undefined;
    if (!audit || !audit.finalLandingUrl || !audit.crawl) {
      res.status(400).json({ error: 'Missing audit snapshot for PageSpeed retry.' });
      return;
    }
    if (audit.isSample) {
      res.status(400).json({ error: 'Sample reports cannot run live PageSpeed tests. Start a live audit instead.' });
      return;
    }

    try {
      const pagespeed = await runPageSpeed(audit.finalLandingUrl);
      const updated = assembleAuditResult({
        id: audit.id,
        createdAt: audit.createdAt,
        request: {
          url: audit.submittedUrl,
          mode: audit.mode,
          tailor: audit.tailor,
        },
        crawl: audit.crawl,
        pagespeed,
        ai: audit.ai,
        durationMs: audit.durationMs,
      });
      res.json(updated);
    } catch {
      res.status(500).json({ error: 'Could not retry PageSpeed Insights right now.' });
    }
  });

  // Retry Gemini analysis on an existing saved audit snapshot without re-crawling
  app.post('/api/audit/retry-ai', async (req, res) => {
    const audit = req.body?.audit as AuditResult | undefined;
    if (!audit || !audit.crawl || !audit.pagespeed) {
      res.status(400).json({ error: 'Missing audit snapshot for AI analysis retry.' });
      return;
    }
    if (audit.isSample) {
      res.status(400).json({ error: 'Sample reports already contain demonstration text. Start a live audit instead.' });
      return;
    }

    const ip = getClientIp(req);
    const limit = checkRateLimit(ip);
    if (!limit.allowed) {
      res.status(429).json({ error: limit.message });
      return;
    }
    recordAuditStart(ip);

    try {
      const tailor = req.body?.tailor || audit.tailor;
      const ai = await runGeminiAnalysis(audit.crawl, tailor);
      const updated = assembleAuditResult({
        id: audit.id,
        createdAt: audit.createdAt,
        request: {
          url: audit.submittedUrl,
          mode: audit.mode,
          tailor,
        },
        crawl: audit.crawl,
        pagespeed: audit.pagespeed,
        ai,
        durationMs: audit.durationMs,
      });
      res.json(updated);
    } catch {
      res.status(500).json({ error: 'Could not retry Gemini recommendations right now.' });
    } finally {
      recordAuditEnd(ip);
    }
  });

  // Export selectable-text A4 PDF directly from saved snapshot
  app.post('/api/report/pdf', async (req, res) => {
    const parsed = ReportPdfSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid audit snapshot for PDF generation.' });
      return;
    }
    const { variant, audit } = parsed.data;
    try {
      const pdfBuffer = await generateAuditPdf(audit as unknown as AuditResult, variant);
      const suffix = variant === 'summary' ? 'summary' : 'audit';
      const filename = formatReportFilename(audit.domain, suffix, 'pdf', audit.createdAt);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(pdfBuffer);
    } catch {
      res.status(500).json({ error: 'Failed to generate the PDF report. Please retry.' });
    }
  });

  // Export UTF-8 CSV directly from saved snapshot (with formula neutralization)
  app.post('/api/report/csv', (req, res) => {
    const parsed = ReportCsvSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid audit snapshot for CSV export.' });
      return;
    }
    const { type, audit } = parsed.data;
    try {
      const csv =
        type === 'keywords'
          ? generateKeywordsCsv(audit as unknown as AuditResult)
          : generateIssuesCsv(audit as unknown as AuditResult);
      const filename = formatReportFilename(audit.domain, type, 'csv', audit.createdAt);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(csv);
    } catch {
      res.status(500).json({ error: 'Failed to generate the CSV file. Please retry.' });
    }
  });

  // Mount Vite middlewares in dev or serve built static files in production
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MarketRizz server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err instanceof Error ? err.message : err);
  process.exit(1);
});

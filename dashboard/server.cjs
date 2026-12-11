'use strict';
/**
 * dashboard/server.cjs — HPE OCA Catalog Intelligence Express Server Bridge
 *
 * REFACTORED: This file is now a thin orchestrator that:
 *   1. Sets up Express middleware
 *   2. Mounts all route modules (routes/)
 *   3. Wires cross-cutting concerns (catalog cache invalidation on task completion)
 *   4. Starts the server with Vite dev middleware or static asset serving
 *
 * All route logic lives in:
 *   routes/sse.cjs         — SSE stream
 *   routes/catalogs.cjs    — Catalog discovery, price analytics, history
 *   routes/tasks.cjs       — Scrape, rebuild, sync, kill-task
 *   routes/evaluation.cjs  — BOQ upload, preprocess, eval, export
 *   routes/notebook.cjs    — NotebookLM RAG, HITL, feedback
 *
 * All shared services live in:
 *   services/taskManager.cjs  — Mutex, broadcastSSE, startTask
 *   services/pathGuard.cjs    — assertSafePath (unified path security)
 */

const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const PROJECT_ROOT = path.resolve(__dirname, '..');
require('dotenv').config({ path: path.join(PROJECT_ROOT, '.env') });

// Ensure cross-process delivery authorization secret is shared with all spawned evaluation jobs
if (!process.env.DELIVERY_AUTH_SECRET) {
  const crypto = require('crypto');
  process.env.DELIVERY_AUTH_SECRET = crypto.randomBytes(32).toString('hex');
}

const OUTPUTS_DIR = path.join(PROJECT_ROOT, 'outputs');
const TEMP_DIR = path.join(OUTPUTS_DIR, 'temp');
const HISTORY_DIR = path.join(OUTPUTS_DIR, 'history');

// Ensure required output directories exist at startup
[OUTPUTS_DIR, TEMP_DIR, HISTORY_DIR].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

// ── Services ─────────────────────────────────────────────────────────────────
const { getActiveTask, onTaskCompleted } = require('./services/taskManager.cjs');

// ── Route Modules ─────────────────────────────────────────────────────────────
const sseRouter = require('./routes/sse.cjs');
const catalogsRouter = require('./routes/catalogs.cjs');
const tasksRouter = require('./routes/tasks.cjs');
const evaluationRouter = require('./routes/evaluation.cjs');
const notebookRouter = require('./routes/notebook.cjs');
const intelligenceRouter = require('./routes/intelligence.cjs');
const agentRouter = require('./routes/agent.cjs');

// ── GAP-2: Invalidate catalog cache cleanly via lifecycle listener ───────────
const { invalidateCatalogCache } = catalogsRouter;
onTaskCompleted(() => {
  invalidateCatalogCache();
});

// ── Express App ───────────────────────────────────────────────────────────────
const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors({
  origin: [
    'http://localhost:3001',
    'http://localhost:3000',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://127.0.0.1:3000'
  ]
}));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Serve static artifacts (JSON, TSV, PDF, Excel) securely
app.use('/artifacts', express.static(OUTPUTS_DIR, {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.xlsx') || filePath.endsWith('.csv')) {
      res.setHeader('Content-Disposition', 'attachment');
    }
  }
}));

// Serve Architecture Diagrams Viewer
const DIAGRAMS_DIR = path.resolve(__dirname, '..', 'diagrams');
app.use('/diagrams', express.static(DIAGRAMS_DIR));

// ── Mount Route Modules ───────────────────────────────────────────────────────
app.use('/api', sseRouter);
app.use('/api', catalogsRouter);
app.use('/api', tasksRouter);
app.use('/api', evaluationRouter);
app.use('/api', notebookRouter);
app.use('/api', intelligenceRouter);
app.use('/api', agentRouter);


// ── Health Check Endpoint ─────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  const { isServerOffline } = require('../scripts/lib/system/policy_resolver.js');
  const activeTask = getActiveTask();
  res.json({
    status: 'OK',
    serverOffline: isServerOffline(),
    isTaskRunning: !!activeTask,
    activeTask: activeTask ? { type: activeTask.type, runId: activeTask.runId } : null,
    timestamp: new Date().toISOString()
  });
});

// ── Centralized JSON 404 & Error Handlers (SMELL-S3) ──────────────────────────
const { sendErrorResponse } = require('./services/errorHandler.cjs');
app.use('/api', (req, res) => {
  sendErrorResponse(res, 404, `API route not found: ${req.method} ${req.originalUrl}`, { source: 'SERVER_BRIDGE_NOT_FOUND' });
});
app.use('/artifacts', (req, res) => {
  res.status(404).json({ error: 'Artifact not found', path: req.originalUrl });
});
app.use('/api', (err, req, res, next) => {
  console.error('Unhandled Server Error on API route:', err);
  if (res.headersSent) return next(err);
  const status = err.status || (err.message?.startsWith('HTTP 403') ? 403 : 500);
  sendErrorResponse(res, status, err, { source: 'SERVER_BRIDGE_ERROR' });
});

// ── Vite Dev Middleware or Static Production Build ───────────────────────────
async function initAndStartServer() {
  const distPath = path.resolve(__dirname, 'dist');

  const production = process.argv.includes('--production') || process.env.NODE_ENV === 'production' || process.env.DASHBOARD_SERVE_DIST === '1';
  if (production && !fs.existsSync(path.join(distPath, 'index.html'))) throw new Error('Production dashboard build is missing. Run npm run build before starting in production.');
  if (production) {
    console.log(`📦 Serving production build from: ${distPath}`);
    app.use(express.static(distPath));
    app.use((req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/artifacts')) return next();
      // Use `root` so dot-directories in the install path (e.g. ~/.gemini) don't trigger send's dotfiles=ignore 404.
      res.sendFile('index.html', { root: distPath });
    });
  } else {
    try {
      // Align process.cwd() with realpath of PROJECT_ROOT so Vite's esbuild
      // optimizeDeps (esbuildOutputFromId) never mismatches symlink/junction paths on Windows.
      try {
        const realCwd = fs.realpathSync(process.cwd());
        const realRoot = fs.realpathSync(PROJECT_ROOT);
        if (realCwd === realRoot && process.cwd() !== realRoot) {
          process.chdir(realRoot);
        }
      } catch (_) {}
      console.log(`⚡ Initializing Vite dev middleware from: ${__dirname}`);
      const { createServer: createViteServer } = require('vite');
      const vite = await createViteServer({
        configFile: path.resolve(__dirname, 'vite.config.js'),
        server: { middlewareMode: true, proxy: {} },
        appType: 'spa',
        root: __dirname
      });
      app.use(vite.middlewares);
      app.use(async (req, res, next) => {
        if (req.originalUrl.startsWith('/api') || req.originalUrl.startsWith('/artifacts')) return next();
        try {
          const indexPath = path.resolve(__dirname, 'index.html');
          let template = fs.readFileSync(indexPath, 'utf-8');
          template = await vite.transformIndexHtml(req.originalUrl, template);
          res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
        } catch (e) {
          vite.ssrFixStacktrace(e);
          next(e);
        }
      });
    } catch (viteErr) {
      console.warn('Vite middleware initialization warning:', viteErr.message);
    }
  }

  const server = app.listen(PORT, '127.0.0.1', () => {
    console.log(`⚡ HPE OCA Dashboard Server Bridge running on http://127.0.0.1:${PORT}`);
    console.log(`📁 Static artifacts served from: ${OUTPUTS_DIR}`);
    void evaluationRouter.resumeInterruptedPresales().catch(error => console.warn('Presales startup recovery:', error.message));
  });
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;

  // Graceful shutdown — prevent zombie processes on SIGTERM
  const shutdown = () => {
    const activeTask = getActiveTask();
    activeTask?.abortController?.abort(Object.assign(new Error('Dashboard shutting down'), { code: 'PRESALES_SERVER_RESTART' }));
    if (activeTask?.process) {
      try { activeTask.process.kill('SIGTERM'); } catch (_) {}
    }
    server.close(() => {
      console.log('⚡ Dashboard server shut down cleanly.');
      process.exit(0);
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', () => process.emit('SIGTERM'));
}

initAndStartServer();

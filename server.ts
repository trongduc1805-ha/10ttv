import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

/** @type {Map<string, { buffer: Buffer; contentType: string; createdAt: number }>} */
const ttsCache = new Map();
const MAX_TTS_CACHE = 500;

/**
 * @param {string} text
 * @returns {Promise<{ buffer: Buffer; contentType: string }>}
 */
async function fetchPublicVietnameseTts(text) {
  const encoded = encodeURIComponent(text);
  const endpoints = [
    `https://translate.google.com/translate_tts?ie=UTF-8&tl=vi&client=tw-ob&q=${encoded}`,
    `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=vi&q=${encoded}`,
    `https://translate.google.com.vn/translate_tts?ie=UTF-8&tl=vi&client=tw-ob&q=${encoded}`,
  ];

  let lastError = null;

  for (const url of endpoints) {
    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
          Referer: 'https://translate.google.com/',
          Accept: 'audio/mpeg,audio/*;q=0.9,*/*;q=0.8',
        },
        signal: AbortSignal.timeout(8000),
      });

      if (!response.ok) {
        lastError = new Error(`TTS upstream responded with ${response.status}`);
        continue;
      }

      const arrayBuffer = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      if (buffer.length < 100) {
        lastError = new Error('TTS upstream returned empty audio payload');
        continue;
      }

      const contentType = response.headers.get('content-type') || 'audio/mpeg';
      return { buffer, contentType };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }

  throw lastError || new Error('Unable to synthesize Vietnamese TTS');
}

/**
 * Supports HTTP Range requests (required by iOS Safari audio tags when playing directly).
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {Buffer} buffer
 * @param {string} contentType
 */
function sendAudioBuffer(req, res, buffer, contentType) {
  const total = buffer.length;
  res.setHeader('Content-Type', contentType);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=86400');

  const range = req.headers.range;
  if (typeof range === 'string' && range.startsWith('bytes=')) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : total - 1;

    if (!Number.isNaN(start) && !Number.isNaN(end) && start >= 0 && end < total && start <= end) {
      const chunk = buffer.subarray(start, end + 1);
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Content-Length', String(chunk.length));
      res.end(chunk);
      return;
    }
  }

  res.setHeader('Content-Length', String(total));
  res.status(200).end(buffer);
}

/**
 * @param {import('express').Request} req
 * @returns {string}
 */
function resolveOrigin(req) {
  if (process.env.APP_URL) {
    return process.env.APP_URL.replace(/\/+$/, '');
  }
  const protoHeader = req.headers['x-forwarded-proto'];
  const proto =
    typeof protoHeader === 'string' && protoHeader.length > 0
      ? protoHeader.split(',')[0].trim()
      : req.protocol || 'https';
  const hostHeader = req.headers['x-forwarded-host'];
  const host =
    typeof hostHeader === 'string' && hostHeader.length > 0
      ? hostHeader.split(',')[0].trim()
      : req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

/**
 * Inject absolute OpenGraph/Twitter URLs so social scrapers (Zalo, iMessage, Facebook, X) render the preview image.
 * @param {string} html
 * @param {import('express').Request} req
 * @returns {string}
 */
function injectOgMetadata(html, req) {
  const origin = resolveOrigin(req);
  return html
    .replace(/content="\/og-preview\.jpg"/g, `content="${origin}/og-preview.jpg"`)
    .replace(/content="__OG_URL__"/g, `content="${origin}/"`)
    .replace(/href="__CANONICAL_URL__"/g, `href="${origin}/"`);
}

async function startServer() {
  const app = express();

  app.get('/api/tts', async (req, res) => {
    const rawText = typeof req.query.q === 'string' ? req.query.q : '';
    const text = rawText.replace(/\s+/g, ' ').trim();

    if (!text) {
      res.status(400).json({ error: 'Missing query parameter q' });
      return;
    }

    if (text.length > 350) {
      res.status(400).json({ error: 'Text chunk exceeds 350 character limit' });
      return;
    }

    const cached = ttsCache.get(text);
    if (cached) {
      sendAudioBuffer(req, res, cached.buffer, cached.contentType);
      return;
    }

    try {
      const { buffer, contentType } = await fetchPublicVietnameseTts(text);

      if (ttsCache.size >= MAX_TTS_CACHE) {
        const oldestKey = ttsCache.keys().next().value;
        if (oldestKey) ttsCache.delete(oldestKey);
      }
      ttsCache.set(text, { buffer, contentType, createdAt: Date.now() });

      sendAudioBuffer(req, res, buffer, contentType);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'TTS proxy error',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.get(['/', '/index.html'], async (req, res, next) => {
      try {
        const rawHtml = fs.readFileSync(path.resolve(__dirname, 'index.html'), 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(injectOgMetadata(transformed, req));
      } catch (err) {
        if (err instanceof Error) vite.ssrFixStacktrace(err);
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (req, res) => {
      const html = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8');
      res.status(200).set({ 'Content-Type': 'text/html' }).end(injectOgMetadata(html, req));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();

import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const ttsCache = new Map<string, { buffer: Buffer; contentType: string; createdAt: number }>();
const MAX_TTS_CACHE = 500;

interface RemoteRoom {
  hosts: Set<WebSocket>;
  remotes: Set<WebSocket>;
  latestState: unknown | null;
  updatedAt: number;
}

const remoteRooms = new Map<string, RemoteRoom>();
const ALLOWED_REMOTE_ACTIONS = new Set([
  'select_option',
  'rate_srs',
  'flip_card',
  'next_question',
  'prev_question',
  'jump_question',
  'speak_question',
  'speak_answer',
  'speak_explanation',
  'speak_option',
  'stop_speak',
  'submit_exam',
  'request_sync',
]);

function normalizeRoomCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.length < 4 || cleaned.length > 8) return null;
  return cleaned;
}

function getOrCreateRoom(roomId: string): RemoteRoom {
  let room = remoteRooms.get(roomId);
  if (!room) {
    room = {
      hosts: new Set(),
      remotes: new Set(),
      latestState: null,
      updatedAt: Date.now(),
    };
    remoteRooms.set(roomId, room);
  }
  return room;
}

function safeSend(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // Ignore transient socket write failures
    }
  }
}

function broadcastPresence(roomId: string, room: RemoteRoom) {
  const payload = {
    type: 'room:presence',
    roomId,
    hostCount: room.hosts.size,
    remoteCount: room.remotes.size,
  };
  for (const ws of room.hosts) safeSend(ws, payload);
  for (const ws of room.remotes) safeSend(ws, payload);
}

async function fetchPublicVietnameseTts(
  text: string
): Promise<{ buffer: Buffer; contentType: string }> {
  const encoded = encodeURIComponent(text);
  const endpoints = [
    `https://translate.google.com/translate_tts?ie=UTF-8&tl=vi&client=tw-ob&q=${encoded}`,
    `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=vi&q=${encoded}`,
    `https://translate.google.com.vn/translate_tts?ie=UTF-8&tl=vi&client=tw-ob&q=${encoded}`,
  ];

  let lastError: Error | null = null;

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

function sendAudioBuffer(
  req: express.Request,
  res: express.Response,
  buffer: Buffer,
  contentType: string
) {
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

function resolveOrigin(req: express.Request): string {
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

function injectOgMetadata(html: string, req: express.Request): string {
  const origin = resolveOrigin(req);
  return html
    .replace(/content="\/og-preview\.jpg"/g, `content="${origin}/og-preview.jpg"`)
    .replace(/content="__OG_URL__"/g, `content="${origin}/"`)
    .replace(/href="__CANONICAL_URL__"/g, `href="${origin}/"`);
}

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  // Clean up stale empty remote rooms periodically
  const cleanupTimer = setInterval(() => {
    const cutoff = Date.now() - 2 * 60 * 60 * 1000;
    for (const [roomId, room] of remoteRooms.entries()) {
      if (room.hosts.size === 0 && room.remotes.size === 0 && room.updatedAt < cutoff) {
        remoteRooms.delete(roomId);
      }
    }
  }, 5 * 60 * 1000);
  cleanupTimer.unref();

  // Keep WebSocket connections alive on mobile Safari / Android Chrome
  const aliveMap = new WeakMap<WebSocket, boolean>();
  const pingTimer = setInterval(() => {
    for (const client of wss.clients) {
      if (aliveMap.get(client) === false) {
        client.terminate();
        continue;
      }
      aliveMap.set(client, false);
      try {
        client.ping();
      } catch {
        // Ignore
      }
    }
  }, 25000);
  pingTimer.unref();

  wss.on('connection', (ws) => {
    aliveMap.set(ws, true);
    ws.on('pong', () => aliveMap.set(ws, true));

    let joinedRoomId: string | null = null;
    let joinedRole: 'host' | 'remote' | null = null;

    ws.on('message', (rawData) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawData.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = msg.type;
      if (type === 'ping') {
        safeSend(ws, { type: 'pong' });
        return;
      }

      if (type === 'join') {
        const roomId = normalizeRoomCode(msg.roomId);
        const role = msg.role === 'host' || msg.role === 'remote' ? msg.role : null;
        if (!roomId || !role) {
          safeSend(ws, { type: 'error', message: 'Mã phòng không hợp lệ' });
          return;
        }

        // Remove from previous room if re-joining
        if (joinedRoomId && joinedRole) {
          const prevRoom = remoteRooms.get(joinedRoomId);
          if (prevRoom) {
            prevRoom.hosts.delete(ws);
            prevRoom.remotes.delete(ws);
            broadcastPresence(joinedRoomId, prevRoom);
          }
        }

        joinedRoomId = roomId;
        joinedRole = role;
        const room = getOrCreateRoom(roomId);
        room.updatedAt = Date.now();
        if (role === 'host') {
          room.hosts.add(ws);
        } else {
          room.remotes.add(ws);
        }

        broadcastPresence(roomId, room);
        if (role === 'remote' && room.latestState) {
          safeSend(ws, { type: 'state:sync', state: room.latestState });
        }
        return;
      }

      if (!joinedRoomId || !joinedRole) return;
      const room = remoteRooms.get(joinedRoomId);
      if (!room) return;
      room.updatedAt = Date.now();

      if (type === 'host:state' && joinedRole === 'host') {
        room.latestState = msg.state ?? null;
        for (const remoteWs of room.remotes) {
          safeSend(remoteWs, { type: 'state:sync', state: room.latestState });
        }
        return;
      }

      if (type === 'remote:command' && joinedRole === 'remote') {
        const cmd = msg.command as Record<string, unknown> | undefined;
        if (!cmd || typeof cmd.action !== 'string' || !ALLOWED_REMOTE_ACTIONS.has(cmd.action)) {
          return;
        }
        if (cmd.action === 'request_sync' && room.latestState) {
          safeSend(ws, { type: 'state:sync', state: room.latestState });
          return;
        }
        for (const hostWs of room.hosts) {
          safeSend(hostWs, { type: 'remote:command', command: cmd });
        }
      }
    });

    ws.on('close', () => {
      if (joinedRoomId) {
        const room = remoteRooms.get(joinedRoomId);
        if (room) {
          room.hosts.delete(ws);
          room.remotes.delete(ws);
          room.updatedAt = Date.now();
          broadcastPresence(joinedRoomId, room);
        }
      }
    });
  });

  server.on('upgrade', (request, socket, head) => {
    try {
      const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      if (reqUrl.pathname === '/ws/remote') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      }
    } catch {
      socket.destroy();
    }
  });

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

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();

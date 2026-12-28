#!/usr/bin/env node
/**
 * nas-server/server.mjs
 * Synology DS923+ 24/7 輕量自有雲 API 服務（零外部 npm 依賴，常駐記憶體 < 35MB）
 *
 * 功能：
 * 1. GET  /api/health                → 服務存活與最近同步時間
 * 2. GET  /api/calendar              → 回傳最新自動同步之 Google 行事曆 JSON（支援 ETag 304 省流量）
 *      ?mode=readonly                → 自動剔除私人行程，保護個資
 * 3. GET  /api/state                 → 跨裝置共享狀態（hiddenIds、旅費分攤、行李勾選、自訂折價券、pinVersion）
 * 4. POST /api/state                 → 經 PIN SHA-256 驗證後，安全合併寫入 SynologyDrive\Travel\_engine-data\
 * 5. 同時相容舊版探測路徑 (/test/ping.json, /status/latest.json)
 */

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = path.join(__dirname, 'config.json');

async function loadConfig() {
  try {
    const raw = await fs.readFile(CONFIG_PATH, 'utf8');
    return JSON.parse(raw);
  } catch {
    return {
      port: Number(process.env.PORT || 8765),
      dataDir: process.env.DATA_DIR || path.resolve(__dirname, '../../Travel/_engine-data'),
      allowedOrigins: ['http://localhost:8080', 'https://waynewcchen-cell.github.io'],
      pinSha256: crypto.createHash('sha256').update('0000').digest('hex')
    };
  }
}

const config = await loadConfig();
const PORT = Number(config.port || 8765);
const DATA_DIR = config.dataDir;

await fs.mkdir(DATA_DIR, { recursive: true });

function sha256(str) {
  return crypto.createHash('sha256').update(String(str || '')).digest('hex');
}

function makeEtag(buf) {
  return `"${crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16)}"`;
}

function setCors(req, res) {
  const origin = req.headers.origin || '';
  const allowed = Array.isArray(config.allowedOrigins) ? config.allowedOrigins : ['*'];
  if (allowed.includes('*') || allowed.includes(origin) || origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')) {
    res.setHeader('Access-Control-Allow-Origin', origin || '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, If-None-Match, X-Family-Pin-Hash');
  res.setHeader('Access-Control-Expose-Headers', 'ETag');
}

function sendJson(req, res, status, obj, { useEtag = false } = {}) {
  setCors(req, res);
  const body = Buffer.from(JSON.stringify(obj));
  if (useEtag) {
    const etag = makeEtag(body);
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'no-cache');
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304);
      res.end();
      return;
    }
  }
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': body.length });
  res.end(body);
}

async function readJsonSafe(filePath, fallback) {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

async function readBody(req, maxBytes = 1024 * 512) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw new Error('PAYLOAD_TOO_LARGE');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    setCors(req, res);
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const p = url.pathname;

  try {
    // 1. 健康檢查與舊版探測相容
    if (p === '/api/health' || p === '/test/ping.json' || p === '/status/latest.json') {
      const meta = await readJsonSafe(path.join(DATA_DIR, 'sync-meta.json'), { lastSyncAt: null, eventCount: 0 });
      return sendJson(req, res, 200, {
        ok: true,
        service: 'life-travel-engine-nas',
        now: new Date().toISOString(),
        ...meta
      });
    }

    // 2. 自動同步之 Google 行事曆（支援 ETag 304 省流量 + 唯讀隱私過濾）
    if (p === '/api/calendar' && req.method === 'GET') {
      const isReadonly = url.searchParams.get('mode') === 'readonly';
      const fileName = isReadonly ? 'events-readonly.json' : 'daily-30d.json';
      const data = await readJsonSafe(path.join(DATA_DIR, fileName), { generatedAt: null, events: [] });
      return sendJson(req, res, 200, data, { useEtag: true });
    }

    // 3. 跨裝置共享狀態讀取（支援 ETag 304）
    if (p === '/api/state' && req.method === 'GET') {
      const state = await readJsonSafe(path.join(DATA_DIR, 'shared-state.json'), {
        updatedAt: null,
        hiddenIds: [],
        expenses: [],
        packing: {},
        customCoupons: [],
        pinVersion: 1
      });
      return sendJson(req, res, 200, state, { useEtag: true });
    }

    // 4. 跨裝置共享狀態寫入（需通過 PIN SHA-256 驗證）
    if (p === '/api/state' && req.method === 'POST') {
      const clientHash = String(req.headers['x-family-pin-hash'] || '').toLowerCase();
      const expectedHash = String(config.pinSha256 || sha256('0000')).toLowerCase();
      if (!clientHash || clientHash !== expectedHash) {
        return sendJson(req, res, 403, { ok: false, error: 'PIN_INVALID' });
      }
      const body = await readBody(req);
      const statePath = path.join(DATA_DIR, 'shared-state.json');
      const current = await readJsonSafe(statePath, { updatedAt: null, pinVersion: 1 });
      const next = {
        ...current,
        ...(body.patch || {}),
        updatedAt: new Date().toISOString()
      };
      await fs.writeFile(statePath, JSON.stringify(next, null, 2), 'utf8');
      return sendJson(req, res, 200, { ok: true, updatedAt: next.updatedAt });
    }

    return sendJson(req, res, 404, { ok: false, error: 'NOT_FOUND' });
  } catch (err) {
    return sendJson(req, res, 500, { ok: false, error: String(err?.message || err) });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[life-travel-engine-nas] listening on http://0.0.0.0:${PORT} (dataDir=${DATA_DIR})`);
});

// Pentagon Pizza Index — server.
// Polls the data provider on a fixed cadence, computes the index, stores
// history, and pushes live updates to the dashboard over Server-Sent Events.

import express from 'express';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdirSync } from 'node:fs';

import { VENUES } from './src/venues.js';
import { createProvider } from './src/provider.js';
import { computeIndex } from './src/engine.js';
import { HistoryStore } from './src/store.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
mkdirSync(join(__dirname, 'data'), { recursive: true });

const PORT = process.env.PORT || 3000;
const TICK_MS = Number(process.env.TICK_MS || 5000); // refresh cadence

const app = express();
app.use(express.json());
app.use(express.static(join(__dirname, 'public')));

const provider = createProvider(VENUES);
const history = new HistoryStore();

let latest = null;
const sseClients = new Set();

async function tick() {
  const date = new Date();
  const readings = await provider.read(date);
  const snapshot = computeIndex(readings, VENUES, date);
  snapshot.event = provider.event || null;
  snapshot.mode = process.env.LIVE_DATA === '1' ? 'live' : 'simulation';
  latest = snapshot;
  history.add(snapshot);
  broadcast(snapshot);
}

function broadcast(snapshot) {
  const payload = `data: ${JSON.stringify(snapshot)}\n\n`;
  for (const res of sseClients) {
    res.write(payload);
  }
}

// ----- API ------------------------------------------------------------------
app.get('/api/status', (req, res) => {
  res.json(latest || { index: 0, level: 'LOW', venues: [], mode: 'starting' });
});

app.get('/api/venues', (req, res) => {
  res.json(VENUES);
});

app.get('/api/history', (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 720, 720);
  res.json(history.recent(limit));
});

// Live stream of snapshots.
app.get('/api/stream', (req, res) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  res.flushHeaders?.();
  sseClients.add(res);
  if (latest) res.write(`data: ${JSON.stringify(latest)}\n\n`);
  req.on('close', () => sseClients.delete(res));
});

// Manually inject / clear a "geopolitical event" to watch the index react.
// (Simulation mode only — the live scrape can't be willed into a crisis.)
app.post('/api/simulate', (req, res) => {
  const engine = provider.events || provider.fallback?.events;
  if (!engine) return res.status(400).json({ error: 'no simulation engine available' });
  const { action = 'spike', label, intensity } = req.body || {};
  if (action === 'relax') {
    engine.relax();
    return res.json({ ok: true, action, tension: engine.tension });
  }
  const evt = engine.trigger(
    label || 'Manually triggered Pentagon late-night surge',
    typeof intensity === 'number' ? intensity : 0.9
  );
  res.json({ ok: true, action, event: evt, tension: engine.tension });
});

app.listen(PORT, () => {
  console.log(`🍕 Pentagon Pizza Index running on http://localhost:${PORT}`);
  console.log(`   mode: ${process.env.LIVE_DATA === '1' ? 'LIVE (Google scrape, best-effort)' : 'SIMULATION'}`);
  tick();
  setInterval(tick, TICK_MS);
});

# 🍕 Pentagon Pizza Index

A fully-functional replica of the **Pentagon Pizza Index** — the OSINT folk-theory
that spikes in late-night pizza activity near the Pentagon foreshadow major
geopolitical events ("when the generals work late, the pizzas pile up").

This project turns that idea into a live web dashboard: it watches the busyness of
real pizzerias near the Pentagon, compares each one to its *normal* level for the
current hour and day, and rolls the anomalies up into a single **Pizza Index**
(0–100) with a DEFCON-style alert level.

![status: working](https://img.shields.io/badge/status-working-brightgreen)

---

## What it does

- **Monitors real venues** near the Pentagon (We The Pizza, Domino's Pentagon City,
  Extreme Pizza, &pizza Pentagon Row, etc.) with real coordinates.
- **Models "normal"** — every venue has a typical 7×24 busyness profile, so a place
  being slammed at noon counts for nothing, but being slammed at 2am is the signal.
- **Computes the index** — per-venue anomaly (amplified during off-hours) is weighted
  by how close/relevant the venue is, then aggregated into the overall index.
- **Alert levels** — `LOW → GUARDED → ELEVATED → HIGH → CRITICAL`.
- **Real-time dashboard** — animated gauge, alert banner, live time-series chart,
  per-venue busyness cards, and a dark map. Updates push over Server-Sent Events.
- **Event engine** — a latent "tension" variable drives realistic surges; you can
  inject one with the **⚡ Simulate surge** button to watch the index react.

## Quick start

```bash
npm install
npm start
# open http://localhost:3000
```

Refresh cadence is configurable: `TICK_MS=2000 npm start` (default 5000ms).

## Data sources

| Mode | How to enable | Notes |
|------|---------------|-------|
| **Simulation** (default) | nothing — it just works | Realistic readings + event engine. Every reading is honestly labeled `simulated`. |
| **Live** | `LIVE_DATA=1 npm start` | Best-effort scrape of Google Maps' Popular Times "live" signal — the same data the real index relies on. Unofficial and may break; **any failure falls back to simulation per-venue** and is labeled accordingly. |

The dashboard always shows which mode it's in and labels each venue's source, so
simulated data is never presented as real.

## API

| Endpoint | Description |
|----------|-------------|
| `GET /api/status` | Latest index snapshot (index, level, per-venue detail). |
| `GET /api/venues` | The monitored venue list. |
| `GET /api/history?limit=N` | Recent index time-series (persisted to `data/history.json`). |
| `GET /api/stream` | Server-Sent Events stream of live snapshots. |
| `POST /api/simulate` | `{"action":"spike","intensity":0.9}` to inject an event, or `{"action":"relax"}` to reset (simulation mode). |

## How the index is computed

1. **Reading** — each venue reports current busyness (0–100).
2. **Anomaly** — `max(0, current − typical)` for that hour, amplified ×1.7 overnight
   and ×1.35 in the evening (the off-hours premise of the index).
3. **Aggregate** — venue anomalies are averaged, weighted by each venue's relevance.
4. **Level** — the resulting 0–100 index maps to an alert level.

## Project layout

```
server.js            Express server: polling loop, API, SSE
src/venues.js        Pentagon-area venues + distances
src/baseline.js      Typical (normal) busyness model per venue
src/provider.js      Simulation + best-effort live Google providers + event engine
src/engine.js        Anomaly + index + alert-level computation
src/store.js         Rolling history, persisted to disk
public/              Dashboard (HTML/CSS/JS, Chart.js + Leaflet)
```

## Disclaimer

Inspired by the "Pentagon Pizza Index" internet folklore. This is a demonstration
project and **not affiliated with the U.S. Department of Defense**. In simulation
mode the data is synthetic; treat it as entertainment, not intelligence.

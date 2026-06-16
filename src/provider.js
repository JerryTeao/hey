// Data providers: turn the venue list into live "current busyness" readings.
//
//  • SimulationProvider — always available, no keys. Produces realistic readings
//    around each venue's baseline and runs a global "tension" event engine so
//    the index genuinely moves (and can be nudged via the /api/simulate route).
//
//  • LiveProvider — best-effort scrape of Google Maps' Popular Times "live"
//    signal (the same data the real Pentagon Pizza Index relies on). Enabled
//    with LIVE_DATA=1. On ANY failure it falls back to the simulation for that
//    venue and honestly labels the reading source as "simulated", so the app is
//    always fully functional and never misrepresents made-up data as real.

import { buildProfile, typicalAt } from './baseline.js';

// ----- Global event engine (the geopolitics) --------------------------------
// `tension` is a 0..1 latent variable: a mean-reverting random walk with rare
// spikes. High tension lifts late-night/off-hours busyness across all venues —
// the core premise of the index.
class EventEngine {
  constructor() {
    this.tension = 0.05;
    this.activeEvent = null; // { label, until }
  }

  step() {
    // Mean revert toward a calm baseline.
    this.tension += (0.05 - this.tension) * 0.08;
    // Small random jitter.
    this.tension += (Math.random() - 0.5) * 0.03;
    // Rare spontaneous flare-up (~ once every few hundred steps).
    if (!this.activeEvent && Math.random() < 0.004) {
      this.trigger('Unscheduled late-night activity detected', 0.55 + Math.random() * 0.4);
    }
    if (this.activeEvent && Date.now() > this.activeEvent.until) {
      this.activeEvent = null;
    }
    this.tension = Math.max(0, Math.min(1, this.tension));
    return this.tension;
  }

  // Inject an event (used by the manual /api/simulate endpoint and flares).
  trigger(label, intensity = 0.85, durationMs = 1000 * 60 * 25) {
    this.tension = Math.max(this.tension, Math.min(1, intensity));
    this.activeEvent = { label, until: Date.now() + durationMs };
    return this.activeEvent;
  }

  relax() {
    this.tension = 0.05;
    this.activeEvent = null;
  }
}

// ----- Simulation provider --------------------------------------------------
export class SimulationProvider {
  constructor(venues) {
    this.venues = venues;
    this.profiles = new Map(venues.map((v) => [v.id, buildProfile(v)]));
    this.events = new EventEngine();
  }

  read(date = new Date()) {
    const tension = this.events.step();
    const hour = date.getHours();
    // Off-hours weighting: tension matters most when the place "should" be quiet.
    const offHours = hour >= 21 || hour <= 5;
    return this.venues.map((v) => {
      const profile = this.profiles.get(v.id);
      const typical = typicalAt(profile, date);
      // Per-venue noise.
      const noise = (Math.random() - 0.5) * 14;
      // Tension boost: stronger off-hours and scaled by the venue's weight.
      const boostCap = offHours ? 52 : 25;
      const boost = tension * boostCap * (0.7 + v.weight * 0.3);
      const current = Math.max(0, Math.min(100, Math.round(typical + noise + boost)));
      return { venueId: v.id, busyness: current, typical, source: 'simulated' };
    });
  }

  get event() {
    return this.events.activeEvent;
  }
}

// ----- Live provider (best-effort Google Popular Times scrape) --------------
export class LiveProvider {
  constructor(venues) {
    this.venues = venues;
    this.fallback = new SimulationProvider(venues);
  }

  async readVenue(venue, date) {
    // Google exposes a "live"/"current popularity" value through an undocumented
    // Maps endpoint. We query by name + coordinates and parse the protobuf-ish
    // response. This is unofficial and may break; callers must tolerate nulls.
    const q = encodeURIComponent(`${venue.name} ${venue.address}`);
    const url =
      `https://www.google.com/maps/preview/place?authuser=0&hl=en&gl=us&pb=` +
      `!1m4!1s${q}!3m1!1d${venue.lng}!2d${venue.lat}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (PentagonPizzaIndex/1.0)' },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const live = parseLivePopularity(text);
    if (live == null) throw new Error('no live popularity in response');
    return { busyness: live, source: 'live' };
  }

  async read(date = new Date()) {
    const sim = this.fallback.read(date);
    const results = await Promise.all(
      this.venues.map(async (v, i) => {
        try {
          const live = await this.readVenue(v, date);
          return { venueId: v.id, busyness: live.busyness, typical: sim[i].typical, source: 'live' };
        } catch {
          return sim[i]; // graceful, honestly-labeled fallback
        }
      })
    );
    return results;
  }

  get event() {
    return this.fallback.event;
  }
}

// Pull the "currently N% busy" live value (0–100) out of a Maps place blob.
function parseLivePopularity(text) {
  // Maps embeds live popularity near a marker string; this is intentionally
  // defensive and returns null whenever the shape isn't what we expect.
  const m = text.match(/Live[^0-9]{0,40}(\d{1,3})\s*%/i);
  if (!m) return null;
  const v = parseInt(m[1], 10);
  return Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : null;
}

export function createProvider(venues) {
  if (process.env.LIVE_DATA === '1') return new LiveProvider(venues);
  return new SimulationProvider(venues);
}

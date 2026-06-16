// The index itself: convert raw busyness readings into an anomaly score per
// venue and an aggregate Pentagon Pizza Index + alert level.
//
// Anomaly = how far above its own normal a venue is RIGHT NOW, amplified during
// off-hours because that is when unusual activity is meaningful. A venue at 90%
// busy at dinner is mundane; at 90% at 2am it is the whole story.

import { distanceKm, PENTAGON } from './venues.js';

const LEVELS = [
  { name: 'LOW', min: 0, blurb: 'Normal pizza activity. Nothing to see here.' },
  { name: 'GUARDED', min: 25, blurb: 'Slightly elevated orders. Probably just a late meeting.' },
  { name: 'ELEVATED', min: 45, blurb: 'Noticeably busy for the hour. Worth a glance.' },
  { name: 'HIGH', min: 65, blurb: 'Unusual sustained demand near the Pentagon.' },
  { name: 'CRITICAL', min: 82, blurb: 'Anomalous late-night surge. Something is keeping people at their desks.' },
];

export function levelFor(score) {
  let chosen = LEVELS[0];
  for (const l of LEVELS) if (score >= l.min) chosen = l;
  return chosen;
}

export const ALERT_LEVELS = LEVELS.map((l) => l.name);

// Per-venue anomaly in 0..100.
function venueAnomaly(reading, hour) {
  const excess = reading.busyness - reading.typical; // can be negative
  // Off-hours amplification curve: 1.0 midday -> ~2.2 overnight.
  const offHours = hour >= 21 || hour <= 5;
  const evening = hour >= 19 && hour < 21;
  const amp = offHours ? 1.7 : evening ? 1.35 : 1.0;
  const raw = Math.max(0, excess) * amp;
  return Math.max(0, Math.min(100, raw));
}

export function computeIndex(readings, venues, date = new Date()) {
  const hour = date.getHours();
  const byId = new Map(venues.map((v) => [v.id, v]));

  const venueStates = readings.map((r) => {
    const v = byId.get(r.venueId);
    const anomaly = venueAnomaly(r, hour);
    return {
      id: r.venueId,
      name: v.name,
      address: v.address,
      lat: v.lat,
      lng: v.lng,
      weight: v.weight,
      distanceKm: +distanceKm(PENTAGON, v).toFixed(2),
      busyness: r.busyness,
      typical: r.typical,
      anomaly: +anomaly.toFixed(1),
      source: r.source,
    };
  });

  // Weighted aggregate anomaly = the index (0..100).
  let wsum = 0;
  let asum = 0;
  for (const s of venueStates) {
    wsum += s.weight;
    asum += s.anomaly * s.weight;
  }
  const index = wsum ? +(asum / wsum).toFixed(1) : 0;
  const level = levelFor(index);

  // Rank the loudest signals first.
  venueStates.sort((a, b) => b.anomaly - a.anomaly);

  return {
    timestamp: date.toISOString(),
    index,
    level: level.name,
    blurb: level.blurb,
    hour,
    venues: venueStates,
    sources: summarizeSources(venueStates),
  };
}

function summarizeSources(venueStates) {
  const counts = {};
  for (const s of venueStates) counts[s.source] = (counts[s.source] || 0) + 1;
  return counts;
}

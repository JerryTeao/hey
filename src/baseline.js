// Typical ("normal") busyness model for each venue.
//
// Google's Popular Times rates busyness 0–100 for every hour of the week.
// We reconstruct a comparable baseline so the index can measure how far the
// *current* reading deviates from what's normal for this hour and day — which
// is the entire premise of the Pentagon Pizza Index: a pizzeria being busy at
// noon is nothing; being slammed at 11pm on a Tuesday is the signal.

// Deterministic pseudo-random in [0,1) seeded by a string, so each venue gets
// a stable personality across restarts.
function seeded(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Bell curve helper centred on `mu` (hour) with width `sigma`.
function bell(hour, mu, sigma, peak) {
  return peak * Math.exp(-((hour - mu) ** 2) / (2 * sigma * sigma));
}

// Build a 7x24 matrix of typical busyness (0–100) for one venue.
export function buildProfile(venue) {
  const rnd = seeded(venue.id);
  const lunchPeak = 55 + rnd() * 25; // 55–80
  const dinnerPeak = 65 + rnd() * 30; // 65–95
  const lunchHour = 12 + (rnd() - 0.5); // ~noon
  const dinnerHour = 18.5 + rnd(); // ~6:30–7:30pm
  const lateBase = 4 + rnd() * 6; // small overnight floor

  const week = [];
  for (let day = 0; day < 7; day++) {
    const isWeekend = day === 0 || day === 6;
    const dayFactor = isWeekend ? 0.85 + rnd() * 0.2 : 1;
    const hours = [];
    for (let hour = 0; hour < 24; hour++) {
      let v = lateBase;
      v += bell(hour, lunchHour, 1.4, lunchPeak);
      v += bell(hour, dinnerHour, 1.9, dinnerPeak);
      // Weekends shift later and flatten the lunch peak.
      if (isWeekend) {
        v += bell(hour, 21, 2.2, dinnerPeak * 0.4);
        v -= bell(hour, lunchHour, 1.4, lunchPeak * 0.4);
      }
      // Closed/near-zero in the dead of night.
      if (hour >= 1 && hour <= 9) v *= 0.15;
      v *= dayFactor;
      hours.push(Math.max(0, Math.min(100, Math.round(v))));
    }
    week.push(hours);
  }
  return week;
}

// Typical busyness for a venue at a given Date.
export function typicalAt(profile, date) {
  return profile[date.getDay()][date.getHours()];
}

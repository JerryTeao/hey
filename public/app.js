// Dashboard client: subscribes to the live SSE stream, renders the gauge,
// alert banner, venue cards, time-series chart, and venue map.

const elIndex = document.getElementById('index-value');
const elArc = document.getElementById('gauge-arc');
const elLevel = document.getElementById('alert-level');
const elBlurb = document.getElementById('alert-blurb');
const elBanner = document.getElementById('alert-banner');
const elVenues = document.getElementById('venues');
const elConnDot = document.getElementById('conn-dot');
const elConnText = document.getElementById('conn-text');
const elModeBadge = document.getElementById('mode-badge');
const elFootMode = document.getElementById('foot-mode');
const elEventRow = document.getElementById('event-row');
const elEventLabel = document.getElementById('event-label');

const ARC_LEN = 251; // length of the gauge semicircle path
const LEVEL_COLORS = {
  LOW: '#4ade80', GUARDED: '#a3e635', ELEVATED: '#facc15',
  HIGH: '#fb923c', CRITICAL: '#ef4444',
};

function busynessColor(v) {
  if (v >= 80) return '#ef4444';
  if (v >= 60) return '#fb923c';
  if (v >= 40) return '#facc15';
  return '#4ade80';
}

// ----- Map ------------------------------------------------------------------
const PENTAGON = [38.87132, -77.05612];
const map = L.map('map', { zoomControl: true, attributionControl: false }).setView(PENTAGON, 13);
L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
  maxZoom: 19,
}).addTo(map);
L.marker(PENTAGON).addTo(map).bindPopup('<b>The Pentagon</b>');
const venueMarkers = new Map();

// ----- Chart ----------------------------------------------------------------
const ctx = document.getElementById('chart').getContext('2d');
const chart = new Chart(ctx, {
  type: 'line',
  data: {
    labels: [],
    datasets: [{
      label: 'Pizza Index',
      data: [],
      borderColor: '#60a5fa',
      backgroundColor: 'rgba(96,165,250,0.15)',
      fill: true,
      tension: 0.35,
      pointRadius: 0,
      borderWidth: 2,
    }],
  },
  options: {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    scales: {
      y: { min: 0, max: 100, grid: { color: '#1f2738' }, ticks: { color: '#8a93a8' } },
      x: { grid: { display: false }, ticks: { color: '#8a93a8', maxTicksLimit: 8 } },
    },
    plugins: { legend: { display: false } },
  },
});

async function loadHistory() {
  try {
    const res = await fetch('/api/history?limit=240');
    const points = await res.json();
    chart.data.labels = points.map((p) => fmtTime(p.t));
    chart.data.datasets[0].data = points.map((p) => p.index);
    chart.update();
  } catch { /* ignore */ }
}

function fmtTime(iso) {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// ----- Render a snapshot ----------------------------------------------------
function render(s) {
  // Gauge + index
  elIndex.textContent = Math.round(s.index);
  const offset = ARC_LEN * (1 - Math.min(100, s.index) / 100);
  elArc.style.strokeDashoffset = offset;
  elArc.style.stroke = LEVEL_COLORS[s.level] || '#4ade80';

  // Alert banner
  elLevel.textContent = s.level;
  elBlurb.textContent = s.blurb || '';
  elBanner.className = `alert level-${s.level}`;

  // Mode + sources
  const mode = s.mode || 'simulation';
  elModeBadge.textContent = mode;
  elFootMode.textContent = mode === 'live' ? 'live (best-effort)' : 'simulated';

  // Event row
  if (s.event && s.event.label) {
    elEventRow.classList.remove('hidden');
    elEventLabel.textContent = s.event.label;
  } else {
    elEventRow.classList.add('hidden');
  }

  // Chart push
  chart.data.labels.push(fmtTime(s.timestamp));
  chart.data.datasets[0].data.push(s.index);
  if (chart.data.labels.length > 240) {
    chart.data.labels.shift();
    chart.data.datasets[0].data.shift();
  }
  chart.update();

  // Venues
  renderVenues(s.venues);
}

function renderVenues(venues) {
  elVenues.innerHTML = '';
  for (const v of venues) {
    const div = document.createElement('div');
    div.className = 'venue';
    const anomColor = v.anomaly >= 60 ? '#ef4444' : v.anomaly >= 30 ? '#facc15' : '#4ade80';
    div.innerHTML = `
      <div class="venue-top">
        <div>
          <div class="venue-name">${v.name}</div>
          <div class="venue-meta">${v.distanceKm} km from Pentagon</div>
        </div>
        <span class="venue-anom" style="background:${anomColor}22;color:${anomColor}">
          +${v.anomaly} anomaly
        </span>
      </div>
      <div class="bar-wrap">
        <div class="bar-fill" style="width:${v.busyness}%;background:${busynessColor(v.busyness)}"></div>
        <div class="bar-typical" style="left:${v.typical}%" title="typical ${v.typical}%"></div>
      </div>
      <div class="venue-foot">
        <span>now <b>${v.busyness}%</b> busy · typical ${v.typical}%</span>
        <span class="src-${v.source}">${v.source}</span>
      </div>`;
    elVenues.appendChild(div);

    // Map marker
    updateMarker(v);
  }
}

function updateMarker(v) {
  const color = busynessColor(v.busyness);
  const radius = 6 + v.busyness / 8;
  if (venueMarkers.has(v.id)) {
    const m = venueMarkers.get(v.id);
    m.setStyle({ color, fillColor: color }).setRadius(radius);
    m.getPopup()?.setContent(popupHtml(v));
  } else {
    const m = L.circleMarker([v.lat, v.lng], {
      color, fillColor: color, fillOpacity: 0.7, weight: 2, radius,
    }).addTo(map).bindPopup(popupHtml(v));
    venueMarkers.set(v.id, m);
  }
}

function popupHtml(v) {
  return `<b>${v.name}</b><br>now ${v.busyness}% busy (typ. ${v.typical}%)<br>anomaly +${v.anomaly}`;
}

// ----- Live stream ----------------------------------------------------------
function connect() {
  const es = new EventSource('/api/stream');
  es.onopen = () => {
    elConnDot.className = 'dot online';
    elConnText.textContent = 'live';
  };
  es.onmessage = (e) => {
    try { render(JSON.parse(e.data)); } catch { /* ignore */ }
  };
  es.onerror = () => {
    elConnDot.className = 'dot offline';
    elConnText.textContent = 'reconnecting…';
  };
}

// ----- Controls -------------------------------------------------------------
document.getElementById('btn-spike').addEventListener('click', async () => {
  await fetch('/api/simulate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'spike', intensity: 0.95 }),
  });
});
document.getElementById('btn-relax').addEventListener('click', async () => {
  await fetch('/api/simulate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'relax' }),
  });
});

loadHistory();
connect();

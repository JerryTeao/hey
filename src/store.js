// Rolling history of index snapshots, kept in memory and mirrored to a JSON file
// so the time-series survives a restart. Bounded to a fixed number of points.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_FILE = join(__dirname, '..', 'data', 'history.json');
const MAX_POINTS = 720; // ~12h at one snapshot/minute

export class HistoryStore {
  constructor() {
    this.points = [];
    this.load();
  }

  load() {
    try {
      if (existsSync(DATA_FILE)) {
        const raw = JSON.parse(readFileSync(DATA_FILE, 'utf8'));
        if (Array.isArray(raw)) this.points = raw.slice(-MAX_POINTS);
      }
    } catch {
      this.points = [];
    }
  }

  save() {
    try {
      writeFileSync(DATA_FILE, JSON.stringify(this.points));
    } catch {
      /* best effort; history is non-critical */
    }
  }

  add(snapshot) {
    this.points.push({
      t: snapshot.timestamp,
      index: snapshot.index,
      level: snapshot.level,
    });
    if (this.points.length > MAX_POINTS) {
      this.points = this.points.slice(-MAX_POINTS);
    }
    this.save();
  }

  recent(limit = MAX_POINTS) {
    return this.points.slice(-limit);
  }
}

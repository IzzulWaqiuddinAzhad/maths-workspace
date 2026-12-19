// Traces live in the same world coordinates as the construction. The caller
// supplies points already projected onto the solution and breaks on misses.
const MAX_SAMPLES = 8192;
const MAX_MARKS = 512;
const finite = p => Number.isFinite(p?.x) && Number.isFinite(p?.y);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// A solution may be recomputed for each event. Keep its geometry by value.
function branchKey(solution, index) {
  if (!solution) return 'region';
  const { type, p, r, dir } = solution;
  return [index, type, p.x, p.y, r, dir?.x, dir?.y].join('/');
}

function appendArc(path, from, to, { p, r }, tolerance) {
  const start = Math.atan2(from.y - p.y, from.x - p.x);
  const end = Math.atan2(to.y - p.y, to.x - p.x);
  const delta = Math.atan2(Math.sin(end - start), Math.cos(end - start));
  // Bound the sagitta of each short segment to 1/8 of a sample interval.
  // A large jump gives too little evidence of which way the student moved.
  const steps = Math.ceil(Math.abs(delta) * Math.sqrt(r / tolerance));
  if (Math.abs(delta) > Math.PI / 2 + 1e-9 || steps > 64) return false;
  for (let i = 1; i < steps; i++) {
    const a = start + delta * i / steps;
    path.push({ x: p.x + r * Math.cos(a), y: p.y + r * Math.sin(a) });
  }
  return true;
}

export class LocusTrace {
  constructor() { this.clear(); }

  get empty() { return !this.paths.length && !this.marks.length; }

  clear() {
    this.paths = [];
    this.marks = [];
    this.sampleCount = 0;
    this.breakStroke();
  }

  breakStroke() { this.branch = null; }

  // A touch drag is tentative until lift-off. A second finger can convert it
  // to a pinch, so keep completed paths intact and only append to new ones.
  forkStroke() {
    const draft = new LocusTrace();
    draft.paths = this.paths.slice();
    draft.sampleCount = this.sampleCount;
    draft.marks = this.marks.slice();
    return draft;
  }

  hasMark(p) {
    return finite(p) && this.marks.some(q => distance(p, q) < 1e-8);
  }

  mark(p) {
    if (!finite(p) || this.hasMark(p)) return false;
    if (this.marks.length >= MAX_MARKS) this.marks.shift();
    this.marks.push({ x: p.x, y: p.y });
    return true;
  }

  sample(p, solution, tolerance, index) {
    if (!finite(p) || !Number.isFinite(tolerance) || tolerance <= 0) {
      this.breakStroke();
      return false;
    }
    const branch = branchKey(solution, index);
    const path = this.paths[this.paths.length - 1];
    const last = path?.[path.length - 1];
    const continuing = this.branch === branch;
    if (continuing && distance(last, p) < tolerance) return false;

    // Only paths on one continuous line or circle may be joined. Two
    // solutions of an inequality can have invalid points between them.
    const before = path?.length || 0;
    const join = continuing && (solution?.type === 'line' ||
      (solution?.type === 'circle' && appendArc(path, last, p, solution, tolerance)));
    const next = { x: p.x, y: p.y };
    if (join) path.push(next);
    else this.paths.push([next]);
    this.branch = branch;
    this.sampleCount += join ? path.length - before : 1;
    this.trim();
    return true;
  }

  // Evict in batches to avoid shifting thousands of dots on every event.
  trim() {
    if (this.sampleCount <= MAX_SAMPLES) return;
    let remaining = MAX_SAMPLES / 4;
    this.sampleCount -= remaining;
    let count = 0;
    while (this.paths[count].length <= remaining) {
      remaining -= this.paths[count].length;
      count++;
    }
    this.paths.splice(0, count);
    if (remaining) this.paths[0] = this.paths[0].slice(remaining);
  }
}

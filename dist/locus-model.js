// Positions are metres in the workspace's downwards-positive coordinate system.
// Angles are radians, apart from the classroom opening control (degrees).
export function createLocus(kind = 'point') {
  return {
    kind, p: { x: 15, y: -15 }, a: { x: kind === 'gates' ? -30 : 0, y: 0 }, b: { x: 30, y: 0 },
    angle: 0, opening: 60, gap: 40, radius: kind === 'gates' ? 50 : 25,
    rule: 'eq', extra: false,
  };
}

export const direction = angle => ({ x: Math.cos(angle), y: Math.sin(angle) });
export const perpendicular = dir => ({ x: -dir.y, y: dir.x });
export const offset = (p, dir, amount) => ({ x: p.x + dir.x * amount, y: p.y + dir.y * amount });
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// All directions are unit vectors. Projection onto an infinite line does not
// stop at the visible edge or either of the handles.
export function project(q, { p, dir }) {
  return offset(p, dir, (q.x - p.x) * dir.x + (q.y - p.y) * dir.y);
}

const line = (p, dir) => ({ type: 'line', p, dir });
const circle = (p, r) => ({ type: 'circle', p, r });
const site = p => ({ type: 'point', p });
// Numerical noise only. Pixel-based assistance for moving P belongs in the UI.
const EPS = 1e-9;

function construction({ kind, a, b, angle, opening, gap, radius, extra }) {
  const points = [], lines = [], solutions = [], guides = [];
  const u = direction(angle), v = perpendicular(u);
  if (radius < 0) throw new RangeError('A distance cannot be negative');
  switch (kind) {
    case 'point':
      points.push(a);
      solutions.push(circle(a, radius));
      break;
    case 'line':
      lines.push({ p: a, dir: u });
      for (const d of [-radius, radius]) solutions.push(line(offset(a, v, d), u));
      break;
    case 'gates': {
      const separation = distance(a, b), half = separation / 2;
      if (!(separation > 0)) throw new RangeError('Gates must be distinct');
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const normal = { x: (a.y - b.y) / separation, y: (b.x - a.x) / separation };
      points.push(a, b);
      const bisector = line(mid, normal);
      if (!extra) {
        solutions.push(bisector);
        break;
      }
      guides.push(bisector, circle(a, radius), circle(b, radius));
      // The perpendicular height shrinks to zero when the circles touch.
      if (Math.abs(radius - half) <= 1e-13 * half) solutions.push(site(mid));
      else if (radius > half) {
        const h = Math.sqrt((radius - half) * (radius + half));
        solutions.push(site(offset(mid, normal, -h)), site(offset(mid, normal, h)));
      }
      break;
    }
    case 'parallel':
      if (!(gap > 0)) throw new RangeError('Paths must be distinct');
      for (const d of [-gap / 2, gap / 2]) lines.push({ p: offset(a, v, d), dir: u });
      solutions.push(line(a, u));
      break;
    case 'crossing': {
      if (!(opening > 0 && opening < 180)) throw new RangeError('Paths must cross');
      const half = opening * Math.PI / 360;
      lines.push({ p: a, dir: direction(angle + half) }, { p: a, dir: direction(angle - half) });
      // Each of the two full bisectors passes through a pair of opposite angles.
      if (!extra) solutions.push(line(a, u), line(a, v));
      else {
        guides.push(line(a, u), line(a, v), circle(a, radius));
        if (radius === 0) solutions.push(site(a));
        else for (const dir of [u, v]) {
          solutions.push(site(offset(a, dir, radius)), site(offset(a, dir, -radius)));
        }
      }
      break;
    }
    default:
      throw new RangeError('Unknown locus type');
  }
  return { points, lines, solutions, guides };
}

// For strict inequalities the solutions describe the *excluded* boundary.
// Callers shade the region on the appropriate side and use matches for P.
export function geometry(s) {
  const diagram = construction(s);
  const feet = [...diagram.points, ...diagram.lines.map(path => project(s.p, path))];
  const distances = feet.map(foot => distance(s.p, foot));
  let matches;
  if (s.kind === 'point' || s.kind === 'line') {
    const difference = distances[0] - s.radius;
    matches = s.rule === 'lt' ? difference < -EPS : s.rule === 'gt' ? difference > EPS : Math.abs(difference) <= EPS;
  } else {
    if (s.kind === 'crossing' && s.extra) distances.push(distance(s.p, s.a));
    if (s.extra && (s.kind === 'crossing' || s.kind === 'gates')) {
      // Near a tangency, distinct positions can have indistinguishable radii.
      matches = diagram.solutions.some(site => distance(site.p, s.p) <= EPS);
    } else matches = Math.abs(distances[0] - distances[1]) <= EPS;
  }
  return { ...diagram, feet, distances, matches };
}

// Snap analytically instead of sampling a polyline. Stable order breaks ties
// at the centre of a circle, on a reference line, or at a path junction.
export function nearest(s, q) {
  const { solutions } = construction(s);
  let best = null;
  for (const [index, part] of solutions.entries()) {
    let p = part.p;
    if (part.type === 'line') p = project(q, part);
    if (part.type === 'circle') {
      const angle = Math.atan2(q.y - p.y, q.x - p.x);
      p = offset(p, direction(angle), part.r);
    }
    const d = distance(p, q);
    if (!best || d < best.distance - EPS) best = { p, distance: d, index };
  }
  return best;
}

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLocus, geometry, nearest, distance, offset } from '../dist/locus-model.js';

const pt = (x, y) => ({ x, y });
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} differs from ${b}`);
const same = (p, q) => close(distance(p, q), 0);
const at = (s, p) => geometry({ ...s, p });
function checkSnap(s, q, expected, index) {
  const hit = nearest(s, q);
  same(hit.p, expected);
  close(hit.distance, distance(q, expected));
  assert.equal(hit.index, index);
  assert.equal(at(s, hit.p).matches, s.rule === 'eq');
}

test('a translated gate gives an exact circle, excluding the boundary in both strict inequalities', () => {
  const s = { ...createLocus('point'), a: pt(7, -8) };
  assert.deepEqual(geometry(s).solutions, [{ type: 'circle', p: s.a, r: 25 }]);
  const boundary = pt(22, 12);
  assert.deepEqual(at(s, boundary).distances, [25]);
  checkSnap(s, pt(10, -4), boundary, 0);
  checkSnap(s, s.a, pt(32, -8), 0);
  for (const rule of ['lt', 'gt']) {
    s.rule = rule;
    checkSnap(s, pt(10, -4), boundary, 0);
    assert.equal(at(s, s.a).matches, rule === 'lt');
    assert.equal(at(s, pt(22, 12.001)).matches, rule === 'gt');
  }
});

test('a single infinite sloping path has two offsets, each measured perpendicular to it', () => {
  const s = { ...createLocus('line'), angle: Math.atan2(4, 3), a: pt(2, 7), radius: 10 };
  // Follow (3,4) far beyond the visible path, then move by ±2(4,−3).
  const foot = pt(302, 407), high = pt(310, 401), low = pt(294, 413);
  for (const [index, p] of [high, low].entries()) {
    const g = at(s, p);
    same(g.feet[0], foot);
    close(g.distances[0], 10);
    assert.ok(g.matches);
    checkSnap(s, p, p, index);
    for (const rule of ['lt', 'gt']) assert.equal(at({ ...s, rule }, p).matches, false);
  }
  checkSnap(s, pt(306, 404), high, 0);
  checkSnap(s, pt(290, 416), low, 1);
  assert.equal(at({ ...s, rule: 'lt' }, foot).matches, true);
  for (const p of [pt(290, 416), pt(314, 398)]) assert.equal(at({ ...s, rule: 'gt' }, p).matches, true);
});

test('two gates define a full bisector that moves with both endpoints', () => {
  const s = createLocus('gates');
  checkSnap(s, pt(17, -20), pt(0, -20), 0);
  checkSnap(s, pt(-13, 90), pt(0, 90), 0);
  s.a = pt(2, 5);
  s.b = pt(8, 13);
  assert.equal(geometry(s).solutions.length, 1);
  checkSnap(s, s.b, pt(5, 9), 0);
  checkSnap(s, pt(4, 16), pt(1, 12), 0);
  assert.equal(at(s, pt(1, 12.001)).matches, false);
});

test('school gates 60 m apart give zero, one or two sites with an additional radius', () => {
  const s = { ...createLocus('gates'), extra: true, p: pt(0, 0) };
  for (const [radius, count] of [[20, 0], [29, 0], [30, 1], [31, 2], [40, 2], [50, 2]]) {
    const g = geometry({ ...s, radius });
    assert.equal(g.solutions.length, count);
    assert.deepEqual(g.guides.map(x => x.type), ['line', 'circle', 'circle']);
    assert.equal(g.matches, count === 1);
    for (const site of g.solutions) {
      assert.equal(site.type, 'point');
      assert.ok(at({ ...s, radius }, site.p).matches);
      close(Math.abs(site.p.y), Math.sqrt(radius ** 2 - 900));
    }
  }
  assert.equal(nearest({ ...s, radius: 20 }, pt(0, 0)), null);
  assert.equal(at({ ...s, radius: 30 }, pt(0, 0.0001)).matches, false);
  assert.equal(geometry({ ...s, radius: 30 + 1e-10 }).solutions.length, 2);
  assert.equal(geometry({ ...s, radius: 30 - 1e-10 }).solutions.length, 0);
  checkSnap({ ...s, radius: 30 }, pt(-23, 35), pt(0, 0), 0);
  checkSnap(s, pt(2, -30), pt(0, -40), 0);
  checkSnap(s, pt(2, 30), pt(0, 40), 1);
  // Rotate the gates and shift the centre without changing separation.
  s.a = pt(-13, -21);
  s.b = pt(23, 27);
  checkSnap(s, pt(40, -20), pt(37, -21), 0);
  checkSnap(s, pt(-28, 26), pt(-27, 27), 1);
});

test('parallel paths have only one midline, including after a change of gap and direction', () => {
  const s = { ...createLocus('parallel'), a: pt(5, -3) };
  const g = at(s, pt(-15, -3));
  assert.deepEqual(g.distances, [20, 20]);
  assert.equal(g.solutions.length, 1);
  s.gap = 18;
  s.angle = Math.PI / 2;
  const outside = at(s, pt(18, 100));
  assert.equal(outside.matches, false);
  same(outside.feet[0], pt(14, 100));
  same(outside.feet[1], pt(-4, 100));
  close(outside.distances[1] - outside.distances[0], 18);
  checkSnap(s, pt(18, 100), pt(5, 100), 0);
});

test('crossing paths at 60° admit different equal readings on the two bisectors', () => {
  const s = createLocus('crossing');
  assert.equal(at(s, s.a).matches, true);
  assert.equal(geometry(s).solutions.length, 2);
  checkSnap(s, pt(-15, 1), pt(-15, 0), 0);
  checkSnap(s, pt(2, 31), pt(0, 31), 1);
  s.extra = true;
  const g = at(s, s.a);
  assert.equal(g.matches, false);
  assert.deepEqual(g.guides.map(x => x.type), ['line', 'line', 'circle']);
  assert.equal(g.solutions.length, 4);
  for (const [index, p] of [pt(25, 0), pt(-25, 0), pt(0, 25), pt(0, -25)].entries()) {
    checkSnap(s, pt(p.x * 2, p.y * 2), p, index);
    const [a, b, r] = at(s, p).distances;
    close(a, b);
    close(a, index < 2 ? 12.5 : 12.5 * Math.sqrt(3));
    close(r, 25);
  }
});

test('all rotated crossings retain four distinct valid sites and orthogonal projections', () => {
  for (const angle of [0, .82, Math.PI / 2, -1.86, 5.87]) {
    for (const opening of [12, 40, 60, 90, 112, 165]) {
      const s = { ...createLocus('crossing'), a: pt(4.75, -30.2), radius: 32, angle, opening, extra: true };
      const g = geometry(s);
      assert.equal(g.solutions.length, 4);
      for (const { p } of g.solutions) {
        assert.equal(at(s, p).matches, true);
        close(distance(p, s.a), 32);
        const other = g.solutions.map(z => distance(z.p, p)).sort((a, b) => a - b);
        close(other[1], 32 * Math.SQRT2);
        close(other[2], 32 * Math.SQRT2);
        close(other[3], 64);
        g.lines.forEach(({ dir }, j) => {
          close(Math.hypot(dir.x, dir.y), 1);
          const f = at(s, p).feet[j];
          close((f.x - p.x) * dir.x + (f.y - p.y) * dir.y, 0);
          close((f.x - s.a.x) * dir.y - (f.y - s.a.y) * dir.x, 0);
        });
      }
      for (const guide of g.guides.slice(0, 2)) {
        const p = offset(s.a, guide.dir, 100);
        assert.equal(at(s, p).matches, false);
        assert.equal(at({ ...s, extra: false }, p).matches, true);
      }
    }
  }
});

test('invalid reference pairs cannot produce fictitious bisectors', () => {
  assert.throws(() => geometry({ ...createLocus('point'), radius: -1 }), RangeError);
  assert.throws(() => geometry({ ...createLocus('gates'), b: pt(-30, 0) }), RangeError);
  assert.throws(() => geometry({ ...createLocus('parallel'), gap: 0 }), RangeError);
  for (const opening of [0, 180]) assert.throws(() => geometry({ ...createLocus('crossing'), opening }), RangeError);
});

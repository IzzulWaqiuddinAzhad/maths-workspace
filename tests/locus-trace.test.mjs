import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LocusTrace } from '../dist/locus-trace.js';

const point = (x, y = 0) => ({ x, y });
const horizontal = y => ({ type: 'line', p: point(0, y), dir: point(1) });

test('line traces filter jitter, keep snapshots and never bridge a miss, gesture or branch change', () => {
  const trace = new LocusTrace();
  const p = point(0);
  assert.ok(trace.sample(p, horizontal(0), .1));
  p.x = 5;
  assert.equal(trace.sample(point(.05), horizontal(0), .1), false);
  trace.sample(point(1), horizontal(0), .1);
  trace.breakStroke();
  trace.sample(point(3), horizontal(0), .1);
  trace.sample(point(3, 2), horizontal(2), .1);
  trace.sample(point(4, 2), horizontal(2), .1);
  assert.equal(trace.sample(null, null, .1), false);
  trace.sample(point(5, 2), horizontal(2), .1);
  assert.deepEqual(trace.paths, [
    [point(0), point(1)], [point(3)], [point(3, 2), point(4, 2)], [point(5, 2)],
  ]);
});

test('crossing branches retain independent paths even at the same intersection', () => {
  const trace = new LocusTrace();
  const vertical = { type: 'line', p: point(0), dir: point(0, 1) };
  trace.sample(point(-1), horizontal(0), .1, 0);
  trace.sample(point(0), horizontal(0), .1, 0);
  trace.sample(point(0), vertical, .1, 1);
  trace.sample(point(0, 1), vertical, .1, 1);
  assert.deepEqual(trace.paths, [[point(-1), point(0)], [point(0), point(0, 1)]]);
});

test('circle traces follow the short arc in both directions across the angle wrap', () => {
  const circle = { type: 'circle', p: point(2, 1), r: 4 };
  const at = t => point(2 + 4 * Math.cos(t), 1 + 4 * Math.sin(t));
  for (const sign of [-1, 1]) {
    const trace = new LocusTrace();
    trace.sample(at(sign * Math.PI * .75), circle, .01);
    trace.sample(at(-sign * Math.PI * .75), circle, .01);
    const [arc] = trace.paths;
    assert.ok(arc.length > 2);
    for (const [i, p] of arc.entries()) {
      assert.ok(p.x < 0);
      assert.ok(Math.abs(Math.hypot(p.x - 2, p.y - 1) - 4) < 1e-10);
      if (i) {
        const q = arc[i - 1];
        const r = Math.hypot((p.x + q.x) / 2 - 2, (p.y + q.y) / 2 - 1);
        assert.ok(4 - r <= .01 / 8);
      }
    }
    trace.sample(at(sign * Math.PI * .25), circle, .01);
    assert.equal(trace.paths.length, 2);
    assert.equal(trace.paths[1].length, 1);
  }
});

test('regions and isolated solutions produce individual dots with no connecting segments', () => {
  const trace = new LocusTrace();
  trace.sample(point(-3), null, .1);
  trace.sample(point(-3.02), null, .1);
  trace.sample(point(3), null, .1);
  for (const p of [point(1), point(1), point(2)]) trace.sample(p, { type: 'point', p }, .1);
  assert.deepEqual(trace.paths, [[point(-3)], [point(3)], [point(1)], [point(2)]]);
});

test('manual marks are independent, deduplicated and retained during long strokes', () => {
  const trace = new LocusTrace();
  const p = point(1);
  assert.ok(trace.empty);
  assert.ok(trace.mark(p));
  assert.equal(trace.empty, false);
  assert.equal(trace.mark(point(1)), false);
  assert.equal(trace.mark(point(NaN)), false);
  p.x = 2;
  assert.ok(trace.hasMark(point(1)));
  for (let i = 0; i < 30000; i++) trace.sample(point(i), i < 10000 ? null : horizontal(0), .1);
  assert.ok(trace.sampleCount <= 8192);
  assert.equal(trace.paths.length, 1);
  assert.equal(trace.paths[0].length, trace.sampleCount);
  assert.deepEqual(trace.paths[0].at(-1), point(29999));
  assert.deepEqual(trace.marks, [point(1)]);
  trace.clear();
  assert.ok(trace.empty);
  assert.ok(trace.sample(point(0), horizontal(0), .1));
});

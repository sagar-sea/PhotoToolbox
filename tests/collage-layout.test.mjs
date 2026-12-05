import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { KINDS, layout, cover, contain, move } = createRequire(import.meta.url)('../js/collage-layout.js');

const MIX = [[1600, 1067], [1000, 1500], [1200, 1200], [3000, 1000], [1500, 1000], [900, 1350], [800, 2000], [1920, 1080]].map(([w, h]) => ({ w, h }));
const base = { width: 2400, gap: 16, cols: 3, aspect: 1.5, capH: 0, top: 0 };
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`);
const overlap = (a, b) => a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01;

test('every layout places every photo exactly once, with a positive size', () => {
  for (const kind of KINDS) for (const n of [1, 2, 3, 5, 8]) {
    const L = layout(kind, MIX.slice(0, n), base);
    assert.equal(L.cells.length, n, `${kind} ${n}`);
    assert.deepEqual(L.cells.map(c => c.i).sort((a, b) => a - b), [...Array(n).keys()], `${kind} ${n}`);
    for (const c of L.cells) assert.ok(c.w > 0 && c.h > 0, `${kind} box size`);
  }
});
test('boxes stay on the sheet and do not overlap (before the polaroid tilt)', () => {
  for (const kind of KINDS) for (const cols of [1, 2, 3, 4, 6]) for (const n of [1, 4, 7, 8]) {
    const L = layout(kind, MIX.slice(0, n), { ...base, cols, capH: 40 });
    for (const c of L.cells) assert.ok(c.x >= -0.01 && c.y >= -0.01 && c.x + c.w <= L.width + 0.01 && c.y + c.h <= L.height + 0.01, `${kind} cols ${cols} n ${n} box ${c.i} is off the sheet`);
    for (let a = 0; a < L.cells.length; a++) for (let b = a + 1; b < L.cells.length; b++) assert.ok(!overlap(L.cells[a], L.cells[b]), `${kind} cols ${cols} n ${n}: ${a} overlaps ${b}`);
  }
});
test('room is left under every photo for its caption', () => {
  for (const kind of ['grid', 'rows', 'columns', 'feature']) {
    const L = layout(kind, MIX, { ...base, capH: 60 });
    for (const c of L.cells) assert.ok(c.y + c.h + 60 <= L.height + 0.01, `${kind}: caption of ${c.i} would fall off the sheet`);
  }
});
test('grid: equal boxes of the chosen shape, and the last row is centred, not left with a hole', () => {
  const L = layout('grid', MIX.slice(0, 7), base);
  const w = L.cells[0].w;
  for (const c of L.cells) { near(c.w, w); near(c.w / c.h, 1.5); }
  const last = L.cells[6];                                  // 7 photos in 3 columns: one box alone on the last row
  near(last.x + last.w / 2, 2400 / 2, 0.01);
  assert.equal(layout('grid', MIX.slice(0, 6), base).cells[3].x, layout('grid', MIX.slice(0, 6), base).cells[0].x);   // a full row is not shifted
});
test('rows: photos keep their shape, never get cropped, and full rows fill the width', () => {
  const L = layout('rows', MIX, base);
  for (const c of L.cells) near(c.w / c.h, MIX[c.i].w / MIX[c.i].h, 1e-6);
  const byRow = new Map(); for (const c of L.cells) byRow.set(Math.round(c.y), [...(byRow.get(Math.round(c.y)) || []), c]);
  const rows = [...byRow.values()];
  for (const r of rows.slice(0, -1)) near(Math.max(...r.map(c => c.x + c.w)) - Math.min(...r.map(c => c.x)), 2400 - 32, 0.01);
  for (const r of rows) near(Math.min(...r.map(c => c.h)), Math.max(...r.map(c => c.h)));      // one height per row
});
test('rows: a lone photo is not stretched to the full width', () => {
  const L = layout('rows', [{ w: 1000, h: 1500 }], base);
  assert.ok(L.cells[0].w < 2400 / 2);
  near(L.cells[0].x + L.cells[0].w / 2, 1200, 0.01);
});
test('columns: equal-width columns, each photo goes to the shortest column', () => {
  const L = layout('columns', MIX, { ...base, cols: 3 });
  const xs = [...new Set(L.cells.map(c => Math.round(c.x)))];
  assert.equal(xs.length, 3);
  for (const c of L.cells) near(c.w, L.cells[0].w);
  const ends = [0, 0, 0];
  for (const c of L.cells) { const k = xs.sort((a, b) => a - b).indexOf(Math.round(c.x)); ends[k] = Math.max(ends[k], c.y + c.h); }
  assert.ok(Math.max(...ends) - Math.min(...ends) < L.cells[0].w * 1.6, 'columns end at similar heights');
  assert.deepEqual(L.cells.slice(0, 3).map(c => Math.round(c.y)), [16, 16, 16]);       // the first three start side by side
});
test('feature: the first photo is big and the rest follow below it', () => {
  const L = layout('feature', MIX, base);
  const hero = L.cells[0];
  near(hero.w, 2400 - 32);
  assert.ok(L.cells.slice(1).every(c => c.y >= hero.y + hero.h), 'others sit below the hero');
  assert.ok(L.cells.slice(1).every(c => c.w < hero.w));
  const one = layout('feature', MIX.slice(0, 1), base); assert.equal(one.cells.length, 1);
});
test('polaroid: cards have a fixed shape and a small, repeatable tilt', () => {
  const a = layout('polaroid', MIX, base), b = layout('polaroid', MIX, base);
  assert.deepEqual(a, b);
  for (const c of a.cells) { near(c.w / c.h, 0.8); assert.ok(Math.abs(c.rot) <= 3.5 + 1e-9); }
  assert.ok(new Set(a.cells.map(c => c.rot.toFixed(3))).size > 3, 'cards are not all tilted the same way');
});
test('polaroid: tilted cards stay on the sheet, even with a tiny gap', () => {
  for (const cols of [1, 2, 3, 5, 8]) for (const gap of [0, 4, 16, 60]) {
    const L = layout('polaroid', MIX, { ...base, cols, gap });
    for (const c of L.cells) {
      const a = Math.abs(c.rot) * Math.PI / 180, bw = c.w * Math.cos(a) + c.h * Math.sin(a), bh = c.w * Math.sin(a) + c.h * Math.cos(a);
      const cx = c.x + c.w / 2, cy = c.y + c.h / 2;
      assert.ok(cx - bw / 2 >= -0.01 && cx + bw / 2 <= L.width + 0.01, `cols ${cols} gap ${gap}: card ${c.i} runs off the side`);
      assert.ok(cy - bh / 2 >= -0.01 && cy + bh / 2 <= L.height + 0.01, `cols ${cols} gap ${gap}: card ${c.i} runs off the top or bottom`);
    }
  }
});
test('a title leaves room at the top', () => {
  for (const kind of KINDS) {
    const free = layout(kind, MIX, base), titled = layout(kind, MIX, { ...base, top: 200 });
    assert.ok(Math.min(...titled.cells.map(c => c.y)) >= 200 + 16 - 0.01, kind);
    assert.ok(titled.height >= free.height + 190, kind + ' sheet grows');
  }
});
test('no photos, one photo and extreme shapes do not break anything', () => {
  for (const kind of KINDS) {
    assert.equal(layout(kind, [], base).cells.length, 0);
    assert.ok(layout(kind, [], base).height >= 1);
    for (const shape of [{ w: 10000, h: 100 }, { w: 100, h: 10000 }, { w: 0, h: 0 }]) {
      const L = layout(kind, [shape, shape, shape], base);
      assert.ok(L.height > 0 && L.height < 40000 && L.cells.every(c => Number.isFinite(c.x + c.y + c.w + c.h)), `${kind} ${shape.w}x${shape.h}`);
    }
  }
});
test('the sheet is as wide as asked and its height follows the content', () => {
  for (const kind of KINDS) {
    for (const width of [600, 1200, 2400]) { const L = layout(kind, MIX, { ...base, width, gap: 16 * width / 2400 }); assert.equal(L.width, width); }
    assert.ok(layout(kind, MIX, { ...base, cols: 2 }).height > layout(kind, MIX, { ...base, cols: 6 }).height * 0.5);
  }
});
test('cover fills the box and favours the top of a tall photo', () => {
  const c = cover(1000, 1500, 300, 200, 0.4);
  near(c.w, 300); near(c.h, 450); assert.ok(c.x === 0);
  near(c.y, (200 - 450) * 0.4);                              // -100: more of the top than the middle would keep
  assert.ok(c.y > (200 - 450) * 0.5);
  const wide = cover(3000, 1000, 300, 200); near(wide.h, 200); assert.ok(wide.w > 300);
});
test('contain shows the whole photo inside the box', () => {
  const c = contain(1000, 1500, 300, 200);
  near(c.h, 200); near(c.w, 200 / 1.5); near(c.x, (300 - c.w) / 2); near(c.y, 0);
});
test('move reorders a list without changing the original', () => {
  const list = ['a', 'b', 'c', 'd'];
  assert.deepEqual(move(list, 0, 2), ['b', 'c', 'a', 'd']);
  assert.deepEqual(move(list, 3, 0), ['d', 'a', 'b', 'c']);
  assert.deepEqual(move(list, 1, 1), list);
  assert.deepEqual(move(list, 9, 0), list);
  assert.deepEqual(move(list, 0, 99), ['b', 'c', 'd', 'a']);
  assert.deepEqual(list, ['a', 'b', 'c', 'd']);
});

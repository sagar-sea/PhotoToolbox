/* Collage layouts: where each photo goes on the sheet. Pure functions, no DOM, so they can be tested. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CollageLayout = factory();
})(typeof self !== 'undefined' ? self : this, function () {

  const KINDS = ['grid', 'rows', 'columns', 'feature', 'polaroid'];
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  /**
   * Places photos on a sheet.
   *  kind    one of KINDS
   *  photos  [{ w, h }] the shape of each photo
   *  o       { width, gap, cols, aspect, capH, top }  (all in sheet pixels)
   *            cols    photos across (the row length that rows and columns aim for)
   *            aspect  shape of each box in the "grid" layout (width / height)
   *            capH    room under each photo for its caption
   *            top     room kept free at the top, for a title
   * Returns { width, height, cells: [{ i, x, y, w, h, rot }] }; a cell is the box of photo number i.
   */
  function layout(kind, photos, o) {
    const W = o.width, gap = o.gap, cols = clamp(Math.round(o.cols) || 1, 1, 12), top = o.top || 0, capH = o.capH || 0;
    const aspect = o.aspect > 0 ? o.aspect : 1.5;
    const n = photos.length;
    const ar = photos.map(p => (p.w > 0 && p.h > 0 ? p.w / p.h : 1));
    const availW = W - gap * 2;
    const cells = [];
    let height = top + gap;

    /** A set of equal boxes, rows of `cols`, the last row centred. */
    const boxGrid = (cellW, cellH, rowExtra, g = gap) => {
      const rows = Math.ceil(n / cols);
      for (let i = 0; i < n; i++) {
        const r = Math.floor(i / cols), c = i % cols;
        const inRow = r === rows - 1 ? n - r * cols : cols;
        const lead = (cols - inRow) * (cellW + g) / 2;
        cells.push({ i, x: g + c * (cellW + g) + lead, y: top + g + r * (cellH + rowExtra + g), w: cellW, h: cellH, rot: 0 });
      }
      return top + g + rows * (cellH + rowExtra + g);
    };

    /** Rows of photos that keep their shape and fill the sheet's width. Returns the y where the next block starts. */
    const justified = (indices, startY) => {
      const target = availW / (cols * 1.5);                 // a row of `cols` ordinary landscape photos fills the width exactly
      let y = startY, row = [], sum = 0;
      const close = last => {
        const gaps = gap * (row.length - 1);
        let h = (availW - gaps) / sum;
        let rowW = availW;
        if (last && sum * target + gaps < availW) { h = target; rowW = sum * target + gaps; }   // a short last row is not stretched
        let x = gap + (availW - rowW) / 2;
        for (const i of row) { const w = ar[i] * h; cells.push({ i, x, y, w, h, rot: 0 }); x += w + gap; }
        y += h + capH + gap; row = []; sum = 0;
      };
      indices.forEach((i, k) => {
        row.push(i); sum += ar[i];
        if (sum * target + gap * (row.length - 1) >= availW) close(false);
        else if (k === indices.length - 1) close(true);
      });
      return y;
    };

    if (kind === 'rows') {
      height = justified([...Array(n).keys()], top + gap);
    } else if (kind === 'columns') {
      const colW = (W - gap * (cols + 1)) / cols, ends = Array(cols).fill(top + gap);
      for (let i = 0; i < n; i++) {
        let c = 0; for (let k = 1; k < cols; k++) if (ends[k] < ends[c] - 0.5) c = k;      // the shortest column, leftmost on a tie
        const h = clamp(colW / ar[i], colW * 0.45, colW * 2.2);
        cells.push({ i, x: gap + c * (colW + gap), y: ends[c], w: colW, h, rot: 0 });
        ends[c] += h + capH + gap;
      }
      height = Math.max(...ends);
    } else if (kind === 'feature') {
      let y = top + gap;
      if (n > 0) {
        const hh = availW / clamp(ar[0], 1.3, 2.2);
        cells.push({ i: 0, x: gap, y, w: availW, h: hh, rot: 0 });
        y += hh + capH + gap;
      }
      height = n > 1 ? justified([...Array(n - 1).keys()].map(k => k + 1), y) : y;
    } else if (kind === 'polaroid') {
      const g = Math.max(gap, W * 0.07 / (cols + 0.07 * (cols + 1)));      // a tilted card needs room, or it runs off the sheet and onto its neighbours
      const cardW = (W - g * (cols + 1)) / cols;
      height = boxGrid(cardW, cardW / 0.8, 0, g);
      cells.forEach(c => { c.rot = (((c.i * 7919 + 13) % 1000) / 1000 - 0.5) * 7; });      // a fixed, gentle tilt for each card
    } else {                                              // 'grid'
      const cellW = (W - gap * (cols + 1)) / cols;
      height = boxGrid(cellW, cellW / aspect, capH);
    }
    return { width: W, height: Math.max(1, Math.ceil(height)), cells };
  }

  /** The part of a photo that shows in a box when it fills the box. fy < 0.5 keeps more of the top (faces) of tall photos. */
  function cover(photoW, photoH, boxW, boxH, fy = 0.4) {
    const s = Math.max(boxW / photoW, boxH / photoH), w = photoW * s, h = photoH * s;
    return { x: (boxW - w) / 2, y: (boxH - h) * fy, w, h };
  }
  /** The whole photo, shrunk to sit inside a box. */
  function contain(photoW, photoH, boxW, boxH) {
    const s = Math.min(boxW / photoW, boxH / photoH), w = photoW * s, h = photoH * s;
    return { x: (boxW - w) / 2, y: (boxH - h) / 2, w, h };
  }

  /** Moves the item at `from` so it ends up at index `to`. Returns a new list. */
  function move(list, from, to) {
    const out = list.slice();
    if (from < 0 || from >= out.length) return out;
    const [item] = out.splice(from, 1);
    out.splice(clamp(to, 0, out.length), 0, item);
    return out;
  }

  return { KINDS, layout, cover, contain, move };
});

// Shared ship artwork, painted with Canvas 2D so the same hulls appear on the battle board
// (as textures) and in the menus (as images). Ships are drawn pointing +x; `s` is the hull unit.
import { shipValue, shipClass } from '../engine/ship.js';

const rgb = (hex) => { const n = parseInt(hex.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const mixc = (a, b, k) => a.map((v, i) => Math.round(v * (1 - k) + b[i] * k));
const css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const WHITE = [255, 255, 255];

/** Hull tier grows with ship class: 1 = fighter, 2 = frigate (class 2-3), 3 = cruiser (class 4+). */
export function shipTier(def) { let c = 1; try { c = shipClass(shipValue(def)); } catch {} return c >= 4 ? 3 : c >= 2 ? 2 : 1; }
export function enginesOf(type, foe, tier) {
  const x = type === 'solar' ? -0.88 : foe ? -0.72 : -0.82;
  return (tier === 1 ? [0] : tier === 2 ? [-0.09, 0.09] : [-0.15, 0, 0.15]).map((y) => [x, y]);
}
export function lightsOf(type, foe) {
  if (type === 'solar') return foe ? [[-0.42, -0.98], [-0.42, 0.98]] : [[-0.2, -0.98], [-0.2, 0.98]];
  return foe ? [[0.9, -0.8], [0.9, 0.8]] : [[-0.6, -0.93], [-0.6, 0.93]];
}

export function paintShip(g, { type = 'conventional', color = '#7cffb2', foe = false, tier = 1, s = 40 }) {
  const C = rgb(color), lite = mixc(C, WHITE, 0.65), mid = mixc([52, 66, 82], C, 0.4), dark = mixc([6, 9, 14], C, 0.16), lw = Math.max(1, s * 0.042);
  const accent = foe ? [255, 110, 80] : (type === 'solar' ? [255, 220, 110] : [110, 230, 255]);
  const P = (pts) => { g.beginPath(); for (let i = 0; i < pts.length; i += 2) (i ? g.lineTo(pts[i] * s, pts[i + 1] * s) : g.moveTo(pts[0] * s, pts[1] * s)); g.closePath(); };
  const mirror = (pts) => pts.map((v, i) => (i % 2 ? -v : v));
  const spine = () => { const gr = g.createLinearGradient(0, -0.3 * s, 0, 0.3 * s); gr.addColorStop(0, css(dark)); gr.addColorStop(0.24, css(mid)); gr.addColorStop(0.46, css(mixc(mid, WHITE, 0.52))); gr.addColorStop(0.54, css(mixc(mid, WHITE, 0.35))); gr.addColorStop(0.76, css(mid)); gr.addColorStop(1, css(dark)); return gr; };
  const wing = (sgn) => { const gr = g.createLinearGradient(0, 0, 0, sgn * s); gr.addColorStop(0, css(mixc(mid, WHITE, 0.3))); gr.addColorStop(0.5, css(mid)); gr.addColorStop(1, css(dark)); return gr; };
  const paint = (fill, stroke = css(C), w = lw) => { g.fillStyle = fill; g.fill(); g.lineJoin = 'round'; g.lineWidth = w; g.strokeStyle = stroke; g.stroke(); };
  const both = (pts, fillFn, stroke) => { for (const sgn of [-1, 1]) { P(sgn < 0 ? pts : mirror(pts)); paint(fillFn(sgn), stroke); } };
  const seg = (x1, y1, x2, y2, col, w = lw * 0.7) => { g.beginPath(); g.moveTo(x1 * s, y1 * s); g.lineTo(x2 * s, y2 * s); g.strokeStyle = col; g.lineWidth = w; g.stroke(); };
  const dot = (x, y, r, col) => { g.beginPath(); g.arc(x * s, y * s, r * s, 0, 7); g.fillStyle = col; g.fill(); };
  const panel = (pts, cols, rows) => { // solar panel: 4 corners (a,b,c,d), with cell grid + specular sheen
    for (const sgn of [-1, 1]) {
      const q = sgn < 0 ? pts : mirror(pts);
      const gr = g.createLinearGradient(q[0] * s, q[1] * s, q[4] * s, q[5] * s); gr.addColorStop(0, '#629bff'); gr.addColorStop(0.45, '#2447a8'); gr.addColorStop(1, '#0e1944');
      P(q); paint(gr, css(C));
      const L = (t, a, b, c, d) => [q[a] + (q[c] - q[a]) * t, q[b] + (q[d] - q[b]) * t];
      for (let i = 1; i < cols; i++) { const a = L(i / cols, 0, 1, 2, 3), b = L(i / cols, 6, 7, 4, 5); seg(a[0], a[1], b[0], b[1], css(lite, 0.5), lw * 0.4); }
      for (let i = 1; i < rows; i++) { const a = L(i / rows, 0, 1, 6, 7), b = L(i / rows, 2, 3, 4, 5); seg(a[0], a[1], b[0], b[1], css(lite, 0.5), lw * 0.4); }
      g.save(); P(q); g.clip(); const gl = g.createLinearGradient(q[0] * s, q[1] * s, q[4] * s, q[5] * s); gl.addColorStop(0.25, 'rgba(255,255,255,0)'); gl.addColorStop(0.42, 'rgba(255,255,255,0.42)'); gl.addColorStop(0.54, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.fillRect(-s * 1.2, -s * 1.2, s * 2.4, s * 2.4); g.restore();
    }
  };
  const nozzle = () => {
    for (const [x, y] of enginesOf(type, foe, tier)) {
      g.fillStyle = '#05080c'; g.strokeStyle = css(lite, 0.85); g.lineWidth = lw * 0.6;
      g.beginPath(); g.rect((x - 0.02) * s, (y - 0.068) * s, 0.13 * s, 0.136 * s); g.fill(); g.stroke();
      g.fillStyle = css(accent, 0.65); g.fillRect((x - 0.015) * s, (y - 0.04) * s, 0.03 * s, 0.08 * s);
    }
  };
  const canopy = (x, rx, ry, glow) => {
    const gr = g.createRadialGradient((x + rx * 0.28) * s, -ry * 0.42 * s, 0, x * s, 0, rx * s);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.4, css(glow)); gr.addColorStop(0.85, css(mixc(glow, [0, 0, 0], 0.55))); gr.addColorStop(1, css(mixc(glow, [0, 0, 0], 0.8)));
    g.beginPath(); g.ellipse(x * s, 0, rx * s, ry * s, 0, 0, 7); g.fillStyle = gr; g.fill();
    g.lineWidth = lw * 0.55; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.stroke();
    // crisp specular glass glint
    g.beginPath(); g.ellipse((x + rx * 0.18) * s, -ry * 0.32 * s, rx * 0.42 * s, ry * 0.2 * s, -0.15, 0, 7);
    g.fillStyle = 'rgba(255,255,255,0.75)'; g.fill();
  };
  const reactorCore = (x, r) => {
    const rg = g.createRadialGradient(x * s, 0, 0, x * s, 0, r * 1.6 * s);
    rg.addColorStop(0, '#ffffff'); rg.addColorStop(0.4, css(accent, 0.9)); rg.addColorStop(1, css(accent, 0));
    g.fillStyle = rg; g.beginPath(); g.arc(x * s, 0, r * 1.6 * s, 0, 7); g.fill();
    g.beginPath(); g.arc(x * s, 0, r * s, 0, 7); paint(css(dark), css(lite), lw * 0.6);
    dot(x, 0, r * 0.48, '#ffffff');
  };

  if (type === 'solar') {
    if (foe) {
      panel([0.32, -0.28, -0.08, -0.98, -0.75, -0.98, -0.45, -0.28], 4, 3);
      if (tier >= 2) both([0.75, -0.14, 0.5, -0.5, 0.36, -0.2], wing);
      seg(-0.1, -0.2, -0.1, -0.3, css(lite), lw * 1.5); seg(-0.1, 0.2, -0.1, 0.3, css(lite), lw * 1.5);
      nozzle(); P([1.0, 0, 0.2, -0.22, -0.7, -0.22, -0.92, -0.09, -0.92, 0.09, -0.7, 0.22, 0.2, 0.22]); paint(spine());
      seg(-0.62, -0.12, 0.18, -0.12, css(dark, 0.7), lw * 0.45); seg(-0.62, 0.12, 0.18, 0.12, css(dark, 0.7), lw * 0.45);
      seg(-0.55, 0, 0.12, 0, css(lite, 0.55), lw * 0.45);
      if (tier >= 3) reactorCore(-0.45, 0.16);
      canopy(0.36, 0.22, 0.062, [255, 90, 70]);
    } else {
      panel([0.2, -0.3, 0.2, -0.98, -0.6, -0.98, -0.6, -0.3], 4, 3);
      if (tier >= 2) panel([0.62, -0.26, 0.62, -0.66, 0.28, -0.66, 0.28, -0.26], 2, 2);
      seg(-0.2, -0.2, -0.2, -0.3, css(lite), lw * 1.5); seg(-0.2, 0.2, -0.2, 0.3, css(lite), lw * 1.5);
      nozzle(); P([0.98, 0, 0.4, -0.2, -0.75, -0.2, -0.9, -0.08, -0.9, 0.08, -0.75, 0.2, 0.4, 0.2]); paint(spine());
      seg(-0.68, -0.11, 0.32, -0.11, css(dark, 0.65), lw * 0.45); seg(-0.68, 0.11, 0.32, 0.11, css(dark, 0.65), lw * 0.45);
      if (tier >= 3) reactorCore(-0.5, 0.15);
      seg(-0.6, 0, 0.2, 0, css(lite, 0.65), lw * 0.5);
      canopy(0.46, 0.2, 0.085, mixc(C, [120, 220, 255], 0.5));
    }
  } else if (foe) {
    if (tier >= 2) both([-0.6, -0.5, -1.02, -0.72, -0.72, -0.3], wing);
    both([0.25, -0.26, 0.62, -0.9, 0.98, -0.72, 0.72, -1.0, -0.62, -0.52, -0.5, -0.2], wing);
    seg(0.0, -0.45, 0.62, -0.84, css(accent, 0.85), lw * 0.85); seg(0.0, 0.45, 0.62, 0.84, css(accent, 0.85), lw * 0.85);
    seg(-0.35, -0.34, 0.25, -0.58, css(dark, 0.7), lw * 0.45); seg(-0.35, 0.34, 0.25, 0.58, css(dark, 0.7), lw * 0.45);
    nozzle(); P([1.0, 0, 0.3, -0.24, -0.6, -0.3, -0.82, -0.14, -0.68, 0, -0.82, 0.14, -0.6, 0.3, 0.3, 0.24]); paint(spine());
    if (tier >= 3) { both([0.3, -0.24, 0.78, -0.4, 0.48, -0.12], wing); reactorCore(-0.35, 0.12); }
    seg(-0.5, 0, 0.15, 0, css(lite, 0.65), lw * 0.5);
    dot(-0.18, -0.14, 0.032, css(accent, 0.9)); dot(-0.18, 0.14, 0.032, css(accent, 0.9));
    canopy(0.4, 0.24, 0.062, [255, 80, 60]);
  } else {
    if (tier >= 2) both([-0.55, -0.24, -0.98, -0.44, -0.82, -0.13], wing);
    both([0.18, -0.2, -0.42, -0.95, -0.72, -0.92, -0.5, -0.2], wing);
    seg(-0.08, -0.36, -0.52, -0.86, css(accent, 0.85), lw * 0.85); seg(-0.08, 0.36, -0.52, 0.86, css(accent, 0.85), lw * 0.85);
    seg(-0.28, -0.32, -0.6, -0.74, css(dark, 0.65), lw * 0.45); seg(-0.28, 0.32, -0.6, 0.74, css(dark, 0.65), lw * 0.45);
    if (tier >= 2) for (const sgn of [-1, 1]) { g.beginPath(); g.rect(-0.48 * s, (sgn * 0.58 - 0.05) * s, 0.62 * s, 0.1 * s); paint(css(dark), css(lite), lw * 0.6); dot(0.14, sgn * 0.58, 0.035, css(accent, 0.9)); }
    nozzle(); P([1.05, 0, 0.4, -0.17, -0.55, -0.24, -0.82, -0.13, -0.82, 0.13, -0.55, 0.24, 0.4, 0.17]); paint(spine());
    if (tier >= 3) { both([0.64, -0.1, 0.38, -0.44, 0.24, -0.15], wing); reactorCore(-0.42, 0.12); }
    seg(-0.55, 0, 0.18, 0, css(lite, 0.7), lw * 0.5);
    dot(-0.15, -0.12, 0.03, css(accent, 0.85)); dot(-0.15, 0.12, 0.03, css(accent, 0.85));
    canopy(0.44, 0.2, 0.085, mixc(C, [120, 220, 255], 0.35));
  }
}

export function shipCanvas(o, px = 128) {
  const c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d');
  g.translate(px / 2, px / 2); paintShip(g, { ...o, s: px * 0.44 }); return c;
}
const urlCache = new Map();
/** <img> tag of a ship definition for menus. */
export function shipImg(def, { foe = false, px = 64, cls = '' } = {}) {
  const o = { type: def.type, color: def.counter?.color || '#7cffb2', foe, tier: shipTier(def) }, key = JSON.stringify(o) + px;
  if (!urlCache.has(key)) {
    if (urlCache.size >= 100) urlCache.delete(urlCache.keys().next().value);
    const hi = shipCanvas(o, px * 2), glow = document.createElement('canvas'); glow.width = glow.height = px * 2; const g = glow.getContext('2d');
    g.shadowColor = o.color; g.shadowBlur = px * 0.14; g.drawImage(hi, 0, 0); urlCache.set(key, glow.toDataURL());
  }
  return `<img class="shipimg ${cls}" src="${urlCache.get(key)}" width="${px}" height="${px}" alt="">`;
}

/** A shaded planet on its own canvas. Returns { c, size, cx, cy } in CSS pixels (canvas is 2x). */
export function planetCanvas(R, { a = '#ffb36b', b = '#b0462a', d = '#2a0f1e', ring = false, bands = 16, halo = 'rgba(255,170,110,0.3)' } = {}) {
  const pad = ring ? R * 1.2 : R * 0.45, size = R * 2 + pad * 2, c = document.createElement('canvas'), k = 2;
  c.width = c.height = size * k; const g = c.getContext('2d'); g.scale(k, k);
  const cx = size / 2, cy = size / 2, tilt = -0.35, r = Math.random;
  const rings = (front) => {
    g.save(); g.translate(cx, cy); g.rotate(tilt); g.beginPath(); g.rect(-R * 3, front ? 0 : -R * 3, R * 6, R * 3); g.clip();
    for (const [rr, w, col] of [[1.3, 0.08, 'rgba(255,230,190,0.28)'], [1.44, 0.06, 'rgba(255,205,145,0.52)'], [1.62, 0.14, 'rgba(215,175,255,0.28)'], [1.86, 0.05, 'rgba(255,240,210,0.45)'], [2.0, 0.04, 'rgba(180,210,255,0.2)']]) { g.strokeStyle = col; g.lineWidth = R * w; g.beginPath(); g.ellipse(0, 0, R * rr, R * rr * 0.26, 0, 0, 7); g.stroke(); }
    g.restore();
  };
  const hg = g.createRadialGradient(cx, cy, R * 0.88, cx, cy, R * 1.38); hg.addColorStop(0, halo); hg.addColorStop(0.5, halo.replace(/[\d.]+\)$/, '0.12)')); hg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = hg; g.beginPath(); g.arc(cx, cy, R * 1.38, 0, 7); g.fill();
  if (ring) rings(false);
  g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip();
  const body = g.createRadialGradient(cx - R * 0.45, cy - R * 0.5, R * 0.08, cx, cy, R * 1.15); body.addColorStop(0, a); body.addColorStop(0.48, b); body.addColorStop(1, d); g.fillStyle = body; g.fillRect(cx - R, cy - R, R * 2, R * 2);
  g.translate(cx, cy); g.rotate(tilt);
  for (let i = 0; i < bands; i++) { g.fillStyle = ['rgba(255,255,255,', 'rgba(30,10,40,', 'rgba(255,220,160,'][i % 3] + (0.04 + r() * 0.11) + ')'; g.beginPath(); g.ellipse((r() - 0.5) * R * 0.2, (r() * 2 - 1) * R, R * 1.3, R * (0.02 + r() * 0.09), 0, 0, 7); g.fill(); }
  // subtle storm eye on larger gas giants
  if (R > 80) { g.fillStyle = 'rgba(255,225,185,0.18)'; g.beginPath(); g.ellipse(-R * 0.25, R * 0.22, R * 0.18, R * 0.085, 0.1, 0, 7); g.fill(); }
  g.rotate(-tilt); g.translate(-cx, -cy);
  // atmospheric limb scatter on sunlit side
  const atm = g.createRadialGradient(cx - R * 0.2, cy - R * 0.2, R * 0.65, cx, cy, R);
  atm.addColorStop(0, 'rgba(255,255,255,0)'); atm.addColorStop(0.82, 'rgba(255,255,255,0)'); atm.addColorStop(1, 'rgba(255,245,230,0.34)');
  g.fillStyle = atm; g.fillRect(cx - R, cy - R, R * 2, R * 2);
  const sh = g.createLinearGradient(cx - R * 0.58, cy - R * 0.58, cx + R * 0.88, cy + R * 0.88); sh.addColorStop(0.28, 'rgba(0,0,10,0)'); sh.addColorStop(0.75, 'rgba(0,0,12,0.72)'); sh.addColorStop(1, 'rgba(0,0,10,0.95)'); g.fillStyle = sh; g.fillRect(cx - R, cy - R, R * 2, R * 2);
  g.restore();
  g.strokeStyle = 'rgba(255,245,230,0.5)'; g.lineWidth = 1.8; g.beginPath(); g.arc(cx, cy, R - 1, Math.PI * 0.92, Math.PI * 1.68); g.stroke();
  if (ring) rings(true);
  return { c, size, cx, cy };
}

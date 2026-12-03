import { Application, Container, Graphics, Text, Sprite, Texture, TilingSprite, DisplacementFilter } from 'pixi.js';
import { COLS, ROWS, SIZE, hexToPixel, pixelToHex, inBounds, line } from '../engine/hex.js';
import { hpLeft, hpMax } from '../engine/combat.js';
import { shipCanvas, shipTier, enginesOf, lightsOf, planetCanvas } from './shipart.js';
import { sfx } from './sound.js';
import { settings } from './storage.js';

// Beams green, solar weapons yellow, WLTB red (designer request)
const FORM_COLOR = { photon: 0x6fc3ff, beam: 0x39ff6a, beamlong: 0x7dff4a, disperser: 0xff9f40, plasma: 0xd06bff, cannon: 0xfff0b0, wltb: 0xff2a2a, flare: 0xffd21f, sunburst: 0xfff04a, rocket: 0xffffff, nuke: 0xffffff };
const BEAMS = ['beam', 'beamlong', 'flare', 'sunburst', 'wltb', 'disperser'];
const hexColor = (s) => parseInt(s.replace('#', ''), 16);
const corners = (x, y, s = SIZE) => { const p = []; for (let i = 0; i < 6; i++) { const a = (Math.PI / 3) * i; p.push(x + s * Math.cos(a), y + s * Math.sin(a)); } return p; };
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];
const lerpAng = (a, b, k) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * k; };
const mix = (c1, c2, k) => { const r = ((c1 >> 16) & 255) * (1 - k) + ((c2 >> 16) & 255) * k, g = ((c1 >> 8) & 255) * (1 - k) + ((c2 >> 8) & 255) * k, b = (c1 & 255) * (1 - k) + (c2 & 255) * k; return (r << 16) | (g << 8) | b; };

/* ---------- procedural textures ---------- */
function starTexture(size, n, rMin, rMax, aMin, aMax, bright) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  for (let i = 0; i < n; i++) {
    const x = Math.random() * size, y = Math.random() * size, r = rnd(rMin, rMax), a = rnd(aMin, aMax);
    g.fillStyle = pick(['#ffffff', '#ffffff', '#cfe6ff', '#fff0d0', '#d8fff0']); g.globalAlpha = a; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    if (bright && r > rMax * 0.8) { g.globalAlpha = a * 0.3; g.fillRect(x - r * 4, y - 0.4, r * 8, 0.8); g.fillRect(x - 0.4, y - r * 4, 0.8, r * 8); }
  }
  return Texture.from(c);
}
function nebulaTexture(w, h) {
  const s = 0.5, c = document.createElement('canvas'); c.width = w * s; c.height = h * s; const g = c.getContext('2d');
  g.globalCompositeOperation = 'lighter';
  const cols = ['rgba(110,40,200,', 'rgba(20,110,170,', 'rgba(190,40,120,', 'rgba(30,160,110,', 'rgba(80,60,210,'];
  for (let k = 0; k < 7; k++) {
    const col = pick(cols), fx = rnd(0.05, 0.95), fy = rnd(0.05, 0.95), fr = rnd(0.25, 0.5);
    for (let i = 0; i < 22; i++) {
      const x = (fx + rnd(-0.15, 0.15)) * c.width, y = (fy + rnd(-0.15, 0.15)) * c.height, r = fr * c.width * rnd(0.15, 0.5);
      const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col + rnd(0.03, 0.06) + ')'); gr.addColorStop(1, col + '0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
  }
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 50; i++) { const x = rnd(0, c.width), y = rnd(0, c.height), r = rnd(15, 70); const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(2,3,10,0.4)'); gr.addColorStop(1, 'rgba(2,3,10,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  return Texture.from(c);
}
function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return Texture.from(c);
}

function shockTexture() {
  // Displacement map of an outward-pushing ring (red = x offset, green = y offset, 128 = none)
  const n = 128, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), img = g.createImageData(n, n), d = img.data;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = ((x + 0.5) / n) * 2 - 1, dy = ((y + 0.5) / n) * 2 - 1, r = Math.hypot(dx, dy), i = (y * n + x) * 4;
    const m = r > 0.5 && r < 1 ? Math.sin(((r - 0.5) / 0.5) * Math.PI) : 0, a = Math.atan2(dy, dx);
    d[i] = 128 + 127 * m * Math.cos(a); d[i + 1] = 128 + 127 * m * Math.sin(a); d[i + 2] = 128; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); return Texture.from(c);
}
function dustTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  for (let i = 0; i < 26; i++) { const x = Math.random() * 512, y = Math.random() * 512, r = rnd(1, 2.6); const gr = g.createRadialGradient(x, y, 0, x, y, r * 3); gr.addColorStop(0, 'rgba(190,225,255,0.5)'); gr.addColorStop(1, 'rgba(190,225,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * 3, 0, 7); g.fill(); }
  return Texture.from(c);
}
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

export class Board {
  async init(el, handlers) {
    this.el = el; this.h = handlers;
    this.app = new Application();
    await this.app.init({ resizeTo: el, background: 0x02030a, antialias: true, autoDensity: true, resolution: Math.min(window.devicePixelRatio || 1, 2) });
    el.appendChild(this.app.canvas);
    this.glowTex = glowTexture();
    // Parallax star layers live outside the world so they scroll slower than the board
    this.bg = new Container();
    this.far = new TilingSprite({ texture: starTexture(512, 260, 0.3, 0.9, 0.2, 0.6), width: 10, height: 10 });
    this.near = new TilingSprite({ texture: starTexture(512, 40, 0.8, 1.7, 0.5, 1, true), width: 10, height: 10 });
    this.decor = new Container(); this.buildDecor();
    this.bg.addChild(this.far, this.decor, this.near);
    this.shaker = new Container();
    this.dust = new TilingSprite({ texture: dustTexture(), width: 10, height: 10 }); this.dust.alpha = 0.35; this.dust.blendMode = 'add';
    this.app.stage.addChild(this.bg, this.shaker, this.dust);
    const w = (this.world = new Container());
    this.shaker.addChild(w);
    this.nebula = new Sprite(); this.grid = new Graphics(); this.edge = new Graphics(); this.overlay = new Graphics(); this.rangeG = new Graphics();
    this.reticle = new Graphics(); this.hover = new Graphics(); this.ghost = new Sprite(); this.ghost.anchor.set(0.5); this.ghost.visible = false; this.ghost.alpha = 0.45;
    this.wreck = new Container(); this.tokens = new Container(); this.fx = new Container();
    this.pNorm = new Graphics(); this.pAdd = new Graphics(); this.pAdd.blendMode = 'add';
    this.fxAdd = new Container(); this.fxAdd.blendMode = 'add';
    w.addChild(this.nebula, this.grid, this.edge, this.overlay, this.rangeG, this.reticle, this.hover, this.ghost, this.pNorm, this.wreck, this.tokens, this.fx, this.fxAdd, this.pAdd);
    this.drawStatic();
    this.ships = {}; this.missiles = {}; this.dead = new Set(); this.shielded = {};
    this.parts = []; this.rings = []; this.arcs = []; this.shake = 0; this.time = 0; this.ts = 1; this.slow = 0; this.stop = 0; this.zt = null; this.burns = [];
    try { // refraction shockwave for the big blasts
      this.dispS = new Sprite(shockTexture()); this.dispS.anchor.set(0.5); this.dispS.renderable = false; w.addChild(this.dispS);
      this.dispF = new DisplacementFilter({ sprite: this.dispS, scale: 0 }); this.dispF.resolution = this.app.renderer.resolution;
    } catch { this.dispF = null; }
    this.ovl = document.createElement('div'); this.ovl.className = 'board-ovl'; el.appendChild(this.ovl);
    this.app.ticker.add((tk) => this.tick(Math.min(0.05, tk.deltaMS / 1000)));
    this.setupInput();
  }
  destroy() { try { this.app.destroy(true, { children: true }); } catch {} }

  drawStatic() {
    const last = hexToPixel(COLS - 1, ROWS - 1);
    this.W = last.x + SIZE * 2; this.H = last.y + SIZE * 2;
    const m = 300;
    this.nebula.texture = nebulaTexture(this.W + m * 2, this.H + m * 2);
    this.nebula.position.set(-m, -m); this.nebula.width = this.W + m * 2; this.nebula.height = this.H + m * 2;
    for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) { const p = hexToPixel(c, r); this.grid.poly(corners(p.x, p.y)); }
    this.grid.stroke({ width: 1, color: 0x58c8ff, alpha: 0.16 });
    // brighter sector lines every 10 hexes
    for (let c = 0; c < COLS; c += 10) for (let r = 0; r < ROWS; r++) { const p = hexToPixel(c, r); this.grid.circle(p.x, p.y, 1.2); }
    for (let r = 0; r < ROWS; r += 10) for (let c = 0; c < COLS; c++) { const p = hexToPixel(c, r); this.grid.circle(p.x, p.y, 1.2); }
    this.grid.fill({ color: 0x8fe8ff, alpha: 0.35 });
    for (let c = 0; c < COLS; c += 10) for (let r = 0; r < ROWS; r += 10) {
      const p = hexToPixel(c, r), t = new Text({ text: `${c},${r}`, style: { fill: 0x8fe8ff, fontSize: 9, fontFamily: 'Share Tech Mono, monospace' } });
      t.alpha = 0.5; t.anchor.set(0.5); t.position.set(p.x, p.y); this.grid.addChild(t);
    }
    // glowing sector boundary with corner brackets
    const e = this.edge, W = this.W, H = this.H, k = 60;
    e.roundRect(-6, -6, W + 12, H + 12, 10).stroke({ width: 10, color: 0x2bd4ff, alpha: 0.06 }).roundRect(-6, -6, W + 12, H + 12, 10).stroke({ width: 1.5, color: 0x58c8ff, alpha: 0.4 });
    for (const [x, y, sx, sy] of [[-10, -10, 1, 1], [W + 10, -10, -1, 1], [-10, H + 10, 1, -1], [W + 10, H + 10, -1, -1]]) e.moveTo(x + sx * k, y).lineTo(x, y).lineTo(x, y + sy * k).stroke({ width: 3, color: 0x8fe8ff, alpha: 0.85 });
  }

  /* ---------- far-away scenery that drifts with parallax ---------- */
  buildDecor() {
    const sun = new Container();
    for (const [sz, a, tint] of [[760, 0.28, 0xff9a4a], [340, 0.5, 0xffc070], [120, 1, 0xfff4d0]]) { const s = new Sprite(this.glowTex); s.anchor.set(0.5); s.width = s.height = sz; s.alpha = a; s.tint = tint; s.blendMode = 'add'; sun.addChild(s); }
    const flare = new Graphics(); flare.rect(-300, -0.75, 600, 1.5).fill({ color: 0xffe0b0, alpha: 0.4 }).rect(-0.75, -130, 1.5, 260).fill({ color: 0xffe0b0, alpha: 0.3 }); flare.blendMode = 'add'; sun.addChild(flare);
    const mk = (R, o) => { const p = planetCanvas(R, o), s = new Sprite(Texture.from(p.c)); s.anchor.set(0.5); s.width = s.height = p.size; return s; };
    this.sun = sun; this.giant = mk(170, { ring: true }); this.moon = mk(34, { a: '#cfd8e6', b: '#6a7890', d: '#141a26', bands: 5, halo: 'rgba(170,200,255,0.25)' });
    this.giant.alpha = 0.6; this.moon.alpha = 0.8; this.decor.addChild(sun, this.giant, this.moon);
  }

  /* ---------- per-frame: parallax, pulses, particles, shake ---------- */
  tick(rdt) {
    // time scale: brief hit-stop on impacts, slow motion on a kill
    if (this.stop > 0) { this.stop -= rdt; this.ts = 0.06; } else if (this.slow > 0) { this.slow -= rdt; this.ts = 0.28; } else this.ts = Math.min(1, this.ts + rdt * 2.5);
    const dt = rdt * this.ts;
    this.time += dt;
    if (this.zt) { const cur = this.world.scale.x, f = Math.pow(this.zt.s / cur, Math.min(1, rdt * 14)); this.zoomAt(this.zt.cx, this.zt.cy, f, true); if (Math.abs(this.zt.s / this.world.scale.x - 1) < 0.003) this.zt = null; }
    const sw = this.app.screen.width, sh = this.app.screen.height, w = this.world;
    for (const L of [this.far, this.near]) { if (L.width !== sw) L.width = sw; if (L.height !== sh) L.height = sh; }
    this.far.tilePosition.set(w.x * 0.08 - this.time * 2, w.y * 0.08);
    this.near.tilePosition.set(w.x * 0.22 - this.time * 5, w.y * 0.22);
    if (this.dust.width !== sw) this.dust.width = sw; if (this.dust.height !== sh) this.dust.height = sh;
    this.dust.tilePosition.set(w.x * 1.35 - this.time * 9, w.y * 1.35 + this.time * 3);
    this.decor.position.set(w.x * 0.12, w.y * 0.12);
    this.sun.position.set(sw * 0.86 + 40, sh * 0.1); this.sun.children[3].rotation = 0.25; this.sun.scale.set(1 + 0.03 * Math.sin(this.time * 0.7));
    this.giant.position.set(sw * 0.06 + 20, sh * 0.96 + 80); this.moon.position.set(sw * 0.32 + Math.cos(this.time * 0.05) * 60, sh * 0.8 + Math.sin(this.time * 0.05) * 20 + 80);
    if (this.sh) { const S = this.sh; S.t += dt; const k = Math.min(1, S.t / S.dur), e = 1 - (1 - k) * (1 - k); this.dispS.width = this.dispS.height = 2 * S.R * e + 8; this.dispF.scale.set(S.str * (1 - k) * w.scale.x); if (k >= 1) { w.filters = null; this.sh = null; } }
    this.overlay.alpha = 0.75 + 0.25 * Math.sin(this.time * 4);
    this.reticle.rotation += dt * 0.8; this.reticle.scale.set(1 + 0.06 * Math.sin(this.time * 6));
    for (const side in this.ships) {
      const t = this.ships[side];
      const ph = side === 'ai' ? 1.5 : 0;
      t.glow.alpha = 0.45 + 0.15 * Math.sin(this.time * 2.5 + ph);
      t.body.y = Math.sin(this.time * 1.7 + ph) * 1.1; t.body.x = Math.cos(this.time * 1.1 + ph) * 0.6;
      const on = (this.time * 1.2 + ph) % 1 < 0.18; for (const l of t.lights) l.alpha = on ? 1 : 0.15;
      const f = t.hpFrac ?? 1;
      if (t.visible && f < 0.6) { // battle damage: smoke, then fire and arcing
        if (Math.random() < dt * (f < 0.3 ? 16 : 6)) this.emit('smoke', t.x, t.y, 1, { jit: 6, vmin: 4, vmax: 18, lmin: 0.8, lmax: 1.7, rmin: 2.5, rmax: 5, drag: 0.975 });
        if (f < 0.3 && Math.random() < dt * 14) this.emit('glow', t.x, t.y, 1, { jit: 6, color: [0xff7a2a, 0xffc060, 0xff4a1a], vmin: 6, vmax: 34, lmin: 0.25, lmax: 0.6, rmin: 1.5, rmax: 3.2 });
        if (Math.random() < dt * (f < 0.3 ? 3 : 0.8)) { const pts = [], a = rnd(0, 6.28); let x = t.x + rnd(-6, 6), y = t.y + rnd(-6, 6); for (let i = 0; i < 5; i++) { pts.push(x, y); x += Math.cos(a) * 5 + rnd(-5, 5); y += Math.sin(a) * 5 + rnd(-5, 5); } this.arcs.push({ pts, life: 0.12 }); this.emit('streak', t.x, t.y, 3, { color: [0xbfe8ff, 0xffffff], vmin: 60, vmax: 160, lmin: 0.15, lmax: 0.3, rmin: 1, rmax: 1.5 }); }
      }
      t.ring.rotation += dt * (side === 'ai' ? -0.6 : 0.6);
      t.body.rotation = lerpAng(t.body.rotation, t.face, Math.min(1, dt * 12));
      t.thrust = Math.max(0.18, t.thrust - dt * 1.5);
      for (const fl of t.flames) fl.scale.set(t.thrust * (0.8 + Math.random() * 0.4), 0.8 + Math.random() * 0.25);
      t.shield.alpha = Math.max(0, t.shield.alpha - dt * 2); t.shield.scale.set(1 + (1 - t.shield.alpha) * 0.15);
      if (t.shimmer) t.shimmer.alpha = this.shielded[side] ? (0.12 + 0.08 * Math.sin(this.time * 3.2 + ph)) : 0;
    }
    for (const id in this.missiles) { const m = this.missiles[id]; m.blink.alpha = Math.sin(this.time * 12 + +id) > 0 ? 1 : 0.2; const k = (this.time * 1.4 + +id * 0.3) % 1; m.warn.scale.set(0.4 + k * 1.3); m.warn.alpha = (1 - k) * 0.9; }
    for (const p of this.wreck.children) { p.x += p.vx * dt; p.y += p.vy * dt; p.rotation += p.vr * dt; p.vx *= 0.995; p.vy *= 0.995; }
    for (const B of this.burns) { B.t -= dt; if (Math.random() < dt * 20) this.emit('glow', B.x, B.y, 1, { jit: B.r, color: [0xff7a2a, 0xffc060, 0xff3a1a], vmin: 4, vmax: 40, lmin: 0.4, lmax: 1.1, rmin: 1.5, rmax: 3.5 }); if (Math.random() < dt * 8) this.emit('smoke', B.x, B.y, 1, { jit: B.r, vmin: 4, vmax: 22, lmin: 1, lmax: 2.2, rmin: 4, rmax: 9, drag: 0.98 }); }
    this.burns = this.burns.filter((B) => B.t > 0);
    // particles
    const pa = this.pAdd, pn = this.pNorm; pa.clear(); pn.clear();
    for (const p of this.parts) {
      p.life -= dt; if (p.life <= 0) continue;
      p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= p.drag; p.vy *= p.drag;
      const k = p.life / p.max;
      if (p.kind === 'smoke') { pn.circle(p.x, p.y, p.r * (1.8 - k)).fill({ color: 0x55606a, alpha: 0.28 * k }); }
      else if (p.kind === 'debris') { pn.rect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r).fill({ color: mix(0x7a8a99, 0x111111, 1 - k), alpha: k }); pa.circle(p.x, p.y, p.r * 0.6).fill({ color: 0xff8a3a, alpha: k * 0.6 }); }
      else if (p.kind === 'streak') { pa.moveTo(p.x, p.y).lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04).stroke({ width: p.r, color: p.color, alpha: k }); }
      else pa.circle(p.x, p.y, p.r * (0.4 + k * 0.6)).fill({ color: p.color, alpha: k });
    }
    this.parts = this.parts.filter((p) => p.life > 0);
    for (const a of this.arcs) { a.life -= dt; pa.moveTo(a.pts[0], a.pts[1]); for (let i = 2; i < a.pts.length; i += 2) pa.lineTo(a.pts[i], a.pts[i + 1]); pa.stroke({ width: 1.4, color: 0xcfeeff, alpha: 0.9 }); }
    this.arcs = this.arcs.filter((a) => a.life > 0);
    for (const r of this.rings) {
      r.t += dt; const k = Math.min(1, r.t / r.dur), e = 1 - Math.pow(1 - k, 3);
      pa.circle(r.x, r.y, r.r * e).stroke({ width: (r.w * (1 - k) + 1) * 2.6, color: r.color, alpha: (1 - k) * r.a * 0.22 }).circle(r.x, r.y, r.r * e).stroke({ width: r.w * (1 - k) * 0.45 + 1, color: r.color, alpha: (1 - k) * r.a });
      if (r.fill) pa.circle(r.x, r.y, r.r * e * 0.9).fill({ color: r.color, alpha: (1 - k) * 0.12 });
    }
    this.rings = this.rings.filter((r) => r.t < r.dur);
    // screen shake
    if (this.shake > 0.1) { this.shaker.position.set(rnd(-1, 1) * this.shake, rnd(-1, 1) * this.shake); this.shake *= Math.pow(0.0015, rdt); }
    else if (this.shake) { this.shake = 0; this.shaker.position.set(0, 0); }
  }
  emit(kind, x, y, n, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = o.dir != null ? o.dir + rnd(-(o.spread ?? 0.5), o.spread ?? 0.5) : rnd(0, 6.283), v = rnd(o.vmin ?? 30, o.vmax ?? 200), life = rnd(o.lmin ?? 0.3, o.lmax ?? 0.9);
      this.parts.push({ kind, x: x + rnd(-(o.jit || 0), o.jit || 0), y: y + rnd(-(o.jit || 0), o.jit || 0), vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, r: rnd(o.rmin ?? 1, o.rmax ?? 2.5), color: Array.isArray(o.color) ? pick(o.color) : o.color ?? 0xffc070, drag: o.drag ?? 0.94 });
    }
  }
  ring(x, y, r, o = {}) { this.rings.push({ x, y, r, t: 0, dur: o.dur ?? 0.5, w: o.w ?? 4, color: o.color ?? 0xffd9a0, a: o.a ?? 0.9, fill: o.fill }); }
  flash(x, y, r, color = 0xffffff, ms = 250) {
    const s = new Sprite(this.glowTex); s.anchor.set(0.5); s.tint = color; s.blendMode = 'add'; s.position.set(x, y); s.width = s.height = r * 2; this.fxAdd.addChild(s);
    this.tween(ms, (k) => { s.alpha = 1 - k; s.scale.set((r * 2 / 64) * (1 + k * 0.5)); }).then(() => s.destroy());
  }
  bump(n) { if (settings.reduceShake) return; this.shake = Math.max(this.shake, n); }
  hitStop(s = 0.07) { if (!settings.fast) this.stop = Math.max(this.stop, s); }
  shock(x, y, R, dur = 0.8, str = 40) { if (!this.dispF) return; this.sh = { R, t: 0, dur, str }; this.dispS.position.set(x, y); this.dispS.width = this.dispS.height = 8; this.world.filters = [this.dispF]; }
  screenFlash(kind, ms = 400, peak = 0.7) { try { this.ovl.className = 'board-ovl ' + kind; this.ovl.animate([{ opacity: peak }, { opacity: 0 }], { duration: settings.fast ? ms * 0.5 : ms, easing: 'ease-out' }); } catch {} }
  implode(x, y, n, color) { for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), r = rnd(14, 30), life = rnd(0.12, 0.2); this.parts.push({ kind: 'glow', x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, vx: (-Math.cos(a) * r) / life, vy: (-Math.sin(a) * r) / life, life, max: life, r: rnd(1, 2.2), color, drag: 1 }); } }
  /** A sonar-style pulse from a ship, used to mark whose turn it is. */
  ping(side) { const t = this.ships[side]; if (!t || !t.visible) return; const col = side === 'ai' ? 0xff5a5a : 0x5af090; this.ring(t.x, t.y, SIZE * 4.5, { color: col, dur: 0.8, w: 3, a: 0.8 }); this.tween(180, () => {}).then(() => this.ring(t.x, t.y, SIZE * 4.5, { color: col, dur: 0.8, w: 2, a: 0.5 })); }

  setupInput() {
    const c = this.app.canvas, w = this.world;
    let down = null, moved = false;
    const toHex = (e) => { const r = c.getBoundingClientRect(); return pixelToHex((e.clientX - r.left - w.x) / w.scale.x, (e.clientY - r.top - w.y) / w.scale.y); };
    const pointers = new Map(); let pinch = null;
    c.addEventListener('pointerdown', (e) => {
      pointers.set(e.pointerId, e); c.setPointerCapture(e.pointerId);
      if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), s: w.scale.x }; down = null; return; }
      down = { x: e.clientX, y: e.clientY, wx: w.x, wy: w.y }; moved = false;
    });
    c.addEventListener('pointermove', (e) => {
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, e);
      if (pinch && pointers.size === 2) { const [a, b] = [...pointers.values()]; const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); this.zoomAt((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2, (pinch.s * d / pinch.d) / w.scale.x); return; }
      if (down) { const dx = e.clientX - down.x, dy = e.clientY - down.y; if (Math.abs(dx) + Math.abs(dy) > 5) moved = true; if (moved) { w.x = down.wx + dx; w.y = down.wy + dy; this.clamp(); } }
      const h = toHex(e); this.showHover(inBounds(h) ? h : null); this.h.onHover?.(inBounds(h) ? h : null);
    });
    const up = (e) => { pointers.delete(e.pointerId); if (pointers.size < 2) pinch = null; if (down && !moved) { const h = toHex(e); if (inBounds(h)) this.h.onClick?.(h); } down = null; };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('pointerleave', () => { this.showHover(null); this.h.onHover?.(null); });
    c.addEventListener('wheel', (e) => { e.preventDefault(); this.zoomTo(e.clientX, e.clientY, e.deltaY < 0 ? 1.25 : 1 / 1.25); }, { passive: false });
  }
  zoomTo(cx, cy, f) { const base = this.zt ? this.zt.s : this.world.scale.x; this.zt = { cx, cy, s: Math.min(3, Math.max(0.25, base * f)) }; }
  zoomAt(cx, cy, f, keep) {
    if (!keep) this.zt = null;
    const w = this.world, r = this.app.canvas.getBoundingClientRect();
    const ns = Math.min(3, Math.max(0.25, w.scale.x * f)); f = ns / w.scale.x;
    const px = cx - r.left, py = cy - r.top;
    w.x = px - (px - w.x) * f; w.y = py - (py - w.y) * f; w.scale.set(ns); this.clamp();
  }
  zoomBy(f) { const r = this.app.canvas.getBoundingClientRect(); this.zoomTo(r.left + r.width / 2, r.top + r.height / 2, f); }
  /** Ease the camera so world point (px,py) is centred, optionally changing zoom. */
  panTo(px, py, scale, ms = 450) {
    const w = this.world; this.zt = null;
    const s0 = w.scale.x, s1 = scale ?? s0, x0 = w.x, y0 = w.y, sw = this.app.screen.width, sh = this.app.screen.height;
    const t = this.clampXY(sw / 2 - px * s1, sh / 2 - py * s1, s1);
    return this.tween(ms, (k) => { const e = ease(k); w.scale.set(s0 + (s1 - s0) * e); w.x = x0 + (t.x - x0) * e; w.y = y0 + (t.y - y0) * e; });
  }
  camSave() { const w = this.world; return { x: w.x, y: w.y, s: w.scale.x }; }
  /** Glide back to a saved view (after the camera pulled out to follow a long shot). */
  camRestore(c) {
    const w = this.world, x0 = w.x, y0 = w.y, s0 = w.scale.x; this.zt = null;
    if (Math.abs(x0 - c.x) + Math.abs(y0 - c.y) < 2 && Math.abs(s0 - c.s) < 0.005) return Promise.resolve();
    return this.tween(420, (k) => { const e = ease(k); w.scale.set(s0 + (c.s - s0) * e); w.x = x0 + (c.x - x0) * e; w.y = y0 + (c.y - y0) * e; });
  }
  glideTo(h, scale) { const p = hexToPixel(h.col, h.row); return this.panTo(p.x, p.y, scale, 500); }
  /** If any of these hexes is off-screen, glide (and zoom out if needed) until all are in view. */
  async ensure(...hexes) {
    const w = this.world, sw = this.app.screen.width, sh = this.app.screen.height, m = Math.min(90, sw * 0.12), pts = hexes.filter(Boolean).map((h) => hexToPixel(h.col, h.row));
    if (!pts.length) return;
    if (pts.every((p) => { const x = p.x * w.scale.x + w.x, y = p.y * w.scale.y + w.y; return x > m && x < sw - m && y > m && y < sh - m; })) return;
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y), bw = Math.max(...xs) - Math.min(...xs), bh = Math.max(...ys) - Math.min(...ys);
    const s = Math.max(0.3, Math.min(w.scale.x, (sw - 2 * m - 30) / Math.max(1, bw), (sh - 2 * m - 30) / Math.max(1, bh)));
    await this.panTo((Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2, s, 380);
  }
  centerOn(h, scale) {
    const w = this.world; this.zt = null; if (scale) w.scale.set(scale);
    const p = hexToPixel(h.col, h.row);
    w.x = this.app.screen.width / 2 - p.x * w.scale.x; w.y = this.app.screen.height / 2 - p.y * w.scale.y;
    this.clamp();
  }
  clampXY(x, y, sc) {
    const sw = this.app.screen.width, sh = this.app.screen.height, m = 40, mw = this.W * sc, mh = this.H * sc;
    return { x: mw + 2 * m < sw ? (sw - mw) / 2 : Math.min(m, Math.max(sw - mw - m, x)), y: mh + 2 * m < sh ? (sh - mh) / 2 : Math.min(m, Math.max(sh - mh - m, y)) };
  }
  clamp() { const w = this.world, t = this.clampXY(w.x, w.y, w.scale.x); w.x = t.x; w.y = t.y; }
  fitAll() { this.zt = null; const s = Math.min(this.app.screen.width / this.W, this.app.screen.height / this.H) * 0.95; this.world.scale.set(s); this.world.x = (this.app.screen.width - this.W * s) / 2; this.world.y = (this.app.screen.height - this.H * s) / 2; }

  showHover(h) {
    this.hover.clear(); this.ghost.visible = false; if (!h) return;
    const p = hexToPixel(h.col, h.row); this.hover.poly(corners(p.x, p.y)).fill({ color: 0xffffff, alpha: 0.06 }).stroke({ width: 2, color: 0xffffff, alpha: 0.7 });
    if (this.reach?.has(h.col + ',' + h.row) && this.posH && this.ghost.texture) { // flight-path preview
      const path = line(this.posH, h); let prev = hexToPixel(path[0].col, path[0].row);
      for (let i = 1; i < path.length; i++) { const q = hexToPixel(path[i].col, path[i].row), a = Math.atan2(q.y - prev.y, q.x - prev.x), mx = (q.x + prev.x) / 2, my = (q.y + prev.y) / 2; this.hover.poly([mx + Math.cos(a) * 5, my + Math.sin(a) * 5, mx + Math.cos(a + 2.5) * 5, my + Math.sin(a + 2.5) * 5, mx + Math.cos(a - 2.5) * 5, my + Math.sin(a - 2.5) * 5]).fill({ color: 0x8affb2, alpha: 0.85 }); this.ghost.rotation = a; prev = q; }
      this.ghost.position.set(p.x, p.y); this.ghost.visible = true;
    }
  }
  setReachable(list) {
    this.overlay.clear(); this.reach = new Set((list || []).map((h) => h.col + ',' + h.row)); this.ghost.visible = false; if (!list?.length) return;
    for (const h of list) { const p = hexToPixel(h.col, h.row); this.overlay.poly(corners(p.x, p.y, SIZE - 1.5)); }
    this.overlay.fill({ color: 0x2bd46b, alpha: 0.12 }).stroke({ width: 1, color: 0x5af090, alpha: 0.35 });
  }
  setRange(center, r, color = 0xffc94a, target) {
    this.rangeG.clear(); this.reticle.clear();
    if (target) {
      const t = hexToPixel(target.col, target.row), R = SIZE * 1.15, g = this.reticle;
      g.position.set(t.x, t.y);
      for (let i = 0; i < 4; i++) { const a = (Math.PI / 2) * i + 0.25; g.moveTo(Math.cos(a) * R, Math.sin(a) * R).arc(0, 0, R, a, a + Math.PI / 2 - 0.5); }
      g.stroke({ width: 2, color: 0xff5a5a, alpha: 0.95 });
      for (let i = 0; i < 4; i++) { const a = (Math.PI / 2) * i + Math.PI / 4; g.moveTo(Math.cos(a) * (R + 7), Math.sin(a) * (R + 7)).lineTo(Math.cos(a) * (R - 3), Math.sin(a) * (R - 3)); }
      g.stroke({ width: 2, color: 0xff8a8a, alpha: 0.9 });
    }
    if (!center || !r || !isFinite(r)) return;
    const p = hexToPixel(center.col, center.row), R = (r + 0.5) * SIZE * Math.sqrt(3);
    this.rangeG.circle(p.x, p.y, R).fill({ color, alpha: 0.04 }).stroke({ width: 6, color, alpha: 0.12 }).circle(p.x, p.y, R).stroke({ width: 1.5, color, alpha: 0.8 });
    for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; this.rangeG.moveTo(p.x + Math.cos(a) * (R - 5), p.y + Math.sin(a) * (R - 5)).lineTo(p.x + Math.cos(a) * R, p.y + Math.sin(a) * R); }
    this.rangeG.stroke({ width: 1, color, alpha: 0.6 });
    if (target) {
      const t = hexToPixel(target.col, target.row), dx = t.x - p.x, dy = t.y - p.y, L = Math.hypot(dx, dy);
      if (L > SIZE) {
        const inRng = L <= R, lcol = inRng ? 0x5af090 : 0xff5a5a, steps = Math.max(4, Math.floor(L / 14));
        for (let i = 0; i < steps; i += 2) {
          const k0 = i / steps, k1 = Math.min(1, (i + 1) / steps);
          this.rangeG.moveTo(p.x + dx * k0, p.y + dy * k0).lineTo(p.x + dx * k1, p.y + dy * k1);
        }
        this.rangeG.stroke({ width: 1.5, color: lcol, alpha: 0.65 });
      }
    }
  }

  /* ---------- ship tokens ---------- */
  makeToken(def, side) {
    const c = new Container(), col = hexColor(def.counter.color), foe = side === 'ai';
    const glow = new Sprite(this.glowTex); glow.anchor.set(0.5); glow.tint = col; glow.width = glow.height = SIZE * 3.6; glow.blendMode = 'add';
    const ring = new Graphics();
    for (let i = 0; i < 6; i++) { const a = (Math.PI / 3) * i + 0.12, R = SIZE * 0.98; ring.moveTo(Math.cos(a) * R, Math.sin(a) * R).arc(0, 0, R, a, a + Math.PI / 3 - 0.24); }
    ring.stroke({ width: 1.5, color: col, alpha: 0.7 });
    const shield = new Graphics(); shield.poly(corners(0, 0, SIZE * 1.15)).fill({ color: 0x6fc3ff, alpha: 0.18 }).stroke({ width: 2, color: 0xaee4ff, alpha: 0.9 }); shield.alpha = 0; shield.blendMode = 'add';
    const shimmer = new Graphics(); shimmer.poly(corners(0, 0, SIZE * 1.08)).stroke({ width: 1.2, color: def.type === 'solar' ? 0xffdf7a : 0x6fc3ff, alpha: 0.9 }); shimmer.alpha = 0; shimmer.blendMode = 'add';
    const hpArc = new Graphics();
    const body = new Container(), U = SIZE * 0.82, tier = shipTier(def), art = { type: def.type, color: def.counter.color, foe, tier };
    const flames = enginesOf(def.type, foe, tier).map(([x, y]) => {
      const fl = new Graphics(), k = tier === 1 ? 1 : 0.75;
      fl.poly([0, -SIZE * 0.16 * k, -SIZE * 0.9, 0, 0, SIZE * 0.16 * k]).fill({ color: foe ? 0xff6a3a : 0x6fdcff, alpha: 0.85 }).poly([0, -SIZE * 0.07 * k, -SIZE * 0.5, 0, 0, SIZE * 0.07 * k]).fill({ color: 0xffffff, alpha: 0.95 });
      fl.position.set(x * U, y * U); fl.blendMode = 'add'; body.addChild(fl); return fl;
    });
    const tex = Texture.from(shipCanvas(art, 160)), hull = new Sprite(tex); hull.anchor.set(0.5); hull.width = hull.height = U / 0.44; body.addChild(hull);
    const lights = lightsOf(def.type, foe).map(([x, y]) => { const l = new Sprite(this.glowTex); l.anchor.set(0.5); l.tint = foe ? 0xff5040 : 0xb0ffd8; l.width = l.height = 9; l.position.set(x * U, y * U); l.blendMode = 'add'; body.addChild(l); return l; });
    if (!foe) { this.ghost.texture = tex; this.ghost.width = this.ghost.height = U / 0.44; }
    const badge = new Container(), t = new Text({ text: def.counter.glyph, style: { fill: col, fontSize: 10, fontWeight: '900', fontFamily: 'Orbitron, monospace' } });
    t.anchor.set(0.5); const bg = new Graphics().circle(0, 0, 8).fill({ color: 0x000000, alpha: 0.85 }).stroke({ width: 1.2, color: col });
    badge.addChild(bg, t); badge.position.set(SIZE * 0.72, SIZE * 0.72);
    c.addChild(glow, ring, hpArc, shimmer, body, shield, badge);
    Object.assign(c, { glow, ring, hpArc, shimmer, body, flames, lights, shield, face: 0, thrust: 0.2, col });
    return c;
  }
  syncShips(b) {
    for (const side of ['human', 'ai']) {
      const S = b.ships[side];
      this.shielded[side] = (S.def.items || []).some((i) => i.id === 'shield' || i.id === 'sunscreen');
      if (side === 'human') this.posH = { ...S.pos };
      if (!this.ships[side]) {
        const tok = (this.ships[side] = this.makeToken(S.def, side)); this.tokens.addChild(tok);
        const o = b.ships[side === 'human' ? 'ai' : 'human'].pos, a = hexToPixel(S.pos.col, S.pos.row), q = hexToPixel(o.col, o.row);
        tok.face = tok.body.rotation = Math.atan2(q.y - a.y, q.x - a.x);
      }
      const p = hexToPixel(S.pos.col, S.pos.row), off = side === 'ai' && S.pos.col === b.ships.human.pos.col && S.pos.row === b.ships.human.pos.row ? 7 : 0;
      this.ships[side].position.set(p.x + off, p.y + off); this.ships[side].alpha = 1;
      const frac = Math.max(0, Math.min(1, hpLeft(S) / hpMax(S)));
      this.ships[side].visible = !this.dead.has(side); this.ships[side].hpFrac = frac;
      const arc = this.ships[side].hpArc;
      if (arc) {
        arc.clear();
        const R = SIZE * 1.18, a0 = -Math.PI * 0.8, span = Math.PI * 1.1;
        arc.moveTo(Math.cos(a0) * R, Math.sin(a0) * R).arc(0, 0, R, a0, a0 + span).stroke({ width: 2.2, color: 0x0b1620, alpha: 0.65 });
        if (frac > 0) {
          const hcol = frac > 0.6 ? 0x39ff8a : frac > 0.3 ? 0xffc94a : 0xff4a4a;
          arc.moveTo(Math.cos(a0) * R, Math.sin(a0) * R).arc(0, 0, R, a0, a0 + span * frac).stroke({ width: 2.2, color: hcol, alpha: 0.9 });
        }
      }
    }
    const ids = new Set(b.missiles.map((m) => m.id));
    for (const [id, g] of Object.entries(this.missiles)) if (!ids.has(+id)) { g.destroy({ children: true }); delete this.missiles[id]; }
    for (const m of b.missiles) {
      if (!this.missiles[m.id]) {
        const g = new Container(), col = m.owner === 'human' ? 0x7cffb2 : 0xff5a5a, body = new Graphics();
        body.poly([9, 0, 4, -3, -6, -3, -9, -6, -8, 0, -9, 6, -6, 3, 4, 3]).fill({ color: 0xdfe6ea }).stroke({ width: 1, color: col });
        body.rect(-2, -3, 3, 6).fill({ color: 0xffd21f });
        const blink = new Graphics().circle(9, 0, 2.2).fill({ color: col }); blink.blendMode = 'add';
        const halo = new Sprite(this.glowTex); halo.anchor.set(0.5); halo.tint = col; halo.width = halo.height = 30; halo.alpha = 0.5; halo.blendMode = 'add';
        const t = new Text({ text: String(m.id), style: { fill: 0xffffff, fontSize: 9, fontFamily: 'Share Tech Mono, monospace', stroke: { color: 0x000000, width: 3 } } }); t.position.set(7, -16);
        const warn = new Graphics().circle(0, 0, SIZE).stroke({ width: 2, color: col, alpha: 0.9 }); warn.blendMode = 'add';
        g.addChild(halo, warn, body, blink, t); Object.assign(g, { body, blink, warn });
        this.tokens.addChild(g); this.missiles[m.id] = g;
      }
      const p = hexToPixel(m.pos.col, m.pos.row); this.missiles[m.id].position.set(p.x, p.y);
    }
  }
  sideAt(x, y) { for (const s in this.ships) { const t = this.ships[s]; if (t.visible && Math.hypot(t.x - x, t.y - y) < SIZE * 0.8) return s; } return null; }
  aim(side, x, y) { const t = this.ships[side]; if (t) t.face = Math.atan2(y - t.y, x - t.x); }

  tween(ms, fn) {
    if (settings.fast) ms = Math.min(ms, ms * 0.3);
    return new Promise((res) => { let t = 0; const tick = (tk) => { t += Math.min(50, tk.deltaMS) * this.ts; const k = Math.min(1, t / ms); fn(k); if (k >= 1) { this.app.ticker.remove(tick); res(); } }; this.app.ticker.add(tick); });
  }
  async animMove(side, path) {
    const tok = this.ships[side]; if (!tok) return;
    sfx.thrust(((path.length - 1) * 70 * (settings.fast ? 0.3 : 1)) / 1000);
    for (let i = 1; i < path.length; i++) {
      const a = hexToPixel(path[i - 1].col, path[i - 1].row), b = hexToPixel(path[i].col, path[i].row);
      tok.face = Math.atan2(b.y - a.y, b.x - a.x); tok.thrust = 1.4;
      await this.tween(70, (k) => {
        tok.position.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k);
        const r = tok.body.rotation; this.emit('glow', tok.x - Math.cos(r) * SIZE * 0.7, tok.y - Math.sin(r) * SIZE * 0.7, 1, { vmin: 5, vmax: 25, lmin: 0.25, lmax: 0.5, rmin: 1.5, rmax: 3, color: side === 'ai' ? [0xff8a4a, 0xffc070] : [0x6fdcff, 0xbff4ff] });
      });
    }
  }
  async animShot(form, from, to, hit) {
    const a0 = hexToPixel(from.col, from.row), b = hexToPixel(to.col, to.row), col = FORM_COLOR[form] ?? 0xffffff;
    const shooter = this.sideAt(a0.x, a0.y); if (shooter) this.aim(shooter, b.x, b.y);
    const ang = Math.atan2(b.y - a0.y, b.x - a0.x), a = { x: a0.x + Math.cos(ang) * SIZE * 0.7, y: a0.y + Math.sin(ang) * SIZE * 0.7 };
    await this.ensure(from, to);
    const beamy = BEAMS.includes(form);
    if (beamy) { // charge-up: energy gathers at the emitter
      this.implode(a.x, a.y, form === 'sunburst' || form === 'wltb' ? 26 : 16, col);
      const ch = new Sprite(this.glowTex); ch.anchor.set(0.5); ch.tint = col; ch.blendMode = 'add'; ch.position.set(a.x, a.y); this.fxAdd.addChild(ch);
      await this.tween(190, (k) => { ch.width = ch.height = 6 + k * 26; ch.alpha = 0.4 + k * 0.6; }); ch.destroy();
    }
    sfx.shot(form);
    const ex = hit ? b.x : b.x + (Math.random() - 0.5) * 60, ey = hit ? b.y : b.y + (Math.random() - 0.5) * 60;
    const g = new Graphics(); this.fxAdd.addChild(g);
    this.flash(a.x, a.y, beamy ? 20 : 12, col, 200);
    if (beamy) {
      // beams: glowing core + soft outer bloom, with crackle for WLTB and a fan for dispersers
      const wide = form === 'sunburst' ? 3 : form === 'flare' ? 2 : form === 'wltb' ? 1.4 : 1;
      const ends = form === 'disperser' ? [-0.12, -0.05, 0, 0.05, 0.12].map((d) => { const L = Math.hypot(ex - a.x, ey - a.y), an = Math.atan2(ey - a.y, ex - a.x) + d; return { x: a.x + Math.cos(an) * L, y: a.y + Math.sin(an) * L }; }) : [{ x: ex, y: ey }];
      await this.tween(320, (k) => {
        g.clear(); const grow = Math.min(1, k * 4), fade = k < 0.5 ? 1 : 1 - (k - 0.5) * 2;
        const flareR = (14 + 8 * Math.sin(k * Math.PI)) * wide * fade;
        g.moveTo(a.x - flareR, a.y).lineTo(a.x + flareR, a.y).moveTo(a.x, a.y - flareR * 0.6).lineTo(a.x, a.y + flareR * 0.6).stroke({ width: 1.5, color: 0xffffff, alpha: 0.85 * fade });
        for (const e of ends) {
          const tx = a.x + (e.x - a.x) * grow, ty = a.y + (e.y - a.y) * grow;
          g.moveTo(a.x, a.y).lineTo(tx, ty).stroke({ width: 12 * wide, color: col, alpha: 0.12 * fade });
          g.moveTo(a.x, a.y).lineTo(tx, ty).stroke({ width: 5 * wide, color: col, alpha: 0.35 * fade });
          g.moveTo(a.x, a.y).lineTo(tx, ty).stroke({ width: 1.6 * wide, color: 0xffffff, alpha: 0.95 * fade });
          for (let i = 0; i < 4; i++) { const t = (k * 2.4 + i / 4) % 1; if (t < grow) g.circle(a.x + (e.x - a.x) * t, a.y + (e.y - a.y) * t, 2.4 * wide).fill({ color: 0xffffff, alpha: 0.9 * fade }); }
          if (grow >= 1) g.circle(e.x, e.y, (7 + Math.random() * 5) * wide).fill({ color: col, alpha: 0.5 * fade }).circle(e.x, e.y, 3.5 * wide).fill({ color: 0xffffff, alpha: fade });
        }
        if (form === 'wltb') {
          let px = a.x, py = a.y; const tx = a.x + (ex - a.x) * grow, ty = a.y + (ey - a.y) * grow;
          for (let i = 1; i <= 10; i++) { const nx = a.x + (tx - a.x) * i / 10 + (i < 10 ? rnd(-14, 14) : 0), ny = a.y + (ty - a.y) * i / 10 + (i < 10 ? rnd(-14, 14) : 0); g.moveTo(px, py).lineTo(nx, ny).stroke({ width: 2, color: 0xff8080, alpha: fade }); px = nx; py = ny; }
        }
        if (form === 'sunburst' || form === 'flare') for (let i = 0; i < 8; i++) { const an = (i / 8) * 6.283 + k * 2; g.moveTo(a.x, a.y).lineTo(a.x + Math.cos(an) * 16 * wide * fade, a.y + Math.sin(an) * 16 * wide * fade).stroke({ width: 1.5, color: 0xfff6b0, alpha: fade }); }
        if (grow >= 1 && Math.random() < 0.6) for (const e of ends) this.emit('streak', e.x, e.y, 1, { color: [col, 0xffffff], vmin: 60, vmax: 220, lmin: 0.15, lmax: 0.35, rmin: 1, rmax: 1.8, dir: ang + Math.PI, spread: 1.2 });
      });
    } else {
      const dist = Math.hypot(ex - a.x, ey - a.y), ms = Math.min(520, 140 + dist * 0.45);
      const n = form === 'rocket' ? 3 : 1, offs = [...Array(n)].map((_, i) => ({ d: n > 1 ? (i - 1) * 7 : 0, lag: i * 0.12 }));
      const nx = -Math.sin(ang), ny = Math.cos(ang);
      await this.tween(ms * (1 + (n - 1) * 0.12), (K) => {
        g.clear();
        for (const o of offs) {
          const k = Math.max(0, Math.min(1, (K * (1 + (n - 1) * 0.12)) - o.lag)); if (k <= 0) continue;
          const curve = form === 'rocket' ? Math.sin(k * Math.PI) * o.d * 2 : 0;
          const x = a.x + (ex - a.x) * k + nx * (o.d + curve) * (1 - k), y = a.y + (ey - a.y) * k + ny * (o.d + curve) * (1 - k);
          if (form === 'photon') {
            g.circle(x, y, 9).fill({ color: col, alpha: 0.2 }).circle(x, y, 4.5).fill({ color: col, alpha: 0.7 }).circle(x, y, 2.2).fill({ color: 0xffffff });
            this.emit('glow', x, y, 1, { vmin: 5, vmax: 20, lmin: 0.2, lmax: 0.4, rmin: 2, rmax: 3.5, color: [col, 0xbfe8ff] });
          } else if (form === 'plasma') {
            const pr = 7 + Math.sin(K * 40) * 1.5;
            g.circle(x, y, pr * 2.2).fill({ color: col, alpha: 0.15 }).circle(x, y, pr).fill({ color: col, alpha: 0.75 }).circle(x, y, pr * 0.45).fill({ color: 0xffe0ff });
            this.emit('glow', x, y, 2, { vmin: 10, vmax: 50, lmin: 0.25, lmax: 0.5, rmin: 2, rmax: 4, color: [col, 0xff9cff], jit: 4 });
          } else if (form === 'cannon') {
            g.moveTo(x, y).lineTo(x - Math.cos(ang) * 22, y - Math.sin(ang) * 22).stroke({ width: 4, color: 0xffb347, alpha: 0.35 });
            g.moveTo(x, y).lineTo(x - Math.cos(ang) * 14, y - Math.sin(ang) * 14).stroke({ width: 2, color: 0xfff6d0 });
          } else {
            g.moveTo(x, y).lineTo(x - Math.cos(ang) * 6, y - Math.sin(ang) * 6).stroke({ width: 3, color: 0xffffff });
            g.circle(x - Math.cos(ang) * 7, y - Math.sin(ang) * 7, 3).fill({ color: 0xffa040, alpha: 0.9 });
            if (Math.random() < 0.7) this.emit('smoke', x - Math.cos(ang) * 8, y - Math.sin(ang) * 8, 1, { vmin: 2, vmax: 12, lmin: 0.5, lmax: 0.9, rmin: 2, rmax: 3.5, drag: 0.9 });
          }
        }
      });
      if (form === 'cannon') this.emit('smoke', a.x, a.y, 4, { vmin: 5, vmax: 30, lmin: 0.4, lmax: 0.8, rmin: 2, rmax: 4, dir: ang, spread: 0.6 });
    }
    g.destroy();
    if (hit) {
      const tgt = this.sideAt(b.x, b.y);
      if (tgt && this.shielded[tgt] && form !== 'wltb') { const s = this.ships[tgt].shield; s.alpha = 1; s.rotation = ang; this.ring(b.x, b.y, SIZE * 1.3, { color: 0x9fdcff, dur: 0.35, w: 3 }); }
      this.hitStop(); await this.animBoom(to, false, null, col, ang + Math.PI);
    } else {
      this.emit('glow', ex, ey, 6, { color: [col, 0xffffff], vmin: 10, vmax: 60, lmin: 0.2, lmax: 0.5 });
    }
  }
  async animBoom(at, big, kill, tint, dir, nuke) {
    const p = hexToPixel(at.col, at.row);
    if (kill) return this.animKill(p, kill);
    await this.ensure(at); sfx.boom(big);
    if (nuke) return this.animNuke(p);
    if (big) {
      this.flash(p.x, p.y, SIZE * 4, 0xfff2c0, 450); this.screenFlash('warm', 350, 0.25);
      this.ring(p.x, p.y, SIZE * 3.2, { color: 0xffd08a, dur: 0.7, w: 8, fill: true });
      this.ring(p.x, p.y, SIZE * 2, { color: 0xff7a3a, dur: 0.5, w: 5 });
      this.shock(p.x, p.y, SIZE * 5, 0.7, 30);
      this.emit('spark', p.x, p.y, 50, { color: [0xffffff, 0xfff3b0, 0xffb347, 0xff6a2a], vmin: 60, vmax: 340, lmin: 0.4, lmax: 1.1, rmin: 1.5, rmax: 3.5 });
      this.emit('debris', p.x, p.y, 12, { vmin: 40, vmax: 160, lmin: 0.8, lmax: 1.6, rmin: 2, rmax: 4, drag: 0.97 });
      this.emit('smoke', p.x, p.y, 14, { vmin: 10, vmax: 60, lmin: 0.8, lmax: 1.6, rmin: 4, rmax: 9, jit: 8 });
      this.bump(9); this.hitStop(0.09);
      await this.tween(650, () => {});
    } else {
      this.flash(p.x, p.y, SIZE * 1.7, tint ?? 0xffd08a, 260);
      this.ring(p.x, p.y, SIZE * 1.3, { color: 0xffc880, dur: 0.35, w: 3 });
      this.emit('spark', p.x, p.y, 10, { color: [0xffffff, 0xffe08a, 0xffa040, tint ?? 0xff7a3a], vmin: 40, vmax: 200, lmin: 0.25, lmax: 0.7, rmin: 1, rmax: 2.5 });
      // most of the spray kicks back along the line of fire
      this.emit('streak', p.x, p.y, 14, { color: [0xffffff, 0xffe08a, tint ?? 0xffa040], vmin: 120, vmax: 380, lmin: 0.15, lmax: 0.45, rmin: 1, rmax: 2, dir: dir ?? undefined, spread: dir != null ? 0.9 : undefined });
      this.emit('smoke', p.x, p.y, 4, { vmin: 5, vmax: 25, lmin: 0.5, lmax: 1, rmin: 3, rmax: 5 });
      this.bump(3.5);
      await this.tween(300, () => {});
    }
  }
  /** Nuclear detonation: whiteout, a fireball that cools from white to red, refraction wave, falling embers. */
  async animNuke(p) {
    this.screenFlash('white', 700, 0.85); this.bump(24); this.hitStop(0.12);
    this.shock(p.x, p.y, SIZE * 16, 1.3, 70);
    const ball = new Sprite(this.glowTex), core = new Sprite(this.glowTex);
    for (const s of [ball, core]) { s.anchor.set(0.5); s.blendMode = 'add'; s.position.set(p.x, p.y); this.fxAdd.addChild(s); }
    this.ring(p.x, p.y, SIZE * 11, { color: 0xfff0c8, dur: 1.1, w: 14, fill: true });
    this.ring(p.x, p.y, SIZE * 7, { color: 0xff8a3a, dur: 0.9, w: 8 });
    this.ring(p.x, p.y, SIZE * 15, { color: 0xbfe8ff, dur: 1.6, w: 2, a: 0.6 });
    this.emit('spark', p.x, p.y, 140, { color: [0xffffff, 0xfff3b0, 0xffb347, 0xff6a2a], vmin: 80, vmax: 620, lmin: 0.5, lmax: 1.4, rmin: 1.5, rmax: 4 });
    this.emit('streak', p.x, p.y, 40, { color: [0xffffff, 0xffe08a], vmin: 300, vmax: 800, lmin: 0.3, lmax: 0.7, rmin: 1.2, rmax: 2.2 });
    this.emit('spark', p.x, p.y, 90, { color: [0xffb347, 0xff6a2a, 0xff3a1a], vmin: 15, vmax: 120, lmin: 1.6, lmax: 3.4, rmin: 1, rmax: 2.4, drag: 0.985 }); // embers
    this.emit('smoke', p.x, p.y, 40, { vmin: 15, vmax: 110, lmin: 1.4, lmax: 2.8, rmin: 6, rmax: 14, jit: 14, drag: 0.975 });
    this.burns.push({ x: p.x, y: p.y, r: SIZE * 1.6, t: 2.2 });
    const tint = (k) => (k < 0.3 ? mix(0xffffff, 0xffe27a, k / 0.3) : k < 0.65 ? mix(0xffe27a, 0xff7a2a, (k - 0.3) / 0.35) : mix(0xff7a2a, 0x7a1408, (k - 0.65) / 0.35));
    await this.tween(1250, (k) => {
      const e = 1 - Math.pow(1 - k, 3);
      ball.width = ball.height = SIZE * (3 + 17 * e); ball.tint = tint(k); ball.alpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      core.width = core.height = SIZE * (2 + 7 * e); core.alpha = Math.max(0, 1 - k * 1.6);
    });
    ball.destroy(); core.destroy();
  }
  async animKill(p, side) {
    const tok = this.ships[side], w = this.world;
    await this.panTo(p.x, p.y, Math.min(3, Math.max(w.scale.x, 1.5)), 450); // kill-cam
    // a chain of secondary blasts across the hull, then the big one
    for (let i = 0; i < 5; i++) {
      const x = p.x + rnd(-SIZE * 0.8, SIZE * 0.8), y = p.y + rnd(-SIZE * 0.8, SIZE * 0.8);
      sfx.boom(false); this.flash(x, y, SIZE * 1.4, 0xffc070, 220); this.emit('spark', x, y, 14, { color: [0xffffff, 0xffb347, 0xff6a2a], vmin: 40, vmax: 160, lmin: 0.3, lmax: 0.6 }); this.bump(4);
      if (tok) { tok.body.rotation += rnd(-0.4, 0.4); tok.face = tok.body.rotation; }
      await this.tween(120, () => {});
    }
    sfx.boom(true);
    if (!settings.fast) this.slow = 0.9; // slow motion for the final blast
    if (tok) { // the hull breaks into drifting wreckage
      for (let i = 0; i < 9; i++) {
        const g = new Graphics(), n = 3 + ((Math.random() * 3) | 0), pts = []; for (let j = 0; j < n; j++) { const a = (j / n) * 6.283 + rnd(-0.4, 0.4), r = rnd(3, 8); pts.push(Math.cos(a) * r, Math.sin(a) * r); }
        g.poly(pts).fill({ color: mix(0x10161c, tok.col, 0.3) }).stroke({ width: 1, color: tok.col, alpha: 0.7 });
        const a = rnd(0, 6.283), v = rnd(8, 60); Object.assign(g, { vx: Math.cos(a) * v, vy: Math.sin(a) * v, vr: rnd(-3, 3) }); g.position.set(p.x + rnd(-6, 6), p.y + rnd(-6, 6)); this.wreck.addChild(g);
      }
      tok.visible = false;
    }
    this.dead.add(side);
    this.screenFlash('white', 600, 0.7);
    this.shock(p.x, p.y, SIZE * 11, 1.1, 60);
    this.flash(p.x, p.y, SIZE * 9, 0xffffff, 650);
    this.flash(p.x, p.y, SIZE * 5, 0xffb060, 900);
    this.ring(p.x, p.y, SIZE * 6, { color: 0xffe0b0, dur: 1.0, w: 12, fill: true });
    this.ring(p.x, p.y, SIZE * 4, { color: 0xff7a3a, dur: 0.8, w: 6 });
    this.ring(p.x, p.y, SIZE * 8, { color: 0x9fdcff, dur: 1.3, w: 2, a: 0.6 });
    this.emit('spark', p.x, p.y, 120, { color: [0xffffff, 0xfff3b0, 0xffb347, 0xff6a2a, 0xff3a2a], vmin: 80, vmax: 520, lmin: 0.5, lmax: 1.5, rmin: 1.5, rmax: 4 });
    this.emit('streak', p.x, p.y, 30, { color: [0xffffff, 0xffe08a], vmin: 250, vmax: 600, lmin: 0.3, lmax: 0.7, rmin: 1.2, rmax: 2 });
    this.emit('debris', p.x, p.y, 30, { vmin: 40, vmax: 260, lmin: 1.2, lmax: 2.4, rmin: 2, rmax: 5, drag: 0.985 });
    this.emit('smoke', p.x, p.y, 30, { vmin: 10, vmax: 90, lmin: 1.2, lmax: 2.2, rmin: 5, rmax: 12, jit: 12 });
    this.burns.push({ x: p.x, y: p.y, r: SIZE * 0.9, t: 6 });
    this.bump(18);
    await this.tween(1000, () => {});
  }
  /** Opening shot: both ships drop out of hyperspace, then the camera glides to the player. */
  async intro(b) {
    this.fitAll(); for (const s in this.ships) this.ships[s].alpha = 0;
    await this.tween(350, () => {});
    sfx.hyper();
    for (const s of ['human', 'ai']) {
      const t = this.ships[s];
      this.flash(t.x, t.y, SIZE * 6, 0xb98cff, 600); this.ring(t.x, t.y, SIZE * 5, { color: 0xc9a8ff, dur: 0.7, w: 5 });
      this.emit('streak', t.x, t.y, 24, { color: [0xc9a8ff, 0xffffff], vmin: 100, vmax: 380, lmin: 0.2, lmax: 0.5, rmin: 1.2, rmax: 2, dir: t.face + Math.PI, spread: 0.5 });
      await this.tween(420, (k) => { t.alpha = k; t.body.scale.set(3.2 - 2.2 * k, 0.25 + 0.75 * k); });
      t.body.scale.set(1);
    }
    await this.tween(250, () => {});
    const p = hexToPixel(b.ships.human.pos.col, b.ships.human.pos.row);
    await this.panTo(p.x, p.y, 1, 1000);
  }
  async animHyper(side, from, to) {
    const tok = this.ships[side]; await this.ensure(from); sfx.hyper();
    const streaks = new Graphics(); this.fxAdd.addChild(streaks);
    const lines = [...Array(18)].map(() => ({ a: rnd(0, 6.283), r: rnd(SIZE * 2, SIZE * 5), l: rnd(10, 30) }));
    const vortex = (cx, cy, k, inward) => { streaks.clear(); for (const L of lines) { const r = inward ? L.r * (1 - k) : L.r * k, x = cx + Math.cos(L.a + k * 2) * r, y = cy + Math.sin(L.a + k * 2) * r; streaks.moveTo(x, y).lineTo(x + Math.cos(L.a) * L.l * (inward ? 1 : -1), y + Math.sin(L.a) * L.l * (inward ? 1 : -1)).stroke({ width: 1.5, color: 0xb98cff, alpha: inward ? k : 1 - k }); } };
    const ax = tok.x, ay = tok.y;
    await this.tween(600, (k) => { tok.alpha = 1 - k; tok.scale.set(1 + k * 0.6, 1 - k * 0.7); tok.rotation = k * 3; vortex(ax, ay, k, true); });
    this.flash(ax, ay, SIZE * 3, 0xb98cff, 300);
    const p = hexToPixel(to.col, to.row); tok.position.set(p.x, p.y); await this.ensure(to);
    this.flash(p.x, p.y, SIZE * 3, 0xb98cff, 400); this.ring(p.x, p.y, SIZE * 2.5, { color: 0xc9a8ff, dur: 0.6, w: 4 });
    await this.tween(600, (k) => { tok.alpha = k; tok.scale.set(1.6 - k * 0.6, 0.3 + k * 0.7); tok.rotation = (1 - k) * -3; vortex(p.x, p.y, k, false); });
    tok.scale.set(1); tok.rotation = 0; streaks.destroy();
  }
  async animMissile(id, path) {
    const g = this.missiles[id]; if (!g) return;
    for (let i = 1; i < path.length; i++) {
      const a = hexToPixel(path[i - 1].col, path[i - 1].row), b = hexToPixel(path[i].col, path[i].row);
      g.body.rotation = g.blink.rotation = Math.atan2(b.y - a.y, b.x - a.x);
      await this.tween(50, (k) => {
        g.position.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k);
        const r = g.body.rotation; this.emit('glow', g.x - Math.cos(r) * 10, g.y - Math.sin(r) * 10, 1, { vmin: 5, vmax: 20, lmin: 0.2, lmax: 0.4, rmin: 1.5, rmax: 2.5, color: [0xffa040, 0xfff0b0] });
        this.emit('smoke', g.x - Math.cos(r) * 12, g.y - Math.sin(r) * 12, 1, { vmin: 2, vmax: 8, lmin: 0.6, lmax: 1.1, rmin: 2, rmax: 3 });
      });
    }
  }
  /** Floating damage number that rises and fades over the hit ship; the token flashes. */
  animDamage(at, amount, side) {
    const p = hexToPixel(at.col, at.row), t = new Text({ text: `−${amount}`, style: { fill: amount >= 20 ? 0xffe36b : 0xff5a5a, fontSize: amount >= 20 ? 26 : 20, fontWeight: '900', fontFamily: 'Orbitron, monospace', stroke: { color: 0x000000, width: 4 }, dropShadow: { color: amount >= 20 ? 0xffb300 : 0xff0000, blur: 8, distance: 0, alpha: 0.8 } } });
    t.anchor.set(0.5); t.position.set(p.x, p.y - SIZE); this.fx.addChild(t);
    const tok = this.ships[side];
    if (side === 'human') this.screenFlash('hurt', 500, Math.min(0.9, 0.35 + amount / 60));
    this.tween(1100, (k) => { t.y = p.y - SIZE - k * 40; t.alpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4; t.scale.set(1 + 0.3 * Math.max(0, 0.25 - k) * 4); if (tok) tok.body.alpha = k < 0.4 ? (Math.floor(k * 20) % 2 ? 0.3 : 1) : 1; }).then(() => { t.destroy(); if (tok) tok.body.alpha = 1; });
    return this.tween(350, () => {});
  }
  async play(ev, b) {
    for (const e of ev) {
      if (e.fx === 'dice') { await this.h.onDice?.(e); continue; }
      if (e.fx === 'dmg') { this.h.onDmg?.(e); await this.animDamage(e.at, e.amount, e.side); continue; }
      if (e.fx === 'move') { await this.ensure(e.path[0], e.path[e.path.length - 1]); await this.animMove(e.side, e.path); }
      else if (e.fx === 'shot') await this.animShot(e.form, e.from, e.to, e.hit);
      else if (e.fx === 'boom') await this.animBoom(e.at, e.big, e.kill, null, null, e.nuke);
      else if (e.fx === 'crit') { const p = hexToPixel(e.at.col, e.at.row); this.emit('spark', p.x, p.y, 30, { color: [0xffc94a, 0xffffff, 0xff9f40], vmin: 60, vmax: 260, lmin: 0.4, lmax: 0.9 }); this.ring(p.x, p.y, SIZE * 1.8, { color: 0xffc94a, dur: 0.5, w: 4 }); await this.animBoom(e.at, false, null, 0xffc94a); }
      else if (e.fx === 'hyper') await this.animHyper(e.side, e.from, e.to);
      else if (e.fx === 'missileNew') { this.syncShips(b); const g = this.missiles[e.id]; if (g && e.from) { const p0 = hexToPixel(e.from.col, e.from.row); g.position.set(p0.x, p0.y); this.flash(p0.x, p0.y, 16, 0xffd08a, 250); this.emit('smoke', p0.x, p0.y, 6, { vmin: 5, vmax: 40, lmin: 0.5, lmax: 1 }); } sfx.thrust(0.5); }
      else if (e.fx === 'missileMove') { await this.ensure(e.path[0], e.path[e.path.length - 1]); await this.animMissile(e.id, e.path); }
    }
    this.syncShips(b);
  }
}

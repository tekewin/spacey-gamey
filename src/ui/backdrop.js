// Animated deep-space backdrop for the menu screens (title, hangar, builder, briefing, results).
// One fixed <canvas> behind #app.
// Modes: 'title' (full show: dogfights, capital ship), 'dim' (calm, darker), 'victory' (fireworks),
// 'defeat' (embers and drifting wreckage), 'off'. warp() plays the jump-to-hyperspace transition.
import { paintShip } from './shipart.js';
import { settings } from './storage.js';

let cv, ctx, raf = 0, mode = 'off', W = 0, H = 0, dpr = 1, last = 0, time = 0, dimA = 0, first = true;
let layers = [], neb = null, planet = null, ships = [], bolts = [], sparks = [], rings = [], meteors = [], nextFly = 2.5, nextMeteor = 3;
let mx = 0, my = 0, px = 0, py = 0;               // pointer parallax (target, smoothed), -1..1
let warpS = null, hold = false, pending = null;   // hyperspace transition state
let cap = null, nextCap = 7;                       // capital ship fly-past
let fw = [], nextFw = 0.2, embers = [], junk = [];

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const DIM = { title: 0, dim: 0.5, victory: 0.45, defeat: 0.55 };

export function backdrop(m) {
  if (!cv) {
    cv = document.createElement('canvas'); cv.className = 'backdrop';
    document.body.prepend(cv); ctx = cv.getContext('2d');
    window.addEventListener('resize', resize); resize();
    window.addEventListener('pointermove', (e) => { mx = (e.clientX / W) * 2 - 1; my = (e.clientY / H) * 2 - 1; });
  }
  if (hold) { pending = m; return; } // a warp is covering the screen; apply when it lifts
  if (m === 'title' && first) { first = false; warpS = { t: 0, ms: 1300, dir: 'in' }; } // drop out of hyperspace on first load
  if (m === 'defeat' && mode !== 'defeat') junk = Array.from({ length: 9 }, () => ({ x: rnd(0, W), y: rnd(0, H), vx: rnd(-14, 14), vy: rnd(-8, 8), a: rnd(0, 6.28), vr: rnd(-0.6, 0.6), r: rnd(12, 38), n: 3 + ((Math.random() * 3) | 0), seed: Math.random() }));
  mode = m;
  cv.style.display = m === 'off' ? 'none' : 'block';
  if (m === 'off') { cancelAnimationFrame(raf); raf = 0; return; }
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
}

/** Jump to hyperspace: stars stretch into streaks and the screen whites out. Resolves at full white; call warpDone() to lift it. */
export function warp() {
  if (!cv || mode === 'off') return Promise.resolve();
  hold = true; pending = null; cv.classList.add('front'); document.getElementById('app')?.classList.add('warping');
  return new Promise((res) => { warpS = { t: 0, ms: settings.fast ? 550 : 1250, dir: 'out', res }; });
}
export function warpDone() {
  if (!hold) return;
  document.getElementById('app')?.classList.remove('warping');
  cv.style.transition = 'opacity .55s'; cv.style.opacity = '0';
  setTimeout(() => { hold = false; warpS = null; cv.classList.remove('front'); cv.style.transition = ''; cv.style.opacity = ''; backdrop(pending ?? 'off'); }, 560);
}

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2); W = window.innerWidth; H = window.innerHeight;
  cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const area = (W * H) / 1e6;
  layers = [
    { n: 260 * area + 80, speed: 3, size: [0.3, 0.9], a: [0.25, 0.6], par: 5, depth: 0.5 },
    { n: 120 * area + 40, speed: 9, size: [0.6, 1.3], a: [0.4, 0.85], par: 12, depth: 0.9 },
    { n: 35 * area + 12, speed: 24, size: [1.1, 2.0], a: [0.7, 1], par: 26, depth: 1.6 },
  ].map((L) => ({ ...L, stars: Array.from({ length: L.n | 0 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: rnd(...L.size), a: rnd(...L.a), tw: rnd(0, 6.28), ts: rnd(0.5, 2.5), c: pick(['#ffffff', '#ffffff', '#cfe6ff', '#fff2d6', '#d8fff0']) })) }));
  neb = makeNebula(); planet = makePlanet();
}

function makeNebula() {
  const s = 0.5, c = document.createElement('canvas'); c.width = Math.max(1, W * s); c.height = Math.max(1, H * s);
  const g = c.getContext('2d'); g.globalCompositeOperation = 'lighter';
  const blobs = [
    ['rgba(120,40,200,', 0.25, 0.30, 0.55], ['rgba(20,120,170,', 0.62, 0.22, 0.45], ['rgba(200,40,120,', 0.40, 0.55, 0.35],
    ['rgba(30,180,120,', 0.12, 0.75, 0.40], ['rgba(90,60,220,', 0.80, 0.55, 0.40],
  ];
  for (const [col, fx, fy, fr] of blobs) {
    for (let i = 0; i < 26; i++) {
      const x = (fx + rnd(-0.18, 0.18)) * c.width, y = (fy + rnd(-0.14, 0.14)) * c.height, r = fr * Math.max(c.width, c.height) * rnd(0.12, 0.42);
      const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col + rnd(0.035, 0.075) + ')'); gr.addColorStop(1, col + '0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
  }
  g.globalCompositeOperation = 'source-over'; // dark dust lanes
  for (let i = 0; i < 40; i++) {
    const x = rnd(0, c.width), y = rnd(0, c.height), r = rnd(20, 90) * s * 2;
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(2,3,10,0.35)'); gr.addColorStop(1, 'rgba(2,3,10,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  // distant spiral galaxy
  g.save(); g.translate(c.width * 0.2, c.height * 0.24); g.rotate(-0.45); g.scale(1, 0.36);
  g.globalCompositeOperation = 'lighter';
  const gx = g.createRadialGradient(0, 0, 0, 0, 0, Math.min(c.width, c.height) * 0.24);
  gx.addColorStop(0, 'rgba(255,240,210,0.42)'); gx.addColorStop(0.22, 'rgba(145,175,255,0.22)'); gx.addColorStop(0.6, 'rgba(130,70,210,0.08)'); gx.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gx; g.beginPath(); g.arc(0, 0, Math.min(c.width, c.height) * 0.24, 0, 7); g.fill();
  for (let arm = 0; arm < 2; arm++) {
    for (let i = 0; i < 28; i++) {
      const t = i / 28, ang = arm * Math.PI + t * 4.2, rad = t * Math.min(c.width, c.height) * 0.22;
      g.fillStyle = `rgba(${180 + (t * 60) | 0},${190 - (t * 40) | 0},255,${(1 - t) * 0.16})`;
      g.beginPath(); g.arc(Math.cos(ang) * rad, Math.sin(ang) * rad, 2 + (1 - t) * 5, 0, 7); g.fill();
    }
  }
  g.restore();
  return c;
}

function makePlanet() {
  const R = Math.min(W, H) * 0.26, pad = R * 1.25, c = document.createElement('canvas');
  c.width = (R * 2 + pad * 2) * dpr; c.height = (R * 2 + pad) * dpr;
  const g = c.getContext('2d'); g.scale(dpr, dpr);
  const cx = R + pad, cy = (R * 2 + pad) / 2, tilt = -0.32;
  const ring = (front) => {
    g.save(); g.translate(cx, cy); g.rotate(tilt);
    g.beginPath(); if (front) g.rect(-R * 3, 0, R * 6, R * 3); else g.rect(-R * 3, -R * 3, R * 6, R * 3); g.clip();
    const bands = [[1.32, 0.10, 'rgba(255,214,150,0.35)'], [1.48, 0.05, 'rgba(255,190,120,0.55)'], [1.60, 0.14, 'rgba(230,170,255,0.28)'], [1.80, 0.04, 'rgba(255,230,190,0.5)'], [1.95, 0.08, 'rgba(180,150,255,0.22)']];
    for (const [rr, w, col] of bands) { g.strokeStyle = col; g.lineWidth = R * w; g.beginPath(); g.ellipse(0, 0, R * rr, R * rr * 0.26, 0, 0, 7); g.stroke(); }
    g.restore();
  };
  const halo = g.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.35); halo.addColorStop(0, 'rgba(90,200,255,0.35)'); halo.addColorStop(1, 'rgba(90,200,255,0)');
  g.fillStyle = halo; g.beginPath(); g.arc(cx, cy, R * 1.35, 0, 7); g.fill();
  ring(false);
  g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip();
  const body = g.createRadialGradient(cx - R * 0.45, cy - R * 0.5, R * 0.1, cx, cy, R * 1.1);
  body.addColorStop(0, '#5fd3d0'); body.addColorStop(0.45, '#2a6a9a'); body.addColorStop(1, '#1a1440');
  g.fillStyle = body; g.fillRect(cx - R, cy - R, R * 2, R * 2);
  g.translate(cx, cy); g.rotate(tilt);
  for (let i = 0; i < 18; i++) { const y = rnd(-R, R), h = rnd(R * 0.02, R * 0.12); g.fillStyle = pick(['rgba(255,255,255,', 'rgba(20,10,60,', 'rgba(120,255,220,']) + rnd(0.04, 0.13) + ')'; g.beginPath(); g.ellipse(rnd(-R * 0.1, R * 0.1), y, R * 1.3, h, 0, 0, 7); g.fill(); }
  g.rotate(-tilt); g.translate(-cx, -cy);
  const shade = g.createLinearGradient(cx - R * 0.6, cy - R * 0.6, cx + R * 0.9, cy + R * 0.9); shade.addColorStop(0.35, 'rgba(0,0,10,0)'); shade.addColorStop(1, 'rgba(0,0,10,0.92)');
  g.fillStyle = shade; g.fillRect(cx - R, cy - R, R * 2, R * 2);
  g.restore();
  g.strokeStyle = 'rgba(160,240,255,0.45)'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, R - 1, Math.PI * 0.95, Math.PI * 1.65); g.stroke();
  ring(true);
  return { c, w: c.width / dpr, h: c.height / dpr, cx, cy };
}

/* ---------- frame ---------- */
function frame(now) {
  raf = requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt;
  px += (mx - px) * Math.min(1, dt * 3); py += (my - py) * Math.min(1, dt * 3);
  dimA += ((DIM[mode] ?? 0) - dimA) * Math.min(1, dt * 3);
  // warp factor 0..1
  let w = 0, white = 0;
  if (warpS) {
    warpS.t = Math.min(1, warpS.t + (dt * 1000) / warpS.ms);
    if (warpS.dir === 'out') { w = warpS.t * warpS.t; white = Math.max(0, (warpS.t - 0.72) / 0.28); if (warpS.t >= 1 && warpS.res) { const r = warpS.res; warpS.res = null; r(); } }
    else { w = Math.pow(1 - warpS.t, 2); white = Math.max(0, 0.5 - warpS.t * 2); if (warpS.t >= 1) warpS = null; }
  }
  const g = ctx; g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#02030a'; g.fillRect(0, 0, W, H);
  g.globalAlpha = (0.9 + Math.sin(time * 0.3) * 0.1) * (1 - w * 0.5);
  g.drawImage(neb, Math.sin(time * 0.02) * 20 - 30 - px * 10, Math.cos(time * 0.017) * 14 - 24 - py * 10, W + 60, H + 48);
  g.globalAlpha = 1;
  drawStars(layers[0], dt, w); drawStars(layers[1], dt, w);
  if (mode === 'title' && !w) capital(g, dt);
  if (planet) { const sc = 1 + w * 0.5; g.globalAlpha = 1 - w; g.drawImage(planet.c, W * 0.86 - planet.cx * sc - px * 18, H * 0.86 - planet.cy * sc + Math.sin(time * 0.15) * 4 - py * 18, planet.w * sc, planet.h * sc); g.globalAlpha = 1; }
  // shooting stars
  nextMeteor -= dt; if (nextMeteor <= 0) { nextMeteor = rnd(2.5, 7); meteors.push({ x: rnd(W * 0.1, W), y: rnd(-20, H * 0.4), vx: -rnd(500, 800), vy: rnd(200, 380), life: 1 }); }
  for (const m of meteors) {
    m.x += m.vx * dt; m.y += m.vy * dt; m.life -= dt * 0.9;
    const gr = g.createLinearGradient(m.x, m.y, m.x - m.vx * 0.12, m.y - m.vy * 0.12); gr.addColorStop(0, `rgba(255,255,255,${Math.max(0, m.life)})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.strokeStyle = gr; g.lineWidth = 1.6; g.beginPath(); g.moveTo(m.x, m.y); g.lineTo(m.x - m.vx * 0.12, m.y - m.vy * 0.12); g.stroke();
  }
  meteors = meteors.filter((m) => m.life > 0);
  if (mode === 'title' && !w) dogfight(g, dt); else if (ships.length) { ships = []; bolts = []; }
  drawStars(layers[2], dt, w);
  if (dimA > 0.01) { g.fillStyle = `rgba(1,2,8,${dimA})`; g.fillRect(0, 0, W, H); }
  if (mode === 'victory') fireworks(g, dt); else if (fw.length) fw = [];
  if (mode === 'defeat') wreckage(g, dt);
  const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.7)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  if (w > 0.02) { // tunnel glow, then whiteout
    const tg = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.6); tg.addColorStop(0, `rgba(190,225,255,${0.55 * w})`); tg.addColorStop(1, 'rgba(120,160,255,0)');
    g.fillStyle = tg; g.fillRect(0, 0, W, H);
  }
  if (white > 0) { g.fillStyle = `rgba(255,255,255,${Math.min(1, white)})`; g.fillRect(0, 0, W, H); }
}

function drawStars(L, dt, w) {
  const g = ctx, cx = W / 2, cy = H / 2, ox = -px * L.par, oy = -py * L.par;
  for (const s of L.stars) {
    s.x -= L.speed * dt; if (s.x < -2) { s.x = W + 2; s.y = Math.random() * H; }
    const a = s.a * (0.65 + 0.35 * Math.sin(time * s.ts + s.tw)), x = s.x + ox, y = s.y + oy;
    if (w > 0.01) { // hyperspace: streak away from the centre
      const dx = x - cx, dy = y - cy, k1 = 1 + w * L.depth * 0.7, k2 = k1 + w * w * L.depth * 1.6 + 0.01;
      g.globalAlpha = Math.min(1, a + w * 0.4); g.strokeStyle = s.c; g.lineWidth = s.r * (1 + w);
      g.beginPath(); g.moveTo(cx + dx * k1, cy + dy * k1); g.lineTo(cx + dx * k2, cy + dy * k2); g.stroke();
      continue;
    }
    g.globalAlpha = a; g.fillStyle = s.c; g.beginPath(); g.arc(x, y, s.r, 0, 7); g.fill();
    if (s.r > 1.6) { g.globalAlpha = a * 0.35; g.fillRect(x - s.r * 3, y - 0.4, s.r * 6, 0.8); g.fillRect(x - 0.4, y - s.r * 3, 0.8, s.r * 6); }
  }
  g.globalAlpha = 1;
}

/* ---------- a distant capital ship cruising past ---------- */
function capital(g, dt) {
  nextCap -= dt;
  if (!cap && nextCap <= 0) { const dir = Math.random() < 0.5 ? 1 : -1; cap = { dir, x: dir > 0 ? -320 : W + 320, y: rnd(H * 0.14, H * 0.4), s: rnd(0.8, 1.25) }; }
  if (!cap) return;
  cap.x += cap.dir * 16 * cap.s * dt;
  if (cap.x < -400 || cap.x > W + 400) { cap = null; nextCap = rnd(18, 34); return; }
  g.save(); g.translate(cap.x - px * 8, cap.y - py * 8 + Math.sin(time * 0.4) * 3); g.scale(cap.dir * cap.s, cap.s);
  const eg = g.createRadialGradient(-208, -6, 0, -208, -6, 46); eg.addColorStop(0, `rgba(190,240,255,${0.8 + Math.random() * 0.2})`); eg.addColorStop(0.3, 'rgba(60,170,255,0.5)'); eg.addColorStop(1, 'rgba(40,120,255,0)');
  g.fillStyle = eg; g.fillRect(-270, -52, 110, 92);
  const hull = [220, 4, 160, -10, 40, -16, 10, -40, -40, -40, -50, -18, -150, -20, -170, -34, -200, -34, -205, 14, -150, 24, 60, 22, 170, 14];
  g.beginPath(); for (let i = 0; i < hull.length; i += 2) (i ? g.lineTo(hull[i], hull[i + 1]) : g.moveTo(hull[0], hull[1])); g.closePath();
  const hg = g.createLinearGradient(0, -40, 0, 24); hg.addColorStop(0, '#1a2434'); hg.addColorStop(1, '#05080e'); g.fillStyle = hg; g.fill();
  g.strokeStyle = 'rgba(130,190,240,0.4)'; g.lineWidth = 1; g.stroke();
  g.strokeStyle = 'rgba(130,190,240,0.18)'; g.beginPath(); g.moveTo(-150, 2); g.lineTo(190, 2); g.moveTo(-50, -18); g.lineTo(40, -16); g.stroke();
  for (let i = 0; i < 38; i++) { if ((i * 7919) % 5 === 0) continue; g.fillStyle = (i * 31) % 7 === 0 ? 'rgba(140,220,255,0.9)' : 'rgba(255,225,150,0.85)'; g.fillRect(-140 + i * 8, i % 2 ? -5 : 8, 2.2, 1.4); }
  for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(255,225,150,0.85)'; g.fillRect(-32 + i * 8, -30, 2.2, 1.4); }
  if (time % 1.4 < 0.2) { g.fillStyle = '#ff4040'; g.shadowColor = '#ff4040'; g.shadowBlur = 10; g.beginPath(); g.arc(-15, -43, 2, 0, 7); g.fill(); }
  g.restore();
}

/* ---------- little dogfights on the title screen ---------- */
function drawFighter(g, s) {
  const fl = 0.7 + Math.random() * 0.3, foe = s.kind === 'foe';
  const gr = g.createLinearGradient(-10, 0, -12 - 24 * fl, 0); gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.3, foe ? 'rgba(255,90,60,0.8)' : 'rgba(80,220,255,0.8)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.beginPath(); g.moveTo(-10, -3.5); g.lineTo(-12 - 24 * fl, 0); g.lineTo(-10, 3.5); g.fill();
  paintShip(g, { type: 'conventional', color: s.color, foe, tier: 1, s: 14 });
}
function spawnFlyby() {
  const ltr = Math.random() < 0.5, y0 = rnd(H * 0.12, H * 0.62), scale = rnd(0.8, 1.5), v = rnd(150, 230) * scale;
  const ang = rnd(-0.15, 0.15), dir = ltr ? 1 : -1, x0 = ltr ? -60 : W + 60, heroLeads = Math.random() < 0.55;
  const mk = (kind, x, y, k) => ({ kind, color: kind === 'foe' ? '#ff5a5a' : '#7cffb2', x, y, vx: dir * v * Math.cos(ang) * k, vy: v * Math.sin(ang), wob: rnd(0, 6), s: scale, alive: true, hp: 3 + ((Math.random() * 3) | 0) });
  const lead = mk(heroLeads ? 'hero' : 'foe', x0, y0, 1); ships.push(lead);
  if (Math.random() < 0.85) { const ch = mk(heroLeads ? 'foe' : 'hero', x0 - dir * rnd(90, 160) * scale, y0 + rnd(-30, 30), 1.03); ch.chase = lead; ch.cd = rnd(0.3, 0.7); ships.push(ch); }
}
function dogfight(g, dt) {
  nextFly -= dt; if (nextFly <= 0) { nextFly = rnd(5, 9); spawnFlyby(); }
  for (const s of ships) {
    if (s.chase && s.chase.alive) { s.vy += (s.chase.y - s.y) * 0.8 * dt; s.vy *= 0.98; }
    s.x += s.vx * dt; s.y += s.vy * dt + Math.sin(time * 3 + s.wob) * 12 * dt;
    if (s.chase && (s.cd -= dt) <= 0 && s.chase.alive) {
      s.cd = rnd(0.35, 0.8); const a = Math.atan2(s.chase.y - s.y, s.chase.x - s.x) + rnd(-0.08, 0.08);
      bolts.push({ x: s.x, y: s.y, vx: Math.cos(a) * 700, vy: Math.sin(a) * 700, life: 1, target: s.chase, c: s.kind === 'foe' ? '#ff4a3a' : '#5af0a0' });
    }
    g.save(); g.translate(s.x - px * 20, s.y - py * 20); g.rotate(Math.atan2(s.vy, s.vx)); g.scale(s.s, s.s);
    g.shadowColor = s.color; g.shadowBlur = 10; drawFighter(g, s); g.restore();
  }
  ships = ships.filter((s) => s.alive && s.x > -250 && s.x < W + 250);
  g.save(); g.translate(-px * 20, -py * 20); g.globalCompositeOperation = 'lighter';
  for (const b of bolts) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt * 1.4;
    g.strokeStyle = b.c; g.lineWidth = 2.2; g.shadowColor = b.c; g.shadowBlur = 8;
    g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.x - b.vx * 0.025, b.y - b.vy * 0.025); g.stroke();
    const T = b.target;
    if (T.alive && Math.hypot(T.x - b.x, T.y - b.y) < 14 * T.s) {
      b.life = 0; T.hp--;
      const kill = T.hp <= 0, n = kill ? 70 : 14;
      for (let i = 0; i < n; i++) { const a = rnd(0, 6.28), v = rnd(40, kill ? 420 : 220); sparks.push({ x: b.x, y: b.y, vx: Math.cos(a) * v + T.vx * 0.5, vy: Math.sin(a) * v, life: rnd(0.3, kill ? 1.3 : 0.8), c: pick(['#ffffff', '#fff3b0', '#ffb347', '#ff6a2a']) }); }
      if (kill) { T.alive = false; rings.push({ x: T.x, y: T.y, t: 0, r: 90 * T.s, vx: T.vx * 0.3 }); }
    }
  }
  bolts = bolts.filter((b) => b.life > 0);
  g.shadowBlur = 0;
  for (const p of sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96; p.life -= dt; g.globalAlpha = Math.max(0, Math.min(1, p.life * 2)); g.fillStyle = p.c; g.fillRect(p.x - 1, p.y - 1, 2.4, 2.4); }
  sparks = sparks.filter((p) => p.life > 0);
  for (const r of rings) {
    r.t += dt * 1.6; r.x += r.vx * dt; const k = Math.min(1, r.t), e = 1 - Math.pow(1 - k, 3);
    g.globalAlpha = 1 - k; g.strokeStyle = '#ffd9a0'; g.lineWidth = 6 * (1 - k) + 1; g.beginPath(); g.arc(r.x, r.y, r.r * e, 0, 7); g.stroke();
    const fg = g.createRadialGradient(r.x, r.y, 0, r.x, r.y, r.r * 0.8 * (0.3 + e)); fg.addColorStop(0, `rgba(255,250,220,${(1 - k) * 0.9})`); fg.addColorStop(0.4, `rgba(255,150,60,${(1 - k) * 0.5})`); fg.addColorStop(1, 'rgba(255,80,20,0)');
    g.fillStyle = fg; g.beginPath(); g.arc(r.x, r.y, r.r, 0, 7); g.fill();
  }
  rings = rings.filter((r) => r.t < 1);
  g.restore(); g.globalAlpha = 1;
}

/* ---------- victory fireworks ---------- */
function fireworks(g, dt) {
  nextFw -= dt;
  if (nextFw <= 0 && fw.length < 180) {
    nextFw = rnd(0.5, 1.1);
    const x = rnd(W * 0.12, W * 0.88), y = rnd(H * 0.12, H * 0.58), hue = (Math.random() * 360) | 0;
    const n = 36 + ((Math.random() * 22) | 0), two = Math.random() < 0.45;
    const c1 = `hsl(${hue},100%,68%)`, c2 = `hsl(${(hue + 150) % 360},100%,68%)`, cCore = `hsl(${hue},100%,88%)`;
    fw.push({ x, y, vx: 0, vy: 0, life: 0.32, max: 0.32, c: cCore, burst: 1 });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + rnd(-0.06, 0.06), alt = two && (i & 1), v = rnd(70, 250) * (alt ? 0.58 : 1), life = rnd(1.0, 2.0);
      fw.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, c: alt ? c2 : c1 });
    }
  }
  if (!fw.length) return;
  g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  const drag = Math.pow(0.4, dt);
  let write = 0;
  for (let i = 0; i < fw.length; i++) {
    const p = fw[i];
    p.life -= dt;
    if (p.life <= 0) continue;
    fw[write++] = p;
    const k = p.life / p.max;
    if (p.burst) {
      const r = 75 * (1.2 - k * 0.5);
      g.fillStyle = p.c;
      g.globalAlpha = k * 0.22; g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fill();
      g.globalAlpha = k * 0.45; g.beginPath(); g.arc(p.x, p.y, r * 0.42, 0, 7); g.fill();
      continue;
    }
    const ox = p.x, oy = p.y;
    p.vy += 55 * dt; p.vx *= drag; p.vy *= drag; p.x += p.vx * dt; p.y += p.vy * dt;
    const alpha = k * (k < 0.3 && Math.random() < 0.35 ? 0.3 : 1);
    const tx = ox - p.vx * 0.032, ty = oy - p.vy * 0.032;
    // Soft additive outer glow + crisp bright core (no expensive shadowBlur)
    g.strokeStyle = p.c; g.globalAlpha = alpha * 0.35; g.lineWidth = 4.5 * k + 1.5;
    g.beginPath(); g.moveTo(tx, ty); g.lineTo(p.x, p.y); g.stroke();
    g.strokeStyle = '#ffffff'; g.globalAlpha = alpha * 0.85; g.lineWidth = 1.4 * k + 0.6;
    g.beginPath(); g.moveTo(tx, ty); g.lineTo(p.x, p.y); g.stroke();
  }
  fw.length = write;
  g.restore(); g.globalAlpha = 1;
}

/* ---------- defeat: drifting wreckage and embers ---------- */
function wreckage(g, dt) {
  g.fillStyle = 'rgba(120,10,10,0.14)'; g.fillRect(0, 0, W, H);
  for (const j of junk) {
    j.x += j.vx * dt; j.y += j.vy * dt; j.a += j.vr * dt;
    if (j.x < -40) j.x = W + 40; if (j.x > W + 40) j.x = -40; if (j.y < -40) j.y = H + 40; if (j.y > H + 40) j.y = -40;
    g.save(); g.translate(j.x, j.y); g.rotate(j.a); g.beginPath();
    for (let i = 0; i < j.n; i++) { const a = (i / j.n) * 6.283, r = j.r * (0.6 + 0.4 * Math.abs(Math.sin(j.seed * 50 + i * 2.3))); i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    g.closePath(); g.fillStyle = '#0c1016'; g.fill(); g.strokeStyle = 'rgba(255,130,80,0.7)'; g.lineWidth = 1.5; g.stroke();
    if (Math.random() < dt * 3) embers.push({ x: j.x, y: j.y, vx: rnd(-20, 20), vy: rnd(-30, 5), life: rnd(0.8, 2) });
    g.restore();
  }
  if (Math.random() < dt * 14) embers.push({ x: rnd(0, W), y: H + 5, vx: rnd(-10, 10), vy: -rnd(20, 70), life: rnd(2, 5) });
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const e of embers) { e.x += (e.vx + Math.sin(time * 2 + e.y * 0.02) * 10) * dt; e.y += e.vy * dt; e.life -= dt; g.globalAlpha = Math.min(1, e.life) * (0.6 + Math.random() * 0.4); g.fillStyle = e.life > 1 ? '#ffb060' : '#ff5a2a'; g.fillRect(e.x, e.y, 2, 2); }
  embers = embers.filter((e) => e.life > 0);
  g.restore(); g.globalAlpha = 1;
}

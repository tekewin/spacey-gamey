import { sanitizeShip, clone } from '../engine/ship.js';
import { inBounds } from '../engine/hex.js';
const KEY = 'spaceygamey.ships', BKEY = 'spaceygamey.battle', SKEY = 'spaceygamey.settings';
const MAX_IMPORT_BYTES = 256 * 1024;
const get = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
export const storageOk = () => { try { localStorage.setItem('sg.t', '1'); localStorage.removeItem('sg.t'); return true; } catch { return false; } };
export function listShips() {
  const raw = get(KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw.map((s) => { try { return sanitizeShip(s); } catch { return null; } }).filter(Boolean);
}
export function saveShip(ship) {
  const raw = get(KEY, []), all = Array.isArray(raw) ? raw : [], s = clone(ship);
  s.savedAt = new Date().toISOString();
  const i = all.findIndex((x) => x && x.id === s.id);
  if (i >= 0) all[i] = s; else all.push(s);
  return set(KEY, all) ? s : null;
}
export function deleteShip(id) {
  const raw = get(KEY, []);
  if (!Array.isArray(raw)) return;
  set(KEY, raw.filter((s) => s && s.id !== id));
}
export function exportShip(ship) {
  const blob = new Blob([JSON.stringify(ship, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (ship.name || 'ship').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_') + '.ship.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export async function importShipFile(file) {
  if (!file || file.size > MAX_IMPORT_BYTES) throw new Error('Ship file is too large (max 256 KB).');
  return sanitizeShip(JSON.parse(await file.text()));
}

const VALID_LOG_KINDS = new Set(['info', 'hit', 'miss', 'crit', 'turn']);
const VALID_SIDES = new Set(['human', 'ai']);
const sanitizePos = (p) => (p && typeof p === 'object' && Number.isInteger(p.col) && Number.isInteger(p.row) && inBounds(p) ? { col: p.col, row: p.row } : null);
const sanitizeBoolMap = (o) => {
  const out = {};
  if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (v && k.length <= 80) out[k] = true;
  return out;
};
const sanitizeStats = (st) => ({
  shots: Math.max(0, st?.shots | 0), hits: Math.max(0, st?.hits | 0),
  dealt: Math.max(0, st?.dealt | 0), taken: Math.max(0, st?.taken | 0), crits: Math.max(0, st?.crits | 0),
});
function sanitizeBattle(b) {
  if (!b || typeof b !== 'object' || !b.ships?.human || !b.ships?.ai) return null;
  if (!VALID_SIDES.has(b.active)) return null;
  const ships = {};
  for (const side of ['human', 'ai']) {
    const S = b.ships[side], pos = sanitizePos(S?.pos);
    if (!S || !pos) return null;
    const def = sanitizeShip(S.def);
    const a = S.ammo && typeof S.ammo === 'object' ? S.ammo : {};
    const ammo = {
      photon: Math.max(0, a.photon | 0), shell: Math.max(0, a.shell | 0), rocket: Math.max(0, a.rocket | 0), plasma: Math.max(0, a.plasma | 0),
      nuke: Array.isArray(a.nuke) ? a.nuke.slice(0, 200).map((n) => ({ thrusters: Math.max(0, Math.min(2, n?.thrusters | 0)) })) : [],
    };
    const comps = Array.isArray(S.comps) ? S.comps.filter((k) => ['photon', 'shell', 'rocket', 'plasma', 'nuke'].includes(k)) : [];
    ships[side] = {
      def, pos, damage: Math.max(0, S.damage | 0), destroyed: sanitizeBoolMap(S.destroyed), ammo, comps,
      moveLeft: Math.max(0, S.moveLeft | 0), hyperUsed: !!S.hyperUsed, rammed: !!S.rammed,
      fired: sanitizeBoolMap(S.fired), spent: sanitizeBoolMap(S.spent),
    };
  }
  const missiles = Array.isArray(b.missiles) ? b.missiles.slice(0, 100).map((m) => {
    const pos = sanitizePos(m?.pos);
    if (!pos || !VALID_SIDES.has(m.owner) || !Number.isInteger(m.id)) return null;
    return { id: m.id, owner: m.owner, pos, speed: Math.max(1, Math.min(8, m.speed | 0)), damage: Math.max(0, m.damage | 0) };
  }).filter(Boolean) : [];
  const log = Array.isArray(b.log) ? b.log.slice(-400).map((l) => ({
    turn: Math.max(1, l?.turn | 0),
    side: VALID_SIDES.has(l?.side) ? l.side : 'human',
    text: String(l?.text ?? '').slice(0, 500),
    kind: VALID_LOG_KINDS.has(l?.kind) ? l.kind : 'info',
  })) : [];
  return {
    version: 1, rng: b.rng | 0, turn: Math.max(1, b.turn | 0), active: b.active,
    over: !!b.over, winner: VALID_SIDES.has(b.winner) ? b.winner : null, hard: !!b.hard,
    ships, missiles, nextMissile: Math.max(1, b.nextMissile | 0), log,
    stats: { human: sanitizeStats(b.stats?.human), ai: sanitizeStats(b.stats?.ai) },
    aiPlan: null,
  };
}

export const saveBattle = (data) => set(BKEY, data);
export const loadBattle = () => { try { return sanitizeBattle(get(BKEY, null)); } catch { return null; } };
export const clearBattle = () => { try { localStorage.removeItem(BKEY); } catch {} };
const rawSettings = get(SKEY, {});
export const settings = {
  sound: rawSettings && typeof rawSettings === 'object' && 'sound' in rawSettings ? !!rawSettings.sound : true,
  fast: !!(rawSettings && typeof rawSettings === 'object' && rawSettings.fast),
  hard: !!(rawSettings && typeof rawSettings === 'object' && rawSettings.hard),
};
export const saveSettings = () => set(SKEY, settings);

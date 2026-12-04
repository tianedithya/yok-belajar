// Fungsi murni (tanpa dependensi) agar mudah diuji.
export { TYPES, shuffle, typePlan, parseJSON, normQuiz } from './quizai.js';

export function chunkRanges(total, size = 40) {
  const r = [];
  for (let s = 0; s < total; s += size) r.push([s, Math.min(total, s + size)]);
  return r;
}

export function cleanBabs(list) {
  return (Array.isArray(list) ? list : []).map(b => ({
    t: String(b?.t || '').trim() || 'BAB 1',
    items: (b?.items || []).filter(x => Array.isArray(x) && x[0] && x[1])
      .map(x => [String(x[0]).trim(), String(x[1]).trim(), Math.max(1, parseInt(x[2]) || 1)])
  })).filter(b => b.items.length);
}

export function mergeBabs(list) {
  const m = new Map();
  for (const b of list.flat()) {
    const e = m.get(b.t);
    if (e) e.items.push(...b.items); else m.set(b.t, { t: b.t, items: [...b.items] });
  }
  return [...m.values()];
}

export function pageMarkers(text, per = 3000) {
  let o = '';
  for (let i = 0; i < text.length; i += per) o += `[halaman ${i / per + 1}]\n` + text.slice(i, i + per) + '\n';
  return o;
}

// Gabung data lokal klien (b) dengan data tersimpan di Drive (a). Klien menang bila id sama.
export function merge(a = {}, b = {}) {
  const dead = new Set([...(a.dead || []), ...(b.dead || [])]);
  const byId = (x, y) => { const m = new Map(); [...x, ...y].forEach(i => m.set(i.id, i)); return [...m.values()]; };
  const profiles = byId(a.profiles || [], b.profiles || []).filter(p => !dead.has(p.id)).slice(0, 5);
  const hist = {};
  for (const pid of new Set([...Object.keys(a.hist || {}), ...Object.keys(b.hist || {})])) {
    if (dead.has(+pid) || !profiles.some(p => String(p.id) === pid)) continue;
    hist[pid] = byId(a.hist?.[pid] || [], b.hist?.[pid] || []);
  }
  return { profiles, hist, mats: byId(a.mats || [], b.mats || []).filter(m => !dead.has(m.id)), dead: [...dead] };
}

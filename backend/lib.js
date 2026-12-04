// Fungsi murni (tanpa dependensi) agar mudah diuji.
export const TYPES = ['mc', 'isian', 'esai', 'match', 'cerita'];
export const shuffle = a => [...a].sort(() => Math.random() - .5);
export const typePlan = (fmt, n) => Array.from({ length: n }, (_, i) => (fmt === 'campuran' || !TYPES.includes(fmt)) ? TYPES[i % 5] : fmt);

export function parseJSON(t) {
  const s = String(t).replace(/```json|```/g, '');
  const a = ['{', '['].map(c => s.indexOf(c)).filter(i => i >= 0);
  if (!a.length) throw new Error('JSON tidak ditemukan');
  const i = Math.min(...a), j = Math.max(s.lastIndexOf('}'), s.lastIndexOf(']'));
  return JSON.parse(s.slice(i, j + 1));
}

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
  return { profiles, hist, mats: byId(a.mats || [], b.mats || []), dead: [...dead] };
}

// Validasi & normalisasi soal dari AI agar sesuai skema klien.
export function normQuiz(raw, plan, topic) {
  const out = [];
  (Array.isArray(raw) ? raw : []).forEach((x, i) => {
    const t = plan[i];
    if (!t || !x || typeof x.q !== 'string' || !x.q.trim()) return;
    const b = { type: t, topic, term: String(x.term || '').slice(0, 80) || '-', q: x.q.trim() };
    if (t === 'mc' || t === 'cerita') {
      const ans = String(x.ans || '');
      const o = [...new Set((x.opts || []).map(String))].filter(v => v !== ans);
      if (!ans || o.length < 2) return;
      out.push({ ...b, opts: shuffle([ans, ...o.slice(0, 3)]), ans });
    } else if (t === 'isian' || t === 'esai') {
      if (!x.ans) return;
      out.push({ ...b, ans: String(x.ans) });
    } else if (t === 'match') {
      const pairs = (x.pairs || []).filter(p => Array.isArray(p) && p[0] && p[1]).slice(0, 4).map(p => [String(p[0]), String(p[1])]);
      if (pairs.length < 2) return;
      out.push({ ...b, term: pairs[0][0], pairs, defs: shuffle(pairs.map(p => p[1])) });
    }
  });
  return out;
}

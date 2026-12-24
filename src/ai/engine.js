// Small chess engine: 0x88 board, alpha-beta + quiescence.
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const DIRS = { n: [-33,-31,-18,-14,14,18,31,33], b: [-17,-15,15,17], r: [-16,-1,1,16], q: [-17,-16,-15,-1,1,15,16,17], k: [-17,-16,-15,-1,1,15,16,17] };
const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const isW = (p) => p < "a";
export const sqName = (s) => "abcdefgh"[s & 7] + (8 - (s >> 4));
const sqIdx = (n) => (8 - +n[1]) * 16 + n.charCodeAt(0) - 97;

export function parse(fen) {
  const [rows, turn, c, ep] = fen.split(" ");
  const b = Array(128).fill(null);
  rows.split("/").forEach((row, r) => {
    let f = 0;
    for (const ch of row) { if (ch > "0" && ch <= "8") f += +ch; else b[r * 16 + f++] = ch; }
  });
  return { b, w: turn === "w", c: c === "-" ? "" : c, ep: ep === "-" ? -1 : sqIdx(ep) };
}

function attacked({ b }, s, byW) {
  const is = (t, type) => !(t & 0x88) && b[t] === (byW ? type.toUpperCase() : type);
  if (is(s + (byW ? 15 : -15), "p") || is(s + (byW ? 17 : -17), "p")) return true;
  if (DIRS.n.some((d) => is(s + d, "n")) || DIRS.k.some((d) => is(s + d, "k"))) return true;
  for (const d of DIRS.q) {
    const diag = d === 15 || d === 17 || d === -15 || d === -17;
    for (let t = s + d; !(t & 0x88); t += d) {
      const p = b[t];
      if (!p) continue;
      const l = p.toLowerCase();
      if (isW(p) === byW && (l === "q" || l === (diag ? "b" : "r"))) return true;
      break;
    }
  }
  return false;
}

function pseudo(st) {
  const { b, w, c, ep } = st, out = [];
  const add = (f, t, fl) => {
    if (b[f].toLowerCase() === "p" && (t >> 4 === 0 || t >> 4 === 7)) for (const p of "qrbn") out.push({ f, t, p });
    else out.push({ f, t, fl });
  };
  for (let s = 0; s < 120; s++) {
    if (s & 0x88 || !b[s] || isW(b[s]) !== w) continue;
    const type = b[s].toLowerCase();
    if (type === "p") {
      const d = w ? -16 : 16;
      if (!b[s + d]) {
        add(s, s + d);
        if (s >> 4 === (w ? 6 : 1) && !b[s + 2 * d]) add(s, s + 2 * d, "2");
      }
      for (const x of [d - 1, d + 1]) {
        const t = s + x;
        if (t & 0x88) continue;
        if (b[t] && isW(b[t]) !== w) add(s, t);
        else if (t === ep) add(s, t, "e");
      }
      continue;
    }
    for (const d of DIRS[type]) {
      for (let t = s + d; !(t & 0x88); t += d) {
        if (!b[t] || isW(b[t]) !== w) add(s, t);
        if (b[t] || type === "n" || type === "k") break;
      }
    }
    const home = w ? 116 : 4;
    if (type === "k" && s === home && !attacked(st, s, !w)) {
      const R = w ? "R" : "r";
      if (c.includes(w ? "K" : "k") && b[s + 3] === R && !b[s + 1] && !b[s + 2] && !attacked(st, s + 1, !w)) add(s, s + 2, "c");
      if (c.includes(w ? "Q" : "q") && b[s - 4] === R && !b[s - 1] && !b[s - 2] && !b[s - 3] && !attacked(st, s - 1, !w)) add(s, s - 2, "c");
    }
  }
  return out;
}

const LOST = { 116: "KQ", 119: "K", 112: "Q", 4: "kq", 7: "k", 0: "q" };
function make(st, m) {
  const b = st.b.slice();
  let p = b[m.f];
  b[m.f] = null;
  if (m.p) p = st.w ? m.p.toUpperCase() : m.p;
  b[m.t] = p;
  if (m.fl === "e") b[m.t + (st.w ? 16 : -16)] = null;
  if (m.fl === "c") {
    const from = m.t > m.f ? m.f + 3 : m.f - 4;
    b[(m.f + m.t) / 2] = b[from];
    b[from] = null;
  }
  const gone = (LOST[m.f] || "") + (LOST[m.t] || "");
  return { b, w: !st.w, c: [...st.c].filter((x) => !gone.includes(x)).join(""), ep: m.fl === "2" ? (m.f + m.t) / 2 : -1 };
}

const inCheck = (st, w) => attacked(st, st.b.indexOf(w ? "K" : "k"), !w);
export const legal = (st) => pseudo(st).filter((m) => !inCheck(make(st, m), st.w));
export const perft = (st, d) => (d ? legal(st).reduce((n, m) => n + perft(make(st, m), d - 1), 0) : 1);

function evaluate(st, style) {
  const { b } = st;
  let score = 0, heavy = 0;
  for (let s = 0; s < 120; s++) if (!(s & 0x88) && b[s] && !"pPkK".includes(b[s])) heavy += VAL[b[s].toLowerCase()];
  const end = heavy < 2600;
  const kw = b.indexOf("K"), kb = b.indexOf("k");
  for (let s = 0; s < 120; s++) {
    if (s & 0x88 || !b[s]) continue;
    const p = b[s], w = isW(p), t = p.toLowerCase(), f = s & 7, r = s >> 4;
    const center = 6 - Math.abs(f - 3.5) - Math.abs(r - 3.5);
    const adv = w ? 6 - r : r - 1;
    let v = VAL[t];
    if (t === "p") v += adv * (end ? 14 : 4) + (f > 1 && f < 6 ? adv * style.center : 0);
    else if (t === "n" || t === "b") v += center * 8 - (r === (w ? 7 : 0) ? 15 : 0);
    else if (t === "k") v += end ? center * 10 : -center * 10 + (r === (w ? 7 : 0) ? 20 : 0);
    else v += center * 2;
    if (!"pk".includes(t)) {
      const k = w ? kb : kw;
      v += style.attack * (7 - Math.max(Math.abs((k & 7) - f), Math.abs((k >> 4) - r)));
    }
    score += w ? v : -v;
  }
  return st.w ? score : -score;
}

const gain = (st, m) => (st.b[m.t] ? 10 * VAL[st.b[m.t].toLowerCase()] - VAL[st.b[m.f].toLowerCase()] + 10000 : 0) + (m.p ? VAL[m.p] : 0);
const order = (st, ms) => ms.sort((a, z) => gain(st, z) - gain(st, a));

export function chooseMove({ fen, history = [], seen = [], bot }) {
  const st = parse(fen);
  const moves = order(st, legal(st));
  if (!moves.length) return null;
  const out = (m) => ({ from: sqName(m.f), to: sqName(m.t), promotion: m.p });

  // opening book (famous players' favourite lines)
  const played = history.join(" ");
  const next = (bot.book || [])
    .filter((l) => !played || l.startsWith(played + " "))
    .map((l) => l.slice(played ? played.length + 1 : 0).split(" ")[0]);
  if (next.length) {
    const pick = next[Math.floor(Math.random() * next.length)];
    const m = moves.find((x) => sqName(x.f) + sqName(x.t) === pick);
    if (m) return out(m);
  }
  if (Math.random() < bot.blunder) return out(moves[Math.floor(Math.random() * moves.length)]);

  const style = { attack: 2, center: 3, ...bot.style };
  const deadline = Date.now() + bot.time;
  let nodes = 0;
  function search(s, depth, a, z, ply) {
    if ((++nodes & 1023) === 0 && Date.now() > deadline) throw "time";
    const check = inCheck(s, s.w);
    if (check && ply < 8) depth++;
    const quiet = depth <= 0;
    if (quiet) {
      const stand = evaluate(s, style);
      if (stand >= z || ply > 9) return stand;
      a = Math.max(a, stand);
    }
    let any = false;
    for (const m of order(s, pseudo(s))) {
      if (quiet && !s.b[m.t] && !m.p) continue;
      const n = make(s, m);
      if (inCheck(n, s.w)) continue;
      any = true;
      const v = -search(n, depth - 1, -z, -a, ply + 1);
      if (v >= z) return v;
      a = Math.max(a, v);
    }
    if (!any && !quiet) return check ? -100000 + ply : 0;
    return a;
  }

  const repeats = new Set(seen);
  const key = (s) => s.b.join() + s.w;
  let best = moves[0];
  try {
    for (let d = 1; d <= bot.depth; d++) {
      let top = -Infinity, pick = best;
      for (const m of [best, ...moves.filter((x) => x !== best)]) {
        const n = make(st, m);
        let v = -search(n, d - 1, -Infinity, bot.noise ? Infinity : -top, 1);
        if (repeats.has(key(n))) v = 0;
        v += Math.random() * bot.noise;
        if (v > top) { top = v; pick = m; }
      }
      best = pick;
    }
  } catch (e) { if (e !== "time") throw e; }
  return out(best);
}
export const posKey = (fen) => { const s = parse(fen); return s.b.join() + s.w; };
export { START };

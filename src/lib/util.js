import { START_FEN } from "../../shared/room.js";

export function roomFromUrl(url) {
  try {
    const u = new URL(url);
    let code = u.searchParams.get("room");
    if (!code && u.protocol === "chessdark:") code = u.pathname.replace(/^\/+/, "");
    code = (code || "").toUpperCase();
    return /^[A-Z0-9]{4,10}$/.test(code) ? code : null;
  } catch {
    return null;
  }
}

export function shareUrl(code) {
  const base = import.meta.env.VITE_PUBLIC_URL || location.origin + location.pathname;
  return `${base}?room=${code}`;
}

export function fmtClock(ms) {
  if (ms == null) return "∞";
  const total = Math.ceil(ms / 1000);
  if (ms < 10000) return `0:0${(ms / 1000).toFixed(1)}`.replace("0:00", "0:0");
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function buildPgn(s, { white = "White", black = "Black" } = {}) {
  const d = new Date();
  const date = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
  const res = s.result ? s.result.code : "*";
  const tags = [["Event", "Chess Rush Game"], ["Site", "Chess Rush"], ["Date", date], ["White", white], ["Black", black], ["Result", res]];
  const tcMap = { "3+0": "180", "10+0": "600" };
  tags.push(["TimeControl", tcMap[s.tc] || "-"]);
  if (s.startFen && s.startFen !== START_FEN) tags.push(["SetUp", "1"], ["FEN", s.startFen]);
  const f = (s.startFen || START_FEN).split(" ");
  let n = parseInt(f[5], 10) || 1;
  const parts = s.history.map((h, i) => {
    if (h.color === "w") return `${n}. ${h.san}`;
    const t = (i === 0 ? `${n}... ` : "") + h.san;
    n++;
    return t;
  });
  const head = tags.map(([k, v]) => `[${k} "${v}"]`).join("\n");
  return `${head}\n\n${parts.join(" ")} ${res}\n`;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { /* ignore */ }
    ta.remove();
    return ok;
  }
}

export function downloadText(name, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

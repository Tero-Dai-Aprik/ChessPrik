let ctx = null;
let muted = localStorage.getItem("cd_muted") === "1";

function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(freq, dur, { type = "sine", vol = 0.15, delay = 0, to = 0 } = {}) {
  if (muted) return;
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

export const sounds = {
  move: () => tone(520, 0.08, { type: "triangle", to: 380 }),
  capture: () => { tone(300, 0.12, { type: "square", vol: 0.1, to: 120 }); tone(90, 0.14, { type: "sine", vol: 0.2 }); },
  check: () => { tone(660, 0.1, { type: "triangle" }); tone(880, 0.16, { type: "triangle", delay: 0.1 }); },
  end: () => [523, 415, 330, 262].forEach((f, i) => tone(f, 0.28, { type: "sawtooth", vol: 0.08, delay: i * 0.16 })),
};
export const isMuted = () => muted;
export function setMuted(m) {
  muted = m;
  localStorage.setItem("cd_muted", m ? "1" : "0");
}

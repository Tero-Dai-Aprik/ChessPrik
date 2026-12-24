import { useEffect, useRef, useState } from "react";
import { Chess } from "chess.js";
import App from "../App.jsx";
import Piece from "../../components/Piece.jsx";
import "./bots.css";
import { chooseMove, posKey } from "./engine.js";

const mk = (name, rating, depth, time, noise = 0, blunder = 0, extra = {}) => ({ name, rating, depth, time, noise, blunder, ...extra });
const hero = (name, about, style, book) => mk(name, "Max", 20, 2500, 8, 0, { about, style, book });
const BOTS = [
  mk("Rookie", 400, 1, 500, 250, 0.3),
  mk("Casual", 800, 2, 700, 120, 0.12),
  mk("Club", 1100, 3, 1000, 50, 0.04),
  mk("Expert", 1400, 4, 1500, 15),
  mk("Master", "Max", 20, 3000),
];
const HEROES = [
  hero("Morphy", "Fast attacks, open lines", { attack: 9, center: 6 }, ["e2e4 e7e5 f2f4", "e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 b2b4", "d2d4 d7d5", "e2e4 e7e5"]),
  hero("Fischer", "1.e4 and the Sicilian", { attack: 4, center: 5 }, ["e2e4 e7e5 g1f3 b8c6 f1b5", "e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6"]),
  hero("Kasparov", "Sharp and aggressive", { attack: 8, center: 7 }, ["d2d4 g8f6 c2c4 g7g6 b1c3 f8g7", "e2e4 c7c5 g1f3 d7d6"]),
  hero("Carlsen", "Solid, grinds endgames", { attack: 1, center: 4 }, ["d2d4 d7d5 c1f4", "g1f3 d7d5 g2g3", "e2e4 e7e5 g1f3 b8c6"]),
  hero("Judit Polgar", "Fearless attacker", { attack: 10, center: 4 }, ["e2e4 c7c5", "e2e4 e7e5 g1f3 b8c6 f1c4"]),
];
const GLYPH = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };

// Stable ids let each piece slide from its old square to its new one.
function placePieces(history) {
  const at = {};
  let id = 0;
  new Chess().board().flat().forEach((p) => p && (at[p.square] = { id: id++, type: p.type, color: p.color }));
  for (const m of history) {
    const piece = at[m.from];
    delete at[m.from];
    if (m.flags.includes("e")) delete at[m.to[0] + m.from[1]];
    at[m.to] = { ...piece, type: m.promotion || piece.type };
    const side = m.flags.includes("k") ? ["h", "f"] : m.flags.includes("q") ? ["a", "d"] : null;
    if (side) {
      const r = m.from[1];
      at[side[1] + r] = at[side[0] + r];
      delete at[side[0] + r];
    }
  }
  return Object.entries(at).map(([sq, p]) => ({ ...p, sq })).sort((a, z) => a.id - z.id);
}

let audio;
function beep(freq, len = 0.08) {
  try {
    audio ||= new AudioContext();
    audio.resume();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = "triangle";
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.18, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + len);
    o.connect(g).connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + len);
  } catch {}
}

function BotGame({ bot, me, onExit }) {
  const game = useRef(new Chess()).current;
  const [, setTick] = useState(0);
  const [sel, setSel] = useState(null);
  const [promo, setPromo] = useState(null);
  const redraw = () => { setSel(null); setPromo(null); setTick((t) => t + 1); };
  const fen = game.fen(), over = game.isGameOver(), turn = game.turn();
  const moves = game.history({ verbose: true });
  const last = moves[moves.length - 1];

  function play(move) {
    const m = game.move(move);
    if (game.inCheck()) beep(880, 0.2);
    else beep(m.captured ? 180 : 420);
    redraw();
  }

  useEffect(() => {
    if (over || turn === me) return;
    const job = { fen, bot, history: moves.map((m) => m.from + m.to), fens: moves.map((m) => m.before) };
    const start = Date.now();
    let worker, timer, guard, done = false;
    const reply = (move) => {
      if (done) return;
      done = true;
      clearTimeout(guard);
      timer = setTimeout(() => play(move), Math.max(0, 600 - (Date.now() - start)));
    };
    // If the background worker can't run on this device, think on the main thread instead.
    const fallback = () => reply(chooseMove({ ...job, bot: { ...bot, time: 700 }, seen: job.fens.map(posKey) }));
    try {
      worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
      worker.onmessage = ({ data }) => reply(data);
      worker.onerror = fallback;
      worker.postMessage(job);
      guard = setTimeout(fallback, bot.time + 3000);
    } catch {
      guard = setTimeout(fallback, 50);
    }
    return () => { done = true; worker?.terminate(); clearTimeout(timer); clearTimeout(guard); };
  }, [fen]);

  const targets = sel ? game.moves({ square: sel, verbose: true }) : [];
  function click(sq) {
    if (over || turn !== me) return;
    const hit = targets.find((m) => m.to === sq);
    if (hit) return hit.promotion ? setPromo(hit) : play({ from: sel, to: sq });
    setSel(game.get(sq)?.color === me && sq !== sel ? sq : null);
  }
  function undo() {
    game.undo();
    if (game.turn() !== me) game.undo();
    redraw();
  }

  const files = me === "w" ? "abcdefgh" : "hgfedcba";
  const ranks = me === "w" ? "87654321" : "12345678";
  const spot = (sq) => ({ left: files.indexOf(sq[0]) * 12.5 + "%", top: ranks.indexOf(sq[1]) * 12.5 + "%" });
  const taken = (color) => moves.filter((m) => m.color === color && m.captured).map((m) => GLYPH[m.captured] + "\uFE0E").join("");
  const result = game.isCheckmate() ? (turn === me ? bot.name + " wins" : "You win!") : over ? "Draw" : null;
  const bar = (name, info, color) => (
    <div className={"cb-bar" + (!over && turn === color ? " cb-turn" : "")}>
      <span className="cb-face">{name[0]}</span>
      <div><b>{name}</b><small>{info}</small></div>
      <span className="cb-taken">{taken(color)}</span>
    </div>
  );

  return (
    <div className="bot-page">
      {bar(bot.name, turn !== me && !over ? "Thinking…" : "Rating " + bot.rating, me === "w" ? "b" : "w")}
      <div className="cb-board">
        {[...ranks].flatMap((r) => [...files].map((f) => {
          const sq = f + r;
          const dark = (f.charCodeAt(0) + +r) % 2 === 0;
          const target = targets.some((m) => m.to === sq);
          const check = game.inCheck() && game.get(sq)?.type === "k" && game.get(sq).color === turn;
          return (
            <button key={sq} aria-label={sq} onClick={() => click(sq)}
              className={["cb-sq", dark ? "cb-dk" : "cb-lt", (last?.from === sq || last?.to === sq) && "cb-last",
                sel === sq && "cb-sel", target && (game.get(sq) ? "cb-take" : "cb-hint"), check && "cb-check"].filter(Boolean).join(" ")}>
              {f === files[0] && <i className="cb-rank">{r}</i>}
              {r === ranks[7] && <i className="cb-file">{f}</i>}
            </button>
          );
        }))}
        {placePieces(moves).map((p) => (
          <span key={p.id} className={`cb-pc cb-${p.color}${p.sq === sel ? " cb-lift" : ""}`} style={spot(p.sq)}>
            <Piece type={p.type} color={p.color} />
          </span>
        ))}
        {(promo || result) && (
          <div className="cb-over">
            {result ? (
              <>
                <h2>{result}</h2>
                <button onClick={() => { game.reset(); redraw(); }}>Rematch</button>
              </>
            ) : (
              <div className="bot-row">
                {["q", "r", "b", "n"].map((x) => (
                  <button key={x} className="cb-promo" onClick={() => play({ from: promo.from, to: promo.to, promotion: x })}>{GLYPH[x] + "\uFE0E"}</button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      {bar("You", game.inCheck() && turn === me ? "Check!" : turn === me && !over ? "Your move" : "Waiting", me)}
      <div className="bot-row">
        <button onClick={undo} disabled={!moves.some((m) => m.color === me)}>Undo</button>
        <button onClick={() => { game.reset(); redraw(); }}>New game</button>
        <button onClick={onExit}>Change bot</button>
      </div>
      <p className="bot-moves">{game.history().map((m, i) => (i % 2 ? m : `${i / 2 + 1}. ${m}`)).join(" ")}</p>
    </div>
  );
}

export default function Root() {
  const [open, setOpen] = useState(false);
  const [bot, setBot] = useState(null);
  const [color, setColor] = useState("w");
  if (!open) return (<><App /><button className="bot-fab" onClick={() => setOpen(true)}>♞ Play a bot</button></>);
  if (bot) return <BotGame bot={bot} me={color} onExit={() => setBot(null)} />;
  const card = (b) => (
    <button key={b.name} className="bot-card" onClick={() => setBot(b)}>
      <b>{b.name}</b><span>{b.rating}</span>{b.about && <small>{b.about}</small>}
    </button>
  );
  return (
    <div className="bot-page">
      <h2>Choose your opponent</h2>
      <div className="bot-row">
        {[["w", "Play White"], ["b", "Play Black"]].map(([c, label]) => (
          <button key={c} className={color === c ? "on" : ""} onClick={() => setColor(c)}>{label}</button>
        ))}
      </div>
      <div className="bot-grid">{BOTS.map(card)}</div>
      <h3>Famous player styles</h3>
      <div className="bot-grid">{HEROES.map(card)}</div>
      <div className="bot-row"><button onClick={() => setOpen(false)}>Back</button></div>
    </div>
  );
}

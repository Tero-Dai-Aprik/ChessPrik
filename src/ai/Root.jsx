import { useEffect, useRef, useState } from "react";
import { Chess } from "chess.js";
import App from "../App.jsx";
import "./bots.css";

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

function BotGame({ bot, me, onExit }) {
  const game = useRef(new Chess()).current;
  const [, setTick] = useState(0);
  const [sel, setSel] = useState(null);
  const [promo, setPromo] = useState(null);
  const redraw = () => { setSel(null); setPromo(null); setTick((t) => t + 1); };
  const fen = game.fen(), over = game.isGameOver(), turn = game.turn();
  const moves = game.history({ verbose: true });
  const last = moves[moves.length - 1];

  useEffect(() => {
    if (over || turn === me) return;
    const worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
    const start = Date.now();
    let timer;
    worker.onmessage = ({ data }) => {
      timer = setTimeout(() => { game.move(data); redraw(); }, Math.max(0, 500 - (Date.now() - start)));
    };
    worker.postMessage({
      fen, bot,
      history: moves.map((m) => m.from + m.to),
      fens: moves.map((m) => m.before),
    });
    return () => { worker.terminate(); clearTimeout(timer); };
  }, [fen]);

  const targets = sel ? game.moves({ square: sel, verbose: true }) : [];
  function click(sq, piece) {
    if (over || turn !== me) return;
    const hit = targets.find((m) => m.to === sq);
    if (hit) {
      if (hit.promotion) return setPromo(hit);
      game.move({ from: sel, to: sq });
      return redraw();
    }
    setSel(piece?.color === me ? sq : null);
  }
  function undo() {
    game.undo();
    if (game.turn() !== me) game.undo();
    redraw();
  }

  let squares = game.board().flatMap((row, r) => row.map((p, f) => ({ p, sq: "abcdefgh"[f] + (8 - r), dark: (r + f) % 2 })));
  if (me === "b") squares = squares.reverse();
  const status = game.isCheckmate() ? (turn === me ? "Checkmate. " + bot.name + " wins" : "Checkmate. You win!")
    : over ? "Draw" : turn !== me ? bot.name + " is thinking…" : game.inCheck() ? "Check! Your move" : "Your move";

  return (
    <div className="bot-page">
      <h2>{bot.name} <small>{bot.rating}</small></h2>
      <p className="bot-status">{status}</p>
      <div className="bot-board">
        {squares.map(({ p, sq, dark }) => (
          <button key={sq} onClick={() => click(sq, p)} aria-label={sq}
            className={["sq", dark ? "dk" : "lt", sel === sq && "sel", (last?.from === sq || last?.to === sq) && "last",
              targets.some((m) => m.to === sq) && "dot", game.inCheck() && p?.type === "k" && p.color === turn && "check"].filter(Boolean).join(" ")}>
            {p && <span className={"pc " + p.color}>{GLYPH[p.type] + "\uFE0E"}</span>}
          </button>
        ))}
      </div>
      {promo && (
        <div className="bot-row">
          {["q", "r", "b", "n"].map((x) => (
            <button key={x} onClick={() => { game.move({ from: promo.from, to: promo.to, promotion: x }); redraw(); }}>{GLYPH[x]}</button>
          ))}
        </div>
      )}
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

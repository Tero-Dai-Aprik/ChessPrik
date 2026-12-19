import { useEffect, useMemo, useState } from "react";
import { Chess } from "chess.js";
import Piece from "./Piece.jsx";

const FILES = "abcdefgh";

export default function Board({
  fen, orientation = "w", side = null, lastMove = null, onMove,
  premove = null, onPremove, premoveOn = false, interactive = true,
}) {
  const chess = useMemo(() => new Chess(fen), [fen]);
  const [sel, setSel] = useState(null);
  const [pending, setPending] = useState(null);
  useEffect(() => { setSel(null); setPending(null); }, [fen]);

  const turn = chess.turn();
  const myTurn = side === "both" || side === turn;
  const targets = useMemo(
    () => (sel && interactive && myTurn ? chess.moves({ square: sel, verbose: true }) : []),
    [sel, chess, interactive, myTurn]
  );
  const tmap = useMemo(() => {
    const m = {};
    targets.forEach((t) => { m[t.to] = t; });
    return m;
  }, [targets]);
  const kingSq = useMemo(() => {
    if (!chess.inCheck()) return null;
    for (const row of chess.board()) for (const p of row) if (p && p.type === "k" && p.color === turn) return p.square;
    return null;
  }, [chess, turn]);

  const canPick = (p) =>
    interactive && p && (side === "both" ? p.color === turn : side && p.color === side && (p.color === turn || premoveOn));

  const click = (sq) => {
    const p = chess.get(sq);
    if (sel) {
      if (sel === sq) { setSel(null); return; }
      const sp = chess.get(sel);
      if (myTurn && sp && sp.color === turn) {
        const ms = targets.filter((m) => m.to === sq);
        if (ms.length) {
          if (ms.some((m) => m.promotion)) setPending({ from: sel, to: sq });
          else onMove(sel, sq);
          setSel(null);
          return;
        }
      } else if (premoveOn && side && side !== "both" && sp && sp.color === side) {
        onPremove({ from: sel, to: sq });
        setSel(null);
        return;
      }
    }
    setSel(canPick(p) ? sq : null);
  };

  const squares = [];
  for (let r = 0; r < 8; r++)
    for (let f = 0; f < 8; f++) {
      const file = orientation === "w" ? f : 7 - f;
      const rank = orientation === "w" ? 8 - r : r + 1;
      squares.push({ sq: FILES[file] + rank, file, rank, r, f });
    }

  return (
    <div className="board" onContextMenu={(e) => { e.preventDefault(); if (onPremove) onPremove(null); }}>
      {squares.map(({ sq, file, rank, r, f }) => {
        const p = chess.get(sq);
        const t = tmap[sq];
        const cls = ["sq", (file + rank) % 2 === 1 ? "dark" : "light"];
        if (sel === sq) cls.push("sel");
        if (lastMove && (lastMove.from === sq || lastMove.to === sq)) cls.push("last");
        if (kingSq === sq) cls.push("check");
        if (premove && (premove.from === sq || premove.to === sq)) cls.push("pre");
        return (
          <div
            key={sq}
            className={cls.join(" ")}
            onClick={() => click(sq)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); click(sq); }}
          >
            {f === 0 && <span className="coord rank">{rank}</span>}
            {r === 7 && <span className="coord file">{FILES[file]}</span>}
            {p && (
              <span
                className={`piece ${p.color === "w" ? "pw" : "pb"}`}
                draggable={!!canPick(p)}
                onDragStart={(e) => {
                  if (!canPick(p)) { e.preventDefault(); return; }
                  setSel(sq);
                  e.dataTransfer.setData("text/plain", sq);
                  e.dataTransfer.effectAllowed = "move";
                }}
              >
                <Piece type={p.type} color={p.color} />
              </span>
            )}
            {t && <i className={p || t.flags.includes("e") ? "ring" : "dot"} />}
          </div>
        );
      })}
      {pending && (
        <div className="promo-backdrop" onClick={() => setPending(null)}>
          <div className="promo" onClick={(e) => e.stopPropagation()}>
            {["q", "r", "b", "n"].map((pc) => (
              <button
                key={pc}
                className="promo-btn"
                aria-label={`Promote to ${pc}`}
                onClick={() => { onMove(pending.from, pending.to, pc); setPending(null); setSel(null); }}
              >
                <Piece type={pc} color={turn} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

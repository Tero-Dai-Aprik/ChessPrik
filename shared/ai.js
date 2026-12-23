import { Chess } from "chess.js";

const PIECE_VALUES = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Simple center-control weights (0..63 in chess.js square order)
const CENTER_BONUS = {
  d4: 20, e4: 20, d5: 20, e5: 20,
  c3: 12, d3: 14, e3: 14, f3: 12,
  c6: 12, d6: 14, e6: 14, f6: 12,
};

export function ratingToConfig(rating = 1200) {
  const clamped = Math.max(400, Math.min(2400, Number(rating) || 1200));
  if (clamped < 1000) {
    return { rating: clamped, depth: 1, noise: 180, blunderChance: 0.25 };
  }
  if (clamped < 1500) {
    return { rating: clamped, depth: 2, noise: 65, blunderChance: 0.08 };
  }
  if (clamped < 1900) {
    return { rating: clamped, depth: 3, noise: 20, blunderChance: 0.02 };
  }
  return { rating: clamped, depth: 3, noise: 5, blunderChance: 0 };
}

function evaluateBoard(chess) {
  if (chess.isCheckmate()) {
    return chess.turn() === "w" ? -999999 : 999999;
  }
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition() || chess.isInsufficientMaterial()) {
    return 0;
  }

  let score = 0;
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const file = "abcdefgh"[c];
      const rank = String(8 - r);
      const sq = file + rank;
      const val = (PIECE_VALUES[p.type] || 0) + (CENTER_BONUS[sq] || 0);
      score += p.color === "w" ? val : -val;
    }
  }
  return score;
}

function orderMoves(moves) {
  return [...moves].sort((a, b) => {
    const aCap = a.captured ? (PIECE_VALUES[a.captured] || 0) * 10 - (PIECE_VALUES[a.piece] || 0) : 0;
    const bCap = b.captured ? (PIECE_VALUES[b.captured] || 0) * 10 - (PIECE_VALUES[b.piece] || 0) : 0;
    const aPromo = a.promotion ? 800 : 0;
    const bPromo = b.promotion ? 800 : 0;
    return (bCap + bPromo) - (aCap + aPromo);
  });
}

function minimax(chess, depth, alpha, beta, maximizing) {
  if (depth === 0 || chess.isGameOver()) {
    return evaluateBoard(chess);
  }

  const moves = orderMoves(chess.moves({ verbose: true }));
  if (moves.length === 0) return evaluateBoard(chess);

  if (maximizing) {
    let best = -Infinity;
    for (const m of moves) {
      chess.move(m);
      const val = minimax(chess, depth - 1, alpha, beta, false);
      chess.undo();
      if (val > best) best = val;
      if (val > alpha) alpha = val;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      chess.move(m);
      const val = minimax(chess, depth - 1, alpha, beta, true);
      chess.undo();
      if (val < best) best = val;
      if (val < beta) beta = val;
      if (beta <= alpha) break;
    }
    return best;
  }
}

export function chooseAiMove(fen, rating = 1200) {
  const chess = new Chess(fen);
  const moves = chess.moves({ verbose: true });
  if (!moves.length) return null;

  const cfg = ratingToConfig(rating);
  const maximizing = chess.turn() === "w";
  const ordered = orderMoves(moves);

  const scored = ordered.map((m) => {
    chess.move(m);
    const raw = minimax(chess, Math.max(0, cfg.depth - 1), -Infinity, Infinity, !maximizing);
    chess.undo();
    const jitter = (Math.random() * 2 - 1) * cfg.noise;
    return { move: m, score: raw + jitter };
  });

  scored.sort((a, b) => (maximizing ? b.score - a.score : a.score - b.score));

  let chosen = scored[0].move;
  if (cfg.blunderChance > 0 && Math.random() < cfg.blunderChance && scored.length > 1) {
    const pickIdx = Math.min(scored.length - 1, 1 + Math.floor(Math.random() * Math.min(4, scored.length - 1)));
    chosen = scored[pickIdx].move;
  }

  return {
    from: chosen.from,
    to: chosen.to,
    promotion: chosen.promotion || "q",
  };
}

export function getBestHint(fen, rating = 1900) {
  return chooseAiMove(fen, Math.max(1700, Number(rating) || 1900));
}

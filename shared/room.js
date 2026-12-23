// Authoritative game room. Runs on the Node server (online), in-browser (pass & play)
// and on the host phone (Bluetooth). Every mode shares this single rules/clock engine.
import { Chess } from "chess.js";
import { TIME_CONTROLS } from "./protocol.js";

export const START_FEN = new Chess().fen();
const NAMES = { w: "White", b: "Black" };
const REACTIONS = ["👍", "😮", "😂", "🔥", "👏", "😢"];

const resultText = (winner, reason) => (winner ? `${NAMES[winner]} wins by ${reason}` : `Draw by ${reason}`);
const resultCode = (winner) => (winner === "w" ? "1-0" : winner === "b" ? "0-1" : "1/2-1/2");

function kingsAdjacent(chess) {
  const ks = [];
  chess.board().forEach((row, r) =>
    row.forEach((p, c) => {
      if (p && p.type === "k") ks.push([r, c]);
    })
  );
  return ks.length === 2 && Math.max(Math.abs(ks[0][0] - ks[1][0]), Math.abs(ks[0][1] - ks[1][1])) <= 1;
}

export class Room {
  constructor({ code = "local", watchCode = null, tc = "10+0", hotseat = false } = {}) {
    this.code = code;
    this.watchCode = watchCode;
    this.hotseat = hotseat;
    this.tcKey = tc in TIME_CONTROLS ? tc : "10+0";
    this.clients = new Map();
    this.seats = { w: null, b: null };
    this.chatOn = true;
    this.chatLog = [];
    this.rematch = new Set();
    this.lastClockSent = 0;
    this.touched = Date.now();
    this._newGame(START_FEN);
    this.timer = setInterval(() => this._tick(), 250);
    if (this.timer.unref) this.timer.unref();
  }

  get tc() {
    return TIME_CONTROLS[this.tcKey];
  }

  destroy() {
    clearInterval(this.timer);
  }

  isIdle(ms) {
    for (const c of this.clients.values()) if (c.online) return false;
    return Date.now() - this.touched > ms;
  }

  // ---------- membership ----------
  join(id, send, opts = {}) {
    this.touched = Date.now();
    let c = this.clients.get(id);
    const seated = this.seats.w === id || this.seats.b === id;
    if (!this.hotseat && !c && !seated && !opts.spectate && this.seats.w && this.seats.b) {
      try {
        send({ type: "error", message: "Room is full. Ask for the spectator code to watch." });
      } catch {
        /* peer gone */
      }
      return null;
    }
    if (!c) {
      c = { id, send, role: "spectator", name: "", online: true };
      this.clients.set(id, c);
    } else {
      c.send = send;
      c.online = true;
    }
    if (this.hotseat) c.role = "both";
    else if (this.seats.w === id) c.role = "w";
    else if (this.seats.b === id) c.role = "b";
    else if (opts.spectate) c.role = "spectator";
    else if (!this.seats.w) {
      this.seats.w = id;
      c.role = "w";
    } else if (!this.seats.b) {
      this.seats.b = id;
      c.role = "b";
    } else c.role = "spectator";
    const nm = String(opts.name || "").trim().slice(0, 24);
    c.name = nm || (c.role === "w" ? "White" : c.role === "b" ? "Black" : c.role === "both" ? "Players" : "Spectator");
    this._send(c, this._roleMsg(c));
    this._send(c, this._snapshot());
    this._presence();
    return c.role;
  }

  leave(id, send) {
    const c = this.clients.get(id);
    if (!c || (send && c.send !== send)) return;
    c.online = false;
    if (c.role === "spectator") this.clients.delete(id);
    this._presence();
  }

  // ---------- inbound ----------
  receive(id, msg) {
    const c = this.clients.get(id);
    if (!c || !msg || typeof msg.type !== "string") return;
    this.touched = Date.now();
    switch (msg.type) {
      case "move": return this._move(c, msg);
      case "resign": return this._resign(c, msg);
      case "offer": return this._offer(c, msg);
      case "offerReply": return this._offerReply(c, msg);
      case "rematch": return this._rematch(c);
      case "reset": return this._reset(c, msg);
      case "sync":
      case "requestSync": return this._send(c, this._snapshot());
      case "chat": return this._chat(c, msg);
      case "react": return this._react(c, msg);
      case "chatToggle":
        if (!this._isPlayer(c)) return this._err(c, "Only players can toggle chat");
        this.chatOn = !!msg.enabled;
        return this._broadcast({ type: "settings", chatOn: this.chatOn });
      default: return this._err(c, "Unknown message type");
    }
  }

  // ---------- core ----------
  _newGame(fen) {
    this.chess = new Chess(fen);
    this.startFen = this.chess.fen();
    this.hist = [];
    this.result = null;
    this.offer = null;
    this.rematch.clear();
    const t = this.tc;
    this.clocks = { w: t ? t.base * 1000 : 0, b: t ? t.base * 1000 : 0 };
    this.initClocks = { ...this.clocks };
    this.lastTs = Date.now();
  }

  _running() {
    return !!this.tc && !this.result && this.hist.length > 0;
  }

  _settle() {
    const now = Date.now();
    if (this._running()) {
      const t = this.chess.turn();
      this.clocks[t] = Math.max(0, this.clocks[t] - (now - this.lastTs));
    }
    this.lastTs = now;
  }

  _clockMsg() {
    return { type: "clock", w: this.clocks.w, b: this.clocks.b, turn: this.chess.turn(), running: this._running() };
  }

  _tick() {
    if (!this._running()) return;
    this._settle();
    const t = this.chess.turn();
    if (this.clocks[t] <= 0) {
      if (this.chess.isInsufficientMaterial()) this._end(null, "insufficient material");
      else this._end(t === "w" ? "b" : "w", "timeout");
      return;
    }
    const now = Date.now();
    if (now - this.lastClockSent >= 1000) {
      this.lastClockSent = now;
      this._broadcast(this._clockMsg());
    }
  }
    _undo(c) {
    if (!this._isPlayer(c)) return this._err(c, "Spectators cannot undo");
    if (!this.hotseat) return this._err(c, "Undo is disabled in online rooms");
    if (!this.hist.length) return;

    this._settle();
    const steps = this.hist.length >= 2 && this.seats.w && this.seats.b ? 2 : 1;
    const keepLen = Math.max(0, this.hist.length - steps);
    const kept = this.hist.slice(0, keepLen);

    const rebuilt = new Chess(this.startFen);
    const nextHist = [];
    for (const h of kept) {
      const applied = rebuilt.move({ from: h.from, to: h.to, promotion: h.promotion });
      if (!applied) break;
      nextHist.push({
        san: applied.san,
        from: applied.from,
        to: applied.to,
        promotion: applied.promotion,
        fen: rebuilt.fen(),
        color: applied.color,
        captured: applied.captured,
      });
    }

    this.chess = rebuilt;
    this.hist = nextHist;
    this.result = null;
    this.offer = null;
    this.rematch.clear();
    this.lastClockSent = 0;
    this._broadcast(this._snapshot());
  }


  _snapshot() {
    this._settle();
    return {
      type: "sync",
      fen: this.chess.fen(),
      turn: this.chess.turn(),
      startFen: this.startFen,
      history: this.hist.map((h) => ({
        san: h.san, from: h.from, to: h.to, promotion: h.promotion, fen: h.fen, color: h.color, captured: h.captured,
      })),
      clock: { w: this.clocks.w, b: this.clocks.b, running: this._running(), turn: this.chess.turn() },
      tc: this.tcKey,
      result: this.result,
      offer: this.offer,
      chatOn: this.chatOn,
      chatLog: this.chatLog.slice(-50),
      rematch: [...this.rematch],
    };
  }

  _isPlayer(c) {
    return c.role === "w" || c.role === "b" || c.role === "both";
  }

  _side(c, msg) {
    return c.role === "both" ? (msg && (msg.color === "w" || msg.color === "b") ? msg.color : this.chess.turn()) : c.role;
  }

  _move(c, msg) {
    if (this.result) return this._err(c, "Game is over");
    const turn = this.chess.turn();
    if (!this._isPlayer(c)) return this._err(c, "Spectators cannot move");
    if (c.role !== "both" && c.role !== turn) return this._err(c, "Not your turn");
    this._settle();
    if (this.tc && this.hist.length > 0 && this.clocks[turn] <= 0) return this._tick();
    const from = String(msg.from || "");
    const to = String(msg.to || "");
    const piece = this.chess.get(from);
    const target = this.chess.get(to);
    if (!piece || piece.color !== turn) return this._err(c, "Illegal move");
    if (target && target.type === "k") return this._err(c, "Kings cannot be captured");
    let mv;
    try {
      mv = this.chess.move({ from, to, promotion: msg.promotion || undefined });
    } catch {
      return this._err(c, "Illegal move");
    }
    if (kingsAdjacent(this.chess)) {
      this.chess.undo();
      return this._err(c, "Illegal move: kings cannot be adjacent");
    }
    const fenAfter = this.chess.fen();
    if (msg.fenAfter && msg.fenAfter !== fenAfter) {
      this.chess.undo();
      this._err(c, "Position mismatch, resyncing");
      return this._send(c, this._snapshot());
    }
    const t = this.tc;
    if (t && t.inc) this.clocks[turn] += t.inc * 1000;
    const entry = {
      san: mv.san, from: mv.from, to: mv.to, promotion: mv.promotion || null, fen: fenAfter,
      color: turn, captured: mv.captured || null, w: this.clocks.w, b: this.clocks.b,
    };
    this.hist.push(entry);
    this.lastTs = Date.now();
    if (this.offer) {
      const o = this.offer;
      this.offer = null;
      this._broadcast({ type: "offerResolved", kind: o.kind, accepted: false });
    }
    this._broadcast({
      type: "move", from: entry.from, to: entry.to, promotion: entry.promotion, san: entry.san,
      fenAfter, captured: entry.captured, check: this.chess.inCheck(), turn: this.chess.turn(),
    });
    this._broadcast(this._clockMsg());
    this._detectEnd();
  }

  _detectEnd() {
    if (this.result) return;
    const opp = this.chess.turn() === "w" ? "b" : "w";
    if (this.chess.isCheckmate()) this._end(opp, "checkmate");
    else if (this.chess.isStalemate()) this._end(null, "stalemate");
    else if (this.chess.isInsufficientMaterial()) this._end(null, "insufficient material");
    else if (this.chess.isThreefoldRepetition()) this._end(null, "threefold repetition");
    else if (this.chess.isDraw()) this._end(null, "fifty-move rule");
  }

  _end(winner, reason) {
    if (this.result) return;
    this._settle();
    this.result = { winner, reason, text: resultText(winner, reason), code: resultCode(winner) };
    this.offer = null;
    this._broadcast({ type: "result", ...this.result });
    this._broadcast(this._clockMsg());
  }

  _resign(c, msg) {
    if (this.result) return;
    if (!this._isPlayer(c)) return this._err(c, "Spectators cannot resign");
    const side = this._side(c, msg);
    this._end(side === "w" ? "b" : "w", "resignation");
  }

  _offer(c, msg) {
    if (this.result) return this._err(c, "Game is over");
    if (!this._isPlayer(c)) return this._err(c, "Spectators cannot make offers");
    const kind = msg.kind;
    if (kind !== "draw" && kind !== "takeback") return this._err(c, "Unknown offer");
    if (this.offer) return this._err(c, "An offer is already pending");
    const side = this._side(c, msg);
    if (kind === "takeback" && !this.hist.some((h) => h.color === side)) return this._err(c, "No move to take back");
    this.offer = { kind, from: side };
    this._broadcast({ type: "offer", kind, from: side });
  }

  _offerReply(c, msg) {
    if (!this.offer || !this._isPlayer(c)) return;
    if (c.role !== "both" && c.role === this.offer.from) return this._err(c, "Wait for your opponent to answer");
    const o = this.offer;
    this.offer = null;
    const accepted = !!msg.accept;
    this._broadcast({ type: "offerResolved", kind: o.kind, accepted });
    if (!accepted) return;
    if (o.kind === "draw") this._end(null, "agreement");
    else this._takeback(o.from);
  }

  _takeback(side) {
    this._settle();
    while (this.hist.length) {
      const h = this.hist.pop();
      this.chess.undo();
      if (h.color === side) break;
    }
    const last = this.hist[this.hist.length - 1];
    this.clocks = last ? { w: last.w, b: last.b } : { ...this.initClocks };
    this.lastTs = Date.now();
    this._broadcast(this._snapshot());
  }

  _rematch(c) {
    if (!this._isPlayer(c)) return;
    if (!this.result) return this._err(c, "Game still in progress");
    if (this.hotseat) return this._startRematch();
    this.rematch.add(c.role);
    this._broadcast({ type: "rematchVote", from: c.role });
    if (this.rematch.has("w") && this.rematch.has("b")) this._startRematch();
  }

  _startRematch() {
    if (!this.hotseat) {
      const { w, b } = this.seats;
      this.seats = { w: b, b: w };
      for (const cl of this.clients.values()) {
        if (cl.id === this.seats.w) cl.role = "w";
        else if (cl.id === this.seats.b) cl.role = "b";
        cl.name = cl.role === "w" ? "White" : cl.role === "b" ? "Black" : cl.name;
      }
    }
    this._newGame(START_FEN);
    for (const cl of this.clients.values()) this._send(cl, this._roleMsg(cl));
    this._broadcast({ type: "reset", fen: this.startFen });
    this._broadcast(this._snapshot());
    this._presence();
  }

  _reset(c, msg) {
    if (!this._isPlayer(c)) return this._err(c, "Spectators cannot reset");
    if (!(this.hotseat || this.result || this.hist.length === 0)) return this._err(c, "Finish the game or use resign/rematch");
    const fen = msg.fen ? String(msg.fen) : START_FEN;
    try {
      new Chess(fen);
    } catch {
      return this._err(c, "Invalid FEN");
    }
    if (msg.tc && msg.tc in TIME_CONTROLS) this.tcKey = msg.tc;
    this._newGame(fen);
    this._broadcast({ type: "reset", fen: this.startFen });
    this._broadcast(this._snapshot());
    this._detectEnd();
  }

  _chat(c, msg) {
    if (!this.chatOn) return this._err(c, "Chat is disabled");
    const text = String(msg.text || "").trim().slice(0, 300);
    if (!text) return;
    const entry = { type: "chat", name: c.name, role: c.role, text, ts: Date.now() };
    this.chatLog.push(entry);
    if (this.chatLog.length > 100) this.chatLog.shift();
    this._broadcast(entry);
  }

  _react(c, msg) {
    if (!this.chatOn) return;
    if (!REACTIONS.includes(msg.emoji)) return;
    this._broadcast({ type: "react", emoji: msg.emoji, name: c.name });
  }

  // ---------- outbound ----------
  _roleMsg(c) {
    const player = c.role === "w" || c.role === "b";
    // Spectators only ever learn the spectator code, never the player code.
    const room = c.role === "spectator" ? this.watchCode || this.code : this.code;
    return { type: "role", role: c.role, room, watch: player ? this.watchCode : null, name: c.name };
  }

  _presence() {
    const on = (id) => !!(id && this.clients.get(id) && this.clients.get(id).online);
    let spectators = 0;
    for (const c of this.clients.values()) if (c.role === "spectator" && c.online) spectators++;
    this._broadcast({ type: "presence", w: this.hotseat || on(this.seats.w), b: this.hotseat || on(this.seats.b), spectators });
  }

  _err(c, message) {
    this._send(c, { type: "error", message });
  }

  _send(c, obj) {
    if (!c.online) return;
    try {
      c.send(obj);
    } catch {
      /* peer gone */
    }
  }

  _broadcast(obj) {
    for (const c of this.clients.values()) this._send(c, obj);
  }
}

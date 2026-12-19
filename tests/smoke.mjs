import assert from "node:assert/strict";
import { Room, START_FEN } from "../shared/room.js";

const last = (l, t) => [...l].reverse().find((m) => m.type === t);
function mk(opts) {
  const room = new Room(opts);
  const logs = {};
  const join = (id, opts = {}) => {
    logs[id] = [];
    room.join(id, (m) => logs[id].push(m), opts);
    return logs[id];
  };
  return { room, logs, join };
}
const mv = (room, id, from, to, promotion) => room.receive(id, { type: "move", from, to, promotion });

// roles, turn order, illegal moves, spectators
{
  const { room, join } = mk({ code: "T1", watchCode: "WATCH1", tc: "unlimited" });
  const a = join("a"), b = join("b"), c = join("c", { spectate: true });
  assert.equal(last(a, "role").watch, "WATCH1");
  assert.equal(last(c, "role").room, "WATCH1");
  assert.equal(last(c, "role").watch, null);
  const d = join("d");
  assert.match(last(d, "error").message, /full/);
  assert.equal(last(a, "role").role, "w");
  assert.equal(last(b, "role").role, "b");
  assert.equal(last(c, "role").role, "spectator");
  mv(room, "b", "e7", "e5");
  assert.match(last(b, "error").message, /Not your turn/);
  mv(room, "c", "e2", "e4");
  assert.match(last(c, "error").message, /Spectators/);
  mv(room, "a", "e2", "e5");
  assert.match(last(a, "error").message, /Illegal/);
  room.receive("a", { type: "move", from: "e2", to: "e4", fenAfter: "bogus" });
  assert.match(last(a, "error").message, /mismatch/);
  mv(room, "a", "e2", "e4");
  assert.equal(last(c, "move").san, "e4");
  mv(room, "b", "e7", "e5"); mv(room, "a", "f1", "c4"); mv(room, "b", "b8", "c6");
  mv(room, "a", "d1", "h5"); mv(room, "b", "g8", "f6"); mv(room, "a", "h5", "f7");
  assert.equal(last(c, "result").text, "White wins by checkmate");
  // rematch swaps colours
  room.receive("a", { type: "rematch" }); room.receive("b", { type: "rematch" });
  assert.equal(last(a, "role").role, "b");
  assert.equal(last(b, "role").role, "w");
  room.destroy();
}

// takeback + draw agreement + resign
{
  const { room, logs, join } = mk({ code: "T2", tc: "10+0" });
  join("a"); join("b");
  mv(room, "a", "e2", "e4"); mv(room, "b", "e7", "e5");
  room.receive("a", { type: "offer", kind: "takeback" });
  room.receive("b", { type: "offerReply", accept: true });
  assert.equal(last(logs.a, "sync").fen, START_FEN);
  room.receive("a", { type: "offer", kind: "draw" });
  room.receive("b", { type: "offerReply", accept: true });
  assert.equal(last(logs.a, "result").reason, "agreement");
  room.destroy();
}

// castling, en passant, promotion, stalemate (hotseat)
{
  const { room, logs, join } = mk({ code: "T3", tc: "unlimited", hotseat: true });
  join("p");
  room.receive("p", { type: "reset", fen: "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1" });
  mv(room, "p", "e1", "g1");
  assert.equal(last(logs.p, "move").san, "O-O");
  mv(room, "p", "e8", "c8");
  assert.equal(last(logs.p, "move").san, "O-O-O");
  room.receive("p", { type: "reset", fen: "4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1" });
  mv(room, "p", "e5", "d6");
  assert.equal(last(logs.p, "move").captured, "p");
  room.receive("p", { type: "reset", fen: "4k3/P7/8/8/8/8/8/4K3 w - - 0 1" });
  mv(room, "p", "a7", "a8");
  assert.match(last(logs.p, "error").message, /Illegal/);
  mv(room, "p", "a7", "a8", "q");
  assert.equal(last(logs.p, "move").promotion, "q");
  room.receive("p", { type: "reset", fen: "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1" });
  assert.equal(last(logs.p, "result").reason, "stalemate");
  room.destroy();
}
console.log("All smoke tests passed");

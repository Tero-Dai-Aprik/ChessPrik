import { useCallback, useEffect, useReducer } from "react";
import { sounds } from "./sound.js";

const initial = {
  role: null, room: null, watch: null, fen: null, turn: "w", startFen: null, history: [],
  clock: { w: 0, b: 0, running: false, turn: "w", at: 0 }, tc: "10+0", result: null, offer: null,
  chatOn: true, chat: [], presence: { w: false, b: false, spectators: 0 }, status: "connecting",
  error: null, rematch: [], reactions: [], resolved: null,
};

function reducer(s, a) {
  if (a.type === "status") return { ...s, status: a.status };
  if (a.type === "clearError") return { ...s, error: null };
  const m = a.msg;
  switch (m.type) {
    case "role": return { ...s, role: m.role, room: m.room, watch: m.watch || null };
    case "sync":
      return {
        ...s, fen: m.fen, turn: m.turn, startFen: m.startFen, history: m.history,
        clock: { ...m.clock, at: a.at }, tc: m.tc, result: m.result, offer: m.offer,
        chatOn: m.chatOn, chat: m.chatLog || [], rematch: m.rematch || [], error: null,
      };
    case "move": {
      const color = m.turn === "w" ? "b" : "w";
      const h = { san: m.san, from: m.from, to: m.to, promotion: m.promotion, fen: m.fenAfter, color, captured: m.captured };
      return { ...s, fen: m.fenAfter, turn: m.turn, history: [...s.history, h], offer: null, error: null };
    }
    case "clock": return { ...s, clock: { w: m.w, b: m.b, running: m.running, turn: m.turn, at: a.at } };
    case "result": return { ...s, result: m, offer: null };
    case "offer": return { ...s, offer: { kind: m.kind, from: m.from } };
    case "offerResolved": return { ...s, offer: null, resolved: { kind: m.kind, accepted: m.accepted, ts: a.at } };
    case "rematchVote": return { ...s, rematch: [...new Set([...s.rematch, m.from])] };
    case "reset": return { ...s, result: null, offer: null, rematch: [] };
    case "chat": return { ...s, chat: [...s.chat, m].slice(-100) };
    case "react": return { ...s, reactions: [...s.reactions.slice(-4), { id: a.at + Math.random(), emoji: m.emoji, name: m.name }] };
    case "settings": return { ...s, chatOn: m.chatOn };
    case "presence": return { ...s, presence: { w: m.w, b: m.b, spectators: m.spectators } };
    case "error": return { ...s, error: m.message };
    default: return s;
  }
}

export function useGame(transport) {
  const [s, dispatch] = useReducer(reducer, initial);
  useEffect(() => {
    if (!transport) return undefined;
    const onMsg = (m) => {
      dispatch({ type: "msg", msg: m, at: Date.now() });
      if (m.type === "move") (m.check ? sounds.check : m.captured ? sounds.capture : sounds.move)();
      else if (m.type === "result") sounds.end();
    };
    transport.start(onMsg, (status) => dispatch({ type: "status", status }));
    return () => transport.close();
  }, [transport]);
  const send = useCallback((m) => transport && transport.send(m), [transport]);
  return [s, send];
}

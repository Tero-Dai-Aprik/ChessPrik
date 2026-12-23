import { Room } from "../../shared/room.js";
import { chooseAiMove } from "../../shared/ai.js";

export function createBotTransport({
  onLine,
  rating = 1200,
  mode = "medium",
  humanColor = "w",
  tc = "unlimited",
  clientId = "human",
  name = "You",
}) {
  const aiColor = humanColor === "w" ? "b" : "w";
  let currentRating = rating;
  let currentMode = mode;
  let thinkTimer = null;
  let destroyed = false;

  const room = new Room({ code: "BOT", tc, hotseat: true });

  const emitToUi = (msg) => {
    if (destroyed) return;
    onLine(JSON.stringify(msg) + "\n");
  };

  const scheduleAiMove = (snap) => {
    clearTimeout(thinkTimer);
    if (destroyed || !snap || snap.result) return;
    if (snap.turn !== aiColor) return;

    thinkTimer = setTimeout(() => {
      if (destroyed) return;
      const move = chooseAiMove(snap.fen, currentRating);
      if (!move) return;
      room.receive("ai-bot", {
        type: "move",
        from: move.from,
        to: move.to,
        promotion: move.promotion,
      });
    }, 300);
  };

  const wrappedSend = (msg) => {
    if (msg && msg.type === "sync") {
      scheduleAiMove(msg);
    }
    emitToUi(msg);
  };

  room.join(clientId, wrappedSend, { name, spectate: false });
  room.join("ai-bot", () => {}, { name: `AI (${currentRating})`, spectate: false });

  // Force seat colors to match humanColor / aiColor
  if (humanColor === "b") {
    room.seats.w = "ai-bot";
    room.seats.b = clientId;
  } else {
    room.seats.w = clientId;
    room.seats.b = "ai-bot";
  }

  const initialSnap = room._snapshot();
  scheduleAiMove(initialSnap);

  return {
    send(msg) {
      if (destroyed || !msg || typeof msg !== "object") return;
      if (msg.type === "undo" && currentMode !== "easy") {
        emitToUi({ type: "error", message: "Undo is only enabled in Easy mode." });
        return;
      }
      room.receive(clientId, msg);
    },
    setRating(nextRating) {
      currentRating = Math.max(400, Math.min(2400, Number(nextRating) || 1200));
    },
    setMode(nextMode) {
      if (nextMode === "easy" || nextMode === "medium" || nextMode === "hard") {
        currentMode = nextMode;
      }
    },
    getMode() {
      return currentMode;
    },
    getAiColor() {
      return aiColor;
    },
    destroy() {
      destroyed = true;
      clearTimeout(thinkTimer);
      room.destroy();
    },
  };
}

import express from "express";
import http from "http";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { Server } from "socket.io";
import { Room } from "../shared/room.js";
import { encode, createDecoder, genCode } from "../shared/protocol.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(__dirname, "..", "dist");
const PORT = process.env.PORT || 3001;

const rooms = new Map(); // player code -> Room
const watchIndex = new Map(); // spectator code -> Room
const CODE_RE = /^[A-Z0-9]{4,10}$/;

const app = express();
app.get("/health", (_req, res) => {
  res.set("Access-Control-Allow-Origin", "*");
  res.json({ ok: true, rooms: rooms.size });
});
if (fs.existsSync(dist)) app.use(express.static(dist));
app.use((_req, res) => {
  const index = path.join(dist, "index.html");
  if (fs.existsSync(index)) res.sendFile(index);
  else res.status(404).send("Chess Rush server is running.");
});

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" }, maxHttpBufferSize: 1e5 });

io.on("connection", (socket) => {
  let room = null;
  let id = null;
  const send = (obj) => socket.emit("line", encode(obj));

  const decode = createDecoder((msg) => {
    if (msg.type === "join") {
      const code = String(msg.room || "").toUpperCase();
      if (!CODE_RE.test(code)) return send({ type: "error", message: "Invalid room code" });
      id = String(msg.clientId || socket.id).slice(0, 64);

      let target = rooms.get(code);
      let spectate = false;
      if (!target && watchIndex.has(code)) {
        target = watchIndex.get(code);
        spectate = true;
      }
      if (!target) {
        if (!msg.create) return send({ type: "error", message: "Room not found. Check the code." });
        let watch = String(msg.watch || "").toUpperCase();
        if (!CODE_RE.test(watch) || watch === code || rooms.has(watch) || watchIndex.has(watch)) watch = genCode();
        target = new Room({ code, watchCode: watch, tc: msg.tc || "10+0" });
        rooms.set(code, target);
        watchIndex.set(watch, target);
      }
      if (room && room !== target) room.leave(id, send);
      room = target;
      room.join(id, send, { name: msg.name, spectate });
      return;
    }
    if (!room) return send({ type: "error", message: "Join a room first" });
    room.receive(id, msg);
  });

  socket.on("line", (chunk) => {
    if (typeof chunk !== "string" || chunk.length > 20000) return;
    decode(chunk.endsWith("\n") ? chunk : chunk + "\n");
  });
  socket.on("disconnect", () => {
    if (room && id) room.leave(id, send);
  });
});

setInterval(() => {
  for (const [code, r] of rooms) {
    if (r.isIdle(30 * 60 * 1000)) {
      r.destroy();
      rooms.delete(code);
      if (r.watchCode) watchIndex.delete(r.watchCode);
    }
  }
}, 60 * 1000).unref();

server.listen(PORT, () => console.log(`Chess Rush server listening on :${PORT}`));

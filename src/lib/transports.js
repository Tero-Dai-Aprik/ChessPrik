// Every mode exposes the same interface: start(onMsg, onStatus), send(msg), close().
// Messages are the shared newline-delimited JSON contract.
import { io } from "socket.io-client";
import { Room } from "../../shared/room.js";
import { encode, createDecoder } from "../../shared/protocol.js";
import { BT } from "./bluetooth.js";

export function createLocalTransport({ tc }) {
  let room;
  return {
    kind: "local",
    start(onMsg, onStatus) {
      room = new Room({ code: "LOCAL", tc, hotseat: true });
      room.join("local", onMsg, { name: "Players" });
      onStatus("connected");
    },
    send(m) { if (room) room.receive("local", m); },
    close() { if (room) room.destroy(); },
  };
}

export function createSocketTransport({ url, code, watch, create, tc, name, clientId }) {
  let socket;
  return {
    kind: "online",
    start(onMsg, onStatus) {
      socket = io(url, { transports: ["websocket", "polling"], reconnection: true, reconnectionDelayMax: 3000 });
      const decode = createDecoder(onMsg);
      socket.on("connect", () => {
        onStatus("connected");
        // Re-sent on every (re)connect: the server answers with role + full FEN resync.
        socket.emit("line", encode({ type: "join", room: code, watch, create: !!create, clientId, name, tc }));
      });
      socket.on("disconnect", () => onStatus("reconnecting"));
      socket.on("connect_error", () => onStatus("reconnecting"));
      socket.on("line", decode);
    },
    send(m) { if (socket && socket.connected) socket.emit("line", encode(m)); },
    close() { if (socket) socket.disconnect(); },
  };
}

const btText = (s) => ({ listening: "waiting", connecting: "connecting", connected: "connected", disconnected: "disconnected", error: "error" }[s] || s);

export function createBtHostTransport({ tc }) {
  let room;
  let handles = [];
  let btSend;
  return {
    kind: "bt-host",
    async start(onMsg, onStatus) {
      room = new Room({ code: "BT", tc });
      room.join("local", onMsg, { name: "Host" });
      btSend = (o) => BT.send({ line: JSON.stringify(o) }).catch(() => {});
      const decode = createDecoder((m) => (m.type === "join" ? room.join("bt", btSend, { name: "Guest" }) : room.receive("bt", m)));
      handles.push(await BT.addListener("line", (e) => decode(e.line + "\n")));
      handles.push(await BT.addListener("state", (e) => {
        if (e.state === "disconnected") room.leave("bt", btSend);
        onStatus(e.state === "error" ? "error: " + (e.detail || "") : btText(e.state));
      }));
      try {
        await BT.requestAccess();
        await BT.discoverable();
        await BT.host();
      } catch (err) {
        onStatus("error: " + (err.message || err));
      }
    },
    send(m) { if (room) room.receive("local", m); },
    close() {
      handles.forEach((h) => h.remove());
      handles = [];
      BT.disconnect().catch(() => {});
      if (room) room.destroy();
    },
  };
}

export function createBtGuestTransport({ address }) {
  let handles = [];
  let report = () => {};
  const sendJoin = () => BT.send({ line: JSON.stringify({ type: "join", clientId: "bt-guest", name: "Guest" }) }).catch(() => {});
  const t = {
    kind: "bt-guest",
    async reconnect() {
      try {
        await BT.requestAccess();
        await BT.connect({ address });
      } catch (err) {
        report("error: " + (err.message || err));
      }
    },
    async start(onMsg, onStatus) {
      report = onStatus;
      const decode = createDecoder(onMsg);
      handles.push(await BT.addListener("line", (e) => decode(e.line + "\n")));
      handles.push(await BT.addListener("state", (e) => {
        if (e.state === "connected") sendJoin(); // host replies with role + FEN sync
        onStatus(e.state === "error" ? "error: " + (e.detail || "") : btText(e.state));
      }));
      await t.reconnect();
    },
    send(m) { BT.send({ line: JSON.stringify(m) }).catch(() => {}); },
    close() {
      handles.forEach((h) => h.remove());
      handles = [];
      BT.disconnect().catch(() => {});
    },
  };
  return t;
}

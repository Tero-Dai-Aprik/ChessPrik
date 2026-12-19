import { useCallback, useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import Lobby from "./components/Lobby.jsx";
import Game from "./components/Game.jsx";
import { genCode } from "../shared/protocol.js";
import { getClientId, getServerUrl } from "./lib/config.js";
import { roomFromUrl } from "./lib/util.js";
import { createBtGuestTransport, createBtHostTransport, createLocalTransport, createSocketTransport } from "./lib/transports.js";

export default function App() {
  const [session, setSession] = useState(null);
  const [name, setName] = useState(() => localStorage.getItem("cd_name") || "");
  const nameRef = useRef(name);
  nameRef.current = name;
  const counter = useRef(0);

  const open = (mode, transport) => setSession({ id: ++counter.current, mode, transport });

  const startOnline = useCallback(({ code, watch, create = false, tc = "10+0" }) => {
    const transport = createSocketTransport({ url: getServerUrl(), code, watch, create, tc, name: nameRef.current, clientId: getClientId(code) });
    try { history.replaceState(null, "", `?room=${code}`); } catch { /* ignore */ }
    open("online", transport);
  }, []);

  useEffect(() => {
        // Free servers sleep when idle; this ping starts waking it while the player is still in the lobby.
    fetch(getServerUrl() + "/health", { mode: "no-cors" }).catch(() => {});
    const c = roomFromUrl(location.href);
    if (c) startOnline({ code: c });
    let handle = null;
    if (Capacitor.isNativePlatform()) {
      CapApp.getLaunchUrl().then((r) => { const c2 = r && r.url && roomFromUrl(r.url); if (c2) startOnline({ code: c2 }); }).catch(() => {});
      CapApp.addListener("appUrlOpen", (e) => { const c3 = roomFromUrl(e.url); if (c3) startOnline({ code: c3 }); }).then((h) => { handle = h; });
    }
    return () => { if (handle) handle.remove(); };
  }, [startOnline]);

  const exit = () => {
    setSession(null);
    try { history.replaceState(null, "", location.pathname); } catch { /* ignore */ }
  };

  if (session) return <Game key={session.id} transport={session.transport} mode={session.mode} onExit={exit} />;
  return (
    <Lobby
      name={name}
      setName={setName}
      onPass={(tc) => open("local", createLocalTransport({ tc }))}
      onCreate={(tc) => startOnline({ code: genCode(), watch: genCode(), create: true, tc })}
      onJoin={(code) => startOnline({ code })}
      onBtHost={(tc) => open("bt-host", createBtHostTransport({ tc }))}
      onBtJoin={(address) => open("bt-guest", createBtGuestTransport({ address }))}
    />
  );
}

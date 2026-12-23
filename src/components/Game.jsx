import { useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import QRCode from "qrcode";
import { getServerUrl } from "../lib/config.js";
import Board from "./Board.jsx";
import MoveList from "./MoveList.jsx";
import Piece from "./Piece.jsx";
import Logo from "./Logo.jsx";
import { useGame } from "../lib/useGame.js";
import { isMuted, setMuted } from "../lib/sound.js";
import { buildPgn, copyText, downloadText, fmtClock, shareUrl } from "../lib/util.js";

function useNow(ms) {
  const [n, setN] = useState(Date.now());
  useEffect(() => {
    const i = setInterval(() => setN(Date.now()), ms);
    return () => clearInterval(i);
  }, [ms]);
  return n;
}

const EMOJI = ["👍", "😮", "😂", "🔥", "👏", "😢"];
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9 };

export default function Game({ transport, mode, onExit }) {
  const [s, send] = useGame(transport);
  const now = useNow(200);
  const [view, setView] = useState(null);
  const [flipped, setFlipped] = useState(false);
  const [autoFlip, setAutoFlip] = useState(true);
  const [premoveOn, setPremoveOn] = useState(false);
  const [premove, setPremove] = useState(null);
  const [muted, setMutedState] = useState(isMuted());
  const [qrFor, setQrFor] = useState(null);
  const [qr, setQr] = useState(null);
  const [note, setNote] = useState("");
  const [chatText, setChatText] = useState("");
  const [dismissed, setDismissed] = useState(false);
  const chatRef = useRef(null);

  const role = s.role;
  const myColor = role === "w" || role === "b" ? role : null;
  const hist = s.history;
  const live = view === null || view >= hist.length;
  const idx = live ? hist.length : view;
  const shownFen = !s.fen ? null : live ? s.fen : idx === 0 ? s.startFen : hist[idx - 1].fen;
  const lastMove = idx > 0 ? hist[idx - 1] : null;
  const liveChess = useMemo(() => (s.fen ? new Chess(s.fen) : null), [s.fen]);
  const playerLink = mode === "online" && myColor && s.room ? shareUrl(s.room) : null;
  const watchLink = mode === "online" && myColor && s.watch ? shareUrl(s.watch) : null;
  const qrLink = qrFor === "watch" ? watchLink : qrFor === "player" ? playerLink : null;

  useEffect(() => {
    if (!qrLink) { setQr(null); return; }
    QRCode.toDataURL(qrLink, { margin: 1, width: 220, color: { dark: "#0B0B0D", light: "#F5F5F5" } }).then(setQr).catch(() => setQr(null));
  }, [qrLink]);

  useEffect(() => { if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight; }, [s.chat.length]);
  useEffect(() => { setView(null); }, [hist.length]);
  useEffect(() => { setDismissed(false); }, [s.result]);

  // Fire a queued premove as soon as it is our turn.
  useEffect(() => {
    if (!premove || !myColor || s.result || s.turn !== myColor || !s.fen) return;
    const c = new Chess(s.fen);
    const legal = c.moves({ verbose: true }).find((m) => m.from === premove.from && m.to === premove.to);
    setPremove(null);
    if (!legal) return;
    const promotion = legal.promotion ? "q" : undefined;
    c.move({ from: legal.from, to: legal.to, promotion });
    send({ type: "move", from: legal.from, to: legal.to, promotion, fenAfter: c.fen() });
  }, [s.turn, s.fen]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!s.fen) {
    const unreachable = !s.error && s.status === "reconnecting";
    return (
      <div className="center-screen">
        <Logo size={64} />
        {s.error ? <p className="err big">{s.error}</p> : unreachable ? <p className="err big">Waking up the game server — this can take up to a minute. Retrying…<br /><span className="small muted">{getServerUrl()}</span></p> : <p className="muted">Connecting…</p>}
        {transport.reconnect && <button className="btn" onClick={() => transport.reconnect()}>Reconnect</button>}
        <button className="btn ghost" onClick={onExit}>Back</button>
      </div>
    );
  }

  const base = role === "b" ? "b" : "w";
  let orientation = role === "both" && autoFlip ? s.turn : base;
  if (flipped) orientation = orientation === "w" ? "b" : "w";

  const doMove = (from, to, promotion) => {
    if (!live) return;
    const c = new Chess(s.fen);
    try { c.move({ from, to, promotion }); } catch { return; }
    send({ type: "move", from, to, promotion, fenAfter: c.fen() });
  };

  const clockOf = (c) => {
    if (s.tc === "unlimited") return null;
    let ms = s.clock[c];
    if (s.clock.running && s.clock.turn === c && !s.result) ms -= now - s.clock.at;
    return Math.max(0, ms);
  };

  const cap = { w: [], b: [] };
  hist.forEach((h) => { if (h.captured) cap[h.color].push(h.captured); });
  const score = (c) => cap[c].reduce((a, t) => a + (VAL[t] || 0), 0);

  const topColor = orientation === "w" ? "b" : "w";
  const botColor = topColor === "w" ? "b" : "w";
  const bar = (c) => {
    const ms = clockOf(c);
    const active = !s.result && s.turn === c;
    const online = mode === "local" ? true : s.presence[c];
    const opp = c === "w" ? "b" : "w";
    const diff = score(c) - score(opp);
    const caps = [...cap[c]].sort((a, b) => VAL[b] - VAL[a]);
    return (
      <div className={`pbar ${active ? "active" : ""}`}>
        <span className={`avatar ${c}`}>
          <Piece type="k" color={c} />
          <i className={`presence ${online ? "on" : ""}`} />
        </span>
        <span className="pinfo">
          <span className="pname">{c === "w" ? "White" : "Black"}{myColor === c ? " · you" : ""}</span>
          <span className="cap">
            {caps.map((t, i) => <span className="mini" key={i}><Piece type={t} color={opp} /></span>)}
            {diff > 0 && <span className="diff">+{diff}</span>}
          </span>
        </span>
        <span className={`clock ${ms != null && ms < 20000 && active ? "low" : ""}`}>{fmtClock(ms)}</span>
      </div>
    );
  };

  const offerForMe = s.offer && (role === "both" || (myColor && s.offer.from !== myColor));
  const offerFromMe = s.offer && myColor && s.offer.from === myColor;
  const isPlayer = role === "w" || role === "b" || role === "both";
  const status = s.result ? s.result.text : `${s.turn === "w" ? "White" : "Black"} to move${liveChess && liveChess.inCheck() ? " — check!" : ""}`;
  const connected = s.status === "connected";
  const statusLabel = connected ? "● live" : s.status.startsWith("error") ? s.status : `● ${s.status}`;
  const waiting = mode === "online" && myColor && connected && !s.presence[myColor === "w" ? "b" : "w"] && !s.result;
  const flash = (t) => { setNote(t); setTimeout(() => setNote(""), 1800); };
  const copy = async (text, label) => flash((await copyText(text)) ? `${label} copied` : "Copy failed");

  let head = "";
  let tone = "draw";
  if (s.result) {
    const w = s.result.winner;
    if (w === null) head = "DRAW";
    else if (myColor) { head = w === myColor ? "VICTORY" : "DEFEAT"; tone = w === myColor ? "win" : "loss"; }
    else { head = w === "w" ? "WHITE WINS" : "BLACK WINS"; tone = "win"; }
  }

  const sendChat = (e) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    send({ type: "chat", text: chatText });
    setChatText("");
  };

  const title = mode === "local" ? "Pass & Play" : mode === "online" ? (role === "spectator" ? `Watching ${s.room}` : `Room ${s.room || ""}`) : mode === "bt-host" ? "Bluetooth · Host" : "Bluetooth · Guest";

  return (
    <div className="game">
      <header className="topbar">
        <button className="btn ghost small-btn" onClick={onExit}>← Exit</button>
        <span className="brand-mini"><Logo size={26} /><b className="title">{title}</b></span>
        <span className={`pill ${connected ? "ok" : "bad"}`}>{statusLabel}</span>
        <button className="btn ghost small-btn" onClick={() => { setMutedState(!muted); setMuted(!muted); }}>{muted ? "🔇" : "🔊"}</button>
      </header>

      <div className="cols">
        <section className="boardcol">
          {bar(topColor)}
          <div className="boardwrap">
            <Board
              fen={shownFen}
              orientation={orientation}
              side={role === "both" ? "both" : myColor}
              lastMove={lastMove}
              onMove={doMove}
              premove={premove}
              onPremove={setPremove}
              premoveOn={premoveOn && !!myColor}
              interactive={live && !s.result && connected}
            />
            {s.result && !dismissed && (
              <div className={`result-overlay ${tone}`}>
                <button className="x" onClick={() => setDismissed(true)} aria-label="Close">×</button>
                <div className="rhead">{head}</div>
                <div className="rsub">{s.result.text}</div>
                <div className="row wrap center">
                  {isPlayer && (mode === "local"
                    ? <button className="btn" onClick={() => send({ type: "reset" })}>New game</button>
                    : <button className="btn" onClick={() => send({ type: "rematch" })}>Rematch{s.rematch.length ? ` (${s.rematch.length}/2)` : ""}</button>)}
                  <button className="btn ghost" onClick={() => setDismissed(true)}>Review board</button>
                </div>
              </div>
            )}
          </div>
          {bar(botColor)}
        </section>

        <aside className="side">
          <div className="card">
            <div className={`status ${s.result ? "over" : ""}`}>{status}</div>
            {role === "spectator" && <div className="muted small">You are spectating</div>}
            {waiting && <div className="muted small">Waiting for your opponent — share the player code below.</div>}
            {!live && <div className="muted small">Viewing move {idx} — <button className="link" onClick={() => setView(null)}>back to live</button></div>}
            {s.error && <div className="err">{s.error}</div>}
            {note && <div className="muted small">{note}</div>}
            {!connected && transport.reconnect && <button className="btn" onClick={() => transport.reconnect()}>Reconnect</button>}
            {offerForMe && (
              <div className="offer">
                {s.offer.kind === "draw" ? "Draw offered" : "Takeback requested"} by {s.offer.from === "w" ? "White" : "Black"}
                <div className="row">
                  <button className="btn" onClick={() => send({ type: "offerReply", accept: true })}>Accept</button>
                  <button className="btn ghost" onClick={() => send({ type: "offerReply", accept: false })}>Decline</button>
                </div>
              </div>
            )}
            {offerFromMe && <div className="muted small">Waiting for opponent to answer your {s.offer.kind} request…</div>}
          </div>

          {playerLink && (
            <div className="card share">
              <div className="codes">
                <div className="codebox">
                  <span className="lbl">Player code</span>
                  <b className="bigcode">{s.room}</b>
                  <div className="row wrap">
                    <button className="btn small-btn" onClick={() => copy(s.room, "Code")}>Copy code</button>
                    <button className="btn ghost small-btn" onClick={() => copy(playerLink, "Link")}>Copy link</button>
                    <button className="btn ghost small-btn" onClick={() => setQrFor(qrFor === "player" ? null : "player")}>QR</button>
                  </div>
                </div>
                <div className="codebox spec">
                  <span className="lbl">Spectator code · watch only</span>
                  <b className="bigcode">{s.watch}</b>
                  <div className="row wrap">
                    <button className="btn ghost small-btn" onClick={() => copy(s.watch, "Code")}>Copy code</button>
                    <button className="btn ghost small-btn" onClick={() => copy(watchLink, "Link")}>Copy link</button>
                    <button className="btn ghost small-btn" onClick={() => setQrFor(qrFor === "watch" ? null : "watch")}>QR</button>
                  </div>
                </div>
              </div>
              {qrFor && qr && <img className="qr" src={qr} alt={`${qrFor} QR code`} />}
              <div className="muted small">{s.presence.spectators} watching</div>
            </div>
          )}

          <div className="card">
            <div className="row nav">
              <button className="btn ghost small-btn" onClick={() => setView(0)} disabled={!hist.length}>⏮</button>
              <button className="btn ghost small-btn" onClick={() => setView(Math.max(0, idx - 1))} disabled={idx === 0}>◀</button>
              <button className="btn ghost small-btn" onClick={() => setView(idx + 1 >= hist.length ? null : idx + 1)} disabled={live}>▶</button>
              <button className="btn ghost small-btn" onClick={() => setView(null)} disabled={live}>⏭</button>
            </div>
            <MoveList history={hist} view={view} onView={setView} />
          </div>

          <div className="card">
            <div className="row wrap">
              {isPlayer && !s.result && <button className="btn danger small-btn" onClick={() => send({ type: "resign" })}>Resign</button>}
              {isPlayer && !s.result && <button className="btn ghost small-btn" onClick={() => send({ type: "offer", kind: "draw" })} disabled={!!s.offer}>Draw</button>}
              {isPlayer && !s.result && <button className="btn ghost small-btn" onClick={() => send({ type: "offer", kind: "takeback" })} disabled={!!s.offer || !hist.length}>Takeback</button>}
              {mode === "local" && !s.result && <button className="btn ghost small-btn" onClick={() => send({ type: "reset" })}>New game</button>}
              <button className="btn ghost small-btn" onClick={() => setFlipped(!flipped)}>Flip</button>
              {role === "both" && <label className="chk"><input type="checkbox" checked={autoFlip} onChange={(e) => setAutoFlip(e.target.checked)} /> Auto-flip</label>}
              {myColor && <label className="chk"><input type="checkbox" checked={premoveOn} onChange={(e) => { setPremoveOn(e.target.checked); setPremove(null); }} /> Premoves</label>}
              {premove && <button className="btn ghost small-btn" onClick={() => setPremove(null)}>Clear premove</button>}
            </div>
            <div className="row wrap">
              <button className="btn ghost small-btn" onClick={() => copy(buildPgn(s), "PGN")}>Copy PGN</button>
              <button className="btn ghost small-btn" onClick={() => downloadText("game.pgn", buildPgn(s))}>Download PGN</button>
              <button className="btn ghost small-btn" onClick={() => copy(shownFen, "FEN")}>Copy FEN</button>
            </div>
          </div>

          {mode !== "local" && (
            <div className="card">
              <div className="row between">
                <b className="small">Chat</b>
                {isPlayer && <label className="chk"><input type="checkbox" checked={s.chatOn} onChange={(e) => send({ type: "chatToggle", enabled: e.target.checked })} /> Enabled</label>}
              </div>
              {s.chatOn ? (
                <>
                  <div className="chat" ref={chatRef}>
                    {s.chat.map((m, i) => <div key={i} className="msg"><b>{m.name}:</b> {m.text}</div>)}
                  </div>
                  <div className="row wrap">
                    {EMOJI.map((e) => <button key={e} className="btn ghost emoji" onClick={() => send({ type: "react", emoji: e })}>{e}</button>)}
                  </div>
                  <form className="row" onSubmit={sendChat}>
                    <input className="input" value={chatText} maxLength={300} onChange={(e) => setChatText(e.target.value)} placeholder="Say something…" />
                    <button className="btn small-btn" type="submit">Send</button>
                  </form>
                </>
              ) : <div className="muted small">Chat is turned off for this room</div>}
            </div>
          )}
        </aside>
      </div>
      <div className="reactions">
        {s.reactions.map((r) => <span key={r.id} className="react" title={r.name}>{r.emoji}</span>)}
      </div>
    </div>
  );
}

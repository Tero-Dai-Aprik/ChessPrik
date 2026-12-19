import { useState } from "react";
import { BT, btAvailable } from "../lib/bluetooth.js";
import Logo from "./Logo.jsx";
import Piece from "./Piece.jsx";

const TCS = [
  ["3+0", "3 min", "Blitz"],
  ["10+0", "10 min", "Rapid"],
  ["unlimited", "∞", "Casual"],
];

export default function Lobby({ name, setName, onPass, onCreate, onJoin, onBtHost, onBtJoin }) {
  const [tc, setTc] = useState("10+0");
  const [code, setCode] = useState("");
  const [devices, setDevices] = useState(null);
  const [btErr, setBtErr] = useState("");
  const native = btAvailable();

  const loadPaired = async () => {
    setBtErr("");
    try {
      await BT.requestAccess();
      const r = await BT.paired();
      setDevices(r.devices);
      if (!r.devices.length) setBtErr("No paired devices. Pair the other phone in Android Bluetooth settings first.");
    } catch (e) {
      setBtErr(e.message || String(e));
    }
  };

  return (
    <div className="lobby">
      <div className="hero-row">
        <Logo size={76} />
        <div>
          <h1 className="wordmark">CHESS<span>RUSH</span></h1>
          <p className="tag">Fast. Fierce. Anywhere.</p>
        </div>
      </div>

      <div className="panel">
        <div className="label">Time control</div>
        <div className="segs">
          {TCS.map(([k, big, small]) => (
            <button key={k} className={`seg ${tc === k ? "on" : ""}`} onClick={() => setTc(k)}>
              <b>{big}</b><span>{small}</span>
            </button>
          ))}
        </div>
        <label className="label">Your name
          <input className="input" value={name} maxLength={24} placeholder="Optional" onChange={(e) => { setName(e.target.value); localStorage.setItem("cd_name", e.target.value); }} />
        </label>
      </div>

      <div className="tile">
        <div className="tile-icon"><Piece type="q" color="w" /></div>
        <div className="tile-body">
          <h3>Play online</h3>
          <p className="muted small">Create a room and send the code to a friend. They type it and you are in.</p>
          <button className="btn big" onClick={() => onCreate(tc)}>Create room</button>
          <div className="joinrow">
            <input className="input code" value={code} maxLength={10} placeholder="ENTER CODE" onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} />
            <button className="btn ghost" disabled={code.length < 4} onClick={() => onJoin(code)}>Join</button>
          </div>
          <p className="muted small">Player code joins the match. Spectator code watches it.</p>
        </div>
      </div>

      <div className="tile">
        <div className="tile-icon duo"><Piece type="p" color="w" /><Piece type="p" color="b" /></div>
        <div className="tile-body">
          <h3>Pass &amp; play</h3>
          <p className="muted small">Two players, one screen. No internet needed.</p>
          <button className="btn" onClick={() => onPass(tc)}>Start</button>
        </div>
      </div>

      <div className="tile">
        <div className="tile-icon"><Piece type="r" color="w" /></div>
        <div className="tile-body">
          <h3>Bluetooth duel</h3>
          {!native ? (
            <p className="muted small">Offline Bluetooth play is available in the Android app. Install it on both phones.</p>
          ) : (
            <>
              <p className="muted small">Pair both phones in Android settings once. One hosts (White), the other joins (Black).</p>
              <div className="row wrap">
                <button className="btn" onClick={() => onBtHost(tc)}>Host</button>
                <button className="btn ghost" onClick={loadPaired}>Join…</button>
              </div>
              {devices && devices.map((d) => (
                <button key={d.address} className="btn ghost dev" onClick={() => onBtJoin(d.address)}>{d.name} <span className="muted small">{d.address}</span></button>
              ))}
              {btErr && <div className="err">{btErr}</div>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

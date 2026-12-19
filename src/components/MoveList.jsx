export default function MoveList({ history, view, onView }) {
  const rows = [];
  for (let i = 0; i < history.length; i += 2) rows.push([history[i], history[i + 1], i]);
  const cur = view === null ? history.length : view;
  const cell = (h, idx) =>
    h ? (
      <button className={`mv ${cur === idx + 1 ? "on" : ""}`} onClick={() => onView(idx + 1 >= history.length ? null : idx + 1)}>
        {h.san}
      </button>
    ) : <span />;
  return (
    <div className="moves">
      {rows.length === 0 && <div className="muted small">No moves yet</div>}
      {rows.map(([w, b, i]) => (
        <div className="mrow" key={i}>
          <span className="num">{i / 2 + 1}.</span>
          {cell(w, i)}
          {cell(b, i + 1)}
        </div>
      ))}
    </div>
  );
}

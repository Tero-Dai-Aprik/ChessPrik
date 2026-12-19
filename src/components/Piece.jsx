// Minimal flat SVG chess pieces (original artwork). 45x45 viewBox.
export default function Piece({ type, color }) {
  const fill = color === "w" ? "#F8FAFC" : "#0B1220";
  const line = color === "w" ? "#0F172A" : "#D1D5DB";
  const common = { fill, stroke: line, strokeWidth: 1.4, strokeLinejoin: "round", strokeLinecap: "round" };
  const detail = { fill: "none", stroke: line, strokeWidth: 1.4, strokeLinecap: "round" };
  let body;
  switch (type) {
    case "p":
      body = (
        <g {...common}>
          <circle cx="22.5" cy="13" r="5.5" />
          <path d="M16 35c0-8 4-10 4.5-14h4c.5 4 4.5 6 4.5 14z" />
          <path d="M12.5 35h20v4h-20z" />
        </g>
      );
      break;
    case "r":
      body = (
        <g {...common}>
          <path d="M12.5 39v-4h20v4z" />
          <path d="M15 35V19h15v16z" />
          <path d="M13 19v-6h4v3h3.5v-3h4v3H28v-3h4v6z" />
        </g>
      );
      break;
    case "n":
      body = (
        <g {...common}>
          <path d="M12 39c0-6 1-10 5-14l-5 1-1-4 9-11 2-3 2 3c7 1 11 6 11 14v14z" />
          <circle cx="21" cy="14.5" r="1.3" fill={line} stroke="none" />
        </g>
      );
      break;
    case "b":
      body = (
        <g {...common}>
          <circle cx="22.5" cy="7" r="2.2" />
          <path d="M22.5 9c4 4 7 8 7 13 0 3-2 5-3 6h-8c-1-1-3-3-3-6 0-5 3-9 7-13z" />
          <path d="M19 28h7v7h-7z" />
          <path d="M12.5 39c3-4 6-4 10-4s7 0 10 4z" />
          <path d="M22.5 14v7M19 17.5h7" {...detail} />
        </g>
      );
      break;
    case "q":
      body = (
        <g {...common}>
          <circle cx="10" cy="14" r="2.4" />
          <circle cx="22.5" cy="8.5" r="2.4" />
          <circle cx="35" cy="14" r="2.4" />
          <path d="M10 16l5.5 17h14L35 16l-7.5 7-5-13-5 13z" />
          <path d="M13 33h19v6H13z" />
        </g>
      );
      break;
    default:
      body = (
        <g {...common}>
          <path d="M13 39l2-15C11 18 16 14 22.5 14S34 18 30 24l2 15z" />
          <path d="M21 3.5h3v3h3v3h-3v3h-3v-3h-3v-3h3z" />
        </g>
      );
  }
  return (
    <svg viewBox="0 0 45 45" className="pc" aria-hidden="true">
      {body}
    </svg>
  );
}

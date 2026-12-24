import { useLayoutEffect, useRef } from "react";

const BASE = "M10 36h25a2 2 0 0 1 2 2v3H8v-3a2 2 0 0 1 2-2z";
const SHAPES = {
  p: ["M22.500 8a6.500 6.500 0 0 1 4 11.600q3 1 3 3h-4q0 8 7 13.400h-20q7-5.400 7-13.400h-4q0-2 3-3A6.500 6.500 0 0 1 22.500 8z"],
  r: ["M11 8h5v4h4V8h5v4h4V8h5v9l-4 4 1.500 10 3.500 4H11l3.500-4L16 21l-5-4z"],
  n: ["M13 35c0-9 8-11 9-16-3 3-6 3-8 5-3 2-7-1-5-4l7-9 2-6 4 4c9 1 13 9 13 17v9z"],
  b: ["M22.500 5a3 3 0 0 1 2 5.200c5 3.800 8 8 8 12.800q0 5-4 8l3 4v1h-18v-1l3-4q-4-3-4-8c0-4.800 3-9 8-12.800a3 3 0 0 1 2-5.200z"],
  q: ["M9 13l7 8 2-13 4.500 12L27 8l2 13 7-8-4 18 2 4H11l2-4z"],
  k: ["M20.500 3h4v3h3v4h-3v4h-4v-4h-3V6h3z", "M22.500 14c3 0 5 3 4.500 6 4-4 12-3 11 4-1 5-6 7-7 11H14c-1-4-6-6-7-11-1-7 7-8 11-4-.500-3 1.500-6 4.500-6z"],
};
const DETAIL = { n: "M19 14.500h.100", b: "M22.500 15v8M18.500 19h8" };

// Pieces that just left a square, so the arriving one knows where to slide from.
let departed = [];

export default function Piece(props) {
  const raw = props.piece ?? props.code ?? props;
  const type = (typeof raw === "string" ? raw.slice(-1) : raw.type).toLowerCase();
  const color = typeof raw !== "string" ? raw.color : raw.length > 1 ? raw[0] : raw === raw.toUpperCase() ? "w" : "b";
  const ref = useRef(null);

  useLayoutEffect(() => {
    const el = ref.current, code = color + type;
    const now = el.getBoundingClientRect();
    // More than four changes at once means a reset or history jump, so don't animate.
    if (departed.length <= 4 && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const from = departed.find((d) => d.code === code && Math.hypot(d.x - now.x, d.y - now.y) > 2);
      if (from) {
        el.style.zIndex = 5;
        el.animate([{ transform: `translate(${from.x - now.x}px, ${from.y - now.y}px)` }, { transform: "none" }], { duration: 220, easing: "ease-out" })
          .onfinish = () => (el.style.zIndex = "");
      }
    }
    return () => {
      const r = el.getBoundingClientRect();
      departed.push({ code, x: r.x, y: r.y });
      setTimeout(() => (departed = []), 0);
    };
  }, [type, color]);

  const white = color === "w";
  const line = white ? "#5E5B57" : "#17161A";
  return (
    <svg ref={ref} viewBox="0 0 45 45" className={props.className} aria-label={color + type}
      style={{ width: "90%", height: "90%", display: "block", position: "relative", pointerEvents: "none", filter: "drop-shadow(0 2px 1px rgba(0,0,0,.35))" }}>
      <g fill={white ? "#FAF9F6" : "#45424A"} stroke={line} strokeWidth="1.500" strokeLinejoin="round">
        {SHAPES[type].map((d) => <path key={d} d={d} />)}
        <path d={BASE} />
      </g>
      {DETAIL[type] && <path d={DETAIL[type]} fill="none" stroke={white ? line : "#E8E6E3"} strokeWidth="2.200" strokeLinecap="round" />}
    </svg>
  );
}
export { Piece };

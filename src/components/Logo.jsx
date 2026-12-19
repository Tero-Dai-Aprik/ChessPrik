export default function Logo({ size = 44 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-label="Chess Rush logo">
      <defs>
        <linearGradient id="cr-lg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FF4D5E" />
          <stop offset="1" stopColor="#B80F24" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill="url(#cr-lg)" />
      <path d="M-4 52L40 8h10L6 52z" fill="#fff" opacity=".13" />
      <g transform="translate(6.7 6.2) scale(1.1)">
        <path d="M12 39c0-6 1-10 5-14l-5 1-1-4 9-11 2-3 2 3c7 1 11 6 11 14v14z" fill="#fff" stroke="#5B0716" strokeWidth="1" strokeLinejoin="round" />
      </g>
    </svg>
  );
}


const GITHUB_URL = "https://github.com/Tero-Dai-Aprik/ChessPrik";
const APK_DOWNLOAD_URL =
"https://github.com/Tero-Dai-Aprik/ChessPrik/releases/download/v1.0.1/chess-rush.apk";
// -----------------------------------------------------

(function () {
  const url = GITHUB_URL.replace(/\/+$/, "");
  const links = { "gh-nav": url, "gh-hero": url, "gh-repo": url, "gh-actions": url ? url + "/actions" : "" };
  Object.entries(links).forEach(([id, href]) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (href) el.href = href;
    else el.style.display = "none"; // hide GitHub buttons until GITHUB_URL is set
  });
  const apkEl = document.getElementById("apk-download");
  if (apkEl) {
    if (APK_DOWNLOAD_URL) apkEl.href = APK_DOWNLOAD_URL;
    else apkEl.style.display = "none";
  }

  const note = document.getElementById("gh-note");
  if (note && url) note.innerHTML = '<a href="' + url + '" target="_blank" rel="noopener">Source on GitHub</a>';
  document.getElementById("year").textContent = "© " + new Date().getFullYear();

  // Decorative board with minimal pieces (same style as the game)
  const fillOf = (c) => (c === "w" ? "#F8FAFC" : "#0B1220");
  const lineOf = (c) => (c === "w" ? "#0F172A" : "#D1D5DB");
  const shapes = {
    p: '<circle cx="22.5" cy="13" r="5.5"/><path d="M16 35c0-8 4-10 4.5-14h4c.5 4 4.5 6 4.5 14z"/><path d="M12.5 35h20v4h-20z"/>',
    r: '<path d="M12.5 39v-4h20v4z"/><path d="M15 35V19h15v16z"/><path d="M13 19v-6h4v3h3.5v-3h4v3H28v-3h4v6z"/>',
    n: '<path d="M12 39c0-6 1-10 5-14l-5 1-1-4 9-11 2-3 2 3c7 1 11 6 11 14v14z"/>',
    b: '<circle cx="22.5" cy="7" r="2.2"/><path d="M22.5 9c4 4 7 8 7 13 0 3-2 5-3 6h-8c-1-1-3-3-3-6 0-5 3-9 7-13z"/><path d="M19 28h7v7h-7z"/><path d="M12.5 39c3-4 6-4 10-4s7 0 10 4z"/>',
    q: '<circle cx="10" cy="14" r="2.4"/><circle cx="22.5" cy="8.5" r="2.4"/><circle cx="35" cy="14" r="2.4"/><path d="M10 16l5.5 17h14L35 16l-7.5 7-5-13-5 13z"/><path d="M13 33h19v6H13z"/>',
    k: '<path d="M13 39l2-15C11 18 16 14 22.5 14S34 18 30 24l2 15z"/><path d="M21 3.5h3v3h3v3h-3v3h-3v-3h-3v-3h3z"/>',
  };
  const svg = (t, c) =>
    '<svg viewBox="0 0 45 45"><g fill="' + fillOf(c) + '" stroke="' + lineOf(c) + '" stroke-width="1.4" stroke-linejoin="round">' + shapes[t] + "</g></svg>";
  // Position after 1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5
  const rows = ["r1bqk1nr", "pppp1ppp", "2n5", "2b1p3", "2B1P3", "5N2", "PPPP1PPP", "RNBQK2R"];
  const board = document.getElementById("board");
  rows.forEach((row, r) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) { for (let i = 0; i < +ch; i++) cell(r, f++, null); }
      else cell(r, f++, ch);
    }
  });
  function cell(r, f, ch) {
    const d = document.createElement("div");
    d.className = (r + f) % 2 === 1 ? "d" : "l";
    if ((r === 4 && f === 2) || (r === 3 && f === 2)) d.className += " hl";
    if (ch) d.innerHTML = svg(ch.toLowerCase(), ch === ch.toUpperCase() ? "w" : "b");
    board.appendChild(d);
  }
})();

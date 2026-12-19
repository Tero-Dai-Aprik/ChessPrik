// Builds ./public for Firebase Hosting: landing page at /, the chess web app at /play/
import fs from "node:fs";

if (!fs.existsSync("dist")) throw new Error("dist/ not found - run `vite build` first");
fs.rmSync("public", { recursive: true, force: true });
fs.mkdirSync("public", { recursive: true });
fs.cpSync("site", "public", { recursive: true });
fs.cpSync("dist", "public/play", { recursive: true });
console.log("public/ is ready: / (landing page) and /play/ (game)");

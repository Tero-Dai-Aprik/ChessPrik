# Chess Rush

One codebase: React + Vite web app and Capacitor Android APK.

```
shared/        protocol.js (NDJSON codec) + room.js (rules, clocks, offers: runs on server, in browser, on host phone)
server/        Express + Socket.IO (also serves dist/ if built)
src/           React client (Board, Game, Lobby, transports for local / socket / Bluetooth)
android-overlay/  Kotlin Bluetooth RFCOMM plugin + MainActivity (copied in by scripts/patch-android.py)
scripts/patch-android.py   enables Kotlin, adds BT permissions + deep links to the generated android/ project
.github/workflows/build-apk.yml   builds a debug APK
tests/smoke.mjs   engine tests (npm test)
```

## Run locally
    npm install
    npm test
    npm run dev:all        # server :3001 + Vite :5173

## Deploy
Backend (Render/Railway): build `npm install && npm run build`, start `npm run server`. It also serves the web app.
Frontend (Vercel/Netlify): build `npm run build`, output `dist`, env `VITE_SERVER_URL` and `VITE_PUBLIC_URL`.

## APK
GitHub repo → Settings → Variables → set `VITE_SERVER_URL`, `VITE_PUBLIC_URL`, optional `DEEPLINK_HOST` (host of your web app, for https deep links).
Actions → "Build Android APK" → Run workflow → download artifact `app-debug.apk`.
Local: `npm run build && npx cap add android && python3 scripts/patch-android.py && npx cap sync android && cd android && ./gradlew assembleDebug`.

## Firebase Hosting (website + web game)
Firebase Hosting serves static files only, so the Socket.IO server must stay on Render/Railway.
1. Create a project at console.firebase.google.com.
2. Create `.env` in this folder:
       VITE_SERVER_URL=https://your-server.onrender.com
       VITE_PUBLIC_URL=https://your-project.web.app/play/
3. `npx firebase-tools login` then `npx firebase-tools use --add` (pick your project).
4. Put your GitHub URL in `site/script.js` (GITHUB_URL).
5. `npm run deploy`  ->  landing page at /, game at /play/.

## Room codes
Create room -> you get a PLAYER code and a separate SPECTATOR code. Players type the player code on the lobby screen; spectators type the spectator code and can only watch and chat.
The server address is baked in at build time (`VITE_SERVER_URL`), so nobody ever types a server link. In dev it auto-connects to localhost:3001.

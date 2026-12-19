// The server address is baked in at build time (VITE_SERVER_URL), so players only ever type a room code.
export function getServerUrl() {
  if (import.meta.env.VITE_SERVER_URL) return import.meta.env.VITE_SERVER_URL;
  return import.meta.env.DEV ? `http://${location.hostname}:3001` : location.origin;
}

export function getClientId(room) {
  const k = "cd_client_" + room;
  let id = sessionStorage.getItem(k);
  if (!id) {
    id = Math.random().toString(36).slice(2) + Date.now().toString(36);
    sessionStorage.setItem(k, id);
  }
  return id;
}

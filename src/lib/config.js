const PRODUCTION_SERVER = "https://chess-aprik-server.onrender.com";

export function getServerUrl() {
  if (import.meta.env.VITE_SERVER_URL) return import.meta.env.VITE_SERVER_URL;
  return import.meta.env.DEV ? `http://${location.hostname}:3001` : PRODUCTION_SERVER;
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

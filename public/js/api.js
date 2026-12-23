// API base: same-origin by default, overridden by window.__API (set at build time on static hosts).
export const API = (path) => (window.__API || '') + path;
export const WS_URL = () => {
  const base = window.__API || location.origin;
  const u = new URL(base, location.origin);
  return (u.protocol === 'https:' ? 'wss://' : 'ws://') + u.host + '/ws';
};

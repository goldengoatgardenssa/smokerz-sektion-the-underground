import { WebSocket } from 'ws';
const ws = new WebSocket('ws://localhost:3400/ws');
ws.on('open', () => {
  ws.send(JSON.stringify({ t: 'hi', id: 'peer-1', name: 'PeerTest', color: '#ff5ea8', x: 2, z: 20 }));
  let i = 0;
  setInterval(() => {
    i += 0.2;
    ws.send(JSON.stringify({ t: 'pos', x: 2 + i, y: 0, z: 20, yaw: 0 }));
  }, 100);
  ws.send(JSON.stringify({ t: 'chat', text: 'hello from the peer script' }));
});
ws.on('message', (m) => {
  const d = JSON.parse(m.toString());
  if (d.t === 'peers') console.log('peers:', d.n);
});
setTimeout(() => process.exit(0), 9000);

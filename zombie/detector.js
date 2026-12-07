import { activateHostControl, activateLaserControl, hostBlocksLaserInput, isLocalLaserLab } from '../laser-ui.js?local=1';

function receiveShot(message) {
  if (message?.type !== 'shot' || hostBlocksLaserInput()) return;
  const x = Number(message.x), y = Number(message.y);
  const activate = message.activateControls !== false;
  if (activateHostControl(x, y, activate) || activateLaserControl(x, y, document, activate)) return;
  window.dispatchEvent(new CustomEvent('laser-shot', {detail: {x, y}}));
}

const detector = new BroadcastChannel('laser-lab-shots-v1');
detector.addEventListener('message', ({data}) => {
  if (data?.source === 'web') receiveShot(data);
});

let socket;
let reconnect;
function connect() {
  try {
    socket = new WebSocket('ws://127.0.0.1:8765');
  } catch {
    return;
  }
  socket.addEventListener('message', ({data}) => {
    try {
      receiveShot(JSON.parse(data));
    } catch {
      // Ignore malformed messages from the local detector.
    }
  });
  socket.addEventListener('close', scheduleReconnect);
}
function scheduleReconnect() {
  reconnect = setTimeout(connect, 2500);
}
if (isLocalLaserLab()) connect();

if (window.parent !== window) {
  document.querySelector('#return-to-games').addEventListener('click', event => {
    event.preventDefault();
    window.parent.postMessage({type: 'laser-game-exit'}, location.origin);
  });
}

window.addEventListener('pagehide', () => {
  detector.close();
  clearTimeout(reconnect);
  socket?.removeEventListener('close', scheduleReconnect);
  socket?.close();
});

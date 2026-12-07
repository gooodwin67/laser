import { isLocalLaserLab } from './laser-ui.js?local=1';

let host = document;
try {
  // Keep both the detector and the embedded game in the same fullscreen viewport.
  host = window.parent.document;
} catch {
  // A standalone or cross-origin game can use its own document.
}

const toolbarButton = document.querySelector('#fullscreen-toggle');
const button = toolbarButton ?? document.createElement('button');
const local = isLocalLaserLab(host.URL) && new URL(host.URL).searchParams.get('local') === '1';
button.type = 'button';
if (!toolbarButton) Object.assign(button.style, {
  position: 'fixed',
  bottom: 'max(16px, env(safe-area-inset-bottom))',
  left: '50%',
  transform: 'translateX(-50%)',
  zIndex: '100',
  padding: '8px 12px',
  background: '#182a3b',
  color: '#effaff',
  border: '1px solid #658199',
  borderRadius: '8px',
  font: '600 14px system-ui, sans-serif',
  cursor: 'pointer',
});

function sync() {
  const expanded = Boolean(host.fullscreenElement || host.defaultView.laserLabFullscreen);
  button.textContent = expanded ? 'Свернуть' : 'На весь экран';
  button.setAttribute('aria-pressed', String(expanded));
}

button.addEventListener('click', async () => {
  try {
    if (local) {
      const response = await fetch('/local/fullscreen', { method: 'POST' });
      if (!response.ok) throw new Error('Local window unavailable');
      host.defaultView.laserLabFullscreen = (await response.json()).expanded;
      host.dispatchEvent(new host.defaultView.Event('laser-lab-fullscreenchange'));
    } else if (host.fullscreenElement) await host.exitFullscreen();
    else await host.documentElement.requestFullscreen();
  } catch {
    button.textContent = 'Полноэкранный режим недоступен';
  }
});

if (local || host.fullscreenEnabled) {
  for (const type of ['fullscreenchange', 'laser-lab-fullscreenchange']) {
    host.addEventListener(type, sync);
    window.addEventListener('pagehide', () => host.removeEventListener(type, sync));
  }
  sync();
  if (toolbarButton) button.hidden = false;
  else document.body.append(button);
}

const storageKey = 'laser-lab-hit-marker';
const visibilityKey = 'laser-lab-show-hit-marker';
const styles = ['default', 'red-ring', 'red-dot'];

function readStyle() {
  try {
    return localStorage.getItem(storageKey) ??
      JSON.parse(localStorage.getItem('laser-lab-web-v1') || '{}').hitMarker;
  } catch {
    return 'red-dot';
  }
}

function applyStyle(style) {
  document.documentElement.dataset.hitMarker = styles.includes(style) ? style : 'red-dot';
  for (const select of document.querySelectorAll('select[data-hit-marker]')) {
    select.value = getHitMarker();
  }
}

export function getHitMarker() {
  return document.documentElement.dataset.hitMarker;
}

export function bindHitMarker(select) {
  select.value = getHitMarker();
  select.addEventListener('change', () => {
    applyStyle(select.value);
    try { localStorage.setItem(storageKey, getHitMarker()); } catch {}
  });
}

export function isHitMarkerVisible() {
  return document.documentElement.dataset.hitMarkerVisible !== 'false';
}

function applyVisibility(visible) {
  document.documentElement.dataset.hitMarkerVisible = String(visible);
  for (const checkbox of document.querySelectorAll('input[data-hit-marker-visible]')) {
    checkbox.checked = visible;
  }
}

function readVisibility() {
  try { return localStorage.getItem(visibilityKey) !== 'false'; } catch { return true; }
}

export function bindHitMarkerVisibility(checkbox) {
  checkbox.checked = isHitMarkerVisible();
  checkbox.addEventListener('change', () => {
    applyVisibility(checkbox.checked);
    try { localStorage.setItem(visibilityKey, String(checkbox.checked)); } catch {}
  });
}

// Rehydrate the shared marker preferences for other same-origin game views.
export function restoreHitMarker(style, visible) {
  applyStyle(style);
  applyVisibility(visible !== false);
  try {
    localStorage.setItem(storageKey, getHitMarker());
    localStorage.setItem(visibilityKey, String(isHitMarkerVisible()));
  } catch {}
}

applyStyle(readStyle());
applyVisibility(readVisibility());
window.addEventListener('storage', event => {
  if (event.key === storageKey || event.key === null) applyStyle(readStyle());
  if (event.key === visibilityKey || event.key === null) applyVisibility(readVisibility());
});

export function drawCustomHitMarker(context, x, y, radius, lineWidth = 2) {
  if (!isHitMarkerVisible()) return true;
  const style = getHitMarker();
  if (style === 'default') return false;
  context.save();
  context.beginPath();
  if (style === 'red-ring') {
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.strokeStyle = '#ff0038';
    context.lineWidth = lineWidth;
    context.stroke();
  } else {
    const dotRadius = 16;
    const gradient = context.createRadialGradient(x, y, 0, x, y, dotRadius);
    gradient.addColorStop(0, '#fff');
    gradient.addColorStop(.14, '#fff');
    gradient.addColorStop(.21, '#ffb8d2');
    gradient.addColorStop(.27, '#ff0038');
    gradient.addColorStop(.44, '#ff0038');
    gradient.addColorStop(1, '#ff003800');
    context.fillStyle = gradient;
    context.arc(x, y, dotRadius, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
  return true;
}

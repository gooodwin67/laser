const storageKey = 'laser-lab-hit-marker';
const visibilityKey = 'laser-lab-show-hit-marker';
const styles = ['default', 'red-ring', 'red-dot', 'tiny-dot', 'none'];
const colorKey = 'laser-lab-hit-marker-color';
const defaultColor = '#64e6ff';
const cleanColor = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : defaultColor;

function readColor() {
  try { return cleanColor(localStorage.getItem(colorKey)); } catch { return defaultColor; }
}

export function getHitMarkerColor() {
  return cleanColor(document.documentElement.dataset.hitMarkerColor);
}

function applyColor(color) {
  color = cleanColor(color);
  const root = document.documentElement;
  root.dataset.hitMarkerColor = color;
  root.style.setProperty('--laser-hit-marker-color', color);
  for (const input of document.querySelectorAll('input[data-hit-marker-color]')) input.value = color;
}

export function bindHitMarkerColor(input) {
  input.value = getHitMarkerColor();
  syncColorRows();
  const update = () => {
    applyColor(input.value);
    try { localStorage.setItem(colorKey, getHitMarkerColor()); } catch {}
  };
  input.addEventListener('input', update);
  input.addEventListener('change', update);
}

function syncColorRows() {
  for (const row of document.querySelectorAll('[data-hit-marker-color-row]')) row.hidden = getHitMarker() !== 'tiny-dot';
}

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
  syncColorRows();
}

export function getHitMarker() {
  return document.documentElement.dataset.hitMarker;
}

export function bindHitMarker(select) {
  // Older same-origin game menus must still represent a preference set in Laser Lab.
  for (const [value, label] of [['tiny-dot','Маленькая цветная точка'],['none','Без маркера']]) {
    if (!Array.from(select.options).some(option => option.value === value)) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      select.append(option);
    }
  }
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
export function restoreHitMarker(style, visible, color = defaultColor) {
  applyColor(color);
  applyStyle(style);
  applyVisibility(visible !== false);
  try {
    localStorage.setItem(storageKey, getHitMarker());
    localStorage.setItem(visibilityKey, String(isHitMarkerVisible()));
    localStorage.setItem(colorKey, getHitMarkerColor());
  } catch {}
}

applyColor(readColor());
applyStyle(readStyle());
applyVisibility(readVisibility());
window.addEventListener('storage', event => {
  if (event.key === storageKey || event.key === null) applyStyle(readStyle());
  if (event.key === visibilityKey || event.key === null) applyVisibility(readVisibility());
  if (event.key === colorKey || event.key === null) applyColor(readColor());
});

export function drawCustomHitMarker(context, x, y, radius, lineWidth = 2) {
  if (!isHitMarkerVisible()) return true;
  const style = getHitMarker();
  if (style === 'default') return false;
  if (style === 'none') return true;
  context.save();
  context.beginPath();
  if (style === 'tiny-dot') {
    context.fillStyle = getHitMarkerColor();
    context.arc(x, y, 3, 0, Math.PI * 2);
    context.fill();
  } else if (style === 'red-ring') {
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

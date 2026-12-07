export function isLocalLaserLab(url = location.href) {
  const { hostname } = new URL(url);
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

export function activateLaserControl(x, y, page = document, activate = true) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) return false;
  const width = page.documentElement.clientWidth;
  const height = page.documentElement.clientHeight;
  const target = page.elementFromPoint(Math.min(x * width, width - .01), Math.min(y * height, height - .01));
  const control = target?.closest('button, a[href], input, select, summary, label');
  if (!control) return false;
  if (!activate) return true;
  if (control.matches('input[type="range"]') && !control.disabled) {
    const rect = control.getBoundingClientRect();
    const fraction = Math.max(0, Math.min(1, (x * width - rect.left) / rect.width));
    const min = Number(control.min || 0);
    const max = Number(control.max || 100);
    control.value = String(min + fraction * (max - min));
    control.dispatchEvent(new Event('input', { bubbles: true }));
    control.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }
  const select = control.matches('select') ? control : control.control;
  if (select?.matches('select') && !select.disabled && select.options.length) {
    do {
      select.selectedIndex = (select.selectedIndex + 1) % select.options.length;
    } while (select.selectedOptions[0].disabled && Array.from(select.options).some(option => !option.disabled));
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
  } else {
    control.click();
  }
  return true;
}

export function activateHostControl(x, y, activate = true) {
  if (window.parent === window) return false;
  try {
    return activateLaserControl(x, y, window.parent.document, activate);
  } catch {
    return false;
  }
}

export function hostBlocksLaserInput() {
  if (window.parent === window) return false;
  try {
    return window.parent.document.body.hasAttribute('data-laser-blocked');
  } catch {
    return false;
  }
}

export function onHostGamePause(callback) {
  window.addEventListener('message', event => {
    if (window.parent !== window && event.source === window.parent &&
        event.origin === location.origin && event.data?.type === 'laser-game-pause') {
      callback(event.data.paused === true);
    }
  });
}

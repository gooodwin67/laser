export const settingsFormat = 'laser-lab-settings-v1';
export const configStorageKey = 'laser-lab-web-v1';
const markerStyles = new Set(['default', 'red-ring', 'red-dot', 'tiny-dot', 'none']);
const markerColor = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : '#64e6ff';
const limit = 262144;

const isObject = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const isNumber = value => typeof value === 'number' && Number.isFinite(value);

function configFields(value, defaults) {
  const clean = {};
  if (!isObject(value)) return clean;
  for (const [key, fallback] of Object.entries(defaults)) {
    if (!Object.hasOwn(value, key)) continue;
    const v = value[key];
    if (typeof fallback === 'boolean' && typeof v === 'boolean') clean[key] = v;
    if (typeof fallback === 'string' &&
        (key === 'mode' ? ['red', 'bright'].includes(v) : key === 'fireMode' && ['pulse', 'burst'].includes(v))) clean[key] = v;
    if (typeof fallback === 'number' && isNumber(v)) {
      const limits = {
        width:[160,3840],height:[120,2160],frameRate:[1,120],analysisWidth:[32,1920],
        brightness:[0,255],redExcess:[0,255],redChange:[0,255],spotPixels:[1,800],maxSpotPixels:[1,8000],
        debounce:[0,1000],burstInterval:[1,1000],gameBrightness:[5,100],digitalZoom:[1,20],
        zoomCenterX:[0,1],zoomCenterY:[0,1],offsetX:[-2,2],offsetY:[-2,2],
      }[key];
      if (limits) clean[key] = Math.min(limits[1], Math.max(limits[0], v));
    }
  }
  return clean;
}

function readCorners(points) {
  if (!Array.isArray(points) || points.length !== 4 ||
      !points.every(p => isObject(p) && isNumber(p.x) && isNumber(p.y) &&
        p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)) return null;
  return points.map(({x,y})=>({x,y}));
}

export function sanitizeConfig(raw, defaults) {
  const input = isObject(raw) ? raw : {};
  const presets = (Array.isArray(input.presets) ? input.presets : []).slice(0,100)
    .filter(p=>isObject(p) && typeof p.name === 'string' && p.name.trim())
    .map(p=>{
      const {offsetX,offsetY,...settings}=configFields(p,defaults);
      return {...settings,name:p.name.trim().slice(0,100)};
    });
  const clean = {
    ...defaults, ...configFields(input,defaults), presets,
    corners:readCorners(input.corners) ?? [],
    calibrationDestinations:readCorners(input.calibrationDestinations),
  };
  if (input.repeatAtSamePoint === undefined && input.debounce === 220) clean.debounce = defaults.debounce;
  return clean;
}

export function readLegacyConfig(storage) {
  try {
    const raw = JSON.parse(storage.getItem(configStorageKey) ?? 'null');
    return isObject(raw) ? raw : null;
  } catch { return null; }
}

export function clearLegacyConfig(storage) {
  storage.removeItem(configStorageKey);
  storage.removeItem('laser-lab-hit-marker');
  storage.removeItem('laser-lab-show-hit-marker');
  storage.removeItem('laser-lab-hit-marker-color');
}

function settingsSnapshot(raw, defaults) {
  if (!isObject(raw) || raw.format !== settingsFormat || !isObject(raw.config)) {
    throw new Error('В laser-settings.json неизвестный формат. Файл не изменён.');
  }
  return {
    format:settingsFormat,
    config:sanitizeConfig(raw.config,defaults),
    hitMarker:markerStyles.has(raw.hitMarker) ? raw.hitMarker : markerStyles.has(raw.config.hitMarker) ? raw.config.hitMarker : 'red-dot',
    hitMarkerVisible:raw.hitMarkerVisible !== false,
    hitMarkerColor:markerColor(raw.hitMarkerColor),
  };
}

export function encodeSettings(snapshot) {
  // For the Windows launcher request body, byte length and character length must agree.
  // Escape every non-ASCII UTF-16 code unit (including surrogate pairs) before sending.
  const text=JSON.stringify(snapshot).replace(/[\u007f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
  if (text.length > limit) throw new Error('Файл настроек слишком большой.');
  return text;
}

export function createSettingsFileClient(defaults, fetcher = globalThis.fetch) {
  async function request(method, body) {
    const controller = new AbortController();
    const timeout = setTimeout(()=>controller.abort(),3500);
    try {
      const headers = {'X-LaserLab-Settings':'1'};
      if (body !== undefined) headers['Content-Type']='application/json';
      const response = await fetcher('/local/settings',{method,headers,body,cache:'no-store',signal:controller.signal});
      let result;
      try { result=await response.json(); } catch {
        throw new Error('Не удалось прочитать файл. Перезапусти Laser Lab через start-local.cmd.');
      }
      if (method === 'GET' && response.status === 404 && result?.error === 'settings-missing') return null;
      if (!response.ok) {
        if (result?.error === 'settings-write') throw new Error('Не удалось записать laser-settings.json. Проверь право записи в папку программы.');
        if (result?.error === 'settings-invalid') throw new Error('Файл laser-settings.json не читается. Он не был изменён.');
        throw new Error('Файл настроек недоступен. Перезапусти start-local.cmd.');
      }
      return result;
    } catch (error) {
      if (error?.name === 'AbortError' || error instanceof TypeError) {
        throw new Error('Локальный сервер не ответил. Перезапусти start-local.cmd.');
      }
      throw error;
    } finally { clearTimeout(timeout); }
  }
  return {
    async read(){
      const result=await request('GET');
      return result === null ? null : settingsSnapshot(result,defaults);
    },
    async save(config,hitMarker,hitMarkerVisible,hitMarkerColor){
      const snapshot=settingsSnapshot({format:settingsFormat,config,hitMarker,hitMarkerVisible,hitMarkerColor},defaults);
      const response=await request('POST',encodeSettings(snapshot));
      if (response?.saved !== true) throw new Error('Локальный сервер не подтвердил запись файла.');
    }
  };
}

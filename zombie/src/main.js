import * as THREE from 'three';
import { detailCategories, details, streets } from './street-details.js';
import { createWeapon } from './weapon.js?pause=1';
import { createImpacts } from './impacts.js';
import { createZombies } from './zombies.js';
import { createStreetAudio } from './street-audio.js';
import { createWeather } from './weather.js';
import { evacuationSign } from './evacuation-sign.js';
import { createStreetDecals } from './street-decals.js';
import { createStreetEvents } from './street-events.js';
import { loadZombieModels } from './zombie-model.js';
import { hostBlocksLaserInput, onHostGamePause } from '../../laser-ui.js?pause=1';
import { bindHitMarker } from '../../hit-marker.js?v=2';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8d9797);
scene.fog = new THREE.FogExp2(scene.background, 0.043);

const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 86);
camera.rotation.order = 'YXZ';
scene.add(camera);
const ammoHud = document.querySelector('#ammo');
const ammoCount = document.querySelector('#ammo-count');
const ammoTotal = document.querySelector('#ammo-total');
const ammoLabel = document.querySelector('#ammo-label');
const ammoRounds = document.querySelector('#ammo-rounds');
const magazineCapacity = document.querySelector('#magazine-capacity');
const weapon = createWeapon(camera, traceShot, (remaining, capacity) => {
  const unlimited = capacity === Infinity;
  const slots = unlimited ? 0 : capacity;
  if (ammoRounds.childElementCount !== slots) {
    ammoRounds.replaceChildren(...Array.from({ length: slots }, () => document.createElement('i')));
  }
  ammoTotal.textContent = unlimited ? '' : `/ ${capacity}`;
  ammoCount.textContent = unlimited ? '∞' : String(remaining);
  ammoLabel.textContent = remaining ? 'Патроны' : 'Перезарядка…';
  ammoHud.classList.toggle('low', remaining <= 5);
  for (let i = 0; i < slots; i++) ammoRounds.children[i].classList.toggle('spent', i >= remaining);
});
const impacts = createImpacts(scene);
const zombies = createZombies(scene);
const streetAudio = createStreetAudio();
const renderer = new THREE.WebGLRenderer({ powerPreference: 'low-power' });
document.body.prepend(renderer.domElement);

function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1, 1600 / innerWidth, 900 / innerHeight));
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}

resize();
addEventListener('resize', resize);
const ambient = new THREE.HemisphereLight(0xcad8e2, 0x706454, 1.3);
scene.add(ambient);
const sun = new THREE.DirectionalLight(0xf8e5cb, 0.8);
sun.position.set(-15, 25, 9);
scene.add(sun);
const streetLight = new THREE.PointLight(0xffc487, 0, 23, 2);
scene.add(streetLight);

function randomGenerator(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function texture(paint, colorSpace = THREE.SRGBColorSpace) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  paint(canvas.getContext('2d'));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = colorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return map;
}

function grain(ctx, count, opacity, random) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = random() > 0.5 ? `rgba(255,255,255,${opacity})` : `rgba(0,0,0,${opacity})`;
    ctx.fillRect(random() * 256, random() * 256, 1 + random() * 3, 1 + random() * 2);
  }
}

const pavement = texture(ctx => {
  ctx.fillStyle = '#66625b';
  ctx.fillRect(0, 0, 256, 256);
  const random = randomGenerator(177);
  for (let y = 0; y < 256; y += 32) {
    for (let x = -64; x < 256; x += 64) {
      const shade = 107 + Math.floor(random() * 19);
      ctx.fillStyle = `rgb(${shade},${shade - 4},${shade - 10})`;
      ctx.fillRect(x + (y % 64), y, 63, 31);
    }
  }
  grain(ctx, 12000, 0.16, random);
});
pavement.repeat.set(1, 4);

const asphalt = texture(ctx => {
  const random = randomGenerator(71);
  const pixels = ctx.createImageData(256, 256);
  const angle = 2 * Math.PI / 256;

  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const mottling = 3 * Math.sin((2 * x + y) * angle)
        + 2 * Math.cos((x - 3 * y) * angle)
        + 1.5 * Math.sin((5 * x + 4 * y) * angle);
      const aggregate = random();
      const fleck = aggregate > 0.97 ? 13 : aggregate < 0.06 ? -9 : (aggregate - 0.5) * 7;
      const shade = 57 + mottling + fleck;
      const offset = (y * 256 + x) * 4;
      pixels.data[offset] = shade;
      pixels.data[offset + 1] = shade + 2;
      pixels.data[offset + 2] = shade + 3;
      pixels.data[offset + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
});
asphalt.repeat.set(8, 6);

function facade(color, seed, heightMap = false) {
  return texture(ctx => {
    const random = randomGenerator(seed);
    ctx.fillStyle = heightMap ? '#a0a0a0' : color;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = heightMap ? '#656565' : '#342b2455';
    for (let y = 4; y < 256; y += 8) {
      ctx.fillRect(0, y, 256, 1);
      for (let x = y % 16; x < 256; x += 16) ctx.fillRect(x, y, 1, 8);
    }
    grain(ctx, 9500, heightMap ? 0.05 : 0.16, random);
    for (let y = 0; y < 256; y += 64) {
      ctx.fillStyle = heightMap ? '#b4b4b4' : '#ddd0b066';
      ctx.fillRect(0, y + 59, 256, 3);
      for (let x = 0; x < 256; x += 64) {
        ctx.fillStyle = heightMap ? '#686868' : '#302d2b';
        ctx.fillRect(x + 13, y + 12, 38, 40);
        const glass = ctx.createLinearGradient(x, y + 15, x, y + 49);
        glass.addColorStop(0, random() < 0.12 ? '#9b845c' : '#526268');
        glass.addColorStop(1, '#272c2b');
        ctx.fillStyle = heightMap ? '#787878' : glass;
        ctx.fillRect(x + 16, y + 15, 32, 34);
        ctx.fillStyle = heightMap ? '#919191' : '#8b8375';
        ctx.fillRect(x + 31, y + 15, 2, 34);
        ctx.fillRect(x + 16, y + 27, 32, 2);
        ctx.fillStyle = heightMap ? '#c8c8c8' : '#c1b49a';
        ctx.fillRect(x + 11, y + 50, 42, 3);
      }
    }
  }, heightMap ? THREE.NoColorSpace : THREE.SRGBColorSpace);
}

function normalFromHeight(source, strength) {
  const { width, height } = source.image;
  const heights = source.image.getContext('2d').getImageData(0, 0, width, height).data;
  const sample = (x, y) => heights[((y + height) % height * width + (x + width) % width) * 4];

  const normalMap = texture(ctx => {
    const pixels = ctx.createImageData(width, height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const dx = (sample(x - 1, y) - sample(x + 1, y)) * strength / 255;
        const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength / 255;
        const length = Math.hypot(dx, dy, 1);
        const offset = (y * width + x) * 4;
        pixels.data[offset] = 128 + 127 * dx / length;
        pixels.data[offset + 1] = 128 + 127 * dy / length;
        pixels.data[offset + 2] = 128 + 127 / length;
        pixels.data[offset + 3] = 255;
      }
    }
    ctx.putImageData(pixels, 0, 0);
  }, THREE.NoColorSpace);
  normalMap.repeat.copy(source.repeat);
  return normalMap;
}

const material = (color, map = null) => new THREE.MeshLambertMaterial({ color, map });
const relief = (map, normalMap, roughness) => new THREE.MeshStandardMaterial({ map, normalMap, roughness });
const road = relief(asphalt, normalFromHeight(asphalt, 0.65), 0.95);
const weather = createWeather(scene, sun, road, pan => streetAudio.play('thunder', pan, 0));
const weatherSwitch = document.querySelector('#weather-switch');
const streetLightsSwitch = document.querySelector('#street-lights-switch');
const timeOfDay = document.querySelector('#time-of-day');
const dayBrightness = document.querySelector('#day-brightness');
const dayBrightnessValue = document.querySelector('#day-brightness-value');
const nightBrightness = document.querySelector('#night-brightness');
const nightBrightnessValue = document.querySelector('#night-brightness-value');
const nightFog = 0x090d13;
const rainLevel = document.querySelector('#rain-level');
const rainValue = document.querySelector('#rain-value');
const weaponSwitch = document.querySelector('#weapon-switch');
function updateRainLevel() {
  rainValue.textContent = rainLevel.value + '%';
  weather.setIntensity(Number(rainLevel.value) / 100);
}
function updateWeatherSwitch() {
  rainLevel.disabled = !weatherSwitch.checked;
  weather.setEnabled(weatherSwitch.checked);
}
weatherSwitch.addEventListener('change', updateWeatherSwitch);
rainLevel.addEventListener('input', updateRainLevel);
updateRainLevel();
updateWeatherSwitch();
const sidewalk = relief(pavement, normalFromHeight(pavement, 1.55), 0.88);
const stone = material(0x77746c);
const roof = material(0x484745);
const iron = material(0x303a3b);
const paint = material(0xbfb8a1);
const glass = material(0x777c70);
const shadow = material(0x303332);
const detailMaterial = material(0xffffff);
const plank = material(0xffffff, texture(ctx => {
  const rng = randomGenerator(397);
  ctx.fillStyle = '#72614d';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = rng() > .5 ? '#c4aa8126' : '#332b2947';
    ctx.fillRect(rng() * 256, rng() * 256, 3 + rng() * 94, 1 + rng() * 2);
  }
}));
const quarantineBoard = evacuationSign(true, randomGenerator(817));
const wallMessage = evacuationSign(false, randomGenerator(401));
const warningLamp = new THREE.MeshBasicMaterial({ color: 0xffaa46 });
const contactMap = texture(ctx => {
  const gradient = ctx.createRadialGradient(128, 128, 38, 128, 128, 126);
  gradient.addColorStop(0, '#0009');
  gradient.addColorStop(1, '#0000');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
});
const contact = new THREE.MeshBasicMaterial({ map: contactMap, transparent: true, depthWrite: false });
const wallHeight = facade('#a0a0a0', 100, true);
const wallNormal = normalFromHeight(wallHeight, 2);
wallHeight.dispose();
const walls = ['#88715f', '#766458', '#a39077', '#777d75'].map((color, i) => relief(facade(color, i + 100), wallNormal, 0.93));

const tileLength = 24;
const streetEvents = createStreetEvents(scene, tileLength);
const lampSpacing = tileLength / 2;
const lampLookAhead = 10;
const firstLampDistance = 5;
const lampHeight = 5.06;
const extraHalfWidth = 1.2;
const curbX = 5.35 + extraHalfWidth;
const sidewalkHeight = 0.16;
const lampX = 4.94 + extraHalfWidth;
const tileCount = 7;
const box = new THREE.BoxGeometry();
const plane = new THREE.PlaneGeometry();
const dummy = new THREE.Object3D();
const partColor = new THREE.Color();
const variantTint = new THREE.Color();
const evacuationCategory = 'Следы эвакуации';
const abandonedStops = 'Заброшенные остановки';
const streetTraces = 'Следы и заросли';
const routeEvents = 'События на улице';
const environmentCategories = [...detailCategories, evacuationCategory, abandonedStops, streetTraces, routeEvents];
const enabledDetails = new Set(environmentCategories);
let showCars = true;
let street = streets[0];

function updateTimeOfDay() {
  const night = timeOfDay.value === 'night';
  const brightness = nightBrightness.valueAsNumber / 100;
  dayBrightness.disabled = night;
  dayBrightnessValue.value = dayBrightness.value + '%';
  renderer.domElement.style.filter = night || dayBrightness.valueAsNumber === 100
    ? '' : `brightness(${dayBrightness.value}%)`;
  nightBrightness.disabled = !night;
  nightBrightnessValue.value = nightBrightness.value + '%';
  ambient.intensity = night ? .46 * brightness : 1.3;
  weather.setDaylight(night ? .14 * brightness : .8);
  scene.background.setHex(night ? nightFog : street.fog);
  scene.fog.color.copy(scene.background);
  scene.fog.density = night ? street.density * 1.8 : street.density;
}
timeOfDay.addEventListener('change', updateTimeOfDay);
dayBrightness.addEventListener('input', updateTimeOfDay);
nightBrightness.addEventListener('input', updateTimeOfDay);
updateTimeOfDay();

function makeTile() {
  const group = new THREE.Group();
  const batches = new Map();
  scene.add(group);

  function addBatch(geometry, surface, capacity) {
    const mesh = new THREE.InstancedMesh(geometry, surface, capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    batches.set(surface, mesh);
    group.add(mesh);
  }

  addBatch(plane, road, 1);
  addBatch(plane, sidewalk, 2);
  addBatch(plane, contact, 13);
  addBatch(box, stone, 30);
  addBatch(box, roof, 18);
  addBatch(box, iron, 48);
  addBatch(box, paint, 18);
  addBatch(box, glass, 8);
  addBatch(box, shadow, 22);
  addBatch(box, detailMaterial, 64);
  addBatch(box, warningLamp, 1);
  addBatch(box, plank, 18);
  addBatch(plane, quarantineBoard, 1);
  addBatch(plane, wallMessage, 4);
  for (const wall of walls) addBatch(box, wall, 4);
  const decals = createStreetDecals();
  group.add(decals.mesh);
  return { group, batches, decals, colliders: [], anchors: [], shutterX: 0, eventWallX: 0, index: null, detailRevision: -1 };
}

function place(tile, surface, x, y, z, width, height, depth, rx = 0, color, ry = 0, rz = 0) {
  const mesh = tile.batches.get(surface);
  dummy.position.set(x, y, z);
  dummy.rotation.set(rx, ry, rz);
  dummy.scale.set(width, height, depth);
  dummy.updateMatrix();
  const instance = mesh.count++;
  mesh.setMatrixAt(instance, dummy.matrix);
  if (color) mesh.setColorAt(instance, color);
}

let detailRevision = 0;

function populate(tile, index) {
  tile.index = index;
  tile.detailRevision = detailRevision;
  tile.colliders.length = 0;
  tile.anchors.length = 0;
  for (const mesh of tile.batches.values()) mesh.count = 0;
  const random = randomGenerator(index ^ street.seed);
  const damage = randomGenerator(Math.imul(index + 1, 0x45d9f3b) ^ street.seed);
  const abandoned = enabledDetails.has(evacuationCategory);
  const traces = enabledDetails.has(streetTraces);
  const stories = randomGenerator(Math.imul(index + 3, 0x27d4eb2d) ^ street.seed);
  const stopSide = index % 2 === 0 ? 1 : -1;
  const hasStop = enabledDetails.has(abandonedStops) && (index === 0 || stories() < .28);
  const { decals } = tile;
  decals.reset();
  const put = (surface, x, y, z, width, height, depth, rx = 0, color) => {
    const worldX = x + Math.sign(x) * extraHalfWidth;
    place(tile, surface, worldX, y, z, width, height, depth, rx, color);
    if (tile.batches.get(surface).geometry !== box || y + height / 2 <= sidewalkHeight || y - height / 2 >= 1.83) return;
    tile.colliders.push({
      minX: worldX - width / 2, maxX: worldX + width / 2,
      minZ: z - depth / 2, maxZ: z + depth / 2,
    });
  };
  function prop(color, x, y, z, w, h, d) {
    put(detailMaterial, x, y, z, w, h, d, 0, partColor.setHex(color));
  }

  put(road, 0, 0, -12, 32 + 2 * extraHalfWidth, 24, 1, -Math.PI / 2);
  for (let z = -2; z > -24; z -= 4) put(paint, 0, 0.012, z, 0.12, 0.012, 1.65);

  for (const side of [-1, 1]) {
    put(sidewalk, side * 6.85, sidewalkHeight, -12, 3.1, 24, 1, -Math.PI / 2);
    put(stone, side * (curbX - extraHalfWidth), sidewalkHeight / 2, -12, 0.14, sidewalkHeight, 24);
    for (const z of [-6, -18]) {
      const height = street.height + random() * street.variation;
      const length = 11.5;
      const inner = 8.25 + random() * 0.55;
      const x = side * (inner + 5);
      const front = side * inner;
      if (z === -6 && side === (index % 2 ? -1 : 1)) tile.eventWallX = front + side * extraHalfWidth;
      if (z === -18 && side === (index % 2 ? -1 : 1)) {
        tile.shutterX = front + side * (extraHalfWidth - .13);
      }
      const wall = walls[street.walls[Math.floor(random() * street.walls.length)]];
      put(contact, front, sidewalkHeight + .005, z, 1.55, length + .55, 1, -Math.PI / 2);
      put(wall, x, height / 2, z, 10, height, length);
      put(roof, x, height, z, 10.25, 0.25, length + 0.18);
      put(stone, x, 0.42, z, 10.1, 0.84, length);
      put(stone, front, 3.35, z, 0.27, 0.13, length);
      put(iron, front - side * 0.07, 1.32, z + 2, 0.17, 2.33, 1.28);
      put(stone, front - side * 0.16, 0.23, z + 2, 0.45, 0.17, 1.6);
      put(iron, front - side * 0.1, 1.92, z - 2, 0.18, 1.53, 2.7);
      put(glass, front - side * 0.205, 1.94, z - 2, 0.045, 1.28, 2.38);
      put(iron, front - side * 0.235, 1.94, z - 2, 0.04, 1.29, 0.045);
      if (abandoned && side === -stopSide && z === -6 && (index === 0 || stories() < .23)) {
        const wallX = front + side * (extraHalfWidth - .05);
        decals.add(1, wallX, 2.05, z + .55, 1.36, 1.36, -side * Math.PI / 2);
        for (let i = 0; i < 3; i++) {
          decals.add(2, wallX, 1.25 + stories() * .25, z - 3.65 - i * .43, .36, .49, -side * Math.PI / 2);
        }
        // Sealed supply chest and its faded medical cross.
        prop(0x748273, front - side * .6, .45, z + .48, .57, .55, .96);
        prop(0x43554c, front - side * .6, .74, z + .48, .62, .07, 1.01);
        prop(0xbeb999, front - side * .9, .48, z + .48, .022, .18, .055);
        prop(0xbeb999, front - side * .9, .48, z + .48, .025, .055, .18);
      }
      if (abandoned && (damage() < .48 || (index === 0 && z === -6))) {
        const faceX = front + side * (extraHalfWidth - .31);
        place(tile, plank, faceX, 2.16, z - 2, .08, .21, 2.66, .1 + damage() * .18);
        place(tile, plank, faceX - side * .09, 1.77, z - 2, .08, .16, 2.52, -.22 - damage() * .23);
        if (damage() < .55) place(tile, plank, faceX, 1.46, z - 2, .08, .15, 2.63, .04);
      }
      if (abandoned && (damage() < .14 || (index === 0 && side === -1 && z === -6))) {
        place(tile, wallMessage, front + side * (extraHalfWidth - .025), 4.15, z + 1.3,
          3.8, 1.42, 1, 0, undefined, -side * Math.PI / 2);
      }
    }

    const poleX = side * 5.72;
    const poleZ = -(firstLampDistance + (side < 0 ? 0 : lampSpacing));
    put(iron, poleX, 2.65, poleZ, 0.09, 5, 0.09);
    put(iron, poleX - side * 0.36, 5.12, poleZ, 0.78, 0.08, 0.09);
    put(paint, side * (lampX - extraHalfWidth), lampHeight, poleZ, 0.35, 0.13, 0.23);

    for (let slot = 0; slot < 4; slot++) {
      const serial = (index * 8 + slot * 2 + (side + 1) / 2) * 13 + street.offset;
      const detail = details[((serial % details.length) + details.length) % details.length];
      const z = -3 - slot * 6 + (random() - 0.5) * 1.3;
      if (hasStop && side === stopSide && Math.abs(z + 8) < 3.9) continue;
      if (!enabledDetails.has(detail.category)) continue;
      const x = side * (street.phase === 1 ? 7.05 : 7.4);
      const [, width, , length] = detail.parts[0];
      put(contact, x, sidewalkHeight + .007, z, width * detail.scale + .5, length * detail.scale + .55, 1, -Math.PI / 2);
      if (detail.model === 0) {
        tile.anchors.push({ x: side * (curbX + .3), depth: index * tileLength - z + length * .75, speed: .74, kind: 'kiosk' });
      }
      variantTint.setHex(detail.tint);
      for (const [y, width, height, length, color, dz = 0] of detail.parts) {
        const scale = detail.scale;
        partColor.setHex(color).multiply(variantTint);
        put(detailMaterial, x, 0.16 + y * scale, z + dz * scale,
          width * scale, height * scale, length * scale, 0, partColor);
      }
    }
  }

  if (hasStop) {
    const s = stopSide, x = 6.9 * s, z = -8;
    for (const dz of [-1.85, 1.85]) {
      prop(0x505956, x + .61 * s, 1.36, z + dz, .09, 2.4, .09);
      prop(0x535650, x, .42, z + dz * .65, .49, .50, .09);
    }
    prop(0x626958, x + .18 * s, 2.6, z, 1.66, .11, 4.18);
    prop(0x806e55, x, .69, z, .51, .09, 2.68);
    prop(0x726653, x + .22 * s, .95, z, .075, .26, 2.68);
    prop(0x555e59, x, 1.68, z + 1.84, 1.04, 1.04, .06);
    decals.add(0, x + s * extraHalfWidth, 1.68, z + 1.879, 1, 1);
    // Luggage left between the bench and the curb.
    const bagX = x - .83 * s;
    for (let i = 0; i < 2; i++) {
      const bagZ = z + .75 - i * 1.3;
      prop(i ? 0x645147 : 0x6a5840, bagX, .39, bagZ, .38, .46, .72);
      for (const dz of [-.22, .22]) prop(0x403d35, bagX, .395, bagZ + dz, .393, .47, .049);
      prop(0x363933, bagX, .65, bagZ, .09, .08, .2);
    }
    prop(0x473f38, bagX + .23 * s, .23, z + 1.51, .13, .13, .29);
  }
  if (traces) {
    const edge = (curbX - .18) * stopSide;
    for (let i = 0; i < 7; i++) {
      const z = -1 - stories() * 21, w = .37 + stories() * .58;
      decals.add(5, edge - stopSide * .35, .008, z, .9, 1.24, stories() * 2, true);
      decals.add(4, edge, w * .23, z, w, w * .46, .35);
      decals.add(4, edge, w * .23, z, w, w * .46, 1.92);
    }
    if (hasStop || stories() < .38) {
      for (let i = 0; i < 12; i++) {
        const x = stopSide * (curbX - .26 - i * .29) + (i % 2 ? .1 : -.1);
        decals.add(3, x, .011, -4 - i * .43, .145, .30, stopSide * .54 + (stories() - .5) * .25, true);
      }
    }
  }
  if (abandoned && (index === 1 || stories() < .19)) {
    // A sagging evacuation banner suspended between the facades.
    for (let i = 0; i < 8; i++) {
      const left = -10.2 + i * 2.55, right = left + 2.55;
      const y1 = 4.85 + .013 * left * left, y2 = 4.85 + .013 * right * right;
      place(tile, iron, (left + right) / 2, (y1 + y2) / 2, -14,
        Math.hypot(2.55, y2 - y1), .032, .032, 0, undefined, 0, Math.atan2(y2 - y1, 2.55));
      if (i > 1 && i < 6 && stories() < .8) {
        const x = (left + right) / 2, h = .62 + stories() * .49;
        decals.add(6, x, (y1 + y2 - h) / 2, -14, .94 + stories() * .41, h);
      }
    }
  }
  if (abandoned && (index === 0 || (index % 3 === 0 && damage() < .72))) {
    const side = damage() < .5 ? -1 : 1;
    const x = side * 2.65;
    const z = -20;
    put(stone, x, .31, z, 3.45, .62, .74);
    for (const dx of [-1.23, 1.23]) put(iron, x + dx, .96, z, .09, 1.5, .09);
    put(roof, x, 1.27, z, 3.05, 1.09, .085);
    put(iron, x - side * 1.23, 1.86, z, .2, .12, .2);
    put(warningLamp, x - side * 1.23, 2, z, .13, .17, .13);
    place(tile, quarantineBoard, x + side * extraHalfWidth, 1.27, z + .046,
      3.02, 1.06, 1);
    put(plank, x + side * 1.12, .21, z + .92, .7, .42, .52);
    put(iron, x + side * 1.12, .44, z + .92, .73, .055, .55);
  }
  if (showCars && random() > 0.3) {
    const x = (random() > 0.5 ? 1 : -1) * (3.35 + extraHalfWidth);
    const z = -9 - random() * 6;
    place(tile, contact, x, .008, z, 2.85, 5.5, 1, -Math.PI / 2);
    tile.anchors.push({ x, depth: index * tileLength - z + 2.52, speed: .84, kind: 'car' });
    place(tile, roof, x, 0.55, z, 1.82, 0.66, 4.1);
    place(tile, glass, x, 1.01, z + 0.28, 1.61, 0.49, 2.15);
    place(tile, stone, x, 1.28, z + 0.28, 1.65, 0.12, 1.89);
    for (const dx of [-0.89, 0.89]) {
      for (const dz of [-1.26, 1.26]) place(tile, shadow, x + dx, 0.28, z + dz, 0.18, 0.54, 0.51);
    }
    tile.colliders.push({
      minX: x - 0.8, maxX: x + 0.8,
      minZ: z - 1.89, maxZ: z + 1.89,
      rounding: 0.18,
    });
  }

  decals.finish();
  for (const mesh of tile.batches.values()) {
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.visible = mesh.count > 0;
    if (mesh.visible) mesh.computeBoundingSphere();
  }
}

const tiles = Array.from({ length: tileCount }, makeTile);
const playerRadius = 0.32;
const shotRay = new THREE.Raycaster();
const spawnRay = new THREE.Raycaster();
const spawnDirection = new THREE.Vector3();
shotRay.far = 60;
const reticle = new THREE.Vector2();
const hitMatrix = new THREE.Matrix4();
const instanceMatrix = new THREE.Matrix4();
const hitNormalMatrix = new THREE.Matrix3();

const shotMarkerSwitch = document.querySelector('#shot-marker-switch');
bindHitMarker(document.querySelector('#shot-marker-style'));
const shotMarker = document.querySelector('#shot-marker');
let shotMarkerAnimation;

function showShotMarker(aim) {
  if (!shotMarkerSwitch.checked) return;
  const bounds = renderer.domElement.getBoundingClientRect();
  shotMarker.style.left = `${bounds.left + (aim.x + 1) * bounds.width / 2}px`;
  shotMarker.style.top = `${bounds.top + (1 - aim.y) * bounds.height / 2}px`;
  shotMarkerAnimation?.cancel();
  shotMarkerAnimation = shotMarker.animate([
    { opacity: 1, transform: 'translate(-50%, -50%) scale(.72)' },
    { opacity: 1, transform: 'translate(-50%, -50%) scale(1)', offset: .3 },
    { opacity: 0, transform: 'translate(-50%, -50%) scale(1.3)' },
  ], { duration: 360 });
}

function traceShot(aim = reticle) {
  if (!active || !roundRunning) return;
  showShotMarker(aim);
  if (survival) roundShots++;
  scene.updateMatrixWorld();
  shotRay.setFromCamera(aim, camera);
  const surfaces = tiles.flatMap(tile => tile.group.children.filter(mesh => mesh.visible && mesh.material !== contact));
  const hit = shotRay.intersectObjects([...surfaces, ...zombies.targets], true).find(({ object }) => {
    for (let node = object; node; node = node.parent) {
      if (!node.visible) return false;
    }
    return true;
  });
  if (!hit?.face) return;
  hitMatrix.copy(hit.object.matrixWorld);
  const isSurface = hit.instanceId !== undefined;
  if (isSurface) {
    hit.object.getMatrixAt(hit.instanceId, instanceMatrix);
    hitMatrix.multiply(instanceMatrix);
  }
  hitNormalMatrix.getNormalMatrix(hitMatrix);
  const normal = hit.face.normal.clone().applyNormalMatrix(hitNormalMatrix);
  const surface = hit.object.material;
  let kind = 'body';
  if (isSurface) {
    kind = surface === glass ? 'glass' : [iron, roof, detailMaterial, shadow].includes(surface) ? 'metal' : 'stone';
    playAt(kind, hit.point);
  } else {
    const result = zombies.hit(hit);
    if (result && survival) {
      roundHits++;
      if (result.killed) killCount.textContent = String(++roundKills);
    }
  }
  impacts.hit(hit.point, normal, Math.floor(distance / tileLength) * tileLength, kind);
}

const audioOffset = new THREE.Vector3();
const audioRight = new THREE.Vector3();
function playAt(kind, point) {
  audioOffset.copy(point).sub(camera.position);
  audioRight.set(Math.cos(yaw), 0, -Math.sin(yaw));
  const range = audioOffset.length();
  const pan = THREE.MathUtils.clamp(audioOffset.dot(audioRight) / Math.max(3, range * .6), -1, 1);
  streetAudio.play(kind, pan, range);
}

function canOccupy(x, depth) {
  for (const tile of tiles) {
    if (tile.index === null) continue;
    const z = tile.index * tileLength - depth;
    if (z > playerRadius || z < -tileLength - playerRadius) continue;
    for (const { minX, maxX, minZ, maxZ, rounding = 0 } of tile.colliders) {
      const dx = x - THREE.MathUtils.clamp(x, minX, maxX);
      const dz = z - THREE.MathUtils.clamp(z, minZ, maxZ);
      if (dx * dx + dz * dz < (playerRadius + rounding) ** 2) return false;
    }
  }
  return true;
}

function findHiddenSpawn(preferredDepth, freePosition, minimumDistance = 12, centerOnly = false) {
  const originDepth = Math.floor(distance / tileLength) * tileLength;
  const fogDistance = Math.sqrt(-Math.log(.008)) / scene.fog.density;
  const blockers = tiles.flatMap(tile => [...tile.batches.values()].filter(mesh =>
    mesh.visible && [roof, stone, iron, detailMaterial, ...walls].includes(mesh.material)));
  scene.updateMatrixWorld();
  const lanes = centerOnly ? [0] : [-5.8, 5.8, -7.2, 7.2, -2.8, 2.8, 0];
  function isCovered(x, depth) {
    if (!freePosition(x, depth)) return false;
    const ground = Math.abs(x) >= curbX ? sidewalkHeight : 0;
    return [[0, 1.72], [-.25, 1.26], [.25, 1.26], [0, .42]].every(([dx, y]) => {
      spawnDirection.set(x + dx, ground + y, originDepth - depth).sub(camera.position);
      spawnRay.far = spawnDirection.length() - .65;
      spawnRay.set(camera.position, spawnDirection.normalize());
      return spawnRay.intersectObjects(blockers, false).length > 0;
    });
  }
  if (!centerOnly) {
    for (const tile of tiles) {
      for (const anchor of tile.anchors) {
        const range = anchor.depth - distance;
        if (range >= minimumDistance && range < fogDistance &&
            Math.abs(anchor.depth - preferredDepth) <= 8 && isCovered(anchor.x, anchor.depth)) return anchor;
      }
    }
  }
  for (const offset of [0, 5, -5, 10, -10]) {
    const depth = preferredDepth + offset;
    if (depth < distance + minimumDistance || depth >= distance + fogDistance) continue;
    for (const x of lanes) {
      if (isCovered(x, depth)) return { x, depth };
    }
  }
  for (const extra of [2, 5, 8]) {
    const depth = distance + Math.max(fogDistance, minimumDistance) + extra;
    const x = lanes.find(lane => freePosition(lane, depth));
    if (x !== undefined) return { x, depth };
  }
  return null;
}
const start = document.querySelector('#start');
const dot = document.querySelector('#dot');
const error = document.querySelector('#error');
// The marked frame is inset about 1% horizontally and 1.6% vertically.
const aimEdgeX = 0.98;
const aimEdgeY = 0.968;
const aimRay = new THREE.Vector3();
let aimX = 0;
let aimY = 0;
let yaw = 0;
let pitch = 0;
let distance = 0;
let lateralPosition = 0;
let footHeight = 0;
let walkingDistance = 0;
let moveDirection = 0;
let active = false;
const walkButton = document.querySelector('#laser-walk');
const autoWalkButton = document.querySelector('#laser-auto');
const pauseButton = document.querySelector('#laser-pause');
const laserRadio = document.querySelector('input[value="laser"]');
if (window.parent !== window || new URLSearchParams(location.search).get('input') === 'laser') {
  laserRadio.checked = true;
}
let laserWalking = false;
let laserAutoWalking = false;
let laserPressHandled = false;
const heldShiftKeys = new Set();
const streetSelect = document.querySelector('#street');
const gameModeSelect = document.querySelector('#game-mode');
const streetName = document.querySelector('#street-name');
const detailControls = document.querySelector('#details');
const detailToggle = document.querySelector('#toggle-details');
const enter = document.querySelector('#enter');
const timer = document.querySelector('#timer');
const roundReadouts = document.querySelector('.round-readouts');
const results = document.querySelector('#results');
const menu = document.querySelector('#menu');
const resultsOk = document.querySelector('#results-ok');
resultsOk.addEventListener('click', () => {
  results.hidden = true;
  start.classList.remove('show-results');
  zombies.hideResults();
  menu.hidden = false;
  enter.focus();
});
const finalKills = document.querySelector('#final-kills');
const roundSummary = document.querySelector('#round-summary');
const killCount = document.querySelector('#kill-count');
const damageOverlay = document.querySelector('#damage-overlay');
let damageAnimation;
const hud = document.querySelector('#hud');
const modelStatus = document.querySelector('#model-status');
const zombieTypes = document.querySelector('#zombie-types');
const modelCheckboxes = Array.from(zombieTypes.querySelectorAll('input'));
const selectedModels = () => modelCheckboxes.filter(input => input.checked).map(input => Number(input.value));
loadZombieModels().then(createModel => {
  zombies.useModels(createModel, selectedModels());
  for (const input of modelCheckboxes) input.disabled = false;
  zombieTypes.addEventListener('change', event => {
    const models = selectedModels();
    if (!models.length) {
      event.target.checked = true;
      return;
    }
    zombies.setModels(createModel, models);
  });
  resetActors = true;
  modelStatus.hidden = true;
  enter.disabled = false;
}).catch(error => {
  modelStatus.textContent = 'Не удалось загрузить модели зомби. Обновите страницу, чтобы повторить загрузку.';
  console.error('Zombie GLB', error);
});
const roundLength = 60;
let roundRemaining = roundLength;
let roundRunning = false;
let roundShots = 0;
let roundHits = 0;
let roundKills = 0;
const health = document.querySelector('#health');
const healthCount = document.querySelector('#health-count');
const hearts = document.querySelector('#health-hearts').children;
let survival = false;
let lives = 3;
let attackAllowedAt = Infinity;
let resetActors = true;

function updateHealth() {
  health.hidden = !active || !survival;
  healthCount.textContent = `${lives}/3`;
  for (let i = 0; i < hearts.length; i++) hearts[i].classList.toggle('lost', i >= lives);
}

function takeDamage(lethal = false) {
  if (!lives || (!lethal && roundRemaining > attackAllowedAt)) return;
  lives = lethal ? 0 : lives - 1;
  attackAllowedAt = roundRemaining - 1.5;
  updateHealth();
  damageAnimation?.cancel();
  damageAnimation = damageOverlay.animate([
    { opacity: .66 }, { opacity: .43, offset: .23 }, { opacity: 0 },
  ], { duration: 1000, easing: 'ease-out' });
  health.animate([{ backgroundColor: '#913a32' }, { backgroundColor: '#171616ed' }], { duration: 500 });
}

function resetRound() {
  weapon.reset(Number(magazineCapacity.value));
  streetEvents.reset();
  weather.reset();
  distance = lateralPosition = walkingDistance = yaw = 0;
  footHeight = 0;
  aimX = aimY = pitch = 0;
  roundRemaining = roundLength;
  roundReadouts.hidden = !survival;
  lives = 3;
  attackAllowedAt = Infinity;
  updateHealth();
  roundShots = roundHits = roundKills = 0;
  killCount.textContent = '0';
  timer.textContent = '1:00';
  damageAnimation?.cancel();
  resetActors = true;
  impacts.clear();
  currentTile = null;
}

function finishRound() {
  roundRunning = false;
  setRoundActive(false);
  const accuracy = roundShots ? Math.round(100 * roundHits / roundShots) : 0;
  const outcome = survival ? (lives ? 'Вы выжили.' : 'Зомби вас настигли.') : 'Раунд окончен.';
  finalKills.textContent = `Убито зомби ${roundKills}`;
  roundSummary.textContent = `${outcome} Попадания: ${roundHits} из ${roundShots}. Точность: ${accuracy}%.`;
  menu.hidden = true;
  results.hidden = false;
  start.classList.add('show-results');
  resultsOk.focus();
  enter.textContent = 'Играть снова';
  if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
}

streets.forEach(({ name }, index) => streetSelect.add(new Option(name, index)));
streetName.textContent = street.name;

function refreshDetails() {
  detailRevision++;
  currentTile = null;
}

const detailSwitches = new Map();
for (const category of [...environmentCategories, 'Машины']) {
  const label = document.createElement('label');
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.checked = true;
  detailSwitches.set(category, checkbox);
  label.append(checkbox, category);
  detailControls.append(label);
  checkbox.addEventListener('change', updateDetails);
}

function updateDetails() {
  for (const category of environmentCategories) {
    if (detailSwitches.get(category).checked) enabledDetails.add(category);
    else enabledDetails.delete(category);
  }
  showCars = detailSwitches.get('Машины').checked;
  detailToggle.textContent = showCars || enabledDetails.size
    ? 'Отключить все детали'
    : 'Включить все детали';
  refreshDetails();
}

detailToggle.addEventListener('click', () => {
  const enable = !Array.from(detailSwitches.values()).some(input => input.checked);
  for (const input of detailSwitches.values()) input.checked = enable;
  updateDetails();
});

streetSelect.addEventListener('change', () => {
  street = streets[Number(streetSelect.value)];
  updateTimeOfDay();
  streetName.textContent = street.name;
  roundRunning = false;
  results.hidden = true;
  enter.textContent = 'Начать раунд';
  resetRound();
  refreshDetails();
});

function setLaserAutoWalking(value) {
  laserAutoWalking = Boolean(value);
  autoWalkButton.setAttribute('aria-pressed', String(laserAutoWalking));
  autoWalkButton.textContent = laserAutoWalking ? 'Авто ✓' : 'Авто';
  if (laserAutoWalking) setLaserWalking(false);
}

function setLaserWalking(value) {
  if (value) setLaserAutoWalking(false);
  laserWalking = value;
  walkButton.setAttribute('aria-pressed', String(value));
  walkButton.textContent = value ? 'Остановиться' : 'Идти прямо';
}

function updateInputMode() {
  const laser = laserRadio.checked;
  document.querySelector('#mouse-help').hidden = laser;
  document.querySelector('#laser-help').hidden = !laser;
  document.querySelector('#esc-hint').hidden = laser;
  document.body.classList.toggle('laser', laser);
  error.hidden = true;
  setLaserWalking(false);
  setLaserAutoWalking(false);
  aimX = aimY = yaw = pitch = 0;
}
document.querySelector('#input-mode').addEventListener('change', updateInputMode);
updateInputMode();

gameModeSelect.addEventListener('change', () => {
  survival = gameModeSelect.value === 'survival';
  roundRunning = false;
  results.hidden = true;
  enter.textContent = 'Начать раунд';
  resetRound();
});

const embedded = window.parent !== window;
let hostPaused = false;
function pauseGame() {
  if (embedded) window.parent.postMessage({type: 'laser-game-pause-request'}, location.origin);
  else setRoundActive(false);
}
onHostGamePause(paused => {
  hostPaused = paused;
  heldShiftKeys.clear();
  setLaserWalking(false);
  setLaserAutoWalking(false);
  weapon.pause();
  shotMarkerAnimation?.cancel();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && (embedded || (active && laserRadio.checked))) pauseGame();
  if (active && !laserRadio.checked && event.key === 'Shift') heldShiftKeys.add(event.code);
});
document.addEventListener('keyup', event => {
  heldShiftKeys.delete(event.code);
});
window.addEventListener('blur', () => {
  heldShiftKeys.clear();
  weapon.stop();
  if (!embedded && active && laserRadio.checked) setRoundActive(false);
});
document.addEventListener('mousedown', event => {
  if (active && !laserRadio.checked && event.button === 0) weapon.start(performance.now());
});
document.addEventListener('mouseup', event => {
  if (event.button === 0) weapon.stop();
});

const laserAim = new THREE.Vector2();
function updateLaserAim(clientX, clientY) {
  const bounds = renderer.domElement.getBoundingClientRect();
  laserAim.set(
    2 * (clientX - bounds.left) / bounds.width - 1,
    1 - 2 * (clientY - bounds.top) / bounds.height,
  );
}

function fireLaser(clientX, clientY, automatic = false) {
  if (!active || !laserRadio.checked) return;
  updateLaserAim(clientX, clientY);
  if (laserWalking) setLaserWalking(false);
  weapon.start(performance.now(), laserAim, automatic);
}

// Use the press coordinates immediately. Some projector drivers emit only click.
renderer.domElement.addEventListener('pointerdown', event => {
  if (!active || !laserRadio.checked || event.button !== 0) return;
  laserPressHandled = true;
  renderer.domElement.setPointerCapture(event.pointerId);
  fireLaser(event.clientX, event.clientY, true);
});
renderer.domElement.addEventListener('pointermove', event => {
  if (active && laserRadio.checked && (event.buttons & 1)) updateLaserAim(event.clientX, event.clientY);
});
renderer.domElement.addEventListener('pointerup', event => {
  if (event.button === 0) weapon.stop();
});
renderer.domElement.addEventListener('pointercancel', () => {
  laserPressHandled = false;
  weapon.stop();
});
renderer.domElement.addEventListener('click', event => {
  if (!laserPressHandled) fireLaser(event.clientX, event.clientY);
  laserPressHandled = false;
});
walkButton.addEventListener('click', () => {if(active && laserRadio.checked && !hostPaused) setLaserWalking(!laserWalking);});
autoWalkButton.addEventListener('click', () => {if(active && laserRadio.checked && !hostPaused) setLaserAutoWalking(!laserAutoWalking);});
pauseButton.addEventListener('click', () => setRoundActive(false));

// Optional input for a detector that passes normalized projection coordinates
// directly to this page. (0, 0) is the top-left corner of the calibrated image.
window.addEventListener('laser-shot', event => {
  if (!laserRadio.checked || hostBlocksLaserInput()) return;
  const { x, y } = event.detail ?? {};
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) return;
  const rect = renderer.domElement.getBoundingClientRect();
  const clientX = rect.left + Math.min(x * rect.width, rect.width - .01);
  const clientY = rect.top + Math.min(y * rect.height, rect.height - .01);
  const target = document.elementFromPoint(clientX, clientY);
  if ([rainLevel, dayBrightness, nightBrightness].includes(target) && !target.disabled) {
    const slider = target.getBoundingClientRect();
    const portion = THREE.MathUtils.clamp((clientX - slider.left) / slider.width, 0, 1);
    const minimum = Number(target.min);
    target.valueAsNumber = minimum + portion * (Number(target.max) - minimum);
    target.dispatchEvent(new Event('input'));
    return;
  }
  if (active && target === renderer.domElement) fireLaser(clientX, clientY);
  else {
    const control = target?.closest('button, label, input, select, summary, a[href]');
    const select = control?.matches('select') ? control : control?.control;
    if (select?.matches('select') && !select.disabled && select.options.length) {
      select.selectedIndex = (select.selectedIndex + 1) % select.options.length;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      control?.click();
    }
  }
});

enter.addEventListener('click', async () => {
  error.hidden = true;
  streetAudio.unlock();
  weapon.unlockAudio();
  if (laserRadio.checked) {
    setRoundActive(true);
    return;
  }
  try {
    await renderer.domElement.requestPointerLock();
  } catch {
    error.hidden = false;
  }
});

document.addEventListener('pointerlockerror', () => { error.hidden = false; });
document.addEventListener('pointerlockchange', () => {
  if (!laserRadio.checked) setRoundActive(document.pointerLockElement === renderer.domElement);
});

function setRoundActive(value) {
  if (!value) shotMarkerAnimation?.cancel();
  active = value;
  if (active && !roundRunning) {
    resetRound();
    roundRunning = true;
    results.hidden = true;
  }
  if (!active && roundRunning) enter.textContent = 'Продолжить раунд';
  start.hidden = active;
  dot.hidden = !active || laserRadio.checked;
  hud.hidden = !active;
  updateHealth();
  ammoHud.hidden = !active;
  walkButton.hidden = autoWalkButton.hidden = pauseButton.hidden = !active || !laserRadio.checked;
  laserPressHandled = false;
  setLaserWalking(false);
  setLaserAutoWalking(false);
  moveDirection = 0;
  heldShiftKeys.clear();
  weapon.stop();
}
document.addEventListener('mousemove', event => {
  if (!active || laserRadio.checked) return;
  aimX = THREE.MathUtils.clamp(aimX + 2 * event.movementX / innerWidth, -aimEdgeX, aimEdgeX);
  aimY = THREE.MathUtils.clamp(aimY - 2 * event.movementY / innerHeight, -aimEdgeY, aimEdgeY);
});

let previous = performance.now();
let currentTile = null;
renderer.setAnimationLoop(now => {
  const elapsed = (now - previous) / 1000;
  const dt = Math.min(0.05, elapsed);
  previous = now;
  if (hostPaused) {
    renderer.render(scene, camera);
    return;
  }
  aimRay.set(aimX, aimY, 0.5).applyMatrix4(camera.projectionMatrixInverse);
  yaw = -Math.atan2(aimRay.x, -aimRay.z);
  pitch = Math.atan2(aimRay.y, Math.hypot(aimRay.x, aimRay.z));
  if (active && roundRunning && survival && walkingDistance > .05) {
    roundRemaining = Math.max(0, roundRemaining - elapsed);
    const seconds = Math.ceil(roundRemaining);
    const label = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    if (timer.textContent !== label) timer.textContent = label;
    if (!roundRemaining) finishRound();
  }
  const forwardThreshold = moveDirection === 1 ? -0.055 : -0.12;
  const reverseThreshold = moveDirection === -1 ? 0.68 : 0.85;
  moveDirection = 0;
  if (active && laserRadio.checked) {
    moveDirection = (laserWalking || laserAutoWalking) ? 1 : 0;
  } else if (active) {
    if (pitch < forwardThreshold) moveDirection = 1;
    if (aimY > reverseThreshold * aimEdgeY) moveDirection = -1;
  }

  let moving = false;
  if (moveDirection) {
    const speed = moveDirection === 1 && heldShiftKeys.size ? 10.5 : 3.5;
    const step = moveDirection * speed * dt;
    const substeps = Math.max(1, Math.ceil(Math.abs(step) / 0.14));
    const forward = Math.cos(yaw) * step / substeps;
    const sideways = -Math.sin(yaw) * step / substeps;
    const edge = 8.25 + extraHalfWidth;
    const oldX = lateralPosition;
    const oldDepth = distance;
    for (let i = 0; i < substeps; i++) {
      const nextX = THREE.MathUtils.clamp(lateralPosition + sideways, -edge, edge);
      if (canOccupy(nextX, distance) && !zombies.blocks(nextX, distance)) lateralPosition = nextX;
      if (canOccupy(lateralPosition, distance + forward) && !zombies.blocks(lateralPosition, distance + forward)) distance += forward;
    }
    const traveled = Math.hypot(distance - oldDepth, lateralPosition - oldX);
    walkingDistance += traveled;
    moving = traveled > 0;
  }

  const index = Math.floor(distance / tileLength);
  if (currentTile !== index) {
    currentTile = index;
    for (let offset = -1; offset < tileCount - 1; offset++) {
      const id = index + offset;
      const slot = (id % tileCount + tileCount) % tileCount;
      const tile = tiles[slot];
      if (tile.index !== id || tile.detailRevision !== detailRevision) populate(tile, id);
      tile.group.position.z = -offset * tileLength;
    }
  }

  const groundHeight = Math.abs(lateralPosition) >= curbX ? sidewalkHeight : 0;
  footHeight = THREE.MathUtils.damp(footHeight, groundHeight, 15, dt);
  const bob = moving ? Math.sin(walkingDistance * 5.6) * 0.026 : 0;
  const showingResults = !results.hidden;
  camera.position.set(showingResults ? 0 : lateralPosition,
    showingResults ? 1.67 : 1.67 + footHeight + bob, index * tileLength - distance);
  camera.rotation.set(showingResults ? -.03 : pitch, showingResults ? 0 : yaw, 0, 'YXZ');
  const lightFocus = distance + lampLookAhead;
  const lampIndex = Math.round((lightFocus - firstLampDistance) / lampSpacing);
  const lampDistance = firstLampDistance + lampIndex * lampSpacing;
  const lampSide = lampIndex % 2 === 0 ? -1 : 1;
  streetLight.position.set(lampSide * lampX, lampHeight - 0.18, index * tileLength - lampDistance);
  const proximity = 1 - Math.abs(lightFocus - lampDistance) / (lampSpacing / 2);
  const night = timeOfDay.value === 'night';
  const glow = THREE.MathUtils.smoothstep(proximity, 0, 0.45);
  const streetLightIntensity = night ? 60 + 220 * glow : 200 * glow;
  streetLight.intensity = streetLightsSwitch.checked ? streetLightIntensity : 0;
  const originDepth = index * tileLength;
  const beaconPhase = now % 2500;
  warningLamp.color.setHex(beaconPhase < 140 || (beaconPhase > 330 && beaconPhase < 445) ? 0xffb657 : 0x835536);
  weather.update((active && roundRunning) || showingResults ? dt : 0, distance, originDepth,
    streetLight, night ? nightFog : street.fog, canOccupy);
  streetEvents.update(active && roundRunning ? dt : 0, distance, originDepth,
    street.phase, tiles, enabledDetails.has(routeEvents), playAt);
  if (resetActors) {
    zombies.reset();
    resetActors = false;
  }
  if (!roundRunning) {
    zombies.updateResults(showingResults, dt, distance, originDepth, camera.aspect, canOccupy);
  } else {
    zombies.update(active ? dt : 0, {
      x: lateralPosition, depth: distance, survival, onAttack: takeDamage,
      roundElapsed: roundLength - roundRemaining, findHiddenSpawn, hasMoved: walkingDistance > .05,
    }, originDepth, (x, depth) =>
      Math.hypot(x - lateralPosition, depth - distance) >= .63 && canOccupy(x, depth),
    playAt);
  }
  if (active && survival && lives === 0) finishRound();
  weapon.update(now, dt, active, moving ? walkingDistance * 5.6 : 0, weaponSwitch.checked);
  impacts.update(active ? dt : 0, originDepth, distance);
  renderer.render(scene, camera);
});



import * as THREE from 'three';
import { weaponAudio } from './weapon-audio.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function effectTexture(paint) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  function glow(x, y, width, height, angle, stops) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(width, height);
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const [offset, color] of stops) gradient.addColorStop(offset, color);
    ctx.fillStyle = gradient;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  paint(glow);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function flameTexture() {
  return effectTexture(glow => {
    const fire = [[0, '#fff8c9'], [.25, '#ffc369ed'], [.64, '#ff78269c'], [1, '#ef481000']];
    for (let i = 0; i < 6; i++) {
      const angle = (i + Math.random() * .55) * Math.PI / 3;
      const length = 17 + Math.random() * 29;
      const bend = Math.random() * .58 - .29;
      for (let segment = 6; segment > 0; segment--) {
        const t = segment / 6;
        const direction = angle + bend * t;
        glow(64 + Math.cos(direction) * length * t, 64 + Math.sin(direction) * length * t,
          13 - 5 * t, 10 - 8 * t, direction, fire);
      }
    }
    glow(64, 64, 19, 17, 0, [[0, '#ffffff'], [.45, '#fffbe9'], [.75, '#ffd486'], [1, '#ff9e3400']]);
  });
}

export function createWeapon(camera, onShot, onAmmoChange) {
  const weapon = new THREE.Group();
  const magazine = new THREE.Group();
  let partParent = weapon;
  camera.add(weapon);

  const steel = new THREE.MeshStandardMaterial({ color: 0x272a29, metalness: .48, roughness: .52 });
  const edge = new THREE.MeshStandardMaterial({ color: 0x505451, metalness: .47, roughness: .57 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x171918, roughness: .88 });
  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = 128;
  woodCanvas.height = 64;
  const ctx = woodCanvas.getContext('2d');
  ctx.fillStyle = '#71452e';
  ctx.fillRect(0, 0, 128, 64);
  for (let row = 0; row < 64; row++) {
    const shade = Math.round(100 + 19 * Math.sin(row * .9) + 12 * Math.cos(row * .32));
    ctx.strokeStyle = `rgb(${shade},${shade * .61},${shade * .39})`;
    ctx.beginPath();
    ctx.moveTo(0, row);
    ctx.bezierCurveTo(41, row - 4, 78, row + 5, 128, row);
    ctx.stroke();
  }
  const woodMap = new THREE.CanvasTexture(woodCanvas);
  woodMap.colorSpace = THREE.SRGBColorSpace;
  const wood = new THREE.MeshStandardMaterial({ map: woodMap, roughness: .66 });

  const cube = new THREE.BoxGeometry();
  const tube = new THREE.CylinderGeometry(1, 1, 1, 10);
  function part(geometry, material, x, y, z, sx, sy, sz, rx = 0) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.rotation.x = rx;
    partParent.add(mesh);
    return mesh;
  }
  const block = (...args) => part(cube, ...args);
  const barrel = (material, y, z, radius, length) =>
    part(tube, material, 0, y, z, radius, length, radius, Math.PI / 2);

  // Model a side silhouette and give its edges a single bevel for highlights.
  function profile(surface, outline, thickness, bevel, offsetX = 0) {
    const shape = new THREE.Shape();
    outline.forEach(([z, y], i) => {
      if (i === 0) shape.moveTo(-z, y);
      else shape.lineTo(-z, y);
    });
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: thickness, bevelEnabled: true, bevelThickness: bevel,
      bevelSize: bevel, bevelSegments: 1, steps: 1,
    });
    geometry.translate(0, 0, -thickness / 2);
    geometry.rotateY(Math.PI / 2);
    if (surface === wood) {
      const { position, uv } = geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        uv.setXY(i, -position.getZ(i) * 4.8, position.getY(i) * 7 + position.getX(i) * 4);
      }
    }
    return part(geometry, surface, offsetX, 0, 0, 1, 1, 1);
  }
  woodMap.wrapS = woodMap.wrapT = THREE.RepeatWrapping;

  profile(steel, [[-.104,.04],[-.406,.04],[-.419,-.024],[-.383,-.048],
    [-.26,-.046],[-.21,-.038],[-.11,-.041]], .088, .003);
  // Low arched top cover with pressed strengthening ribs.
  const cover = new THREE.CylinderGeometry(1, 1, 1, 12, 1, false, -Math.PI / 2, Math.PI);
  part(cover, steel, 0, .037, -.263, .048, .296, .034, -Math.PI / 2);
  for (const z of [-.172, -.223, -.274]) {
    part(cover, edge, 0, .037, z, .049, .004, .035, -Math.PI / 2);
  }
  block(dark, .053, .021, -.289, .005, .028, .118);
  block(edge, .066, .019, -.26, .028, .015, .031);
  block(edge, .054, -.014, -.182, .009, .012, .097, -.08);
  profile(wood, [[-.127,.023],[-.061,.013],[.062,-.005],[.077,-.094],
    [.043,-.099],[-.072,-.059],[-.127,-.036]], .066, .008);
  block(dark, 0, -.05, .073, .08, .105, .011, -.13);
  profile(wood, [[-.24,-.043],[-.19,-.044],[-.155,-.141],[-.163,-.157],
    [-.201,-.151],[-.223,-.094]], .042, .005);
  block(steel, 0, -.064, -.262, .047, .009, .084);
  block(steel, 0, -.103, -.263, .045, .009, .084);
  block(steel, 0, -.083, -.303, .045, .046, .009);

  partParent = magazine;
  profile(steel, [[-.391,-.043],[-.389,-.088],[-.399,-.14],[-.423,-.19],
    [-.446,-.221],[-.385,-.252],[-.353,-.208],[-.323,-.143],[-.313,-.092],
    [-.312,-.044]], .049, .003);
  profile(edge, [[-.448,-.218],[-.453,-.228],[-.386,-.26],[-.38,-.249]], .054, .002);
  for (const side of [-1, 1]) {
    for (const z of [-.329, -.349, -.369]) {
      profile(steel, [[z,-.066],[z-.004,-.119],[z-.018,-.164],[z-.047,-.218],
        [z-.052,-.216],[z-.024,-.162],[z-.01,-.117],[z-.006,-.066]], .002, .0015, side * .028);
    }
  }

  partParent = weapon;
  profile(wood, [[-.404,.018],[-.55,.018],[-.555,-.015],[-.532,-.032],
    [-.481,-.044],[-.431,-.041],[-.403,-.026]], .076, .009);
  profile(wood, [[-.417,.044],[-.431,.07],[-.512,.071],[-.542,.058],
    [-.548,.036],[-.424,.034]], .059, .006);
  for (const z of [-.439, -.472, -.505]) {
    block(dark, 0, .028, z, .069, .009, .019);
  }
  block(edge, 0, .004, -.553, .094, .089, .024);
  barrel(steel, .021, -.622, .015, .19);
  barrel(steel, .054, -.58, .014, .081);
  barrel(edge, .021, -.727, .023, .056);
  barrel(dark, .021, -.757, .014, .003);

  block(steel, 0, .077, -.349, .051, .023, .042);
  for (const side of [-1, 1]) block(edge, side * .018, .092, -.354, .012, .013, .02);
  block(steel, 0, .068, -.687, .043, .077, .023);
  for (const side of [-1, 1]) block(steel, side * .019, .109, -.687, .009, .024, .024);
  block(edge, 0, .111, -.688, .007, .024, .008);

  // Bake the rigid model once. The flash, smoke and recoil stay independent.
  const originals = new Set();
  for (const group of [weapon, magazine]) {
    const batches = new Map();
    for (const mesh of [...group.children]) {
      mesh.updateMatrix();
      originals.add(mesh.geometry);
      const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      geometry.applyMatrix4(mesh.matrix);
      if (!batches.has(mesh.material)) batches.set(mesh.material, []);
      batches.get(mesh.material).push(geometry);
      group.remove(mesh);
    }
    for (const [surface, pieces] of batches) {
      group.add(new THREE.Mesh(mergeGeometries(pieces), surface));
      for (const piece of pieces) piece.dispose();
    }
  }
  weapon.add(magazine);
  for (const geometry of originals) geometry.dispose();

  const flames = Array.from({ length: 4 }, flameTexture);
  const flashMaterial = new THREE.SpriteMaterial({
    map: flames[0], blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  const flash = new THREE.Sprite(flashMaterial);
  flash.position.set(0, .021, -.80);
  flash.visible = false;
  const flashLight = new THREE.PointLight(0xffa34f, 0, 3, 2);
  flashLight.position.copy(flash.position);
  const smokeMaterial = new THREE.SpriteMaterial({
    map: effectTexture(glow => {
      const haze = [[0, '#a7a6a1a0'], [.42, '#acada878'], [1, '#aeb0ad00']];
      for (let i = 0; i < 12; i++) {
        const t = i / 11;
        glow(61 + 11 * Math.sin(t * 7), 99 - 70 * t, 8 + 16 * t, 13 + 6 * t, t, haze);
      }
    }),
    transparent: true, depthWrite: false, rotation: -.12,
  });
  const smoke = new THREE.Sprite(smokeMaterial);
  smoke.visible = false;
  weapon.add(flash, flashLight, smoke);

  let audio;
  let noise;
  let shotClips;
  let singleShot;
  let reloadClip;
  let readyClip;
  let reloadSource;
  let recoil = 0;
  let lastShot = -Infinity;
  let flameSize = 0;
  let burstLength = 0;
  let freshFlash = false;
  let firing = false;
  let burstAim;
  let nextShot = 0;
  let capacity = 30;
  const reloadDuration = 1.9;
  let ammo = capacity;
  let reloadTime = 0;
  onAmmoChange(ammo, capacity);

  function trimShot(recording) {
    const { sampleRate, numberOfChannels, length } = recording;
    const channels = Array.from({ length: numberOfChannels }, (_, index) => recording.getChannelData(index));
    let peak = 0;
    for (const channel of channels) {
      for (const sample of channel) peak = Math.max(peak, Math.abs(sample));
    }
    if (peak < .001) return;

    const windowSize = Math.max(1, Math.round(sampleRate * .002));
    let start = 0;
    for (let offset = 0; offset < length; offset += windowSize) {
      let energy = 0;
      const end = Math.min(length, offset + windowSize);
      for (const channel of channels) {
        for (let i = offset; i < end; i++) energy += channel[i] * channel[i];
      }
      if (Math.sqrt(energy / ((end - offset) * numberOfChannels)) < peak * .095) continue;
      start = Math.max(0, offset - windowSize * 2);
      break;
    }
    function makeClip(frames, tailSeconds) {
      const clip = audio.createBuffer(numberOfChannels, frames, sampleRate);
      const attack = Math.max(1, Math.round(sampleRate * .001));
      const tail = Math.max(1, Math.min(frames / 2, Math.round(sampleRate * tailSeconds)));
      for (const [index, channel] of channels.entries()) {
        const output = clip.getChannelData(index);
        for (let i = 0; i < frames; i++) {
          const fadeIn = Math.min(1, i / attack);
          const fadeOut = Math.min(1, (frames - 1 - i) / tail);
          output[i] = channel[start + i] * fadeIn * fadeOut ** 2 * (.68 / peak);
        }
      }
      return clip;
    }
    return {
      single: makeClip(length - start, .05),
      burst: makeClip(Math.min(length - start, Math.round(sampleRate * .17)), .08),
    };
  }

  function unlockAudio() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (Audio && !audio) {
      audio = new Audio();
      noise = audio.createBuffer(1, Math.floor(audio.sampleRate * .13), audio.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) {
        samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length) ** 4;
      }
      async function loadCue(name) {
        const bytes = Uint8Array.from(atob(weaponAudio[name]), character => character.charCodeAt(0));
        try {
          return await audio.decodeAudioData(bytes.buffer);
        } catch {
          const response = await fetch(new URL('assets/ak-' + name + '.mp3', document.baseURI));
          if (!response.ok) throw new Error('Could not load weapon audio: ' + name);
          return audio.decodeAudioData(await response.arrayBuffer());
        }
      }
      loadCue('reload').then(buffer => { reloadClip = buffer; }).catch(console.warn);
      loadCue('ready').then(buffer => { readyClip = buffer; }).catch(console.warn);
      loadCue('shot').then(buffer => { shotClips = trimShot(buffer); }).catch(console.warn);
    }
    if (audio?.state === 'suspended') audio.resume().catch(() => {});
  }

  function playCue(buffer, offset = 0, destination) {
    if (!buffer || audio?.state !== 'running' || offset >= buffer.duration) return;
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(destination ?? audio.destination);
    source.onended = () => source.disconnect();
    source.start(0, offset);
    return source;
  }

  function stopReloadCue() {
    if (!reloadSource) return;
    reloadSource.stop();
    reloadSource = undefined;
  }

  function fadeSingleShot() {
    if (!singleShot) return;
    const { source, volume } = singleShot;
    const now = audio.currentTime;
    volume.gain.setValueAtTime(1, now);
    volume.gain.linearRampToValueAtTime(0, now + .028);
    source.stop(now + .03);
    singleShot = undefined;
  }

  function sound(rapid) {
    if (audio?.state !== 'running') return;
    if (shotClips) {
      fadeSingleShot();
      if (rapid) {
        playCue(shotClips.burst);
      } else {
        const volume = audio.createGain();
        volume.connect(audio.destination);
        const source = playCue(shotClips.single, 0, volume);
        singleShot = { source, volume };
        source.addEventListener('ended', () => {
          volume.disconnect();
          if (singleShot?.source === source) singleShot = undefined;
        }, { once: true });
      }
      return;
    }
    const burst = audio.createBufferSource();
    burst.buffer = noise;
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 1;
    filter.frequency.setValueAtTime(3200, audio.currentTime);
    filter.frequency.exponentialRampToValueAtTime(210, audio.currentTime + .09);
    const volume = audio.createGain();
    volume.gain.value = .32;
    burst.connect(filter).connect(volume).connect(audio.destination);
    burst.start();
    burst.onended = () => {
      burst.disconnect();
      filter.disconnect();
      volume.disconnect();
    };
  }

  function shoot(now, aim) {
    if (!ammo) return;
    if (capacity !== Infinity) {
      ammo--;
      onAmmoChange(ammo, capacity);
    }
    recoil = Math.min(1, recoil + .7);
    burstLength = now - lastShot < 280 ? Math.min(6, burstLength + 1) : 1;
    lastShot = now;
    freshFlash = true;
    flashMaterial.map = flames[Math.floor(Math.random() * flames.length)];
    flashMaterial.rotation = Math.random() * Math.PI * 2;
    flameSize = .16 + Math.random() * .08;
    sound(burstLength > 1);
    onShot(aim);
  }

  return {
    unlockAudio,
    pause() {
      firing = false;
      stopReloadCue();
      fadeSingleShot();
    },
    reset(magazineCapacity = capacity) {
      stopReloadCue();
      fadeSingleShot();
      capacity = magazineCapacity;
      ammo = capacity;
      reloadTime = recoil = burstLength = 0;
      firing = freshFlash = false;
      lastShot = -Infinity;
      onAmmoChange(ammo, capacity);
    },
    start(now, aim, automatic = true) {
      if (firing) return;
      firing = automatic;
      burstAim = aim;
      unlockAudio();
      shoot(now, aim);
      nextShot = now + 180;
    },
    stop() { firing = false; },
    update(now, dt, active, stride, showModel) {
      const reloadLength = Math.max(reloadDuration, reloadClip?.duration ?? 0);
      if (!active) stopReloadCue();
      if (!ammo && active) {
        if (!reloadSource) reloadSource = playCue(reloadClip, reloadTime);
        reloadTime += dt;
        if (reloadTime >= reloadLength) {
          stopReloadCue();
          ammo = capacity;
          reloadTime = 0;
          onAmmoChange(ammo, capacity);
          playCue(readyClip);
          if (firing) nextShot = now + 100;
        }
      }
      if (active && ammo && firing && now >= nextShot) {
        shoot(now, burstAim);
        nextShot = now + 100;
      }
      weapon.visible = active && showModel;
      recoil *= Math.exp(-15 * dt);
      const age = Math.max(0, now - lastShot);
      const energy = freshFlash ? 1 : Math.max(0, 1 - age / 47);
      freshFlash = false;
      flash.visible = active && energy > 0;
      flashMaterial.opacity = energy;
      flash.scale.setScalar(flameSize * (.72 + .28 * energy));
      flashLight.intensity = active ? 3.5 * energy * energy : 0;

      smoke.visible = active && burstLength >= 3 && age > 75 && age < 590;
      if (smoke.visible) {
        const t = (age - 75) / 515;
        smokeMaterial.opacity = .38 * Math.sin(Math.PI * t) * burstLength / 6;
        smoke.position.set(-.024 * t, .046 + .115 * t, -.80 - .11 * t);
        smoke.scale.set(.07 + .13 * t, .12 + .16 * t, 1);
      }
      const ease = THREE.MathUtils.smoothstep;
      const poseTime = reloadTime * reloadDuration / reloadLength;
      const tilt = ease(poseTime, 0, .32) * (1 - ease(poseTime, 1.56, reloadDuration));
      const drop = ease(poseTime, .32, .72) * (1 - ease(poseTime, .94, 1.36));
      magazine.position.set(-drop * .075, -drop * .28, drop * .06);
      magazine.rotation.z = drop * .17;
      weapon.position.set(.176 + Math.sin(stride * .5) * .009 - tilt * .055,
        -.154 + Math.sin(stride) * .007 + tilt * .056, -.123 + recoil * .056);
      weapon.rotation.set(.049 + recoil * .12 + tilt * .14, .16 - tilt * .09, -.045 + tilt * .63);
    },
  };
}

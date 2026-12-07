import * as THREE from 'three';

const dropCount = 200;
const maxIntensity = 10;
const maxDrops = dropCount * maxIntensity;
const rippleCount = 20;
const ringSides = 10;
const ringX = [], ringZ = [];
for (let i = 0; i <= ringSides; i++) {
  const angle = i * Math.PI * 2 / ringSides;
  ringX.push(Math.cos(angle));
  ringZ.push(Math.sin(angle));
}

export function createWeather(scene, sun, road, playThunder) {
  const vertices = 2 * (maxDrops + rippleCount * ringSides);
  const geometry = new THREE.BufferGeometry();
  const attribute = () => new THREE.BufferAttribute(new Float32Array(vertices * 3), 3)
    .setUsage(THREE.DynamicDrawUsage);
  const positions = attribute();
  const colors = attribute();
  geometry.setAttribute('position', positions);
  geometry.setAttribute('color', colors);
  geometry.setDrawRange(0, 0);
  const material = new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, opacity: .42, depthWrite: false,
  });
  const lines = new THREE.LineSegments(geometry, material);
  lines.frustumCulled = false;
  scene.add(lines);

  const drops = Array.from({ length: maxDrops }, () => ({ x: 0, depth: 0, y: 0, speed: 0 }));
  const ripples = Array.from({ length: rippleCount }, () => ({ x: 0, depth: 0, age: 1 }));
  const dryRoughness = road.roughness;
  let daylight = sun.intensity;
  const sky = new THREE.Color();
  const lightningColor = new THREE.Color(0xdce4ef);
  let enabled = true;
  let intensity = 1;
  let initialize = true;
  let time = 0;
  let lightningAt = 0;
  let thunderAt = Infinity;
  let thunderPan = 0;
  let nextRipple = 0;

  function recycle(drop, depth, scattered) {
    drop.x = (Math.random() - .5) * 12.4;
    drop.depth = depth - 3 + Math.random() * 23;
    drop.y = scattered ? Math.random() * 6.2 : 6.2;
    drop.speed = 6.4 + Math.random() * 2.5;
  }

  function reset() {
    initialize = true;
    time = 0;
    thunderAt = Infinity;
    lightningAt = 9 + Math.random() * 8;
    for (const ripple of ripples) ripple.age = 1;
  }

  function setEnabled(value) {
    enabled = value;
    lines.visible = value;
    road.roughness = value ? THREE.MathUtils.lerp(dryRoughness, .51, Math.min(1, intensity)) : dryRoughness;
    sun.intensity = daylight;
    reset();
  }

  setEnabled(true);
  return {
    reset, setEnabled,
    setDaylight(intensity) {
      daylight = intensity;
      sun.intensity = intensity;
      initialize = true;
    },
    setIntensity(value) {
      intensity = THREE.MathUtils.clamp(value, 0, maxIntensity);
      if (enabled) road.roughness = THREE.MathUtils.lerp(dryRoughness, .51, Math.min(1, intensity));
      initialize = true;
      for (const ripple of ripples) ripple.age = 1;
    },
    update(dt, depth, origin, lamp, fogColor, canOccupy) {
      if (!enabled) {
        scene.background.setHex(fogColor);
        scene.fog.color.copy(scene.background);
        return;
      }
      if (!dt && !initialize) return;
      time += dt;
      const flashAge = time - lightningAt;
      const flash = flashAge >= 0 && flashAge < .85
        ? Math.sin(Math.min(1, flashAge / .15) * Math.PI / 2) * Math.exp(-4 * flashAge)
        : 0;
      sky.setHex(fogColor).lerp(lightningColor, flash * .52);
      scene.background.copy(sky);
      scene.fog.color.copy(sky);
      sun.intensity = daylight + flash * .95;
      if (flashAge >= .85) {
        thunderPan = Math.random() * 1.5 - .75;
        thunderAt = lightningAt + 1.8 + Math.random() * 1.6;
        lightningAt = time + 18 + Math.random() * 17;
      }
      if (time >= thunderAt) {
        playThunder(thunderPan);
        thunderAt = Infinity;
      }

      let cursor = 0;
      function vertex(x, y, z, r, g, b) {
        positions.setXYZ(cursor, x, y, z);
        colors.setXYZ(cursor++, r, g, b);
      }
      const wind = .42 + .32 * Math.sin(time * .57);
      const visibleDrops = Math.round(dropCount * intensity);
      for (let i = 0; i < visibleDrops; i++) {
        const drop = drops[i];
        if (initialize || drop.depth < depth - 4 || drop.depth > depth + 21) recycle(drop, depth, true);
        drop.y -= drop.speed * dt;
        drop.x += wind * dt;
        if (drop.y <= 0) {
          if (Math.random() < .13 && Math.abs(drop.x) < 6.15 && canOccupy(drop.x, drop.depth)) {
            const ripple = ripples[nextRipple++ % rippleCount];
            ripple.x = drop.x;
            ripple.depth = drop.depth;
            ripple.age = 0;
          }
          recycle(drop, depth, false);
        }
        const z = origin - drop.depth;
        const dx = drop.x - lamp.position.x, dz = z - lamp.position.z;
        const glow = lamp.intensity / 200 * Math.max(0, 1 - (dx * dx + dz * dz) / 30);
        vertex(drop.x, drop.y, z, .19 + glow * .81, .24 + glow * .55, .29 + glow * .23);
        vertex(drop.x - wind * .022, drop.y + drop.speed * .022, z, .09 + glow * .4, .12 + glow * .28, .16 + glow * .12);
      }
      for (const ripple of ripples) {
        ripple.age += dt;
        if (ripple.age >= .42) continue;
        const radius = .025 + ripple.age * .31;
        const brightness = (1 - ripple.age / .42) * .7;
        for (let i = 0; i < ringSides; i++) {
          for (let j = i; j <= i + 1; j++) {
            vertex(ripple.x + ringX[j] * radius, .009, origin - ripple.depth + ringZ[j] * radius,
              brightness * .74, brightness * .89, brightness);
          }
        }
      }
      initialize = false;
      geometry.setDrawRange(0, cursor);
      positions.needsUpdate = colors.needsUpdate = true;
    },
  };
}

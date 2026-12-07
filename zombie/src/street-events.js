import * as THREE from 'three';

function wingGeometry() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, .09, .21, .025, .12, .46, 0, -.14, .21, -.01, -.11, 0, 0, -.06,
  ], 3));
  geometry.setIndex([0, 1, 3, 1, 2, 3, 0, 3, 4]);
  geometry.computeVertexNormals();
  return geometry;
}

function newspaper() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#b2aa91';
  ctx.fillRect(0, 0, 128, 96);
  ctx.fillStyle = '#4c4b43';
  ctx.font = 'bold 16px Georgia';
  ctx.fillText('ВЕСТНИК', 8, 19);
  ctx.fillRect(8, 23, 112, 2);
  ctx.fillRect(8, 30, 46, 24);
  for (let row = 0; row < 11; row++) {
    for (let column = 0; column < 3; column++) {
      if (column === 0 && row < 5) continue;
      ctx.fillRect(8 + column * 39, 31 + row * 5, 25 + row % 8, 1.4);
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide });
}

function vaporTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  for (const [x, y, radius] of [[30, 34, 27], [40, 25, 18], [23, 23, 17]]) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, '#c7d3d67e');
    gradient.addColorStop(1, '#c7d3d600');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function createStreetEvents(scene, tileLength) {
  const groups = Array.from({ length: 8 }, () => {
    const group = new THREE.Group();
    group.visible = false;
    scene.add(group);
    return group;
  });
  const feathers = new THREE.MeshLambertMaterial({ color: 0x252728, side: THREE.DoubleSide });
  const oval = new THREE.SphereGeometry(1, 7, 5);
  const wing = wingGeometry();
  const birds = Array.from({ length: 3 }, () => {
    const body = new THREE.Group();
    const torso = new THREE.Mesh(oval, feathers);
    torso.scale.set(.081, .09, .17);
    const head = new THREE.Mesh(oval, feathers);
    head.scale.set(.06, .064, .076);
    head.position.set(0, .069, -.13);
    const beak = new THREE.Mesh(oval, feathers);
    beak.scale.set(.028, .022, .076);
    beak.position.set(0, .058, -.21);
    const wings = [-1, 1].map(side => {
      const mesh = new THREE.Mesh(wing, feathers);
      mesh.scale.x = side;
      mesh.position.x = side * .045;
      body.add(mesh);
      return mesh;
    });
    body.add(torso, head, beak);
    groups[0].add(body);
    return { body, wings };
  });
  const page = new THREE.PlaneGeometry(.36, .265, 2, 1);
  const vertices = page.attributes.position;
  vertices.setZ(1, .037);
  vertices.setZ(4, .035);
  page.computeVertexNormals();
  const paper = new THREE.InstancedMesh(page, newspaper(), 7);
  paper.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  paper.frustumCulled = false;
  groups[1].add(paper);
  const dummy = new THREE.Object3D();

  const shutter = new THREE.Group();
  const slat = new THREE.BoxGeometry(.065, .16, 1.23);
  const timber = new THREE.MeshLambertMaterial({ color: 0x626556 });
  const boards = new THREE.InstancedMesh(slat, timber, 7);
  for (let i = 0; i < 7; i++) {
    boards.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, -.1 - .18 * i, 0));
  }
  shutter.add(boards);
  groups[2].add(shutter);

  const steel = new THREE.MeshLambertMaterial({ color: 0x666966 });
  const rust = new THREE.MeshLambertMaterial({ color: 0x825746 });
  const fur = new THREE.MeshLambertMaterial({ color: 0x51463d });
  const box = new THREE.BoxGeometry();
  function mesh(parent, geometry, material, x, y, z, sx, sy, sz) {
    const part = new THREE.Mesh(geometry, material);
    part.position.set(x, y, z);
    part.scale.set(sx, sy, sz);
    parent.add(part);
    return part;
  }
  const rat = groups[3];
  mesh(rat, oval, fur, 0, 0, 0, .09, .069, .174);
  mesh(rat, oval, fur, 0, -.008, .15, .067, .053, .105);
  for (const x of [-.045, .045]) mesh(rat, oval, rust, x, .042, .121, .026, .036, .015);
  const tail = mesh(rat, box, fur, 0, -.022, -.232, .018, .015, .212);

  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 10);
  const rollingCan = new THREE.Group();
  rollingCan.rotation.x = Math.PI / 2;
  const can = new THREE.Group();
  can.add(rollingCan);
  groups[4].add(can);
  mesh(rollingCan, cylinder, rust, 0, 0, 0, .076, .22, .076);
  for (const y of [-.104, .104]) mesh(rollingCan, cylinder, steel, 0, y, 0, .079, .015, .079);

  const vent = groups[5];
  mesh(vent, cylinder, steel, 0, .016, 0, .39, .032, .39);
  for (const x of [-.18, -.09, 0, .09, .18]) mesh(vent, box, feathers, x, .036, 0, .025, .012, .45);
  const mist = vaporTexture();
  const puffs = Array.from({ length: 5 }, () => {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: mist, depthWrite: false }));
    vent.add(puff);
    return puff;
  });

  const sign = new THREE.Group();
  groups[6].add(sign);
  const signBracket = mesh(groups[6], box, steel, 0, 3.85, 0, 1, .05, .05);
  mesh(sign, box, steel, 0, -.23, 0, .045, .46, .045);
  mesh(sign, box, rust, 0, -.65, 0, .07, .42, .84);
  mesh(sign, box, steel, 0, -.51, 0, .087, .035, .77);
  mesh(sign, box, steel, 0, -.80, 0, .087, .035, .77);

  const wire = new THREE.Group();
  groups[7].add(wire);
  const wireBracket = mesh(groups[7], box, feathers, 0, 4.2, 0, 1, .038, .038);
  mesh(wire, box, feathers, 0, -.48, 0, .04, .96, .04);
  mesh(wire, box, steel, 0, -.99, 0, .061, .085, .061);
  const sparkGeometry = new THREE.BufferGeometry();
  const sparks = new THREE.Float32BufferAttribute(new Float32Array(8 * 6), 3);
  sparkGeometry.setAttribute('position', sparks);
  const sparkLines = new THREE.LineSegments(sparkGeometry,
    new THREE.LineBasicMaterial({ color: 0xffc77d, transparent: true, opacity: .85 }));
  sparkLines.position.y = -1.03;
  sparkLines.frustumCulled = false;
  wire.add(sparkLines);

  const sounds = ['wings', 'paper', null, 'scurry', 'can', 'steam', 'sign', 'spark'];
  const seen = groups.map(() => new Set());
  const ages = groups.map(() => 0);
  const indices = groups.map(() => null);
  const point = new THREE.Vector3();
  let lastDepth = 0;

  return {
    reset() {
      for (const events of seen) events.clear();
      indices.fill(null);
      lastDepth = 0;
    },
    update(dt, depth, origin, phase, tiles, enabled, playAt) {
      for (let kind = 0; kind < groups.length; kind++) {
        const group = groups[kind];
        group.visible = false;
        if (!enabled) continue;
        const slot = (kind + phase) % 4;
        const offset = kind < 4 ? 14 : 4;
        const index = slot + 4 * Math.round(((depth - offset) / tileLength - slot) / 4);
        const tile = tiles.find(tile => tile.index === index);
        if (!tile) continue;
        const anchor = index * tileLength + offset;
        const side = index % 2 ? -1 : 1;
        const fired = seen[kind];
        if (indices[kind] !== index) {
          indices[kind] = index;
          ages[kind] = fired.has(index) ? 8 : 0;
        }
        const gap = Math.abs(anchor - depth);
        const approach = gap < Math.abs(anchor - lastDepth);
        if (dt && approach && gap < 10 && !fired.has(index)) {
          fired.add(index);
          if (sounds[kind]) {
            point.set(side * (kind >= 6 ? 8.6 : 5.8), kind >= 6 ? 3.4 : .4, origin - anchor);
            playAt(sounds[kind], point);
          }
        }
        const before = ages[kind];
        if (fired.has(index)) ages[kind] = Math.min(8, before + dt);
        const age = ages[kind];
        if (gap > 30 || (kind === 0 && age > 2.8) || (kind === 3 && (age === 0 || age >= 2.6))) continue;
        group.visible = true;
        group.position.set(0, 0, origin - anchor);

        if (kind === 0) {
          birds.forEach(({ body, wings }, i) => {
            const t = Math.max(0, age - i * .12);
            body.position.set(side * (5.85 + i * .23 - t * (1.45 + .23 * i)),
              .11 + t * (1.5 + .22 * i), i * .56 - t * (2.7 + i * .15));
            body.rotation.y = side * (.44 + i * .08);
            const beat = t ? Math.sin(t * 23 + i) * .95 : -1.28;
            wings[0].rotation.z = -beat;
            wings[1].rotation.z = beat;
            wings[0].rotation.y = t ? .12 : -1.04;
            wings[1].rotation.y = t ? -.12 : 1.04;
          });
        } else if (kind === 1) {
          for (let i = 0; i < paper.count; i++) {
            const t = Math.min(1, Math.max(0, (age - i * .09) / (2.7 + i * .15)));
            const lift = Math.sin(t * Math.PI);
            dummy.position.set(side * (5.7 - t * (5.8 + i * .6)), .035 + i * .003 + lift * (.4 + i * .15),
              i * .25 - 1.4 * t + lift * Math.sin(i + t * 6));
            dummy.rotation.set(-Math.PI / 2 + lift * Math.sin(t * 18 + i), 0, i + t * (3 + i));
            dummy.updateMatrix();
            paper.setMatrixAt(i, dummy.matrix);
          }
          paper.instanceMatrix.needsUpdate = true;
        } else if (kind === 2) {
          shutter.position.set(tile.shutterX, 4.97, offset - 18);
          const angle = age < .45 ? .85 * Math.cos(age / .45 * Math.PI / 2)
            : .25 * Math.abs(Math.sin((age - .45) * 13)) * Math.exp(-4 * (age - .45));
          shutter.rotation.z = -side * angle;
          if (before < .45 && age >= .45) {
            point.copy(group.position).add(shutter.position);
            playAt('shutter', point);
          }
        } else if (kind === 3) {
          const t = age / 2.6;
          rat.position.x = side * (6.4 - 12.8 * t);
          rat.position.y = .083 + .043 * Math.abs(Math.sin(age * 32));
          rat.position.z += -.9 * t + .27 * Math.sin(t * 7);
          rat.rotation.y = -side * Math.PI / 2;
          tail.rotation.y = Math.sin(age * 24) * .38;
        } else if (kind === 4) {
          const progress = THREE.MathUtils.smoothstep(age, 0, 2.7);
          can.position.set(side * (5.95 - 3.8 * progress), .079 + Math.abs(Math.sin(progress * 11)) * .15 * (1 - progress), -progress * 1.32);
          can.rotation.set(0, .24 * side, side * progress * 48);
        } else if (kind === 5) {
          vent.position.x = side * 4.9;
          for (const [i, puff] of puffs.entries()) {
            const t = (age - .14 * i) / 2.8;
            puff.visible = t > 0 && t < 1;
            if (!puff.visible) continue;
            puff.material.opacity = .61 * Math.sin(t * Math.PI);
            puff.position.set(-side * .89 * t, .14 + t * (1.28 + i * .11), Math.sin(i * 1.8) * .24 * t);
            puff.scale.setScalar(.24 + t * (1.04 + .06 * i));
          }
        } else if (kind === 6) {
          sign.position.set(side * 8.45, 3.85, 0);
          signBracket.position.x = (tile.eventWallX + sign.position.x) / 2;
          signBracket.scale.x = Math.abs(tile.eventWallX - sign.position.x) + .08;
          sign.rotation.x = .74 * Math.sin(age * 8.3) * Math.exp(-age * .53);
          sign.rotation.z = side * (.11 + .2 * Math.sin(age * 5) * Math.exp(-age * .62));
        } else {
          wire.position.set(side * 8.75, 4.2, 0);
          wireBracket.position.x = (tile.eventWallX + wire.position.x) / 2;
          wireBracket.scale.x = Math.abs(tile.eventWallX - wire.position.x) + .08;
          wire.rotation.z = side * (.18 + .34 * Math.sin(age * 8) * Math.exp(-age * .46));
          const pulse = Math.max(0, age - .1) % .37;
          sparkLines.visible = age > .1 && age < 1.8 && pulse < .15;
          if (sparkLines.visible) {
            for (let i = 0; i < 8; i++) {
              const vx = .9 * Math.cos(i * 2.4), vz = .9 * Math.sin(i * 2.4);
              const start = Math.max(0, pulse - .048), end = pulse + .035;
              sparks.setXYZ(i * 2, vx * start, -3 * start * start, vz * start);
              sparks.setXYZ(i * 2 + 1, vx * end, -3 * end * end, vz * end);
            }
            sparks.needsUpdate = true;
          }
        }
      }
      lastDepth = depth;
    },
  };
}

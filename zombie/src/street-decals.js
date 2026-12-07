import * as THREE from 'three';

// Small repeating details share one atlas and one draw per street section.
const cell = 128;
const atlas = document.createElement('canvas');
atlas.width = cell * 4;
atlas.height = cell * 2;
const ctx = atlas.getContext('2d');

function stamp(index, draw) {
  ctx.save();
  ctx.translate(index % 4 * cell, Math.floor(index / 4) * cell);
  ctx.beginPath();
  ctx.rect(2, 2, 124, 124);
  ctx.clip();
  draw();
  ctx.restore();
}

stamp(0, () => {
  ctx.fillStyle = '#9dafa7';
  ctx.fillRect(3, 3, 122, 122);
  ctx.fillStyle = '#263d40';
  ctx.fillRect(4, 4, 120, 37);
  ctx.fillStyle = '#dfd7bb';
  ctx.font = 'bold 24px Arial';
  ctx.fillText('№ 17', 10, 32);
  ctx.strokeStyle = '#53645a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(13, 55); ctx.lineTo(43, 55); ctx.lineTo(57, 68); ctx.lineTo(112, 68); ctx.stroke();
  for (const x of [18, 39, 67, 91, 109]) {
    ctx.beginPath(); ctx.arc(x, x < 45 ? 55 : 68, 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.rotate(-.055);
  ctx.fillStyle = '#752f25';
  ctx.fillRect(5, 84, 114, 31);
  ctx.fillStyle = '#ddd0ac';
  ctx.font = 'bold 16px Arial';
  ctx.fillText('РЕЙСОВ НЕТ', 10, 105);
});

stamp(1, () => {
  ctx.fillStyle = '#d2c5a1'; ctx.fillRect(3, 4, 122, 119);
  ctx.fillStyle = '#934d3d'; ctx.fillRect(53, 12, 22, 57); ctx.fillRect(36, 30, 56, 22);
  ctx.fillStyle = '#383c38'; ctx.font = 'bold 20px Arial'; ctx.fillText('МЕДПУНКТ', 9, 92);
  ctx.font = 'bold 14px Arial'; ctx.fillText('ПЕРЕНЕСЁН', 21, 112);
});

stamp(2, () => {
  ctx.fillStyle = '#bcb29c'; ctx.fillRect(4, 3, 119, 122);
  ctx.fillStyle = '#413e39'; ctx.font = 'bold 15px Arial'; ctx.fillText('ПРОПАЛ ЧЕЛОВЕК', 6, 23, 115);
  ctx.fillStyle = '#868477'; ctx.fillRect(35, 30, 55, 56);
  ctx.fillStyle = '#514e45'; ctx.beginPath(); ctx.arc(62, 51, 11, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(62, 82, 22, 17, 0, Math.PI, Math.PI * 2); ctx.fill();
  for (const [i, w] of [87, 103, 65].entries()) ctx.fillRect(13, 96 + i * 7, w, 2);
});

stamp(3, () => {
  ctx.fillStyle = '#594b3c';
  for (let row = 0; row < 9; row++) {
    const width = row < 6 ? 39 - Math.abs(row - 2) * 2 : 29;
    const y = 13 + row * 10 + (row >= 6 ? 8 : 0);
    for (const side of [-1, 1]) {
      ctx.save(); ctx.translate(64 + side * width * .25, y); ctx.rotate(side * .22);
      ctx.fillRect(-width * .22, 0, width * .44, 6); ctx.restore();
    }
  }
});

stamp(4, () => {
  for (let i = 0; i < 48; i++) {
    const x = 9 + (i * 47 % 107), lean = Math.sin(i * 4.3) * 23;
    const tip = 10 + i * 37 % 89;
    ctx.fillStyle = ['#5e6549', '#4e553b', '#8a8157', '#666c46'][i % 4];
    ctx.beginPath(); ctx.moveTo(x, 126); ctx.quadraticCurveTo(x + lean / 3, 82, x + lean, tip);
    ctx.quadraticCurveTo(x + lean / 3 + 4, 90, x + 4, 126); ctx.fill();
  }
});

stamp(5, () => {
  ctx.strokeStyle = '#332f2a'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(2, 110); ctx.lineTo(37, 85); ctx.lineTo(50, 88);
  ctx.lineTo(62, 63); ctx.lineTo(92, 52); ctx.lineTo(122, 15);
  ctx.moveTo(62, 63); ctx.lineTo(49, 39); ctx.lineTo(24, 34); ctx.stroke();
});

stamp(6, () => {
  ctx.fillStyle = '#968977';
  ctx.beginPath(); ctx.moveTo(5, 3); ctx.lineTo(123, 3); ctx.lineTo(114, 73);
  ctx.lineTo(100, 64); ctx.lineTo(92, 106); ctx.lineTo(85, 77);
  ctx.lineTo(68, 118); ctx.lineTo(59, 87); ctx.lineTo(40, 110);
  ctx.lineTo(34, 78); ctx.lineTo(8, 91); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#793e32'; ctx.fillRect(7, 22, 112, 13);
});

const map = new THREE.CanvasTexture(atlas);
map.colorSpace = THREE.SRGBColorSpace;
const surface = new THREE.MeshLambertMaterial({ map, alphaTest: .35, side: THREE.DoubleSide });

export function createStreetDecals() {
  const capacity = 96;
  const geometry = new THREE.BufferGeometry();
  const makeAttribute = size => new THREE.BufferAttribute(new Float32Array(capacity * 4 * size), size)
    .setUsage(THREE.DynamicDrawUsage);
  const positions = makeAttribute(3), normals = makeAttribute(3), uvs = makeAttribute(2);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('normal', normals);
  geometry.setAttribute('uv', uvs);
  const indices = [];
  for (let i = 0; i < capacity * 4; i += 4) indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry, surface);
  // Foliage and paper share transparent atlas space. The solid scenery handles hits.
  mesh.raycast = () => {};
  let count = 0;
  const corners = [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]];

  return {
    mesh,
    reset() { count = 0; },
    add(tile, x, y, z, width, height, angle = 0, ground = false) {
      const c = Math.cos(angle), s = Math.sin(angle);
      for (const [i, [u, v]] of corners.entries()) {
        const a = u * width, b = v * height, n = count * 4 + i;
        positions.setXYZ(n, x + a * c - (ground ? b * s : 0), y + (ground ? 0 : b), z - a * s - (ground ? b * c : 0));
        normals.setXYZ(n, ground ? 0 : s, ground ? 1 : 0, ground ? 0 : c);
        uvs.setXY(n, (tile % 4 + .5 + u * .98) / 4, 1 - (Math.floor(tile / 4) + .5 - v * .98) / 2);
      }
      count++;
    },
    finish() {
      mesh.visible = count > 0;
      geometry.setDrawRange(0, count * 6);
      positions.needsUpdate = normals.needsUpdate = uvs.needsUpdate = true;
      if (count) geometry.computeBoundingSphere();
    },
  };
}

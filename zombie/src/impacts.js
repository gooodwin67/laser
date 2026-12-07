import * as THREE from 'three';

export function createImpacts(scene) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.translate(32, 32);
  for (let layer = 0; layer < 3; layer++) {
    ctx.fillStyle = ['#544d4190', '#292724c0', '#101111'][layer];
    ctx.beginPath();
    for (let i = 0; i < 23; i++) {
      const a = i * Math.PI * 2 / 23;
      const r = (24 - 7 * layer) * (.68 + .32 * Math.sin(i * 41.7 + layer) ** 2);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const decalMaterial = new THREE.MeshBasicMaterial({
    map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
  });
  const crackCanvas = document.createElement('canvas');
  crackCanvas.width = crackCanvas.height = 64;
  const crack = crackCanvas.getContext('2d');
  crack.translate(32, 32);
  crack.strokeStyle = '#e1e7decc';
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const x = Math.cos(a), y = Math.sin(a);
    crack.beginPath();
    crack.moveTo(0, 0);
    crack.lineTo(x * 9, y * 9);
    crack.lineTo(x * 17 - y * 4, y * 17 + x * 4);
    crack.lineTo(x * (22 + i % 5), y * (22 + i % 5));
    crack.stroke();
  }
  const crackMap = new THREE.CanvasTexture(crackCanvas);
  crackMap.colorSpace = THREE.SRGBColorSpace;
  const glassDecal = decalMaterial.clone();
  glassDecal.map = crackMap;
  const plane = new THREE.PlaneGeometry(.15, .15);
  const decals = Array.from({ length: 64 }, () => {
    const mesh = new THREE.Mesh(plane, decalMaterial);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, depth: 0 };
  });

  const count = 96;
  const coordinates = new Float32Array(count * 3);
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(coordinates, 3).setUsage(THREE.DynamicDrawUsage);
  const colors = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('color', colors);
  geometry.setDrawRange(0, 0);
  const speck = document.createElement('canvas');
  speck.width = speck.height = 32;
  const brush = speck.getContext('2d');
  const falloff = brush.createRadialGradient(16, 16, 1, 16, 16, 15);
  falloff.addColorStop(0, '#ffffff');
  falloff.addColorStop(.45, '#ffffffeb');
  falloff.addColorStop(1, '#ffffff00');
  brush.fillStyle = falloff;
  brush.fillRect(0, 0, 32, 32);
  const dust = new THREE.Points(geometry, new THREE.PointsMaterial({
    map: new THREE.CanvasTexture(speck), vertexColors: true, size: .046,
    transparent: true, depthWrite: false,
  }));
  dust.frustumCulled = false;
  scene.add(dust);
  const particles = Array.from({ length: count }, () => ({
    position: new THREE.Vector3(), velocity: new THREE.Vector3(), color: new THREE.Color(), life: 0,
  }));
  const front = new THREE.Vector3(0, 0, 1);
  let decalCursor = 0;
  let particleCursor = 0;

  return {
    hit(point, normal, originDepth, kind) {
      if (kind !== 'body') {
        const decal = decals[decalCursor++ % decals.length];
        decal.mesh.material = kind === 'glass' ? glassDecal : decalMaterial;
        decal.mesh.position.copy(point).addScaledVector(normal, .008);
        decal.depth = decal.mesh.position.z - originDepth;
        decal.mesh.quaternion.setFromUnitVectors(front, normal);
        decal.mesh.rotateZ(Math.random() * 6.28);
        decal.mesh.scale.setScalar((kind === 'glass' ? 2.1 : .65) + Math.random() * .65);
        decal.mesh.visible = true;
      }
      const palette = { stone: 0xb4a38d, metal: 0xffb85a, glass: 0xc1dfdf, body: 0x796b5d };
      for (let i = 0; i < (kind === 'metal' ? 12 : 8); i++) {
        const particle = particles[particleCursor++ % count];
        particle.position.copy(point).addScaledVector(normal, .025);
        particle.position.z -= originDepth;
        particle.velocity.set(Math.random() - .5, Math.random() - .3, Math.random() - .5)
          .multiplyScalar(kind === 'metal' ? 5 : 2.8).addScaledVector(normal, 1.35);
        particle.color.setHex(palette[kind]);
        particle.life = (kind === 'metal' ? .08 : .16) + Math.random() * .18;
      }
    },
    update(dt, originDepth, cameraDepth) {
      for (const { mesh, depth } of decals) {
        if (!mesh.visible) continue;
        if (Math.abs(-depth - cameraDepth) > 45) mesh.visible = false;
        mesh.position.z = depth + originDepth;
      }
      let visible = 0;
      for (const particle of particles) {
        particle.life -= dt;
        if (particle.life <= 0) continue;
        particle.velocity.y -= 7 * dt;
        particle.position.addScaledVector(particle.velocity, dt);
        positions.setXYZ(visible, particle.position.x, particle.position.y, particle.position.z + originDepth);
        colors.setXYZ(visible++, particle.color.r, particle.color.g, particle.color.b);
      }
      geometry.setDrawRange(0, visible);
      positions.needsUpdate = true;
      colors.needsUpdate = true;
    },
    clear() {
      for (const { mesh } of decals) mesh.visible = false;
      for (const particle of particles) particle.life = 0;
    },
  };
}

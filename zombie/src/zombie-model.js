import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const files = {
  walk: 'zombie-walk.glb',
  run: 'zombie-run.glb',
  idle: 'zombie-idle.glb',
  shuffle: 'zombie-shuffle.glb',
  'idle-alt': 'zombie-idle-alt.glb',
  'attack-punches': 'zombie-attack-punches.glb',
  'face-hit': 'zombie-face-hit.glb',
  'knees-death': 'zombie-knees-death.glb',
  crawling: 'zombie-crawling.glb',
  'angry-walk': 'zombie-angry-walk.glb',
  'walk-alt': 'zombie-walk-alt.glb',
  'orc-mad': 'zombie-orc-mad.glb',
};

function inPlace(clip) {
  const result = clip.clone();
  for (const track of result.tracks) {
    if (track.name !== 'root.position' || track.getValueSize() !== 3) continue;
    for (let i = 3; i < track.values.length; i += 3) {
      track.values[i] = track.values[0];
      track.values[i + 2] = track.values[2];
    }
  }
  return result;
}

function findSoleVertices(model) {
  const probes = [];
  const point = new THREE.Vector3();
  model.traverse(mesh => {
    if (!mesh.isSkinnedMesh) return;
    const { skinIndex, skinWeight } = mesh.geometry.attributes;
    if (!skinIndex || !skinWeight) return;
    for (const side of ['l', 'r']) {
      const footBones = new Set(mesh.skeleton.bones.flatMap((bone, index) =>
        bone.name === 'foot' + side || bone.name === 'toes_01' + side ? [index] : []));
      const candidates = [];
      for (let index = 0; index < skinWeight.count; index++) {
        let weight = 0;
        for (let slot = 0; slot < skinWeight.itemSize; slot++) {
          if (footBones.has(skinIndex.getComponent(index, slot))) weight += skinWeight.getComponent(index, slot);
        }
        if (weight < .5) continue;
        mesh.getVertexPosition(index, point).applyMatrix4(mesh.matrixWorld);
        candidates.push({ index, x: point.x, y: point.y, z: point.z });
      }
      candidates.sort((a, b) => a.y - b.y);
      const sole = [];
      for (const candidate of candidates) {
        if (sole.some(other => Math.hypot(other.x - candidate.x, other.z - candidate.z) < .036)) continue;
        sole.push(candidate);
        probes.push({ mesh, index: candidate.index });
        if (sole.length === 8) break;
      }
    }
  });
  return probes;
}

function createRig(model, clips, runSpeed = 1.15) {
  const mixer = new THREE.AnimationMixer(model);
  const actions = new Map(clips.map(([mode, clip]) => [mode, mixer.clipAction(clip)]));
  actions.get('run').setEffectiveTimeScale(runSpeed);
  for (const mode of ['face-hit', 'knees-death', 'orc-mad']) {
    const action = actions.get(mode);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
  }
  let current = actions.get('idle');
  current.play();
  mixer.update(0);
  model.updateMatrixWorld(true);

  const forward = new THREE.Vector3();
  const foot = new THREE.Vector3();
  const toe = new THREE.Vector3();
  for (const side of ['l', 'r']) {
    const footJoint = model.getObjectByName('foot' + side);
    const toeJoint = model.getObjectByName('toes_01' + side);
    if (!footJoint || !toeJoint) continue;
    forward.add(toeJoint.getWorldPosition(toe).sub(footJoint.getWorldPosition(foot)));
  }
  model.rotation.y -= Math.atan2(forward.x, forward.z);
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model, true);
  const center = bounds.getCenter(new THREE.Vector3());
  const scale = 1.76 / (bounds.max.y - bounds.min.y);
  model.scale.multiplyScalar(scale);
  model.position.addScaledVector(new THREE.Vector3(center.x, bounds.min.y, center.z), -scale);
  model.updateMatrixWorld(true);
  const restingY = model.position.y;
  const soles = findSoleVertices(model);
  const footPoint = new THREE.Vector3();

  return {
    model,
    duration(mode) { return actions.get(mode).getClip().duration; },
    update(dt, mode, restart = false) {
      const next = actions.get(mode);
      if (restart && next === current) {
        next.reset().setEffectiveWeight(1).play();
      } else if (next !== current) {
        current.fadeOut(.16);
        next.reset().setEffectiveWeight(1).fadeIn(.16).play();
        current = next;
      }
      mixer.update(dt);
      if (soles.length) {
        model.position.y = restingY;
        model.parent?.updateWorldMatrix(true, false);
        model.updateMatrixWorld(true);
        const groundY = model.parent?.matrixWorld.elements[13] ?? 0;
        let lowest = Infinity;
        for (const { mesh, index } of soles) {
          mesh.getVertexPosition(index, footPoint).applyMatrix4(mesh.matrixWorld);
          lowest = Math.min(lowest, footPoint.y);
        }
        const parentScaleY = model.parent?.scale.y ?? 1;
        model.position.y += Math.max(0, groundY - lowest) / parentScaleY;
      }
    },
  };
}

export async function loadZombieModels() {
  const loader = new GLTFLoader();
  const base = new URL('../assets/', import.meta.url).href;
  const assets = await Promise.all(Object.entries(files).map(async ([mode, file]) =>
    [mode, await loader.loadAsync(base + file)]));
  const clips = assets.map(([mode, asset]) => [mode, inPlace(asset.animations[0])]);
  const first = assets.find(([mode]) => mode === 'walk')[1].scene;
  const [second, third, fourth, premium, boss] = await Promise.all(
    ['second', 'third', 'fourth', 'premium-runner', 'boss'].map(name =>
      loader.loadAsync(base + 'zombie-' + name + '.glb')));
  const templates = [first, second.scene, third.scene, fourth.scene, premium.scene, boss.scene];
  const specialClips = new Map([premium, boss].map((model, index) => {
    const run = inPlace(model.animations[0]);
    return [index + 4, clips.map(([mode, clip]) => [mode, mode === 'run' ? run : clip])];
  }));
  return index => createRig(clone(templates[index]), specialClips.get(index) ?? clips, specialClips.has(index) ? 1 : 1.15);
}

import * as THREE from 'three';

export const zombieCount = 12;
const provokedSpeedMultiplier = 1.25;
const premiumModel = 4;
const premiumSlot = 4;
const bossModel = 5;
const standardCount = 9;
const earlySurvivalCount = 6;

// Interpolate skin weights at the actual impact point, including along the jawline.
function isHeadHit(hit) {
  const mesh = hit.object;
  if (!mesh.isSkinnedMesh || !hit.face) return false;
  const { skinWeight, skinIndex } = mesh.geometry.attributes;
  const { a, b, c } = hit.face;
  const bary = hit.barycoord ?? THREE.Triangle.getBarycoord(
    mesh.worldToLocal(hit.point.clone()),
    mesh.getVertexPosition(a, new THREE.Vector3()),
    mesh.getVertexPosition(b, new THREE.Vector3()),
    mesh.getVertexPosition(c, new THREE.Vector3()),
    new THREE.Vector3(),
  );
  if (!bary) return false;

  function headWeight(vertex) {
    let sum = 0;
    for (let slot = 0; slot < skinIndex.itemSize; slot++) {
      const bone = mesh.skeleton.bones[skinIndex.getComponent(vertex, slot)];
      if (bone?.name === 'headx') sum += skinWeight.getComponent(vertex, slot);
    }
    return sum;
  }
  return bary.x * headWeight(a) + bary.y * headWeight(b) + bary.z * headWeight(c) >= .5;
}

const behavior = [
  { walk: 'walk', idle: 'idle', speed: .59 },
  { walk: 'angry-walk', idle: 'idle-alt', speed: .91 },
  { walk: 'walk-alt', idle: 'idle', speed: .72 },
  { walk: 'crawling', idle: 'crawling', speed: .37 },
  { walk: 'walk-alt', idle: 'idle-alt', speed: .67 },
  { walk: 'walk', idle: 'idle', speed: .52 },
  { walk: 'angry-walk', idle: 'idle-alt', speed: .83 },
  { walk: 'walk', idle: 'idle', speed: .62 },
  { walk: 'walk-alt', idle: 'idle-alt', speed: .7 },
];

function modelForSlot(index, enabledModels, regularModels) {
  if (!regularModels.length || (index === premiumSlot && enabledModels.includes(premiumModel))) return premiumModel;
  return regularModels[index % regularModels.length];
}

export function createZombies(scene) {
  const actors = [];
  let elapsed = 0;
  let nextRegularSpawnAt = 0;
  let boss;
  let bossEnabled = false;
  let regularEnabled = true;
  let bossStarted = false;
  let makeModel;
  let dancers = [];
  let resultsVisible = false;

  function addActor(createModel, model, index) {
    const rig = createModel(model);
    const root = new THREE.Group();
    root.visible = false;
    root.add(rig.model);
    root.userData.zombieIndex = index;
    scene.add(root);
    const actor = { root, rig, model, type: behavior[index % behavior.length], active: false };
    actors.push(actor);
    return actor;
  }

  function spawn(actor, index, depth, anchor) {
    actor.depth = anchor?.depth ?? depth + (Math.random() - .5) * 4;
    actor.x = anchor?.x ?? (Math.random() - .5) * 6;
    actor.goalX = anchor
      ? actor.x - Math.sign(actor.x) * (Math.random() * 2.3 + .8)
      : (Math.random() - .5) * 6.4;
    actor.turnAt = elapsed + 3 + Math.random() * 5;
    actor.pauseUntil = elapsed + Math.random() * 1.4;
    actor.heading = 0;
    actor.arrival = anchor?.kind;
    actor.hits = 0;
    actor.heightScale = .9 + Math.random() * .2;
    actor.root.scale.y = actor.model < premiumModel ? actor.heightScale : 1;
    actor.headHits = 0;
    actor.dead = false;
    actor.crawling = actor.model !== premiumModel && actor.type.walk === 'crawling';
    actor.chasing = false;
    actor.centerApproach = false;
    actor.provoked = false;
    actor.hitStartedChase = false;
    actor.weave = index % 3 === 1 ? .52 + Math.random() * .18 : 0;
    actor.weavePhase = Math.random() * Math.PI * 2;
    actor.weaveRate = 1.7 + Math.random() * .9;
    actor.detectionRange = 9 + Math.random() * 9;
    actor.runSpeed = 2 + Math.random() * 2.2;
    actor.reaction = null;
    actor.reactionUntil = 0;
    actor.respawnAt = Infinity;
    actor.nextStep = elapsed + index * .09;
    actor.lastMode = null;
    actor.animationDt = 0;
    actor.restart = true;
  }

  function reset() {
    elapsed = 0;
    nextRegularSpawnAt = 0;
    bossStarted = false;
    for (const actor of actors) {
      actor.active = actor.root.visible = false;
      actor.depth = undefined;
    }
  }

  function spawnHidden(actor, index, depth, player, canWalk, minimumDistance, centerOnly = actor === boss) {
    const spacing = actor.model === premiumModel ? 5 : actor === boss ? 1.5 : 3.5;
    const anchor = player.findHiddenSpawn(depth, (x, candidateDepth) =>
      canWalk(x, candidateDepth) && !actors.some(other =>
        other !== actor && other.active && !other.dead &&
        Math.hypot(x - other.x, candidateDepth - other.depth) < spacing),
    minimumDistance, centerOnly);
    if (!anchor) return false;
    spawn(actor, index, depth, anchor);
    return true;
  }

  function startBoss(player, canWalk) {
    if (!spawnHidden(boss, zombieCount, player.depth + 40, player, canWalk, 34)) return;
    boss.active = true;
    bossStarted = true;
    boss.crawling = false;
    boss.provoked = true;
    boss.roared = false;
  }

  function move(actor, dt, canWalk, player, runSpeed) {
    if (!actor.chasing && !actor.centerApproach && elapsed >= actor.turnAt) {
      actor.goalX = (Math.random() - .5) * 6.6;
      actor.turnAt = elapsed + 3 + Math.random() * 7;
      if (Math.random() < .4) actor.pauseUntil = elapsed + .45 + Math.random() * 1.5;
    }
    if (!dt || (!actor.chasing && elapsed < actor.pauseUntil)) return false;

    const stride = dt * actor.type.speed;
    const lateral = actor.centerApproach ? 0 : THREE.MathUtils.clamp(actor.goalX - actor.x, -1, 1);
    const oldX = actor.x;
    const oldDepth = actor.depth;
    const free = (x, depth) => canWalk(x, depth) && !actors.some(other => {
      if (actor === boss || other === actor || !other.active || other.dead) return false;
      const distance = Math.hypot(other.x - x, other.depth - depth);
      return distance < .8 && distance <= Math.hypot(other.x - actor.x, other.depth - actor.depth);
    });

    const dx = player.x - oldX, dz = player.depth - oldDepth;
    const gap = Math.hypot(dx, dz);
    const chaseStep = gap > .68 ? Math.min(runSpeed * dt, gap - .68) / gap : 0;
    const weave = actor.model === premiumModel ? .74 : actor.weave;
    const weaveAngle = weave * Math.sin(elapsed * actor.weaveRate + actor.weavePhase) *
      THREE.MathUtils.smoothstep(gap, 2, 7);
    const cos = Math.cos(weaveAngle), sin = Math.sin(weaveAngle);
    const nextX = oldX + (actor.chasing ? (dx * cos - dz * sin) * chaseStep : lateral * stride * 1.35);
    const nextDepth = oldDepth + (actor.chasing ? (dz * cos + dx * sin) * chaseStep : -stride);
    if (free(nextX, oldDepth)) actor.x = nextX;
    if (free(actor.x, nextDepth)) actor.depth = nextDepth;
    if (actor.chasing && weaveAngle && actor.x === oldX && actor.depth === oldDepth) {
      const directX = oldX + dx * chaseStep;
      const directDepth = oldDepth + dz * chaseStep;
      if (free(directX, oldDepth)) actor.x = directX;
      if (free(actor.x, directDepth)) actor.depth = directDepth;
    }
    if (actor.x === oldX && actor.depth === oldDepth) return false;

    const heading = Math.atan2(actor.x - oldX, oldDepth - actor.depth);
    const turn = heading - actor.heading;
    actor.heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-7 * dt));
    return true;
  }

  return {
    targets: [],
    reset,
    useModels(createModel, enabledModels) {
      makeModel = createModel;
      bossEnabled = enabledModels.includes(bossModel);
      regularEnabled = enabledModels.some(model => model !== bossModel);
      const regularModels = enabledModels.filter(model => model < premiumModel);
      for (let index = 0; index < zombieCount; index++) {
        const model = modelForSlot(index, enabledModels, regularModels);
        this.targets.push(addActor(createModel, model, index).root);
      }
      boss = addActor(createModel, bossModel, zombieCount);
      this.targets.push(boss.root);
    },
    updateResults(visible, dt, depth, origin, aspect, freePosition) {
      for (const actor of actors) actor.root.visible = false;
      if (visible && !resultsVisible && makeModel) {
        if (!dancers.length) {
          dancers = Array.from({ length: 4 }, (_, index) => {
            const rig = makeModel(index);
            const root = new THREE.Group();
            root.add(rig.model);
            scene.add(root);
            return { rig, root };
          });
        }
        for (const [index, { rig }] of dancers.entries()) {
          rig.update(0, 'shuffle', true);
          rig.update(.2 + index * .13, 'shuffle');
        }
      }
      resultsVisible = visible;
      for (const [index, { rig, root }] of dancers.entries()) {
        root.visible = visible;
        if (!visible) continue;
        const spacing = THREE.MathUtils.clamp(aspect * 1.05, .72, 1.8);
        const x = (index - 1.5) * spacing;
        const offsets = [7.8, 9.1, 10.4, 11.7];
        const distance = offsets.find(offset => freePosition(x, depth + offset + index % 2 * .65)) ?? 10.4;
        root.position.set(x, 0, origin - depth - distance - index % 2 * .65);
        rig.update(dt, 'shuffle');
      }
    },
    hideResults() {
      resultsVisible = false;
      for (const { root } of dancers) root.visible = false;
    },
    setModels(createModel, enabledModels) {
      bossEnabled = enabledModels.includes(bossModel);
      regularEnabled = enabledModels.some(model => model !== bossModel);
      if (!bossEnabled) boss.active = boss.root.visible = false;
      const regularModels = enabledModels.filter(model => model < premiumModel);
      for (const [index, actor] of actors.entries()) {
        if (actor === boss) continue;
        const model = modelForSlot(index, enabledModels, regularModels);
        if (actor.model === model) continue;
        const rig = createModel(model);
        actor.root.remove(actor.rig.model);
        actor.root.add(rig.model);
        actor.rig = rig;
        actor.model = model;
        actor.root.scale.y = model < premiumModel ? (actor.heightScale ?? 1) : 1;
        if (!actor.dead && model === premiumModel) {
          actor.crawling = false;
          actor.reaction = null;
        }
        if (!actor.dead && model !== premiumModel) actor.hits = Math.min(actor.hits, 2);
        actor.restart = true;
        actor.animationDt = 0;
      }
    },
    hit(hit) {
      for (let node = hit.object; node; node = node.parent) {
        const actor = actors[node.userData.zombieIndex];
        if (!actor) continue;
        if (actor.dead) return null;

        const premium = actor.model === premiumModel;
        const headshot = !actor.crawling && isHeadHit(hit);
        actor.hits++;
        if (headshot) actor.headHits++;
        actor.crawling = false;
        const killed = actor === boss ? actor.hits >= 20 || actor.headHits >= 5
          : premium ? actor.hits >= 5 || actor.headHits >= 2 : actor.hits >= 3 || headshot;
        actor.dead = killed;
        if (!killed && !actor.chasing) actor.hitStartedChase = true;
        actor.provoked = !killed;
        if ((premium || actor === boss) && !killed) return { killed: false };
        actor.reaction = killed ? 'knees-death' : 'face-hit';
        actor.reactionUntil = elapsed + actor.rig.duration(actor.reaction);
        if (killed) actor.respawnAt = actor.reactionUntil + 7;
        actor.restart = true;
        return { killed };
      }
      return null;
    },
    blocks(x, depth) {
      return actors.some(actor => actor.active && !actor.dead &&
        (actor === boss || regularEnabled) &&
        Math.hypot(actor.x - x, actor.depth - depth) < .63);
    },
    update(dt, player, originDepth, canWalk, onStep) {
      elapsed += dt;
      const playerDepth = player.depth;
      if (boss && bossEnabled && !bossStarted && dt && player.hasMoved &&
          (!regularEnabled || (player.survival && player.roundElapsed >= 25))) {
        startBoss(player, canWalk);
      }
      if (boss?.active && boss.dead && regularEnabled && elapsed >= boss.reactionUntil) {
        boss.active = boss.root.visible = false;
      }
      const limit = player.survival ? Math.min(zombieCount, earlySurvivalCount + 2 * Math.floor(player.roundElapsed / 15)) : standardCount;
      for (const [index, actor] of actors.entries()) {
        if (actor === boss ? !actor.active : !regularEnabled) {
          actor.root.visible = false;
          continue;
        }
        if (!actor.active) {
          if (!dt || !player.hasMoved || index >= limit || elapsed < nextRegularSpawnAt) continue;
          const starting = index < (player.survival ? earlySurvivalCount : standardCount);
          const depth = playerDepth + (starting ? 29 + index * 2 : 16 + (index % 2) * 7);
          if (!spawnHidden(actor, index, depth, player, canWalk, starting ? 24 : undefined, index === 0)) {
            nextRegularSpawnAt = elapsed + .4;
            continue;
          }
          actor.active = true;
          actor.centerApproach = index === 0;
          nextRegularSpawnAt = elapsed + .8 + Math.random() * .6;
        }
        if (dt && actor !== boss && elapsed >= nextRegularSpawnAt &&
            (actor.depth < playerDepth - 14 || actor.depth > playerDepth + 74 || elapsed >= actor.respawnAt)) {
          const depth = playerDepth + (actor.model === premiumModel ? 31 : 33 + index * 3.5);
          const replaced = spawnHidden(actor, index, depth, player, canWalk);
          nextRegularSpawnAt = elapsed + (replaced ? .8 + Math.random() * .6 : .4);
        }
        if (!actor.dead && elapsed >= actor.reactionUntil) actor.reaction = null;
        const gap = Math.hypot(actor.x - player.x, actor.depth - playerDepth);
        const roar = dt && actor === boss && !actor.dead && !actor.roared && gap <= 10;
        if (roar) {
          actor.roared = true;
          actor.reaction = 'orc-mad';
          actor.reactionUntil = elapsed + 1.15;
          actor.restart = true;
          actor.heading = Math.atan2(player.x - actor.x, actor.depth - playerDepth);
        }
        const detection = actor.model === premiumModel ? 24 + (actor.detectionRange - 9) * 2 / 3 : actor.detectionRange;
        const noticed = player.survival && gap < detection + (actor.chasing ? 6 : 0);
        const joinsBoss = actor !== boss && boss?.active && !boss.dead;
        actor.chasing = !actor.crawling && !actor.dead && (actor.provoked || noticed || joinsBoss);
        if (actor.chasing) actor.centerApproach = false;
        if (dt && player.survival && actor.chasing && gap < 1.05 && !actor.reaction) player.onAttack(actor === boss);
        const baseRunSpeed = actor === boss ? 5.2
          : actor.model === premiumModel ? 4.7 + (actor.runSpeed - 2) * .38 : actor.runSpeed;
        const runSpeed = baseRunSpeed * (actor.hitStartedChase ? provokedSpeedMultiplier : 1);
        const walking = !actor.reaction && move(actor, dt, canWalk, player, runSpeed);
        const stoodUp = !actor.crawling && actor.type.walk === 'crawling';
        const walkMode = stoodUp ? 'walk' : actor.type.walk;
        const idleMode = stoodUp ? 'idle' : actor.type.idle;
        const mode = actor.reaction ?? (walking ? (actor.chasing ? 'run' : walkMode) : idleMode);
        actor.root.position.set(actor.x, Math.abs(actor.x) >= 6.55 ? .16 : 0, originDepth - actor.depth);
        actor.root.rotation.y = actor.heading;
        if (roar) onStep('boss-roar', actor.root.position);

        const range = Math.abs(actor.depth - playerDepth);
        actor.root.visible = range < 80;
        if (!actor.root.visible || range >= 65) continue;
        if (walking && elapsed >= actor.nextStep) {
          actor.nextStep = elapsed + (actor.chasing ? 1.25 / runSpeed : 1.45 + index % 3 * .23);
          if (range < 15) {
            const sound = actor.arrival === 'kiosk' ? 'knock' : index % 2 ? 'scrape' : 'step';
            onStep(sound, actor.root.position);
            actor.arrival = null;
          }
        }

        if (actor.restart || actor.lastMode !== mode) {
          actor.rig.update(0, mode, actor.restart);
          actor.lastMode = mode;
          actor.restart = false;
          actor.animationDt = 0;
        }
        actor.animationDt += dt;
        if (range < 18 || actor.animationDt >= .08) {
          actor.rig.update(actor.animationDt, mode);
          actor.animationDt = 0;
        }
      }
    },
  };
}

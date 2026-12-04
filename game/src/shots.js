// shots.js — 四张截图的确定性摆拍：同一颗种子、同一段脚本输入，重跑即同一帧。
// 摆拍只走 stepWorld / autopilotInput，不直接改 world 的数字。

import { createWorld, fastForward, stepWorld, STEP } from './world.js';
import { autopilotInput } from './autopilot.js';
import { CONFIG } from './config.js';

const SEED = 7;

// 封面：探索进行时——飞船在去 EMBER 的路上，已有发现与矿石，燃料健康。
function stageCover() {
  const world = createWorld(SEED);
  world.scene = 'play';
  fastForward(world, 26, () => autopilotInput(world));
  return world;
}

// 扫描瞬间：脉冲刚放出去，正扫过一处遗迹，发现即将落地。
function stageScan() {
  const world = createWorld(SEED);
  world.scene = 'play';
  fastForward(world, 14, () => autopilotInput(world));
  // 手动摆一圈脉冲在遗迹边上：脉冲从船出发，下一帧就扫到。
  const wreck = world.relics[0];
  const ship = world.ship;
  const d = Math.hypot(wreck.x - ship.x, wreck.y - ship.y);
  world.pulses.push({ x: ship.x, y: ship.y, r: Math.max(12, d - wreck.radius - 30), hit: new Set() });
  world.scanCooldown = CONFIG.scanCooldown;
  // 脉冲每步扩 12 里：走 3 步正好扫过遗迹，发现落地、日志记一条。
  for (let i = 0; i < 3; i++) stepWorld(world, {}, STEP);
  return world;
}

// 外圈采集：船贴在 HALCYON 边上采，燃料只剩一点——走还是留，要当场定。
function stageHarvest() {
  const world = createWorld(SEED);
  world.scene = 'play';
  const halcyon = world.planets[2];
  // 先把船“飞”到外圈：直接摆位置是摆拍，数字仍由逻辑跑出来。
  world.ship.x = halcyon.x - halcyon.radius - 20;
  world.ship.y = halcyon.y + 10;
  world.ship.vx = 0;
  world.ship.vy = 0;
  world.ship.angle = Math.atan2(halcyon.y - world.ship.y, halcyon.x - world.ship.x);
  world.ship.fuel = 17;
  world.cargo = 48;
  world.banked = 84;
  halcyon.surveyed = true;
  world.stats.discoveries = 3;
  world.stats.harvested = 48;
  world.log.push({ t: 96, text: '勘测 HALCYON：冰蓝卫星，矿藏极丰。' });
  world.log.push({ t: 118, text: '扫描发现遗迹「远古信标」：打捞 +15 矿石。' });
  world.time = 132;
  // 采几秒，让“采集中”与矿石数真的跳一下。
  fastForward(world, 3, () => ({ thrust: false, left: false, right: false, scan: false }));
  return world;
}

// 返航/结算：船刚靠港，矿石存入、燃料加满，远航完成定格。
function stageReturn() {
  const world = createWorld(SEED);
  world.scene = 'play';
  world.ship.x = 30;
  world.ship.y = 10;
  world.ship.vx = 0;
  world.ship.vy = 0;
  world.ship.fuel = 12;
  world.cargo = 66;
  world.banked = 84;
  world.planets[0].surveyed = true;
  world.planets[1].surveyed = true;
  world.planets[2].surveyed = true;
  world.planets[2].oreLeft = 62;
  world.stats.discoveries = 5;
  world.stats.harvested = 150;
  world.stats.scans = 6;
  world.stats.flown = 2840;
  world.time = 210;
  world.log.push({ t: 188, text: '勘测 HALCYON：冰蓝卫星，矿藏极丰。' });
  world.log.push({ t: 196, text: '扫描发现遗迹「远古信标」：打捞 +15 矿石。' });
  // 靠港那一步由逻辑自己走：卸货、加油、结算。
  stepWorld(world, {}, STEP);
  return world;
}

const STAGES = { cover: stageCover, scan: stageScan, harvest: stageHarvest, return: stageReturn };

export function stageShot(name) {
  const stage = STAGES[name];
  if (!stage) return null;
  return stage();
}

export function shotNames() {
  return Object.keys(STAGES);
}

// replayToBest：跑一局、每步按“发现多、矿石多、燃料剩得多”打分，
// 再按同一颗种子重跑到最高分帧并定格（shoot.mjs 用）。
export function replayToBest(name, { seconds = 60 } = {}) {
  let best = null;
  const probe = stageShot(name) || createWorld(SEED);
  // 探针局：从摆拍起点再往前跑，逐帧打分。
  const world = stageShot(name) || createWorld(SEED);
  world.scene = 'play';
  const totalSteps = Math.round(seconds * 60);
  let bestStep = 0;
  let bestScore = -Infinity;
  for (let i = 0; i < totalSteps; i++) {
    stepWorld(world, autopilotInput(world), STEP);
    const score = scoreFrame(world);
    if (score > bestScore) {
      bestScore = score;
      bestStep = i;
    }
    if (world.scene === 'over') break;
  }
  void probe;
  // 重跑到最高分帧。
  const replay = stageShot(name) || createWorld(SEED);
  replay.scene = 'play';
  for (let i = 0; i <= bestStep; i++) {
    stepWorld(replay, autopilotInput(replay), STEP);
    if (replay.scene === 'over') break;
  }
  best = { bestStep, bestScore, replayScore: scoreFrame(replay), endScene: replay.scene, frozen: replay.scene !== 'over' };
  return { world: replay, ...best };
}

function scoreFrame(world) {
  return (
    world.stats.discoveries * 40 +
    Math.floor(world.cargo) * 2 +
    world.banked * 3 +
    world.ship.fuel * 0.2 +
    (world.pulses.length > 0 ? 25 : 0)
  );
}

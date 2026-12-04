// autopilot.js — 自动玩家：只走 input 接口（转向/推力/扫描），不直接改 world。
// 策略：按“最近未勘测 → 最近有矿 → 回家”的顺序选目标，朝目标转、顺路扫描、
// 到星球边上减速采集，满载或油少就回家。供 ?demo=1、测试与摆拍共用。

import { CONFIG, HOME } from './config.js';
import { shipSpeed, distHome, stepWorld, STEP } from './world.js';

function angleTo(from, to) {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

function normAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function pickTarget(world) {
  const ship = world.ship;
  // 油少了，或船上矿够一船了：回家。
  // 回家要留油：按离家的距离算底线（每里约 0.03 油 + 15 油机动），
  // 不能等到 45 油才回头——从 HALCYON 回来要 37 油以上。
  const reserve = Math.max(34, distHome(world) * 0.03 + 15);
  const fuelLow = ship.fuel < reserve;
  const cargoFull = world.cargo >= 60;
  if ((fuelLow || cargoFull) && (world.cargo > 0 || fuelLow)) {
    return { x: HOME.x, y: HOME.y, kind: 'home', slow: true };
  }
  // 先找最近的未勘测星球，再找最近还有矿的星球。
  let best = null;
  let bestD = Infinity;
  for (const p of world.planets) {
    if (p.surveyed && p.oreLeft <= 0) continue;
    const d = Math.hypot(ship.x - p.x, ship.y - p.y);
    const score = d + (p.surveyed ? 0 : -150);
    if (score < bestD) {
      bestD = score;
      best = p;
    }
  }
  if (best) {
    return { x: best.x, y: best.y, kind: 'planet', slow: true, radius: best.radius };
  }
  // 没矿可采了：回家结算。
  return { x: HOME.x, y: HOME.y, kind: 'home', slow: true };
}

export function autopilotInput(world) {
  const ship = world.ship;
  const target = pickTarget(world);
  const want = angleTo(ship, target);
  const diff = normAngle(want - ship.angle);
  const input = { left: false, right: false, thrust: false, scan: false };

  if (diff > 0.12) input.right = true;
  else if (diff < -0.12) input.left = true;

  const dist = Math.hypot(target.x - ship.x, target.y - ship.y);
  const speed = shipSpeed(world);
  // 目标在前方、还没冲过头，就推；快到目标且要慢下来时，提前收油。
  const aligned = Math.abs(diff) < 0.5;
  let wantSpeed = 250;
  if (target.slow) wantSpeed = dist > 320 ? 250 : 55;
  if (aligned && speed < wantSpeed) input.thrust = true;

  // 冷却好了就扫：路上顺便发现遗迹。
  if (world.scanCooldown <= 0 && dist > 120) input.scan = true;
  return input;
}

// 同步跑一整局：每步都用 autopilotInput，返回每秒快照（测试用）。
// watch(snap, step) 返回 true 时提前停，返回里标明停在哪一步。
export function driveRun(world, seconds, watch) {
  const snaps = [];
  const steps = Math.round(seconds / STEP);
  let stoppedAt = -1;
  for (let i = 0; i < steps; i++) {
    stepWorld(world, autopilotInput(world), STEP);
    if (i % 60 === 0 || world.scene === 'over') {
      const snap = snapshot(world);
      snaps.push(snap);
      if (watch && watch(snap, i)) {
        stoppedAt = i;
        break;
      }
    }
    if (world.scene === 'over') break;
  }
  return { snaps, stoppedAt, endScene: world.scene, endStep: snaps.length * 60 };
}

export function snapshot(world) {
  return {
    t: +world.time.toFixed(2),
    scene: world.scene,
    outcome: world.outcome,
    fuel: +world.ship.fuel.toFixed(1),
    cargo: Math.floor(world.cargo),
    banked: world.banked,
    discoveries: world.stats.discoveries,
    harvested: +world.stats.harvested.toFixed(1),
    flown: Math.round(world.stats.flown),
    x: Math.round(world.ship.x),
    y: Math.round(world.ship.y),
    speed: +shipSpeed(world).toFixed(1),
    distHome: Math.round(distHome(world)),
  };
}

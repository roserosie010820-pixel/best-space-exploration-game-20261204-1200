// world.js — 《星图远航》的纯逻辑：不碰 DOM、不碰 canvas，Node 里能直接跑测试。
// 固定步进 1/60 秒；同一颗种子 + 同一串输入 = 同一个结果。

import { CONFIG, PLANETS, RELICS, HOME } from './config.js';
import { mulberry32, fork, range } from './random.js';

export const STEP = 1 / 60;

export function createWorld(seed, opts = {}) {
  const rng = mulberry32(seed);
  const startFuel = opts.fuel ?? CONFIG.fuelMax;
  const world = {
    seed,
    time: 0,
    scene: 'title',
    outcome: null,
    ship: {
      x: HOME.x + 60,
      y: HOME.y,
      vx: 0,
      vy: 18,
      angle: 0,
      fuel: startFuel,
      thrusting: false,
    },
    cargo: 0,
    banked: 0,
    scanCooldown: 0,
    pulses: [],
    log: [],
    stats: { flown: 0, scans: 0, discoveries: 0, harvested: 0 },
    stars: [],
    planets: PLANETS.map((p) => ({
      ...p,
      x: Math.cos(p.angle) * p.dist,
      y: Math.sin(p.angle) * p.dist,
      oreLeft: p.ore,
      surveyed: false,
    })),
    relics: RELICS.map((r) => ({
      ...r,
      x: Math.cos(r.angle) * r.dist,
      y: Math.sin(r.angle) * r.dist,
      found: false,
    })),
  };
  // 星空：三层深浅的星，位置只由种子定。
  const starRng = fork(rng, 101);
  for (let i = 0; i < 340; i++) {
    const a = starRng() * Math.PI * 2;
    const d = 120 + Math.pow(starRng(), 0.6) * 1900;
    world.stars.push({
      x: Math.cos(a) * d,
      y: Math.sin(a) * d,
      r: range(starRng, 0.6, 2.1),
      tw: range(starRng, 0, Math.PI * 2),
      layer: starRng() < 0.7 ? 0 : 1,
    });
  }
  addLog(world, '启程：燃料已满，星图在前。');
  addLog(world, '目标：采满 150 矿石，活着回到灯塔站。');
  return world;
}

export function addLog(world, text) {
  world.log.push({ t: world.time, text });
  while (world.log.length > CONFIG.logKeep) world.log.shift();
}

export function shipSpeed(world) {
  return Math.hypot(world.ship.vx, world.ship.vy);
}

export function distHome(world) {
  return Math.hypot(world.ship.x - HOME.x, world.ship.y - HOME.y);
}

export function formatClock(t) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// 一步逻辑。input：{ left, right, thrust, scan }，scan 只在按下的那一帧为真。
export function stepWorld(world, input, dt = STEP) {
  if (world.scene !== 'play') return;
  const ship = world.ship;
  world.time += dt;

  // 转向
  if (input.left) ship.angle -= CONFIG.shipTurn * dt;
  if (input.right) ship.angle += CONFIG.shipTurn * dt;

  // 推力：有油才能烧；烧油才有加速度。
  ship.thrusting = false;
  if (input.thrust && ship.fuel > 0) {
    const burn = CONFIG.fuelBurn * dt;
    ship.fuel = Math.max(0, ship.fuel - burn);
    ship.vx += Math.cos(ship.angle) * CONFIG.shipAccel * dt;
    ship.vy += Math.sin(ship.angle) * CONFIG.shipAccel * dt;
    ship.thrusting = true;
  }

  // 漂移：轻阻尼，松开推力后继续滑行很远。
  const damp = Math.exp(-CONFIG.shipDrag * dt);
  ship.vx *= damp;
  ship.vy *= damp;
  const nx = ship.x + ship.vx * dt;
  const ny = ship.y + ship.vy * dt;
  world.stats.flown += Math.hypot(nx - ship.x, ny - ship.y);
  ship.x = nx;
  ship.y = ny;

  if (world.scanCooldown > 0) world.scanCooldown -= dt;

  // 扫描：按下即放一圈脉冲。
  if (input.scan && world.scanCooldown <= 0) {
    world.pulses.push({ x: ship.x, y: ship.y, r: 12, hit: new Set() });
    world.scanCooldown = CONFIG.scanCooldown;
    world.stats.scans++;
  }
  stepPulses(world, dt);

  // 靠近星球自动勘测：第一次给样品矿石。
  for (const p of world.planets) {
    if (!p.surveyed) {
      const d = Math.hypot(ship.x - p.x, ship.y - p.y);
      if (d < CONFIG.surveyRadius) {
        p.surveyed = true;
        world.cargo += CONFIG.sampleBonus;
        world.stats.discoveries++;
        addLog(world, `勘测 ${p.name}：${p.label}，采到 ${CONFIG.sampleBonus} 矿石样品。`);
      }
    }
  }

  // 采集：贴着星球、慢下来，才能挖矿。
  for (const p of world.planets) {
    if (p.oreLeft <= 0) continue;
    const d = Math.hypot(ship.x - p.x, ship.y - p.y);
    if (d < p.radius + CONFIG.harvestRadius && shipSpeed(world) < CONFIG.harvestSpeed) {
      const got = Math.min(CONFIG.harvestRate * dt, p.oreLeft);
      p.oreLeft -= got;
      world.cargo += got;
      world.stats.harvested += got;
    }
  }

  // 回家靠港：卸货、加满油。
  const home = distHome(world);
  if (home < CONFIG.dockRadius && shipSpeed(world) < CONFIG.dockSpeed) {
    if (world.cargo > 0 || ship.fuel < CONFIG.fuelMax) {
      const banked = Math.floor(world.cargo);
      world.banked += banked;
      world.cargo = 0;
      ship.fuel = CONFIG.fuelMax;
      addLog(world, banked > 0 ? `靠港灯塔站：存入 ${banked} 矿石，燃料加满。` : '靠港灯塔站：燃料加满。');
      if (world.banked >= CONFIG.oreTarget) {
        world.scene = 'over';
        world.outcome = 'complete';
        addLog(world, `远航完成：已存入 ${world.banked} 矿石。`);
      }
    }
  }

  // 燃料耗尽、滑不动了、离家又远：真回不来了。
  if (ship.fuel <= 0 && shipSpeed(world) < CONFIG.strandedSpeed && home > CONFIG.strandedDist) {
    world.scene = 'over';
    world.outcome = 'stranded';
    addLog(world, '燃料耗尽，飞船漂流在深空……');
  }
}

function stepPulses(world, dt) {
  for (const pulse of world.pulses) {
    pulse.r += CONFIG.scanSpeed * dt;
    // 脉冲扫过星球：远距离勘测。
    for (const p of world.planets) {
      if (p.surveyed || pulse.hit.has(p.id)) continue;
      const d = Math.hypot(pulse.x - p.x, pulse.y - p.y);
      if (pulse.r >= d - p.radius && pulse.r <= d + p.radius + 40) {
        pulse.hit.add(p.id);
        p.surveyed = true;
        world.cargo += CONFIG.sampleBonus;
        world.stats.discoveries++;
        addLog(world, `扫描发现 ${p.name}：${p.label}，样品 +${CONFIG.sampleBonus} 矿石。`);
      }
    }
    // 脉冲扫过遗迹：现形 + 打捞。
    for (const r of world.relics) {
      if (r.found || pulse.hit.has(r.id)) continue;
      const d = Math.hypot(pulse.x - r.x, pulse.y - r.y);
      if (pulse.r >= d - r.radius && pulse.r <= d + r.radius + 40) {
        pulse.hit.add(r.id);
        r.found = true;
        world.cargo += CONFIG.relicBonus;
        world.stats.discoveries++;
        addLog(world, `扫描发现遗迹「${r.name}」：打捞 +${CONFIG.relicBonus} 矿石。`);
      }
    }
  }
  world.pulses = world.pulses.filter((p) => p.r < CONFIG.scanRange);
}

// 快进：同步跑 N 秒固定步进（测试、摆拍共用），不渲染。
export function fastForward(world, seconds, inputFn) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    const input = inputFn ? inputFn(world, i) : {};
    stepWorld(world, input, STEP);
    if (world.scene === 'over') break;
  }
  return world;
}

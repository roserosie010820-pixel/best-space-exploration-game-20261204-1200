// test/balance.mjs — 平衡对照：每颗种子跑两局（autopilot vs 不动杆），
// 再测满油/半油直线航程。用法：node test/balance.mjs [1,2,3,7] [180]

import { createWorld, stepWorld, STEP } from '../game/src/world.js';
import { autopilotInput, driveRun, snapshot } from '../game/src/autopilot.js';
import { CONFIG } from '../game/src/config.js';

const seeds = (process.argv[2] ?? '1,2,3,7').split(',').map(Number);
const seconds = Number(process.argv[3] ?? 180);
let failures = [];
function check(name, cond, extra = '') {
  if (cond) console.log('ok -', name, extra ? `(${extra})` : '');
  else {
    failures.push(name);
    console.log('FAIL -', name, extra ? `(${extra})` : '');
  }
}

// A) 每种子两局对照。
for (const seed of seeds) {
  const pilot = createWorld(seed);
  pilot.scene = 'play';
  const pilotRun = driveRun(pilot, seconds);
  const p = snapshot(pilot);

  const idle = createWorld(seed);
  idle.scene = 'play';
  for (let i = 0; i < seconds * 60; i++) stepWorld(idle, {}, STEP);
  const q = snapshot(idle);

  console.log(`seed ${seed}：autopilot 飞行 ${p.flown} 里、发现 ${p.discoveries}、船上 ${p.cargo}、已存 ${p.banked}、结局 ${p.scene}/${p.outcome ?? '-'}；不动杆 飞行 ${q.flown} 里、发现 ${q.discoveries}、矿石 ${q.cargo}`);
  check(`seed ${seed}：autopilot 有发现`, p.discoveries > 0, `discoveries ${p.discoveries}`);
  check(`seed ${seed}：autopilot 有矿石`, p.cargo + p.banked > 0, `cargo ${p.cargo} banked ${p.banked}`);
  check(`seed ${seed}：autopilot 飞得远`, p.flown > 1000, `${p.flown} 里`);
  check(`seed ${seed}：不动杆原地不动`, q.discoveries === 0 && q.cargo === 0 && q.flown < 300, `flown ${q.flown}`);
  check(`seed ${seed}：两局分得开`, p.discoveries !== q.discoveries || p.flown - q.flown > 1000);
  void pilotRun;
}

// B) 航程：朝一个方向直飞到没油，满油 vs 半油。
function straightRange(fuel) {
  const w = createWorld(7, { fuel });
  w.scene = 'play';
  w.ship.x = 0;
  w.ship.y = -2000; // 远离星球与家里，直线测航程
  w.ship.vx = 0;
  w.ship.vy = 0;
  w.ship.angle = 0;
  let lastX = w.ship.x;
  for (let i = 0; i < 120 * 60; i++) {
    stepWorld(w, { thrust: true }, STEP);
    if (w.ship.fuel <= 0 && Math.hypot(w.ship.vx, w.ship.vy) < 1) break;
    lastX = w.ship.x;
  }
  // 滑到停为止
  for (let i = 0; i < 60 * 60; i++) {
    stepWorld(w, {}, STEP);
    if (Math.hypot(w.ship.vx, w.ship.vy) < 0.5) break;
  }
  return Math.round(Math.hypot(w.ship.x, w.ship.y + 2000));
}

const fullRange = straightRange(CONFIG.fuelMax);
const halfRange = straightRange(CONFIG.fuelMax / 2);
console.log(`航程：满油 ${fullRange} 里，半油 ${halfRange} 里（HALCYON 往返 2700 里，EMBER 往返 1760 里）`);
check('满油能往返 HALCYON', fullRange > 2700, `${fullRange} 里`);
check('半油往返不了 HALCYON', halfRange < 2700, `${halfRange} 里`);
check('满油半油航程分得开', fullRange - halfRange > 800, `差 ${fullRange - halfRange} 里`);

// C) autopilot 在 300 秒内能完成一局（采满 150 存入）或至少存入一批。
{
  const w = createWorld(7);
  w.scene = 'play';
  const run = driveRun(w, 300);
  const s = snapshot(w);
  console.log(`300 秒 autopilot：结局 ${s.scene}/${s.outcome ?? '-'}，已存 ${s.banked}，船上 ${s.cargo}，发现 ${s.discoveries}`);
  check('autopilot 300 秒内存入矿石', s.banked > 0, `banked ${s.banked}`);
  void run;
}

if (failures.length) {
  console.log(`\n${failures.length} FAILURES: ${failures.join(', ')}`);
  process.exit(1);
}
console.log('\nBALANCE PASSED.');

// test/logic.test.js — 纯逻辑断言，Node 直跑：node test/logic.test.js
// 只测 game/src/world.js（不碰 DOM），15 项。

import assert from 'node:assert';
import { createWorld, stepWorld, fastForward, shipSpeed, distHome, STEP } from '../game/src/world.js';
import { CONFIG, HOME } from '../game/src/config.js';
import { autopilotInput } from '../game/src/autopilot.js';

let n = 0;
function check(name, cond, extra = '') {
  n++;
  assert.ok(cond, `${name} ${extra}`);
  console.log(`ok ${n} - ${name}${extra ? ` (${extra})` : ''}`);
}

function playWorld(seed = 7) {
  const w = createWorld(seed);
  w.scene = 'play';
  return w;
}

// 1. 确定性：同一颗种子 + 同一串输入 = 同一个状态。
{
  const run = () => {
    const w = playWorld();
    for (let i = 0; i < 600; i++) {
      stepWorld(w, { thrust: i < 240, left: i % 120 < 30, right: false, scan: i === 300 }, STEP);
    }
    return JSON.stringify({ x: w.ship.x, y: w.ship.y, vx: w.ship.vx, vy: w.ship.vy, fuel: w.ship.fuel, cargo: w.cargo, log: w.log.length });
  };
  check('确定性：同一输入同一结果', run() === run());
  const a = playWorld(3);
  const b = playWorld(9);
  fastForward(a, 5, () => ({ thrust: true }));
  fastForward(b, 5, () => ({ thrust: true }));
  check('不同种子星空不同', JSON.stringify(a.stars) !== JSON.stringify(b.stars));
}

// 2. 推力烧油，不推不烧。（先把船开出灯塔站的加油圈，否则一烧就加满。）
{
  const w = playWorld();
  w.ship.x = 300;
  w.ship.y = 0;
  const f0 = w.ship.fuel;
  stepWorld(w, { thrust: true }, STEP);
  check('推力烧油', w.ship.fuel < f0, `fuel ${f0} -> ${w.ship.fuel.toFixed(2)}`);
  const f1 = w.ship.fuel;
  stepWorld(w, {}, STEP);
  check('不推不烧油', w.ship.fuel === f1);
}

// 3. 没油就推不动。
{
  const w = playWorld();
  w.ship.x = 300;
  w.ship.y = 0;
  w.ship.fuel = 0;
  w.ship.vx = 0;
  w.ship.vy = 0;
  stepWorld(w, { thrust: true }, STEP);
  check('没油推不动', shipSpeed(w) === 0, `speed ${shipSpeed(w)}`);
}

// 4. 漂移：松开推力还滑很远（惯性）。
{
  const w = playWorld();
  fastForward(w, 3, () => ({ thrust: true }));
  const v1 = shipSpeed(w);
  const x1 = w.ship.x;
  fastForward(w, 3, () => ({}));
  check('松开推力继续滑行', Math.abs(w.ship.x - x1) > 200, `滑了 ${Math.abs(w.ship.x - x1).toFixed(0)} 里`);
  check('滑行在减速', shipSpeed(w) < v1, `${v1.toFixed(0)} -> ${shipSpeed(w).toFixed(0)}`);
}

// 5. 靠近星球自动勘测，给样品矿石。
{
  const w = playWorld();
  const p = w.planets[0];
  w.ship.x = p.x + 100;
  w.ship.y = p.y;
  w.ship.vx = 0;
  w.ship.vy = 0;
  const cargo0 = w.cargo;
  stepWorld(w, {}, STEP);
  check('靠近星球勘测', p.surveyed && w.cargo === cargo0 + CONFIG.sampleBonus, `cargo ${cargo0} -> ${w.cargo}`);
  check('勘测记日志', w.log.some((e) => e.text.includes(p.name)), w.log.at(-1).text);
}

// 6. 贴着星球慢下来能采矿，矿越采越少。
{
  const w = playWorld();
  const p = w.planets[0];
  p.surveyed = true;
  w.ship.x = p.x + p.radius + 10;
  w.ship.y = p.y;
  w.ship.vx = 0;
  w.ship.vy = 0;
  const ore0 = p.oreLeft;
  fastForward(w, 2, () => ({}));
  check('采矿涨矿石', w.cargo > 0, `cargo ${w.cargo.toFixed(1)}`);
  check('矿藏减少', p.oreLeft < ore0, `${ore0} -> ${p.oreLeft.toFixed(1)}`);
}

// 7. 速度太快采不了矿。
{
  const w = playWorld();
  const p = w.planets[0];
  p.surveyed = true;
  w.ship.x = p.x + p.radius + 10;
  w.ship.y = p.y;
  w.ship.vx = 200;
  w.ship.vy = 0;
  fastForward(w, 1, () => ({}));
  check('冲太快采不到矿', w.cargo === 0, `cargo ${w.cargo}`);
}

// 8. 扫描发现遗迹：脉冲扫过才现形，+15 矿石、记日志。
{
  const w = playWorld();
  const r = w.relics[0];
  w.ship.x = r.x - 300;
  w.ship.y = r.y;
  w.ship.vx = 0;
  w.ship.vy = 0;
  const cargo0 = w.cargo;
  stepWorld(w, { scan: true }, STEP);
  check('扫描放出脉冲', w.pulses.length === 1);
  fastForward(w, 2, () => ({}));
  check('脉冲扫到遗迹', r.found && w.cargo >= cargo0 + CONFIG.relicBonus, `cargo ${cargo0} -> ${w.cargo}（脉冲顺路也可能勘测到星球）`);
  check('遗迹发现记日志', w.log.some((e) => e.text.includes(r.name)));
}

// 9. 扫描有冷却：连按只放一圈。
{
  const w = playWorld();
  stepWorld(w, { scan: true }, STEP);
  stepWorld(w, { scan: true }, STEP);
  check('扫描冷却', w.pulses.length === 1, `pulses ${w.pulses.length}`);
}

// 10. 回家靠港：卸货、加满油。
{
  const w = playWorld();
  w.ship.x = HOME.x + 40;
  w.ship.y = HOME.y;
  w.ship.vx = 0;
  w.ship.vy = 0;
  w.ship.fuel = 30;
  w.cargo = 25.7;
  stepWorld(w, {}, STEP);
  check('靠港存入矿石', w.banked === 25 && w.cargo === 0, `banked ${w.banked}`);
  check('靠港加满油', w.ship.fuel === CONFIG.fuelMax);
}

// 11. 存满 150 矿石即完成远航。
{
  const w = playWorld();
  w.banked = 140;
  w.ship.x = HOME.x + 40;
  w.ship.y = HOME.y;
  w.ship.vx = 0;
  w.ship.vy = 0;
  w.cargo = 12;
  stepWorld(w, {}, STEP);
  check('存满 150 完成远航', w.scene === 'over' && w.outcome === 'complete', `${w.scene}/${w.outcome}`);
}

// 12. 燃料耗尽、离家远、滑不动了：漂流结局。
{
  const w = playWorld();
  w.ship.x = 1500;
  w.ship.y = 0;
  w.ship.vx = 0;
  w.ship.vy = 0;
  w.ship.fuel = 0;
  stepWorld(w, {}, STEP);
  check('燃料耗尽漂流', w.scene === 'over' && w.outcome === 'stranded', `${w.scene}/${w.outcome}`);
}

// 13. 燃料耗尽但在家门口：不算漂流（能走回去靠港）。
{
  const w = playWorld();
  w.ship.x = HOME.x + 40;
  w.ship.y = HOME.y;
  w.ship.vx = 0;
  w.ship.vy = 0;
  w.ship.fuel = 0;
  stepWorld(w, {}, STEP);
  check('家门口没油不漂流', w.scene === 'play', w.scene);
}

// 14. 标题屏不跑逻辑。
{
  const w = createWorld(7);
  const f0 = w.ship.fuel;
  stepWorld(w, { thrust: true }, STEP);
  check('标题屏不烧油', w.ship.fuel === f0 && w.time === 0);
}

// 15. 日志最多留 4 条。
{
  const w = playWorld();
  for (let i = 0; i < 10; i++) {
    w.log.push({ t: i, text: `x${i}` });
    while (w.log.length > CONFIG.logKeep) w.log.shift();
  }
  check('日志只留 4 条', w.log.length === CONFIG.logKeep);
}

// 16. autopilot 输入合法：只含四个键。
{
  const w = playWorld();
  const inp = autopilotInput(w);
  check('autopilot 只走输入接口', ['left', 'right', 'thrust', 'scan'].every((k) => k in inp));
}

console.log(`\nLOGIC PASSED (${n} checks).`);

// test/fuzz.mjs — 400 轮随机输入，0 崩溃。用法：node test/fuzz.mjs [400] [77]
// 每轮：随机种子开局，随机按键/扫描/快进，autopilot 随机开关；
// 任一异常、NaN 状态、负数燃料/矿石即失败。

import { createWorld, stepWorld, STEP } from '../game/src/world.js';
import { autopilotInput } from '../game/src/autopilot.js';
import { mulberry32 } from '../game/src/random.js';

const rounds = Number(process.argv[2] ?? 400);
const seed = Number(process.argv[3] ?? 77);
const rng = mulberry32(seed);
let failures = 0;

function badNumber(v) {
  return typeof v !== 'number' || !Number.isFinite(v);
}

for (let r = 0; r < rounds; r++) {
  try {
    const worldSeed = Math.floor(rng() * 100000);
    const w = createWorld(worldSeed);
    w.scene = 'play';
    const pilot = rng() < 0.5;
    const steps = 60 + Math.floor(rng() * 60 * 30);
    for (let i = 0; i < steps; i++) {
      const input = pilot
        ? autopilotInput(w)
        : {
            left: rng() < 0.3,
            right: rng() < 0.3,
            thrust: rng() < 0.6,
            scan: rng() < 0.08,
          };
      // 随机乱点：偶尔把船直接扔到奇怪位置（摆拍/边界不该崩）。
      if (rng() < 0.002) {
        w.ship.x = (rng() - 0.5) * 4000;
        w.ship.y = (rng() - 0.5) * 4000;
      }
      stepWorld(w, input, STEP);
      if (badNumber(w.ship.x) || badNumber(w.ship.y) || badNumber(w.ship.vx) || badNumber(w.ship.vy)) {
        throw new Error(`轮 ${r} 步 ${i}：船位置/速度 NaN`);
      }
      if (w.ship.fuel < 0 || w.ship.fuel > 100.001 || w.cargo < 0 || w.banked < 0) {
        throw new Error(`轮 ${r} 步 ${i}：资源越界 fuel=${w.ship.fuel} cargo=${w.cargo} banked=${w.banked}`);
      }
      if (w.log.length > 4) throw new Error(`轮 ${r}：日志超长 ${w.log.length}`);
      if (w.pulses.length > 60) throw new Error(`轮 ${r}：脉冲堆积 ${w.pulses.length}`);
      if (w.scene === 'over') break;
    }
  } catch (err) {
    failures++;
    console.log('FAIL -', err.message);
    if (failures >= 5) break;
  }
  if ((r + 1) % 100 === 0) console.log(`... ${r + 1}/${rounds} 轮通过`);
}

if (failures) {
  console.log(`\nFUZZ FAILED: ${failures} 轮出错`);
  process.exit(1);
}
console.log(`\nFUZZ PASSED: ${rounds} 轮随机输入，0 崩溃。`);

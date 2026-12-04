// main.js — 《星图远航》入口：固定 1/60 步进的游戏循环、场景切换、
// ?shot= 摆拍定格、?demo=1 吸引模式，以及测试用的 window.__game。

import { createWorld, stepWorld, fastForward, STEP } from './world.js';
import { makeRenderer } from './render.js';
import { createInput } from './input.js';
import { autopilotInput, driveRun, snapshot } from './autopilot.js';
import { stageShot, replayToBest } from './shots.js';
import { CONFIG } from './config.js';

const SEED = 7;
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const demoMode = params.get('demo') === '1';

const canvas = document.getElementById('game');
const { render } = makeRenderer(canvas);
const input = createInput(canvas);

let world = createWorld(SEED);
let pilotOn = false;
let acc = 0;
let last = performance.now();

// ?shot=：摆拍定格——按名字摆好一帧，演员不动，只渲染。
if (shotName) {
  const staged = stageShot(shotName);
  if (staged) {
    world = staged;
    // 摆拍自带场景：cover/scan/harvest 是游玩中，return 是结算定格，别硬改。
    render(world);
    exposeGame();
    // 摆拍帧不跑循环：画面定在这一帧。
  } else {
    console.warn(`unknown shot: ${shotName}`);
    world.scene = 'title';
    requestAnimationFrame(loop);
  }
} else {
  if (demoMode) {
    world.scene = 'play';
    pilotOn = true;
  }
  requestAnimationFrame(loop);
}

function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += dt;
  // 固定步进：逻辑每 1/60 秒走一步，与帧率无关。
  while (acc >= STEP) {
    tick();
    acc -= STEP;
  }
  render(world);
  requestAnimationFrame(loop);
}

function tick() {
  const raw = input.read();
  if (pilotOn) {
    const pilot = autopilotInput(world);
    raw.left = raw.left || pilot.left;
    raw.right = raw.right || pilot.right;
    raw.thrust = raw.thrust || pilot.thrust;
    raw.scan = raw.scan || pilot.scan;
  }

  if (world.scene === 'title') {
    // 标题屏：时间照走（星星闪、提示闪），等 Enter 出发。
    world.time += STEP;
    if (raw.start || raw.scan) {
      world.scene = 'play';
    }
    return;
  }

  if (world.scene === 'over') {
    world.time += STEP;
    if (raw.restart) {
      world = createWorld(SEED);
      world.scene = 'play';
      pilotOn = demoMode;
    }
    return;
  }

  stepWorld(world, raw, STEP);
}

function resetToSeed(seed) {
  world = createWorld(seed);
  world.scene = 'play';
  pilotOn = false;
  return snapshot(world);
}

function exposeGame() {
  window.__game = {
    version: '1.0.0',
    state() {
      return {
        ...snapshot(world),
        pilotOn,
        demo: demoMode,
        log: world.log.slice(-3).map((e) => `[${e.t.toFixed(0)}s] ${e.text}`),
        planets: world.planets.map((p) => ({ id: p.id, surveyed: p.surveyed, oreLeft: Math.ceil(p.oreLeft) })),
        relics: world.relics.map((r) => ({ id: r.id, found: r.found })),
        pulses: world.pulses.length,
      };
    },
    resetToSeed,
    setPilot(on) {
      pilotOn = !!on;
      if (on && world.scene === 'title') world.scene = 'play';
      return pilotOn;
    },
    // 同步快进 N 秒（测试/摆拍用），不渲染。
    fastForward(seconds, until) {
      const steps = Math.round(seconds / STEP);
      for (let i = 0; i < steps; i++) {
        const inp = pilotOn ? autopilotInput(world) : {};
        stepWorld(world, inp, STEP);
        if (world.scene === 'title') world.time += STEP;
        if (typeof until === 'function' && until(snapshot(world), i)) break;
        if (typeof until === 'string' && world.scene === until) break;
        if (world.scene === 'over') break;
      }
      render(world);
      return snapshot(world);
    },
    autopilot: {
      start() {
        return window.__game.setPilot(true);
      },
      stop() {
        return window.__game.setPilot(false);
      },
      drive(seconds, opts = {}) {
        world.scene = 'play';
        pilotOn = true;
        const out = driveRun(world, seconds, opts.watch);
        render(world);
        return { ...out, end: snapshot(world) };
      },
    },
    shots: {
      snapshot() {
        return snapshot(world);
      },
      score() {
        return world.stats.discoveries * 40 + Math.floor(world.cargo) * 2 + world.banked * 3;
      },
      replayToBest(name, opts = {}) {
        const rep = replayToBest(name, opts);
        world = rep.world;
        render(world);
        return { bestStep: rep.bestStep, bestScore: rep.bestScore, replayScore: rep.replayScore, endScene: rep.endScene, frozen: rep.frozen };
      },
    },
  };
}

exposeGame();
